from ragservice.domain.documentLimits import MAX_DOCUMENT_SIZE_BYTES
from ragservice.domain.entity.documentRegistration import DocumentRegistration
from ragservice.domain.port.documentRepositoryPort import DocumentRepositoryPort


NULL_CHARACTER_MESSAGE = "O título e o nome do arquivo devem estar livres de caracteres nulos."


class DocumentRegistrationError(ValueError):
    pass


class DocumentRegistrationService:
    def __init__(self, repository: DocumentRepositoryPort) -> None:
        self.repository = repository

    def registerDocument(self, title: str, fileName: str, content: bytes) -> DocumentRegistration:
        validateTitle(title)
        validateFile(fileName, content)
        return self.repository.registerDocument(title, fileName, content)

    def registerVersion(
        self, documentId: int, title: str | None, fileName: str, content: bytes,
    ) -> DocumentRegistration | None:
        if title is not None:
            validateTitle(title)
        validateFile(fileName, content)
        return self.repository.registerVersion(documentId, title, fileName, content)


def validateTitle(title: str) -> None:
    if not title.strip():
        raise DocumentRegistrationError("Informe o título do documento.")
    if "\x00" in title:
        raise DocumentRegistrationError(NULL_CHARACTER_MESSAGE)


def validateFile(fileName: str, content: bytes) -> None:
    if not fileName.strip():
        raise DocumentRegistrationError("Informe o nome do arquivo.")
    if "\x00" in fileName:
        raise DocumentRegistrationError(NULL_CHARACTER_MESSAGE)
    if not content:
        raise DocumentRegistrationError("O arquivo não pode estar vazio.")
    if len(content) > MAX_DOCUMENT_SIZE_BYTES:
        raise DocumentRegistrationError("O arquivo excede o limite de 5 MiB.")
