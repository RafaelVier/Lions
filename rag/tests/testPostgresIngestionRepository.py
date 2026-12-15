from dataclasses import replace

import numpy as np
import pytest
from sqlalchemy import text
from sqlalchemy.engine import Engine

from ragservice.domain.entity.documentChunk import DocumentChunk
from ragservice.domain.entity.ingestion import PreparedDocument, PreparationSpec
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.infrastructure.persistence.postgresDocumentRepository import PostgresDocumentRepository
from ragservice.infrastructure.persistence.postgresIngestionRepository import PostgresIngestionRepository


def newDocument(engine: Engine):
    return PostgresDocumentRepository(engine).registerDocument("Orientações", "base.txt", b"texto")


def updateJobTimes(engine: Engine, jobId: int) -> None:
    with engine.begin() as connection:
        connection.execute(text(
            "UPDATE ingestion_jobs SET lease_expires_at = now() - interval '1 second', "
            "next_attempt_at = now() - interval '1 second' WHERE id = :jobId"
        ), {"jobId": jobId})


def preparedDocument() -> PreparedDocument:
    vector = np.zeros((1, 384), dtype=np.float32)
    vector[0, 1] = 1.0
    return PreparedDocument(
        [DocumentChunk("texto", 0, 1, 0, 5, 1)], vector,
        PreparationSpec("intfloat/multilingual-e5-small", "revisao-teste", 350, 60),
    )


def testSkipsLockedJobAndClaimsEachJobOnce(postgresEngine: Engine) -> None:
    first, second = newDocument(postgresEngine), newDocument(postgresEngine)
    repository = PostgresIngestionRepository(postgresEngine)
    with postgresEngine.begin() as connection:
        connection.execute(text(
            "SELECT id FROM ingestion_jobs WHERE id = :jobId FOR UPDATE"
        ), {"jobId": first.jobId})
        claimed = repository.claimJob()
        assert claimed is not None
        assert (claimed.jobId, claimed.attempt, claimed.content) == (second.jobId, 1, b"texto")
        assert repository.claimJob() is None

    claimed = repository.claimJob()
    assert claimed is not None
    assert (claimed.jobId, claimed.attempt) == (first.jobId, 1)
    assert repository.claimJob() is None


def testResumesExpiredLeaseAndPublishesExactlyOneResult(postgresEngine: Engine) -> None:
    registration = newDocument(postgresEngine)
    repository = PostgresIngestionRepository(postgresEngine)
    stale = repository.claimJob()
    assert stale is not None
    assert repository.renewLease(stale) is True
    updateJobTimes(postgresEngine, registration.jobId)

    assert repository.renewLease(stale) is False
    assert repository.completePreparation(stale, preparedDocument()) is False
    current = repository.claimJob()
    assert current is not None
    assert (current.jobId, current.attempt) == (registration.jobId, 2)
    assert repository.recordFailure(stale, "documento_invalido", retryable=False) is False
    assert repository.completePreparation(stale, preparedDocument()) is False
    assert repository.completePreparation(current, preparedDocument()) is True
    assert repository.completePreparation(current, preparedDocument()) is False
    assert repository.claimJob() is None

    with postgresEngine.connect() as connection:
        job = connection.execute(text(
            "SELECT status, prepared_at, lease_expires_at, preparation_spec FROM ingestion_jobs"
        )).one()
        chunk = connection.execute(text(
            "SELECT id, version_id, chunk_index, text, page_number, start_offset, end_offset, token_count, embedding "
            "FROM document_chunks"
        )).one()
    assert job.status == "processando" and job.prepared_at is not None and job.lease_expires_at is None
    assert job.preparation_spec["modelRevision"] == "revisao-teste"
    assert job.preparation_spec["dimension"] == 384
    assert chunk.id > 0
    assert tuple(chunk[1:-1]) == (registration.versionId, 0, "texto", 1, 0, 5, 1)
    np.testing.assert_array_equal(np.frombuffer(chunk.embedding, dtype="<f4"), preparedDocument().embeddings[0])


