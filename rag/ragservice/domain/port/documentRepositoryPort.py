from abc import ABC, abstractmethod

from ragservice.domain.entity.documentRegistration import DocumentRegistration
from ragservice.domain.entity.documentStatus import DocumentStatus


class DocumentPersistenceError(RuntimeError):
    pass


class DocumentRepositoryPort(ABC):
    @abstractmethod
    def findDocumentStatus(self, documentId: int) -> DocumentStatus | None:
        pass

    @abstractmethod
    def registerDocument(self, title: str, fileName: str, content: bytes) -> DocumentRegistration:
        pass

    @abstractmethod
    def registerVersion(
        self, documentId: int, title: str | None, fileName: str, content: bytes,
    ) -> DocumentRegistration | None:
        pass

    @abstractmethod
    def deleteDocument(self, documentId: int) -> bool:
        pass

    @abstractmethod
    def listDocuments(self, limit: int, afterId: int) -> list[DocumentStatus]:
        pass
