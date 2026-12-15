from dataclasses import asdict, replace
from pathlib import Path
from uuid import uuid4

import numpy as np
import pytest
from sqlalchemy import text
from sqlalchemy.engine import Engine

from ragservice.application.service.indexPublisher import IndexPublisher
from ragservice.domain.entity.documentChunk import DocumentChunk
from ragservice.domain.entity.documentRegistration import DocumentRegistration
from ragservice.domain.entity.ingestion import PreparedDocument, PreparationSpec
from ragservice.domain.entity.search import (
    IndexedVector, IndexGeneration, ScoredChunk, SearchCatalog, SearchExcerpt, SearchSource, SearchVersion,
)
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.infrastructure.index.faissIndexStorage import FaissIndexStorage
from ragservice.infrastructure.persistence.postgresDocumentRepository import PostgresDocumentRepository
from ragservice.infrastructure.persistence.postgresIngestionRepository import PostgresIngestionRepository
from ragservice.infrastructure.persistence.postgresSearchRepository import PostgresSearchRepository


SPEC = PreparationSpec("e5", "revisao-teste", 350, 60)
SPEC_DATA = asdict(SPEC)


def vector(axis: int = 0) -> np.ndarray:
    result = np.zeros(384, dtype=np.float32)
    result[axis] = 1
    return result


def prepareDocument(
    engine: Engine, title: str = "Guia", specification: PreparationSpec = SPEC,
) -> DocumentRegistration:
    registration = PostgresDocumentRepository(engine).registerDocument(title, "guia.txt", b"texto")
    ingestion = PostgresIngestionRepository(engine)
    job = ingestion.claimJob()
    assert job is not None and job.jobId == registration.jobId
    assert ingestion.completePreparation(job, PreparedDocument(
        [DocumentChunk("texto", 0, None, 0, 5, 1)], vector().reshape(1, -1), specification,
    ))
    return registration


def testPersistsExactRankingWithStableIdsAndRejectsInvalidFiles(indexDirectory: Path) -> None:
    storage = FaissIndexStorage(indexDirectory)
    snapshot = storage.build([
        IndexedVector(40, 1, vector(1).astype("<f4").tobytes()),
        IndexedVector(80, 2, vector(0).astype("<f4").tobytes()),
    ], SPEC_DATA)
    assert snapshot.search(vector(), 5) == [ScoredChunk(80, 1.0), ScoredChunk(40, 0.0)]

    loaded = storage.load(snapshot.generation, [40, 80])
    assert loaded is not None and loaded.search(vector(), 5) == snapshot.search(vector(), 5)
    assert storage.load(snapshot.generation, [40, 99]) is None
    storage.indexPath(snapshot.generation.generationId).write_bytes(b"corrompido")
    assert storage.load(snapshot.generation, [40, 80]) is None


@pytest.mark.parametrize("damage", ["ausente", "corrompido"])
def testRecoversGenerationFromStoredVectors(
    postgresEngine: Engine, indexDirectory: Path, damage: str,
) -> None:
    prepared = prepareDocument(postgresEngine)
    repository = PostgresSearchRepository(postgresEngine)
    storage = FaissIndexStorage(indexDirectory)
    publisher = IndexPublisher(repository, storage, SPEC_DATA)

    publisher.refresh()
    original = publisher.snapshot()
    assert original is not None
    found = original.search(vector(), 3)
    assert len(found) == 1 and found[0].score == 1.0
    status = PostgresDocumentRepository(postgresEngine).findDocumentStatus(prepared.documentId)
    assert status is not None and (status.status, status.processingStage) == ("pronto", None)

    restarted = IndexPublisher(repository, storage, SPEC_DATA)
    restarted.refresh()
    loaded = restarted.snapshot()
    assert loaded is not None and loaded.generation == original.generation
    path = storage.indexPath(original.generation.generationId)
    if damage == "ausente":
        path.unlink()
    else:
        path.write_bytes(b"corrompido")

    recovery = IndexPublisher(repository, storage, SPEC_DATA)
    recovery.refresh()
    rebuilt = recovery.snapshot()
    assert rebuilt is not None and rebuilt.generation.generationId != original.generation.generationId
    assert rebuilt.search(vector(), 3) == found
    assert repository.readCatalog().generation == rebuilt.generation


