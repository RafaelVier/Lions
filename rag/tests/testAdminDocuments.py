from collections.abc import Iterator
from io import BytesIO
from zipfile import ZIP_DEFLATED, ZipFile

import pytest
from docx import Document
from fastapi.testclient import TestClient

from ragservice.domain.documentLimits import MAX_DOCUMENT_SIZE_BYTES
from ragservice.domain.entity.documentRegistration import DocumentRegistration
from ragservice.domain.entity.documentStatus import DocumentStatus
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.main import app


DOCUMENTS_URL = "/api/v1/admin/documentos"
ADMIN_HEADERS = {"Authorization": "Bearer admin-test"}


class DocumentRepositoryStub:
    def __init__(self) -> None:
        self.documents: list[tuple[str, str, bytes]] = []
        self.deleted: list[int] = []

    def findDocumentStatus(self, documentId: int) -> DocumentStatus | None:
        if documentId == 2:
            raise DocumentPersistenceError("diagnóstico interno do banco")
        if documentId == 1:
            return DocumentStatus(1, "Orientações", 2, 1, "orientacoes.txt", 3, "pendente")
        return None

    def registerDocument(self, title: str, fileName: str, content: bytes) -> DocumentRegistration:
        self.documents.append((title, fileName, content))
        return DocumentRegistration(1, 2, 3, "pendente")

    def registerVersion(
        self, documentId: int, title: str | None, fileName: str, content: bytes,
    ) -> DocumentRegistration | None:
        if documentId != 1:
            return None
        self.documents.append((title, fileName, content))
        return DocumentRegistration(1, 4, 5, "pendente")

    def deleteDocument(self, documentId: int) -> bool:
        self.deleted.append(documentId)
        return documentId == 1

    def listDocuments(self, limit: int, afterId: int) -> list[DocumentStatus]:
        statuses = [
            DocumentStatus(documentId, "Orientações", documentId + 10, 1, "orientacoes.txt", documentId + 20, "pronto")
            for documentId in (1, 3, 4)
        ]
        return [status for status in statuses if status.documentId > afterId][:limit]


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
    post = schema["paths"][DOCUMENTS_URL]["post"]
    assert post["security"] == [{"AdminBearer": []}]
    assert post["requestBody"]["content"]["multipart/form-data"]["schema"]["required"] == ["title", "file"]
    assert "Location" in post["responses"]["202"]["headers"]


def testAcceptsUploadAndReturnsStatusLocation(client: TestClient) -> None:
    content = "Informações sobre empréstimos".encode()
    response = client.post(
        DOCUMENTS_URL, headers=ADMIN_HEADERS, data={"title": "Orientações"}, files={"file": ("base.md", content)},
    )

    assert response.status_code == 202
    assert response.json() == {"documentId": 1, "versionId": 2, "jobId": 3, "status": "pendente"}
    assert response.headers["location"] == f"{DOCUMENTS_URL}/1"
    assert app.state.documentRepository.documents == [("Orientações", "base.md", content)]


def testAuthorizesBeforeReadingMultipartBody(client: TestClient) -> None:
    def body() -> Iterator[bytes]:
        pytest.fail("O upload foi lido antes da autenticação.")
        yield b""

    response = client.post(
        DOCUMENTS_URL, headers={"Content-Type": "multipart/form-data; boundary=rag"}, content=body(),
    )

    assert response.status_code == 401


def testAcceptsSupportedPdfAndDocxContainers(client: TestClient) -> None:
    docx = Document()
    docx.add_paragraph("Orientações")
    buffer = BytesIO()
    docx.save(buffer)

    for fileName, content in [("base.PDF", b"%PDF-1.7\n"), ("base.docx", buffer.getvalue())]:
        response = client.post(
            DOCUMENTS_URL, headers=ADMIN_HEADERS, data={"title": "Base"}, files={"file": (fileName, content)},
        )
        assert response.status_code == 202, response.json()


@pytest.mark.parametrize(("title", "fileName", "content", "statusCode"), [
    (" ", "base.txt", b"texto", 422),
    ("t\x00", "base.txt", b"texto", 422),
    ("Base", "base.txt", b"", 422),
    ("Base", "base.txt", b"\xff", 422),
    ("Base", "base.pdf", b"texto", 422),
    ("Base", "base.docx", b"texto", 422),
    ("Base", "base.exe", b"texto", 415),
])
def testRejectsInvalidUploadBeforePersistence(
    client: TestClient, title: str, fileName: str, content: bytes, statusCode: int,
) -> None:
    response = client.post(
        DOCUMENTS_URL, headers=ADMIN_HEADERS, data={"title": title}, files={"file": (fileName, content)},
    )
    assert response.status_code == statusCode
    assert app.state.documentRepository.documents == []


