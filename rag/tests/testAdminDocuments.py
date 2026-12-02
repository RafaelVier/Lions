from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from ragservice.domain.entity.documentStatus import DocumentStatus
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.main import app


DOCUMENTS_URL = "/api/v1/admin/documentos"
ADMIN_HEADERS = {"Authorization": "Bearer admin-test"}


class DocumentRepositoryStub:
    def findDocumentStatus(self, documentId: int) -> DocumentStatus | None:
        if documentId == 2:
            raise DocumentPersistenceError("diagnóstico interno do banco")
        if documentId == 1:
            return DocumentStatus(1, "Orientações", 2, 1, "orientacoes.txt", 3, "pendente")
        return None


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    monkeypatch.setenv("RAG_ADMIN_TOKEN", "admin-test")
    monkeypatch.setenv("RAG_QUERY_TOKEN", "query-test")
    monkeypatch.delenv("RAG_DATABASE_URL", raising=False)
    with TestClient(app) as testClient:
        monkeypatch.setattr(app.state, "documentRepository", DocumentRepositoryStub())
        yield testClient


def testGetsLatestDocumentMetadataWithoutOriginal(client: TestClient) -> None:
    response = client.get(f"{DOCUMENTS_URL}/1", headers=ADMIN_HEADERS)

    assert response.status_code == 200
    assert response.json() == {
        "documentId": 1, "title": "Orientações", "versionId": 2, "versionNumber": 1,
        "fileName": "orientacoes.txt", "jobId": 3, "status": "pendente",
    }


@pytest.mark.parametrize("authorization", [None, "Bearer incorreto", "Basic admin-test"])
def testRejectsMissingOrInvalidBearer(client: TestClient, authorization: str | None) -> None:
    headers = {"Authorization": authorization} if authorization is not None else {}
    response = client.get(f"{DOCUMENTS_URL}/1", headers=headers)

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    assert response.json()["detail"]["code"] == "unauthorized"


def testRejectsQueryTokenOnAdminRoute(client: TestClient) -> None:
    response = client.get(f"{DOCUMENTS_URL}/1", headers={"Authorization": "Bearer query-test"})

    assert response.status_code == 403


@pytest.mark.parametrize(("documentId", "statusCode", "code"), [
    (0, 422, "invalid_request"),
    (2**63, 422, "invalid_request"),
    (2, 503, "admin_unavailable"),
    (3, 404, "document_not_found"),
])
def testReturnsStableErrorsWithoutInternalDetails(
    client: TestClient, documentId: int, statusCode: int, code: str,
) -> None:
    response = client.get(f"{DOCUMENTS_URL}/{documentId}", headers=ADMIN_HEADERS)

    assert response.status_code == statusCode
    assert response.json()["detail"]["code"] == code
    assert "diagnóstico interno" not in response.text


@pytest.mark.parametrize("adminToken", [None, "", "query-test", "admin-test"])
def testAdminRequiresSeparateTokenAndDatabase(
    monkeypatch: pytest.MonkeyPatch, adminToken: str | None,
) -> None:
    monkeypatch.delenv("RAG_DATABASE_URL", raising=False)
    monkeypatch.setenv("RAG_QUERY_TOKEN", "query-test")
    if adminToken is None:
        monkeypatch.delenv("RAG_ADMIN_TOKEN", raising=False)
    else:
        monkeypatch.setenv("RAG_ADMIN_TOKEN", adminToken)

    with TestClient(app) as testClient:
        headers = {"Authorization": f"Bearer {adminToken}"}
        assert testClient.get(f"{DOCUMENTS_URL}/1", headers=headers).status_code == 503
        assert testClient.get("/health/live").status_code == 200


def testDocumentsAdminBearerInOpenApi(client: TestClient) -> None:
    schema = client.get("/openapi.json").json()

    assert schema["components"]["securitySchemes"]["AdminBearer"] == {"type": "http", "scheme": "bearer"}
    assert schema["paths"][f"{DOCUMENTS_URL}/{{id}}"]["get"]["security"] == [{"AdminBearer": []}]