def testBuildsValidEmptyGeneration(postgresEngine: Engine, indexDirectory: Path) -> None:
    repository = PostgresSearchRepository(postgresEngine)
    storage = FaissIndexStorage(indexDirectory)
    publisher = IndexPublisher(repository, storage, SPEC_DATA)
    publisher.refresh()

    snapshot = publisher.snapshot()
    assert snapshot is not None and snapshot.search(vector(), 5) == []
    assert storage.load(snapshot.generation, []) is not None


def testRollsBackActivationWhenPromotionFails(postgresEngine: Engine, indexDirectory: Path) -> None:
    registration = prepareDocument(postgresEngine)
    with postgresEngine.begin() as connection:
        connection.execute(text(
            "ALTER TABLE ingestion_jobs ADD CONSTRAINT test_no_ready CHECK (status <> 'pronto')"
        ))
    repository = PostgresSearchRepository(postgresEngine)
    publisher = IndexPublisher(repository, FaissIndexStorage(indexDirectory), SPEC_DATA)

    with pytest.raises(DocumentPersistenceError):
        publisher.refresh()

    assert publisher.snapshot() is None
    catalog = repository.readCatalog()
    assert catalog.generation is None and catalog.activeVersions == []
    assert catalog.preparedVersions[0].versionId == registration.versionId
    assert len(list(indexDirectory.glob("index-*.faiss"))) == 1


def testLoadsPublishedGenerationAfterInterruptedSwap(
    postgresEngine: Engine, indexDirectory: Path, monkeypatch: pytest.MonkeyPatch,
) -> None:
    prepareDocument(postgresEngine)
    repository = PostgresSearchRepository(postgresEngine)
    storage = FaissIndexStorage(indexDirectory)
    interrupted = IndexPublisher(repository, storage, SPEC_DATA)
    activate = repository.activate

    def activateThenInterrupt(generation, versions, expectedGenerationId):
        assert activate(generation, versions, expectedGenerationId)
        raise DocumentPersistenceError("Interrupção de teste.")

    monkeypatch.setattr(repository, "activate", activateThenInterrupt)
    with pytest.raises(DocumentPersistenceError):
        interrupted.refresh()
    assert interrupted.snapshot() is None

    generation = repository.readCatalog().generation
    assert generation is not None
    restarted = IndexPublisher(repository, storage, SPEC_DATA)
    restarted.refresh()
    snapshot = restarted.snapshot()
    assert snapshot is not None and snapshot.generation == generation
    assert len(snapshot.search(vector(), 5)) == 1


def testPreservesCompatibleGenerationWhenNewDocumentHasDifferentSpec(
    postgresEngine: Engine, indexDirectory: Path,
) -> None:
    prepareDocument(postgresEngine)
    repository = PostgresSearchRepository(postgresEngine)
    publisher = IndexPublisher(repository, FaissIndexStorage(indexDirectory), SPEC_DATA)
    publisher.refresh()
    valid = publisher.snapshot()
    assert valid is not None
    incompatible = prepareDocument(postgresEngine, "Outro", replace(SPEC, modelRevision="outra"))

    publisher.refresh()
    publisher.refresh()

    assert publisher.snapshot() is valid
    assert repository.readCatalog().generation == valid.generation
    status = PostgresDocumentRepository(postgresEngine).findDocumentStatus(incompatible.documentId)
    assert status is not None and status.processingStage == "aguardando_indexacao"