def testRejectsZipWithoutWordDocumentAndOversizedUncompressedDocx(client: TestClient) -> None:
    invalidArchive = BytesIO()
    with ZipFile(invalidArchive, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("_rels/.rels", "<Relationships/>")

    oversizedArchive = BytesIO()
    with ZipFile(oversizedArchive, "w", ZIP_DEFLATED) as archive:
        with archive.open("word/document.xml", "w") as entry:
            chunk = b"a" * (1024 * 1024)
            for _ in range(50):
                entry.write(chunk)
            entry.write(b"a")

    for content in (invalidArchive.getvalue(), oversizedArchive.getvalue()):
        response = client.post(
            DOCUMENTS_URL, headers=ADMIN_HEADERS, data={"title": "Base"}, files={"file": ("base.docx", content)},
        )
        assert response.status_code == 422
    assert app.state.documentRepository.documents == []


@pytest.mark.parametrize(("size", "statusCode"), [
    (MAX_DOCUMENT_SIZE_BYTES, 202),
    (MAX_DOCUMENT_SIZE_BYTES + 1, 413),
])
def testAppliesExactFileSizeLimit(client: TestClient, size: int, statusCode: int) -> None:
    response = client.post(
        DOCUMENTS_URL, headers=ADMIN_HEADERS, data={"title": "Base"}, files={"file": ("base.txt", b"a" * size)},
    )

    assert response.status_code == statusCode


def testRejectsOversizedStreamWithoutContentLength(client: TestClient) -> None:
    def body() -> Iterator[bytes]:
        yield b'--rag\r\nContent-Disposition: form-data; name="title"\r\n\r\nBase\r\n'
        yield b'--rag\r\nContent-Disposition: form-data; name="file"; filename="base.txt"\r\n\r\n'
        for _ in range(6):
            yield b"a" * (1024 * 1024)
        yield b"\r\n--rag--\r\n"

    response = client.post(
        DOCUMENTS_URL, headers={**ADMIN_HEADERS, "Content-Type": "multipart/form-data; boundary=rag"}, content=body(),
    )

    assert "content-length" not in response.request.headers
    assert response.status_code == 413
    assert app.state.documentRepository.documents == []


def testRejectsMultipartOverheadAboveLimitEvenWhenFileFits(client: TestClient) -> None:
    response = client.post(
        DOCUMENTS_URL, headers=ADMIN_HEADERS, data={"title": "a" * (64 * 1024)},
        files={"file": ("base.txt", b"texto")},
    )

    assert response.status_code == 413
    assert app.state.documentRepository.documents == []


@pytest.mark.parametrize(("contentType", "body", "statusCode"), [
    ("application/json", b"{}", 415),
    ("multipart/form-data", b"", 400),
    ("multipart/form-data; boundary=rag", b'--rag\r\nContent-Disposition: form-data; name="title"\r\n\r\nBase', 400),
])
def testRejectsUnsupportedMediaTypeAndMalformedMultipart(
    client: TestClient, contentType: str, body: bytes, statusCode: int,
) -> None:
    response = client.post(DOCUMENTS_URL, headers={**ADMIN_HEADERS, "Content-Type": contentType}, content=body)

    assert response.status_code == statusCode
    assert app.state.documentRepository.documents == []


@pytest.mark.parametrize("title", [None, "Orientações revisadas"])
def testAcceptsNewVersionWithOptionalTitle(client: TestClient, title: str | None) -> None:
    data = {"title": title} if title is not None else {}
    response = client.put(
        f"{DOCUMENTS_URL}/1", headers=ADMIN_HEADERS, data=data, files={"file": ("revisado.txt", b"texto")},
    )

    assert response.status_code == 202
    assert response.json() == {"documentId": 1, "versionId": 4, "jobId": 5, "status": "pendente"}
    assert response.headers["location"] == f"{DOCUMENTS_URL}/1"
    assert app.state.documentRepository.documents == [(title, "revisado.txt", b"texto")]


def testRejectsNewVersionOfMissingDocument(client: TestClient) -> None:
    response = client.put(f"{DOCUMENTS_URL}/9", headers=ADMIN_HEADERS, files={"file": ("revisado.txt", b"texto")})

    assert response.status_code == 404
    assert response.json()["detail"]["code"] == "document_not_found"


@pytest.mark.parametrize(("data", "files", "statusCode"), [
    ({}, {"title": (None, "Base")}, 422),
    ({"title": " "}, {"file": ("revisado.txt", b"texto")}, 422),
    ({}, {"file": ("revisado.txt", b"")}, 422),
    ({}, {"file": ("revisado.pdf", b"texto")}, 422),
    ({}, {"file": ("revisado.exe", b"texto")}, 415),
])
def testRejectsInvalidNewVersionBeforePersistence(
    client: TestClient, data: dict[str, str], files: dict, statusCode: int,
) -> None:
    response = client.put(f"{DOCUMENTS_URL}/1", headers=ADMIN_HEADERS, data=data, files=files)

    assert response.status_code == statusCode
    assert app.state.documentRepository.documents == []


def testAuthorizesNewVersionBeforeReadingBody(client: TestClient) -> None:
    def body() -> Iterator[bytes]:
        pytest.fail("O upload foi lido antes da autenticação.")
        yield b""

    response = client.put(
        f"{DOCUMENTS_URL}/1", headers={"Content-Type": "multipart/form-data; boundary=rag"}, content=body(),
    )
    assert response.status_code == 401
    queryHeaders = {"Authorization": "Bearer query-test"}
    response = client.put(f"{DOCUMENTS_URL}/1", headers=queryHeaders, files={"file": ("revisado.txt", b"texto")})
    assert response.status_code == 403


def testDocumentsNewVersionInOpenApi(client: TestClient) -> None:
    put = client.get("/openapi.json").json()["paths"][f"{DOCUMENTS_URL}/{{id}}"]["put"]

    assert put["security"] == [{"AdminBearer": []}]
    assert put["requestBody"]["content"]["multipart/form-data"]["schema"]["required"] == ["file"]
    assert "Location" in put["responses"]["202"]["headers"]
    assert "404" in put["responses"]


def testDeletesDocumentIdempotentlyAndRejectsMissingOne(client: TestClient) -> None:
    for _ in range(2):
        response = client.delete(f"{DOCUMENTS_URL}/1", headers=ADMIN_HEADERS)
        assert response.status_code == 204 and response.content == b""

    response = client.delete(f"{DOCUMENTS_URL}/9", headers=ADMIN_HEADERS)
    assert response.status_code == 404
    assert response.json()["detail"]["code"] == "document_not_found"
    assert app.state.documentRepository.deleted == [1, 1, 9]


def testDeleteRequiresAdminToken(client: TestClient) -> None:
    assert client.delete(f"{DOCUMENTS_URL}/1").status_code == 401
    assert client.delete(f"{DOCUMENTS_URL}/1", headers={"Authorization": "Bearer query-test"}).status_code == 403
    assert client.delete(f"{DOCUMENTS_URL}/0", headers=ADMIN_HEADERS).status_code == 422
    assert app.state.documentRepository.deleted == []
    operation = client.get("/openapi.json").json()["paths"][f"{DOCUMENTS_URL}/{{id}}"]["delete"]
    assert operation["security"] == [{"AdminBearer": []}]


def testListsDocumentsInPagesById(client: TestClient) -> None:
    first = client.get(DOCUMENTS_URL, headers=ADMIN_HEADERS, params={"limit": 2})
    assert first.status_code == 200
    assert [document["documentId"] for document in first.json()["documents"]] == [1, 3]
    assert first.json()["nextAfterId"] == 3
    assert first.json()["documents"][0] == {
        "documentId": 1, "title": "Orientações", "versionId": 11, "versionNumber": 1,
        "fileName": "orientacoes.txt", "jobId": 21, "status": "pronto",
    }

    last = client.get(DOCUMENTS_URL, headers=ADMIN_HEADERS, params={"limit": 2, "afterId": 3})
    assert last.json() == {"documents": [{**first.json()["documents"][0], "documentId": 4, "versionId": 14, "jobId": 24}]}


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 101}, {"afterId": -1}, {"limit": "x"}])
def testRejectsInvalidListParameters(client: TestClient, params: dict) -> None:
    response = client.get(DOCUMENTS_URL, headers=ADMIN_HEADERS, params=params)
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "invalid_request"


def testListRequiresAdminToken(client: TestClient) -> None:
    assert client.get(DOCUMENTS_URL).status_code == 401
    assert client.get(DOCUMENTS_URL, headers={"Authorization": "Bearer query-test"}).status_code == 403
