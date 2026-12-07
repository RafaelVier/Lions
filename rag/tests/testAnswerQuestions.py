from collections.abc import Iterator
from pathlib import Path
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi.testclient import TestClient

from ragservice.application.service.answerService import AnswerService
from ragservice.application.service.searchService import InvalidSearchQuery
from ragservice.domain.entity.answer import Answer
from ragservice.domain.entity.search import SearchSource
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.domain.port.generationPort import GenerationError, GenerationRateLimitError, GenerationTimeoutError
from ragservice.domain.port.searchIndexPort import SearchIndexError
from ragservice.infrastructure.config import embeddingRuntime, searchRuntime
from ragservice.main import app


ANSWER_URL = "/api/v1/respostas"
ADMIN_HEADERS = {"Authorization": "Bearer admin-test"}
QUERY_HEADERS = {"Authorization": "Bearer query-test"}


@pytest.fixture
def answerClient(monkeypatch: pytest.MonkeyPatch) -> Iterator[tuple[TestClient, Mock]]:
    monkeypatch.setenv("RAG_ADMIN_TOKEN", "admin-test")
    monkeypatch.setenv("RAG_QUERY_TOKEN", "query-test")
    monkeypatch.setenv("RAG_SEARCH_ENABLED", "false")
    monkeypatch.setenv("RAG_GENERATION_ENABLED", "false")
    service = Mock()
    with TestClient(app) as client:
        monkeypatch.setattr(app.state, "answerService", service)
        yield client, service


@pytest.mark.parametrize("headers, expected", [({}, 401), ({"Authorization": "Bearer incorreto"}, 401), (ADMIN_HEADERS, 403)])
def testRequiresQueryBearer(answerClient, headers, expected: int) -> None:
    client, service = answerClient
    response = client.post(ANSWER_URL, json={"question": "Prazo?"}, headers=headers)
    assert response.status_code == expected
    service.answer.assert_not_called()


def testReturnsGroundedAnswerWithSources(answerClient) -> None:
    client, service = answerClient
    service.answer.return_value = Answer("fundamentada", "Até 17 dias.", [SearchSource(1, 2, "Guia", 3, 0)])
    response = client.post(ANSWER_URL, json={"question": "Prazo?"}, headers=QUERY_HEADERS)

    assert response.status_code == 200
    assert response.json() == {
        "status": "fundamentada", "answer": "Até 17 dias.",
        "sources": [{"documentId": 1, "versionId": 2, "title": "Guia", "pageNumber": 3, "chunkIndex": 0}],
    }
    service.answer.assert_called_once_with("Prazo?")
    schema = client.get("/openapi.json").json()
    assert schema["paths"][ANSWER_URL]["post"]["security"] == [{"QueryBearer": []}]


@pytest.mark.parametrize("body", [{}, {"question": ""}, {"question": "x" * 4097}])
def testRejectsInvalidRequest(answerClient, body: dict) -> None:
    client, service = answerClient
    assert client.post(ANSWER_URL, json=body, headers=QUERY_HEADERS).status_code == 422
    service.answer.assert_not_called()


@pytest.mark.parametrize("error, expected, code", [
    (InvalidSearchQuery("A pergunta excede o limite de 512 tokens do E5."), 422, "invalid_question"),
    (SearchIndexError("diagnóstico interno"), 503, "answer_unavailable"),
    (DocumentPersistenceError("diagnóstico interno"), 503, "answer_unavailable"),
    (GenerationRateLimitError("diagnóstico interno"), 429, "generation_rate_limited"),
    (GenerationTimeoutError("diagnóstico interno"), 504, "generation_timeout"),
    (GenerationError("diagnóstico interno"), 503, "generation_unavailable"),
])
def testTranslatesAnswerErrors(answerClient, error, expected: int, code: str) -> None:
    client, service = answerClient
    service.answer.side_effect = error
    response = client.post(ANSWER_URL, json={"question": "Prazo?"}, headers=QUERY_HEADERS)
    assert response.status_code == expected
    assert response.json()["detail"]["code"] == code
    assert "diagnóstico interno" not in response.text


