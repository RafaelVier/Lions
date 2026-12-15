import pytest

from ragservice.application.service.documentRegistrationService import (
    DocumentRegistrationError,
    DocumentRegistrationService,
)
from ragservice.domain.entity.documentRegistration import DocumentRegistration
from ragservice.domain.port.documentRepositoryPort import DocumentRepositoryPort


class DocumentRepositoryStub(DocumentRepositoryPort):
    def __init__(self) -> None:
        self.documents: list[tuple[str, str, bytes]] = []
        self.deleted: list[int] = []

    def findDocumentStatus(self, documentId: int) -> None:
        raise NotImplementedError

    def registerDocument(self, title: str, fileName: str, content: bytes) -> DocumentRegistration:
        self.documents.append((title, fileName, content))
        return DocumentRegistration(documentId=1, versionId=2, jobId=3, status="pendente")

    def registerVersion(
        self, documentId: int, title: str | None, fileName: str, content: bytes,
    ) -> DocumentRegistration | None:
        self.documents.append((title, fileName, content))
        return DocumentRegistration(documentId, versionId=4, jobId=5, status="pendente") if documentId == 1 else None

    def deleteDocument(self, documentId: int) -> bool:
        self.deleted.append(documentId)
        return documentId == 1

    def listDocuments(self, limit: int, afterId: int) -> list:
        raise NotImplementedError


def testRegistersOriginalBytesAndReturnsPendingJob() -> None:
    repository = DocumentRepositoryStub()
    service = DocumentRegistrationService(repository)
    content = "Informações sobre empréstimos".encode("utf-8")

    result = service.registerDocument("Orientações", "orientacoes.txt", content)

    assert result == DocumentRegistration(documentId=1, versionId=2, jobId=3, status="pendente")
    assert repository.documents == [("Orientações", "orientacoes.txt", content)]


@pytest.mark.parametrize(
    ("title", "fileName", "content", "message"),
    [
        (" \t", "orientacoes.txt", b"a", "título"),
        ("Orientações", "\n", b"a", "nome do arquivo"),
        ("Orientações", "orientacoes.txt", b"", "vazio"),
        ("Orientações", "orientacoes.txt", b"a" * (5 * 1024 * 1024 + 1), "5 MiB"),
    ],
)
def testRejectsInvalidDocumentsBeforePersistence(
    title: str, fileName: str, content: bytes, message: str,
) -> None:
    repository = DocumentRepositoryStub()

    with pytest.raises(DocumentRegistrationError, match=message):
        DocumentRegistrationService(repository).registerDocument(title, fileName, content)

    assert repository.documents == []


@pytest.mark.parametrize("size", [1, 5 * 1024 * 1024])
def testAcceptsBothContentSizeBoundaries(size: int) -> None:
    repository = DocumentRepositoryStub()
    content = b"a" * size

    DocumentRegistrationService(repository).registerDocument("Orientações", "orientacoes.txt", content)

    assert repository.documents == [("Orientações", "orientacoes.txt", content)]


@pytest.mark.parametrize("title", [None, "Orientações revisadas"])
def testRegistersVersionWithOptionalTitle(title: str | None) -> None:
    repository = DocumentRepositoryStub()

    result = DocumentRegistrationService(repository).registerVersion(1, title, "revisado.txt", b"texto")

    assert result == DocumentRegistration(1, 4, 5, "pendente")
    assert repository.documents == [(title, "revisado.txt", b"texto")]
    assert DocumentRegistrationService(repository).registerVersion(9, None, "revisado.txt", b"texto") is None


@pytest.mark.parametrize(("title", "fileName", "content", "message"), [
    (" ", "revisado.txt", b"a", "título"),
    ("t\x00", "revisado.txt", b"a", "nulos"),
    (None, "revisado\x00.txt", b"a", "nulos"),
    (None, "revisado.txt", b"", "vazio"),
])
def testRejectsInvalidVersionBeforePersistence(
    title: str | None, fileName: str, content: bytes, message: str,
) -> None:
    repository = DocumentRepositoryStub()

    with pytest.raises(DocumentRegistrationError, match=message):
        DocumentRegistrationService(repository).registerVersion(1, title, fileName, content)

    assert repository.documents == []
