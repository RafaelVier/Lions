import numpy as np
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.engine import Engine

from ragservice.application.service.documentRegistrationService import DocumentRegistrationService
from ragservice.domain.entity.documentChunk import DocumentChunk
from ragservice.domain.entity.documentStatus import DocumentStatus
from ragservice.domain.entity.ingestion import PreparationSpec, PreparedDocument
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.infrastructure.persistence.postgresDocumentRepository import PostgresDocumentRepository
from ragservice.infrastructure.persistence.postgresIngestionRepository import PostgresIngestionRepository
from ragservice.main import app


def testPersistsOriginalAndPendingJobAfterReconnecting(postgresEngine: Engine) -> None:
    service = DocumentRegistrationService(PostgresDocumentRepository(postgresEngine))
    content = b"Orientacoes\x00para emprestimo"
    registration = service.registerDocument("Orientações", "orientacoes.txt", content)

    postgresEngine.dispose()
    with postgresEngine.connect() as connection:
        row = connection.execute(
            text(
                "SELECT d.title, v.version_number, v.file_name, v.content, j.status "
                "FROM documents AS d "
                "JOIN document_versions AS v ON v.document_id = d.id "
                "JOIN ingestion_jobs AS j ON j.version_id = v.id "
                "WHERE d.id = :documentId AND v.id = :versionId AND j.id = :jobId"
            ),
            {
                "documentId": registration.documentId,
                "versionId": registration.versionId,
                "jobId": registration.jobId,
            },
        ).one()

    assert registration.status == "pendente"
    assert row == ("Orientações", 1, "orientacoes.txt", content, "pendente")


def testRollsBackDocumentAndVersionWhenJobInsertFails(postgresEngine: Engine) -> None:
    with postgresEngine.begin() as connection:
        connection.execute(
            text("ALTER TABLE ingestion_jobs ADD CONSTRAINT test_reject_pending CHECK (status <> 'pendente')")
        )

    service = DocumentRegistrationService(PostgresDocumentRepository(postgresEngine))
    with pytest.raises(DocumentPersistenceError):
        service.registerDocument("Orientações", "orientacoes.txt", b"texto")

    with postgresEngine.connect() as connection:
        counts = connection.execute(
            text(
                "SELECT (SELECT count(*) FROM documents), "
                "(SELECT count(*) FROM document_versions), (SELECT count(*) FROM ingestion_jobs)"
            ),
        ).one()

    assert counts == (0, 0, 0)


def testFindsLatestDocumentVersionAndJob(postgresEngine: Engine) -> None:
    repository = PostgresDocumentRepository(postgresEngine)
    registration = repository.registerDocument("Orientações", "original.txt", b"original")

    with postgresEngine.begin() as connection:
        versionId = connection.execute(
            text(
                "INSERT INTO document_versions (document_id, version_number, file_name, content) "
                "VALUES (:documentId, 2, 'revisado.txt', :content) RETURNING id"
            ),
            {"documentId": registration.documentId, "content": b"revisado"},
        ).scalar_one()
        jobId = connection.execute(
            text("INSERT INTO ingestion_jobs (version_id, status) VALUES (:versionId, 'pronto') RETURNING id"),
            {"versionId": versionId},
        ).scalar_one()

    assert repository.findDocumentStatus(registration.documentId) == DocumentStatus(
        documentId=registration.documentId,
        title="Orientações",
        versionId=versionId,
        versionNumber=2,
        fileName="revisado.txt",
        jobId=jobId,
        status="pronto",
    )
    assert repository.findDocumentStatus(registration.documentId + 1) is None


