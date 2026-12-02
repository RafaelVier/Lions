from collections.abc import Iterator
from pathlib import Path
from time import monotonic, sleep
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.engine import Engine

from ragservice.application.service.searchService import InvalidSearchQuery
from ragservice.domain.entity.search import SearchMatch, SearchSource
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.main import app


SEARCH_URL = "/api/v1/busca"
DOCUMENTS_URL = "/api/v1/admin/documentos"
ADMIN_HEADERS = {"Authorization": "Bearer admin-test"}
QUERY_HEADERS = {"Authorization": "Bearer query-test"}


@pytest.fixture
def searchClient(monkeypatch: pytest.MonkeyPatch) -> Iterator[tuple[TestClient, Mock]]:
    monkeypatch.setenv("RAG_ADMIN_TOKEN", "admin-test")
    monkeypatch.setenv("RAG_QUERY_TOKEN", "query-test")
    monkeypatch.setenv("RAG_SEARCH_ENABLED", "false")
    service = Mock()
    with TestClient(app) as client:
        monkeypatch.setattr(app.state, "searchService", service)
        yield client, service


@pytest.mark.parametrize("headers, expected", [
    ({}, 401), ({"Authorization": "Bearer incorreto"}, 401), (ADMIN_HEADERS, 403),
    ([("Authorization", "Bearer query-test"), ("Authorization", "Bearer query-test")], 401),
])
def testRequiresQueryBearer(searchClient, headers, expected: int) -> None:
    client, service = searchClient
    response = client.post(SEARCH_URL, json={"question": "Prazo?"}, headers=headers)
    assert response.status_code == expected
    if expected == 401:
        assert response.headers["www-authenticate"] == "Bearer"
    service.search.assert_not_called()


def testReturnsTextAndSourceUsingDefaultLimit(searchClient) -> None:
    client, service = searchClient
    service.search.return_value = [SearchMatch("Até 17 dias.", 0.85, SearchSource(1, 2, "Guia", None, 0))]
    response = client.post(SEARCH_URL, json={"question": "Prazo?"}, headers=QUERY_HEADERS)

    assert response.status_code == 200
    assert response.json() == {"matches": [{
        "text": "Até 17 dias.", "score": 0.85,
        "source": {"documentId": 1, "versionId": 2, "title": "Guia", "pageNumber": None, "chunkIndex": 0},
    }]}
    service.search.assert_called_once_with("Prazo?", 5)
    schema = client.get("/openapi.json").json()
    assert schema["paths"][SEARCH_URL]["post"]["security"] == [{"QueryBearer": []}]


@pytest.mark.parametrize("body", [
    {}, {"question": ""}, {"question": "x" * 4097}, {"question": "Prazo?", "topK": 0},
    {"question": "Prazo?", "topK": 21}, {"question": "Prazo?", "topK": True},
])
def testRejectsInvalidRequest(searchClient, body: dict) -> None:
    client, service = searchClient
    response = client.post(SEARCH_URL, json=body, headers=QUERY_HEADERS)
    assert response.status_code == 422
    service.search.assert_not_called()


@pytest.mark.parametrize("error, expected, code", [
    (InvalidSearchQuery("A pergunta excede o limite de 512 tokens do E5."), 422, "invalid_search"),
    (DocumentPersistenceError("diagnóstico interno"), 503, "search_unavailable"),
])
def testTranslatesSearchErrors(searchClient, error, expected: int, code: str) -> None:
    client, service = searchClient
    service.search.side_effect = error
    response = client.post(SEARCH_URL, json={"question": "Prazo?"}, headers=QUERY_HEADERS)
    assert response.status_code == expected
    assert response.json()["detail"]["code"] == code
    assert "diagnóstico interno" not in response.text


def testReportsUnavailableWhenSearchIsDisabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RAG_SEARCH_ENABLED", "false")
    monkeypatch.setenv("RAG_QUERY_TOKEN", "query-test")
    with TestClient(app) as client:
        assert client.post(SEARCH_URL, json={"question": "Prazo?"}, headers=QUERY_HEADERS).status_code == 503