def testRollsBackChunksAndCheckpointTogether(postgresEngine: Engine) -> None:
    newDocument(postgresEngine)
    repository = PostgresIngestionRepository(postgresEngine)
    job = repository.claimJob()
    assert job is not None
    valid = preparedDocument()
    duplicate = PreparedDocument(valid.chunks * 2, np.repeat(valid.embeddings, 2, axis=0), valid.specification)

    with pytest.raises(DocumentPersistenceError):
        repository.completePreparation(job, duplicate)

    with postgresEngine.connect() as connection:
        assert connection.execute(text("SELECT count(*) FROM document_chunks")).scalar_one() == 0
        checkpoint = connection.execute(text("SELECT prepared_at, preparation_spec FROM ingestion_jobs")).one()
    assert checkpoint == (None, None)
    assert repository.completePreparation(job, valid) is True


@pytest.mark.parametrize("lastAttemptExpires", [False, True])
def testBacksOffAndStopsAfterThreeAttempts(postgresEngine: Engine, lastAttemptExpires: bool) -> None:
    registration = newDocument(postgresEngine)
    repository = PostgresIngestionRepository(postgresEngine)

    for attempt, delay in [(1, 5), (2, 30)]:
        job = repository.claimJob()
        assert job is not None and job.attempt == attempt
        assert repository.recordFailure(job, "falha_processamento", retryable=True) is True
        assert repository.claimJob() is None
        with postgresEngine.connect() as connection:
            remaining = connection.execute(text(
                "SELECT extract(epoch FROM next_attempt_at - statement_timestamp()) FROM ingestion_jobs"
            )).scalar_one()
        assert 0 < remaining <= delay
        updateJobTimes(postgresEngine, registration.jobId)

    job = repository.claimJob()
    assert job is not None and job.attempt == 3
    if lastAttemptExpires:
        updateJobTimes(postgresEngine, registration.jobId)
    else:
        assert repository.recordFailure(job, "falha_processamento", retryable=True) is True

    assert repository.claimJob() is None
    with postgresEngine.connect() as connection:
        result = connection.execute(text(
            "SELECT status, lease_expires_at, last_error_code FROM ingestion_jobs"
        )).one()
    assert result == ("falhou", None, "tentativas_esgotadas" if lastAttemptExpires else "falha_processamento")


def testRequeuesOnlyJobsPreparedWithAnotherSpecification(postgresEngine: Engine) -> None:
    repository = PostgresIngestionRepository(postgresEngine)
    current = preparedDocument()
    outdated = PreparedDocument(current.chunks, current.embeddings, replace(current.specification, chunkMaxTokens=250))
    registrations = []
    for prepared in (outdated, current):
        registrations.append(newDocument(postgresEngine))
        job = repository.claimJob()
        assert job is not None and repository.completePreparation(job, prepared)

    assert repository.requeueOutdated(current.specification) == 1
    assert repository.requeueOutdated(current.specification) == 0

    with postgresEngine.connect() as connection:
        jobs = connection.execute(text(
            "SELECT id, status, attempt_count, prepared_at, preparation_spec, lease_expires_at, last_error_code "
            "FROM ingestion_jobs ORDER BY id"
        )).all()
        chunkVersions = connection.execute(text("SELECT version_id FROM document_chunks")).scalars().all()
    assert tuple(jobs[0]) == (registrations[0].jobId, "pendente", 0, None, None, None, None)
    assert jobs[1].status == "processando" and jobs[1].preparation_spec["chunkMaxTokens"] == 350
    assert chunkVersions == [registrations[1].versionId]

    requeued = repository.claimJob()
    assert requeued is not None and (requeued.jobId, requeued.attempt) == (registrations[0].jobId, 1)
    assert repository.completePreparation(requeued, current) is True


def testIgnoresJobsOfDeletedDocuments(postgresEngine: Engine) -> None:
    repository = PostgresIngestionRepository(postgresEngine)
    prepared = newDocument(postgresEngine)
    job = repository.claimJob()
    assert job is not None and repository.completePreparation(job, preparedDocument())
    newDocument(postgresEngine)
    with postgresEngine.begin() as connection:
        connection.execute(text("UPDATE documents SET deleted_at = now()"))

    assert repository.claimJob() is None
    otherSpecification = replace(preparedDocument().specification, chunkMaxTokens=250)
    assert repository.requeueOutdated(otherSpecification) == 0
    with postgresEngine.connect() as connection:
        status = connection.execute(text(
            "SELECT status FROM ingestion_jobs WHERE id = :jobId"
        ), {"jobId": prepared.jobId}).scalar_one()
    assert status == "processando"
