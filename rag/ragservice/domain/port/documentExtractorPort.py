from abc import ABC, abstractmethod

from ragservice.domain.entity.documentSection import DocumentSection


class DocumentExtractionError(ValueError):
    pass


class DocumentExtractorPort(ABC):
    @abstractmethod
    def extractSections(self, fileName: str, content: bytes) -> list[DocumentSection]:
        pass