def testRejectsActivationFromStaleGeneration(postgresEngine: Engine, indexDirectory: Path) -> None:
    registration = prepareDocument(postgresEngine)
    repository = PostgresSearchRepository(postgresEngine)
    versions = [SearchVersion(registration.documentId, registration.versionId, SPEC_DATA)]
    generation = FaissIndexStorage(indexDirectory).build(
        repository.readVectors([registration.versionId]), SPEC_DATA,
    ).generation
    assert repository.activate(generation, versions, None)

    stale = IndexGeneration(uuid4(), "a" * 64, 0, SPEC_DATA)
    assert repository.activate(stale, [], None) is False
    assert repository.readCatalog().activeVersions == versions
    assert repository.readCatalog().generation == generation


def testReadsExcerptsOnlyFromActiveReadyVersions(postgresEngine: Engine, indexDirectory: Path) -> None:
    active = prepareDocument(postgresEngine)
    repository = PostgresSearchRepository(postgresEngine)
    IndexPublisher(repository, FaissIndexStorage(indexDirectory), SPEC_DATA).refresh()
    pending = prepareDocument(postgresEngine, "Guia em preparação")
    activeId = repository.readChunkIds([active.versionId])[0]
    pendingId = repository.readChunkIds([pending.versionId])[0]
    generation = repository.readCatalog().generation
    assert generation is not None

    generationId = generation.generationId
    assert repository.findExcerpts(generationId, [pendingId, activeId, 999]) == {
        activeId: SearchExcerpt("texto", SearchSource(active.documentId, active.versionId, "Guia", None, 0)),
    }
    assert repository.findExcerpts(generationId, []) == {}
    assert repository.findExcerpts(uuid4(), [activeId]) is None

    with postgresEngine.begin() as connection:
        connection.execute(text("UPDATE documents SET active_version_id = NULL"))
    assert repository.findExcerpts(generationId, [activeId]) == {}


class CatalogRepository:
    def __init__(self, versions: list[SearchVersion]) -> None:
        self.catalog = SearchCatalog(None, [], versions)
        self.activations: list[list[SearchVersion]] = []

    def readCatalog(self) -> SearchCatalog:
        return self.catalog

    def readVectors(self, versionIds: list[int]) -> list[IndexedVector]:
        return [IndexedVector(versionId * 10, versionId, vector().astype("<f4").tobytes()) for versionId in versionIds]

    def activate(self, generation: IndexGeneration, versions: list[SearchVersion], expectedGenerationId) -> bool:
        self.activations.append(versions)
        self.catalog = SearchCatalog(generation, versions, self.catalog.preparedVersions)
        return True


def testPublishesOnlyCompatibleVersionsAndIgnoresTheOthersAfterwards(indexDirectory: Path) -> None:
    compatible = SearchVersion(2, 2, SPEC_DATA)
    repository = CatalogRepository([SearchVersion(1, 1, asdict(replace(SPEC, chunkMaxTokens=250))), compatible])
    publisher = IndexPublisher(repository, FaissIndexStorage(indexDirectory), SPEC_DATA)

    publisher.refresh()
    publisher.refresh()

    assert repository.activations == [[compatible]]
    snapshot = publisher.snapshot()
    assert snapshot is not None and snapshot.search(vector(), 5) == [ScoredChunk(20, 1.0)]


def testReindexesDocumentAfterRestartWithNewSpecification(postgresEngine: Engine, indexDirectory: Path) -> None:
    registration = prepareDocument(postgresEngine)
    repository = PostgresSearchRepository(postgresEngine)
    storage = FaissIndexStorage(indexDirectory)
    IndexPublisher(repository, storage, SPEC_DATA).refresh()

    newSpec = replace(SPEC, chunkMaxTokens=250)
    restarted = IndexPublisher(repository, storage, asdict(newSpec))
    restarted.refresh()
    empty = restarted.snapshot()
    assert empty is not None and empty.search(vector(), 5) == []
    assert repository.readCatalog().activeVersions == []

    ingestion = PostgresIngestionRepository(postgresEngine)
    assert ingestion.requeueOutdated(newSpec) == 1
    documents = PostgresDocumentRepository(postgresEngine)
    status = documents.findDocumentStatus(registration.documentId)
    assert status is not None and status.status == "pendente"
    job = ingestion.claimJob()
    assert job is not None and ingestion.completePreparation(job, PreparedDocument(
        [DocumentChunk("texto", 0, None, 0, 5, 1)], vector().reshape(1, -1), newSpec,
    ))

    restarted.refresh()
    snapshot = restarted.snapshot()
    assert snapshot is not None and len(snapshot.search(vector(), 5)) == 1
    assert repository.readCatalog().activeVersions == [
        SearchVersion(registration.documentId, registration.versionId, asdict(newSpec)),
    ]
    status = documents.findDocumentStatus(registration.documentId)
    assert status is not None and status.status == "pronto"