@pytest.mark.parametrize("token, directory, variable", [
    ("admin-test", "indice", "RAG_QUERY_TOKEN"), ("query-test", "indice", "RAG_FAISS_INDEX_DIR"),
])
def testChecksSearchConfigurationBeforeLoadingModel(
    monkeypatch: pytest.MonkeyPatch, token: str, directory: str, variable: str,
) -> None:
    monkeypatch.setenv("RAG_DATABASE_URL", "postgresql://localhost/rag")
    monkeypatch.setenv("RAG_ADMIN_TOKEN", "admin-test")
    monkeypatch.setenv("RAG_QUERY_TOKEN", token)
    monkeypatch.setenv("RAG_SEARCH_ENABLED", "true")
    monkeypatch.setenv("RAG_FAISS_INDEX_DIR", directory)

    with pytest.raises(RuntimeError, match=variable):
        with TestClient(app):
            pass


@pytest.mark.model
def testSearchesHorizonteGuideWithE5AndPostgres(
    postgresEngine: Engine, indexDirectory: Path, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("RAG_ADMIN_TOKEN", "admin-test")
    monkeypatch.setenv("RAG_QUERY_TOKEN", "query-test")
    monkeypatch.setenv("RAG_INGESTION_ENABLED", "true")
    monkeypatch.setenv("RAG_SEARCH_ENABLED", "true")
    monkeypatch.setenv("RAG_FAISS_INDEX_DIR", str(indexDirectory))

    guide = Path(__file__).parent / "fixtures" / "unidade-horizonte.txt"
    content = guide.read_text(encoding="utf-8")
    title = "Guia de teste — Unidade Horizonte"
    with TestClient(app) as client:
        deadline = monotonic() + 30
        while monotonic() < deadline:
            empty = client.post(SEARCH_URL, json={"question": "Qual é o prazo?"}, headers=QUERY_HEADERS)
            if empty.status_code == 200:
                break
            assert empty.status_code == 503
            sleep(0.1)
        assert empty.status_code == 200 and empty.json() == {"matches": []}

        upload = client.post(
            DOCUMENTS_URL, headers=ADMIN_HEADERS, data={"title": title},
            files={"file": (guide.name, content.encode())},
        )
        assert upload.status_code == 202
        document = upload.json()
        deadline = monotonic() + 45
        while monotonic() < deadline:
            response = client.get(upload.headers["Location"], headers=ADMIN_HEADERS)
            assert response.status_code == 200
            status = response.json()["status"]
            assert status != "falhou"
            if status == "pronto":
                break
            sleep(0.1)
        assert status == "pronto"

        cases = [
            ("Onde e quando posso retirar o equipamento?", 0,
             ("Balcão Jacarandá", "terças e quintas-feiras", "das 9h às 11h")),
            ("Qual é o prazo inicial e quando começa a contagem?", 0, ("17 dias corridos", "dia seguinte à retirada")),
            ("Quantas renovações posso pedir, de quanto tempo e com que antecedência?",
             0, ("uma única renovação", "8 dias corridos", "2 dias úteis")),
            ("Onde devolvo o equipamento e qual é o código?", 1, ("Balcão Ipê Azul", "pela entrada lateral", "DEV-L3")),
            ("A etiqueta se soltou. Qual código uso e em quanto tempo aviso?", 1, ("MAN-27", "24 horas após perceber")),
        ]
        for question, chunkIndex, expected in cases:
            result = client.post(SEARCH_URL, json={"question": question, "topK": 1}, headers=QUERY_HEADERS)
            assert result.status_code == 200
            match, = result.json()["matches"]
            assert all(fact in match["text"] for fact in expected), question
            assert match["text"] in content
            assert match["source"] == {
                "documentId": document["documentId"], "versionId": document["versionId"],
                "title": title, "pageNumber": None, "chunkIndex": chunkIndex,
            }

        combined = client.post(SEARCH_URL, json={
            "question": "Quais são os códigos de retirada e de ocorrência?", "topK": 2,
        }, headers=QUERY_HEADERS)
        assert combined.status_code == 200
        multiple = combined.json()["matches"]
        assert len(multiple) == 2 and multiple[0]["score"] >= multiple[1]["score"]
        texts = " ".join(match["text"] for match in multiple)
        assert "RET-Q7" in texts and "MAN-27" in texts

        unrelated = client.post(SEARCH_URL, json={"question": "Qual é a taxa por atraso?"}, headers=QUERY_HEADERS)
        assert unrelated.status_code == 200 and len(unrelated.json()["matches"]) == 2
        assert all("taxa" not in match["text"] for match in unrelated.json()["matches"])
        assert client.get("/health/ready").status_code == 503