@pytest.mark.parametrize("ready, expected", [(True, 200), (False, 503)])
def testReadyFollowsAnswerService(answerClient, ready: bool, expected: int) -> None:
    client, service = answerClient
    service.isReady.return_value = ready
    response = client.get("/health/ready")
    assert response.status_code == expected
    assert response.json() == {"status": "ready" if ready else "not_ready"}


def testReportsUnavailableWhenGenerationIsDisabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RAG_GENERATION_ENABLED", "false")
    monkeypatch.setenv("RAG_ADMIN_TOKEN", "admin-test")
    monkeypatch.setenv("RAG_QUERY_TOKEN", "query-test")
    with TestClient(app) as client:
        response = client.post(ANSWER_URL, json={"question": "Prazo?"}, headers=QUERY_HEADERS)
        assert response.status_code == 503
        assert client.get("/health/ready").status_code == 503


@pytest.mark.parametrize("search, apiKey, model, variable", [
    ("false", "chave", "vendor/modelo", "RAG_SEARCH_ENABLED"),
    ("true", " ", "vendor/modelo", "RAG_OPENROUTER_API_KEY"),
    ("true", "chave", " ", "RAG_GENERATION_MODEL"),
])
def testChecksGenerationConfigurationBeforeLoadingModel(
    monkeypatch: pytest.MonkeyPatch, search: str, apiKey: str, model: str, variable: str,
) -> None:
    monkeypatch.setenv("RAG_DATABASE_URL", "postgresql://localhost/rag")
    monkeypatch.setenv("RAG_ADMIN_TOKEN", "admin-test")
    monkeypatch.setenv("RAG_QUERY_TOKEN", "query-test")
    monkeypatch.setenv("RAG_SEARCH_ENABLED", search)
    monkeypatch.setenv("RAG_FAISS_INDEX_DIR", "indice")
    monkeypatch.setenv("RAG_GENERATION_ENABLED", "true")
    monkeypatch.setenv("RAG_OPENROUTER_API_KEY", apiKey)
    monkeypatch.setenv("RAG_GENERATION_MODEL", model)

    with pytest.raises(RuntimeError, match=variable):
        with TestClient(app):
            pass


def testComposesAnswerServiceWhenGenerationIsEnabled(monkeypatch: pytest.MonkeyPatch, indexDirectory: Path) -> None:
    monkeypatch.setenv("RAG_DATABASE_URL", "postgresql://localhost/rag")
    monkeypatch.setenv("RAG_ADMIN_TOKEN", "admin-test")
    monkeypatch.setenv("RAG_QUERY_TOKEN", "query-test")
    monkeypatch.setenv("RAG_INGESTION_ENABLED", "false")
    monkeypatch.setenv("RAG_SEARCH_ENABLED", "true")
    monkeypatch.setenv("RAG_FAISS_INDEX_DIR", str(indexDirectory))
    monkeypatch.setenv("RAG_GENERATION_ENABLED", "true")
    monkeypatch.setenv("RAG_OPENROUTER_API_KEY", "chave-teste")
    monkeypatch.setenv("RAG_GENERATION_MODEL", "vendor/modelo:free")
    monkeypatch.setenv("RAG_ANSWER_CONTEXT_CHUNKS", "3")
    publisher = Mock(run=AsyncMock())
    search = Mock()
    search.snapshot.return_value = object()
    monkeypatch.setattr(embeddingRuntime, "createEmbeddingRuntime", Mock())
    monkeypatch.setattr(searchRuntime, "createSearchRuntime", Mock(return_value=(publisher, search)))

    with TestClient(app) as client:
        service = app.state.answerService
        assert isinstance(service, AnswerService)
        assert service.searchService is search and service.contextSize == 3
        assert service.generation.model == "vendor/modelo:free"
        assert client.get("/health/ready").status_code == 200
    assert service.generation.client.is_closed
    publisher.stop.assert_called_once()