def addVersion(engine: Engine, documentId: int, versionNumber: int) -> int:
    with engine.begin() as connection:
        versionId = connection.execute(text(
            "INSERT INTO document_versions (document_id, version_number, file_name, content) "
            "VALUES (:documentId, :versionNumber, 'guia.txt', 'revisado') RETURNING id"
        ), {"documentId": documentId, "versionNumber": versionNumber}).scalar_one()
        connection.execute(text("INSERT INTO ingestion_jobs (version_id) VALUES (:versionId)"), {"versionId": versionId})
    return versionId


def countVersionRows(engine: Engine, versionId: int) -> tuple[int, int, int]:
    with engine.connect() as connection:
        return tuple(connection.execute(text(
            "SELECT (SELECT count(*) FROM document_versions WHERE id = :versionId), "
            "(SELECT count(*) FROM ingestion_jobs WHERE version_id = :versionId), "
            "(SELECT count(*) FROM document_chunks WHERE version_id = :versionId)"
        ), {"versionId": versionId}).one())


def testReplacesActiveVersionAndPurgesThePreviousOne(postgresEngine: Engine, indexDirectory: Path) -> None:
    first = prepareDocument(postgresEngine)
    repository = PostgresSearchRepository(postgresEngine)
    publisher = IndexPublisher(repository, FaissIndexStorage(indexDirectory), SPEC_DATA)
    publisher.refresh()
    firstChunk = repository.readChunkIds([first.versionId])[0]

    secondVersion = addVersion(postgresEngine, first.documentId, 2)
    ingestion = PostgresIngestionRepository(postgresEngine)
    job = ingestion.claimJob()
    assert job is not None and job.versionId == secondVersion
    assert ingestion.completePreparation(job, PreparedDocument(
        [DocumentChunk("revisado", 0, None, 0, 8, 1)], vector(1).reshape(1, -1), SPEC,
    ))
    generation = repository.readCatalog().generation
    assert generation is not None and firstChunk in repository.findExcerpts(generation.generationId, [firstChunk])

    publisher.refresh()

    assert repository.readCatalog().activeVersions == [SearchVersion(first.documentId, secondVersion, SPEC_DATA)]
    assert countVersionRows(postgresEngine, first.versionId) == (0, 0, 0)
    secondChunk = repository.readChunkIds([secondVersion])[0]
    snapshot = publisher.snapshot()
    assert snapshot is not None and snapshot.search(vector(1), 5) == [ScoredChunk(secondChunk, 1.0)]
    status = PostgresDocumentRepository(postgresEngine).findDocumentStatus(first.documentId)
    assert status is not None and (status.versionId, status.status) == (secondVersion, "pronto")


def testKeepsActiveVersionWhenReplacementFails(postgresEngine: Engine, indexDirectory: Path) -> None:
    first = prepareDocument(postgresEngine)
    repository = PostgresSearchRepository(postgresEngine)
    publisher = IndexPublisher(repository, FaissIndexStorage(indexDirectory), SPEC_DATA)
    publisher.refresh()
    secondVersion = addVersion(postgresEngine, first.documentId, 2)
    ingestion = PostgresIngestionRepository(postgresEngine)
    job = ingestion.claimJob()
    assert job is not None and ingestion.recordFailure(job, "documento_invalido", retryable=False)

    publisher.refresh()

    assert repository.readCatalog().activeVersions == [SearchVersion(first.documentId, first.versionId, SPEC_DATA)]
    assert countVersionRows(postgresEngine, first.versionId) == (1, 1, 1)
    assert countVersionRows(postgresEngine, secondVersion) == (1, 1, 0)


