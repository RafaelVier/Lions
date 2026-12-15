import asyncio
from time import monotonic, sleep
from types import SimpleNamespace

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.engine import Engine

from ragservice.application.service import ingestionWorker
from ragservice.application.service.ingestionWorker import IngestionWorker
from ragservice.domain.entity.ingestion import PreparationSpec
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.domain.port.ingestionRepositoryPort import IngestionRepositoryPort
from ragservice.infrastructure.persistence.postgresIngestionRepository import PostgresIngestionRepository
from ragservice.main import app


ADMIN_HEADERS = {"Authorization": "Bearer admin-test"}
DOCUMENTS_URL = "/api/v1/admin/documentos"


def upload(client: TestClient, fileName: str, content: bytes) -> dict:
    response = client.post(
        DOCUMENTS_URL, headers=ADMIN_HEADERS, data={"title": "Orientações"}, files={"file": (fileName, content)},
    )
    assert response.status_code == 202
    assert response.json()["status"] == "pendente"
    return response.json()


class RecordingRepository(IngestionRepositoryPort):
    def __init__(self, failures: int) -> None:
        self.failures = failures
        self.calls: list[object] = []

    def requeueOutdated(self, specification: PreparationSpec) -> int:
        self.calls.append(specification)
        if self.failures:
            self.failures -= 1
            raise DocumentPersistenceError("Banco indisponível.")
        return 2

    def claimJob(self) -> None:
        self.calls.append("claim")

    def renewLease(self, job) -> bool:
        raise AssertionError

    def completePreparation(self, job, prepared) -> bool:
        raise AssertionError

    def recordFailure(self, job, failureCode: str, retryable: bool) -> bool:
        raise AssertionError


@pytest.mark.parametrize("failures", [0, 1])
def testRequeuesOutdatedJobsOnceBeforeClaiming(monkeypatch: pytest.MonkeyPatch, failures: int) -> None:
    monkeypatch.setattr(ingestionWorker, "IDLE_SECONDS", 0)
    specification = PreparationSpec("e5", "revisao-teste", 250, 60)
    repository = RecordingRepository(failures)
    worker = IngestionWorker(repository, SimpleNamespace(specification=specification))

    async def runUntilTwoClaims() -> None:
        task = asyncio.create_task(worker.run())
        while repository.calls.count("claim") < 2:
            await asyncio.sleep(0.01)
        worker.stop()
        await task

    asyncio.run(runUntilTwoClaims())
    assert repository.calls[:failures + 2] == [specification] * (failures + 1) + ["claim"]
    assert repository.calls.count(specification) == failures + 1


def testEnabledIngestionRequiresDatabase(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RAG_INGESTION_ENABLED", "true")
    monkeypatch.delenv("RAG_DATABASE_URL", raising=False)

    with pytest.raises(RuntimeError, match="RAG_DATABASE_URL"):
        with TestClient(app):
            pass


@pytest.mark.model
def testResumesAfterRestartAndContinuesAfterInvalidDocument(
    postgresEngine: Engine, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("RAG_ADMIN_TOKEN", "admin-test")
    monkeypatch.delenv("RAG_QUERY_TOKEN", raising=False)
    monkeypatch.setenv("RAG_INGESTION_ENABLED", "false")

    with TestClient(app) as client:
        resumed = upload(client, "base.txt", "Orientações para devolução dos equipamentos.".encode())
        invalid = upload(client, "invalido.pdf", b"%PDF-1.7\ntruncado")
        following = upload(client, "regras.md", b"Confira o prazo de devolucao.")
        repository = PostgresIngestionRepository(postgresEngine)
        interrupted = repository.claimJob()
        assert interrupted is not None and interrupted.jobId == resumed["jobId"]
        before = client.get(f"{DOCUMENTS_URL}/{resumed['documentId']}", headers=ADMIN_HEADERS).json()
        assert before["status"] == "processando"
        assert "processingStage" not in before

    with postgresEngine.begin() as connection:
        connection.execute(text(
            "UPDATE ingestion_jobs SET lease_expires_at = now() - interval '1 second' WHERE id = :jobId"
        ), {"jobId": interrupted.jobId})

    monkeypatch.setenv("RAG_INGESTION_ENABLED", "true")
    with TestClient(app) as client:
        deadline = monotonic() + 45
        while monotonic() < deadline:
            result = client.get(f"{DOCUMENTS_URL}/{following['documentId']}", headers=ADMIN_HEADERS)
            assert result.status_code == 200
            if result.json().get("processingStage") == "aguardando_indexacao":
                break
            sleep(0.05)
        else:
            pytest.fail("O trabalhador não preparou o último documento.")

        response = client.get(f"{DOCUMENTS_URL}/{resumed['documentId']}", headers=ADMIN_HEADERS)
        assert response.json()["processingStage"] == "aguardando_indexacao"
        assert response.json()["status"] == "processando"
        response = client.get(f"{DOCUMENTS_URL}/{invalid['documentId']}", headers=ADMIN_HEADERS)
        assert response.json()["status"] == "falhou"
        assert "processingStage" not in response.json()
        assert client.get("/health/ready").status_code == 503

    with postgresEngine.connect() as connection:
        chunks = connection.execute(text(
            "SELECT version_id, chunk_index, embedding FROM document_chunks ORDER BY version_id, chunk_index"
        )).all()
        jobs = connection.execute(text(
            "SELECT id, status, attempt_count, last_error_code FROM ingestion_jobs ORDER BY id"
        )).all()
    assert [(chunk.version_id, chunk.chunk_index) for chunk in chunks] == [
        (resumed["versionId"], 0), (following["versionId"], 0),
    ]
    for chunk in chunks:
        vector = np.frombuffer(chunk.embedding, dtype="<f4")
        assert vector.shape == (384,) and np.isfinite(vector).all()
        assert np.linalg.norm(vector) == pytest.approx(1, abs=1e-5)
    assert jobs == [
        (resumed["jobId"], "processando", 2, None),
        (invalid["jobId"], "falhou", 1, "documento_invalido"),
        (following["jobId"], "processando", 1, None),
    ]
    assert PostgresIngestionRepository(postgresEngine).claimJob() is None
