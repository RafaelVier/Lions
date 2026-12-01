from dataclasses import dataclass


@dataclass(frozen=True)
class DocumentStatus:
    documentId: int
    title: str
    versionId: int
    versionNumber: int
    fileName: str
    jobId: int
    status: str
