from dataclasses import dataclass
from typing import Literal


@dataclass(frozen=True)
class DocumentStatus:
    documentId: int
    title: str
    versionId: int
    versionNumber: int
    fileName: str
    jobId: int
    status: str
    processingStage: Literal["aguardando_indexacao"] | None = None
    activeVersionNumber: int | None = None