def testRevokesDeletedDocumentImmediatelyAndPurgesItAfterPublication(
    postgresEngine: Engine, indexDirectory: Path,
) -> None:
    registration = prepareDocument(postgresEngine)
    repository = PostgresSearchRepository(postgresEngine)
    publisher = IndexPublisher(repository, FaissIndexStorage(indexDirectory), SPEC_DATA)
    publisher.refresh()
    chunkId = repository.readChunkIds([registration.versionId])[0]
    generation = repository.readCatalog().generation
    assert generation is not None

    with postgresEngine.begin() as connection:
        connection.execute(text("UPDATE documents SET deleted_at = now()"))
    assert repository.findExcerpts(generation.generationId, [chunkId]) == {}

    publisher.refresh()

    snapshot = publisher.snapshot()
    assert snapshot is not None and snapshot.search(vector(), 5) == []
    assert countVersionRows(postgresEngine, registration.versionId) == (0, 0, 0)
    with postgresEngine.connect() as connection:
        document = connection.execute(text("SELECT title, active_version_id, deleted_at IS NOT NULL FROM documents")).one()
    assert tuple(document) == ("Guia", None, True)


def testServesActiveVersionUntilNewVersionIsPublished(postgresEngine: Engine, indexDirectory: Path) -> None:
    first = prepareDocument(postgresEngine)
    repository = PostgresSearchRepository(postgresEngine)
    publisher = IndexPublisher(repository, FaissIndexStorage(indexDirectory), SPEC_DATA)
    publisher.refresh()
    documents = PostgresDocumentRepository(postgresEngine)

    second = documents.registerVersion(first.documentId, None, "revisado.txt", b"revisado")
    assert second is not None
    status = documents.findDocumentStatus(first.documentId)
    assert status is not None
    assert (status.versionNumber, status.status, status.activeVersionNumber) == (2, "pendente", 1)
    assert countVersionRows(postgresEngine, first.versionId) == (1, 1, 1)
    publisher.refresh()
    assert repository.readCatalog().activeVersions == [SearchVersion(first.documentId, first.versionId, SPEC_DATA)]

    ingestion = PostgresIngestionRepository(postgresEngine)
    job = ingestion.claimJob()
    assert job is not None and ingestion.completePreparation(job, PreparedDocument(
        [DocumentChunk("revisado", 0, None, 0, 8, 1)], vector(1).reshape(1, -1), SPEC,
    ))
    publisher.refresh()

    status = documents.findDocumentStatus(first.documentId)
    assert status is not None
    assert (status.versionNumber, status.status, status.activeVersionNumber) == (2, "pronto", 2)
    assert countVersionRows(postgresEngine, first.versionId) == (0, 0, 0)


def testDeletesPublishedDocumentThroughRepository(postgresEngine: Engine, indexDirectory: Path) -> None:
    first = prepareDocument(postgresEngine)
    repository = PostgresSearchRepository(postgresEngine)
    publisher = IndexPublisher(repository, FaissIndexStorage(indexDirectory), SPEC_DATA)
    publisher.refresh()
    documents = PostgresDocumentRepository(postgresEngine)
    pending = documents.registerVersion(first.documentId, None, "revisado.txt", b"revisado")
    chunkId = repository.readChunkIds([first.versionId])[0]
    generation = repository.readCatalog().generation
    assert pending is not None and generation is not None

    assert documents.deleteDocument(first.documentId) is True

    assert repository.findExcerpts(generation.generationId, [chunkId]) == {}
    assert countVersionRows(postgresEngine, pending.versionId) == (0, 0, 0)
    assert countVersionRows(postgresEngine, first.versionId) == (1, 1, 1)
    publisher.refresh()
    assert countVersionRows(postgresEngine, first.versionId) == (0, 0, 0)
    assert documents.findDocumentStatus(first.documentId) is None