def testUploadsAndGetsDocumentAfterApplicationRestart(
    postgresEngine: Engine, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("RAG_ADMIN_TOKEN", "admin-test")
    monkeypatch.delenv("RAG_QUERY_TOKEN", raising=False)
    headers = {"Authorization": "Bearer admin-test"}
    content = "Informações sobre empréstimos".encode()
    with TestClient(app) as client:
        uploaded = client.post(
            "/api/v1/admin/documentos", headers=headers, data={"title": "Orientações"},
            files={"file": ("base.txt", content)},
        )
    assert uploaded.status_code == 202
    registration = uploaded.json()

    with TestClient(app) as client:
        response = client.get(uploaded.headers["location"], headers=headers)
    assert response.status_code == 200
    assert response.json() == {
        **registration, "title": "Orientações", "versionNumber": 1, "fileName": "base.txt",
    }

    with postgresEngine.connect() as connection:
        original = connection.execute(
            text("SELECT content FROM document_versions WHERE id = :versionId"),
            {"versionId": registration["versionId"]},
        ).scalar_one()
    assert original == content


@pytest.mark.parametrize("postgresEngine", ["0001"], indirect=True)
def testUpgradesPendingDocumentsFromInitialSchema(postgresEngine: Engine, alembicConfig: Config) -> None:
    repository = PostgresDocumentRepository(postgresEngine)
    existing = repository.registerDocument("Orientações", "base.txt", b"original")

    command.upgrade(alembicConfig, "head")
    new = repository.registerDocument("Regras", "regras.txt", b"novo")

    with postgresEngine.connect() as connection:
        jobs = connection.execute(text(
            "SELECT id, status, attempt_count, next_attempt_at IS NOT NULL, prepared_at, preparation_spec "
            "FROM ingestion_jobs ORDER BY id"
        )).all()
        stored = connection.execute(text(
            "SELECT content FROM document_versions WHERE id = :versionId"
        ), {"versionId": existing.versionId}).scalar_one()

    assert jobs == [
        (existing.jobId, "pendente", 0, True, None, None),
        (new.jobId, "pendente", 0, True, None, None),
    ]
    assert stored == b"original"


def testRegistersVersionsAndPurgesUnpublishedIntermediateOnes(postgresEngine: Engine) -> None:
    repository = PostgresDocumentRepository(postgresEngine)
    first = repository.registerDocument("Orientações", "base.txt", b"original")

    second = repository.registerVersion(first.documentId, None, "revisado.txt", b"revisado")
    third = repository.registerVersion(first.documentId, "Orientações revisadas", "final.txt", b"final")

    assert second is not None and third is not None and third.status == "pendente"
    assert repository.findDocumentStatus(first.documentId) == DocumentStatus(
        first.documentId, "Orientações revisadas", third.versionId, 3, "final.txt", third.jobId, "pendente",
    )
    with postgresEngine.connect() as connection:
        versions = connection.execute(text("SELECT id FROM document_versions")).scalars().all()
        jobs = connection.execute(text("SELECT id FROM ingestion_jobs")).scalars().all()
    assert versions == [third.versionId] and jobs == [third.jobId]


def testRejectsVersionOfMissingOrDeletedDocument(postgresEngine: Engine) -> None:
    repository = PostgresDocumentRepository(postgresEngine)
    registration = repository.registerDocument("Orientações", "base.txt", b"original")
    assert repository.registerVersion(registration.documentId + 1, None, "revisado.txt", b"revisado") is None

    with postgresEngine.begin() as connection:
        connection.execute(text("UPDATE documents SET deleted_at = now()"))

    assert repository.registerVersion(registration.documentId, None, "revisado.txt", b"revisado") is None
    assert repository.findDocumentStatus(registration.documentId) is None


def testDiscardsPreparationOfVersionReplacedWhileProcessing(postgresEngine: Engine) -> None:
    repository = PostgresDocumentRepository(postgresEngine)
    first = repository.registerDocument("Orientações", "base.txt", b"original")
    ingestion = PostgresIngestionRepository(postgresEngine)
    job = ingestion.claimJob()
    assert job is not None and job.versionId == first.versionId

    replacement = repository.registerVersion(first.documentId, None, "revisado.txt", b"revisado")

    vector = np.eye(1, 384, dtype=np.float32)
    prepared = PreparedDocument([DocumentChunk("texto", 0, None, 0, 5, 1)], vector, PreparationSpec("e5", "r", 350, 60))
    assert ingestion.completePreparation(job, prepared) is False
    assert ingestion.renewLease(job) is False
    with postgresEngine.connect() as connection:
        assert connection.execute(text("SELECT count(*) FROM document_chunks")).scalar_one() == 0
    claimed = ingestion.claimJob()
    assert replacement is not None and claimed is not None and claimed.versionId == replacement.versionId


def testDeletesUnpublishedDocumentKeepingOnlyTheRecord(postgresEngine: Engine) -> None:
    repository = PostgresDocumentRepository(postgresEngine)
    registration = repository.registerDocument("Orientações", "base.txt", b"original")

    assert repository.deleteDocument(registration.documentId) is True
    assert repository.deleteDocument(registration.documentId) is True
    assert repository.deleteDocument(registration.documentId + 1) is False

    assert repository.findDocumentStatus(registration.documentId) is None
    assert PostgresIngestionRepository(postgresEngine).claimJob() is None
    with postgresEngine.connect() as connection:
        counts = connection.execute(text(
            "SELECT (SELECT count(*) FROM documents WHERE deleted_at IS NOT NULL), "
            "(SELECT count(*) FROM document_versions), (SELECT count(*) FROM ingestion_jobs)"
        )).one()
    assert tuple(counts) == (1, 0, 0)


def testListsDocumentsByIdWithoutDeletedOnes(postgresEngine: Engine) -> None:
    repository = PostgresDocumentRepository(postgresEngine)
    first, deleted, last = (
        repository.registerDocument(title, "base.txt", b"texto") for title in ("Primeiro", "Excluído", "Último")
    )
    revised = repository.registerVersion(last.documentId, None, "revisado.txt", b"revisado")
    assert repository.deleteDocument(deleted.documentId)

    page = repository.listDocuments(1, 0)
    assert [status.documentId for status in page] == [first.documentId]
    rest = repository.listDocuments(5, first.documentId)
    assert revised is not None and rest == [DocumentStatus(
        last.documentId, "Último", revised.versionId, 2, "revisado.txt", revised.jobId, "pendente",
    )]
