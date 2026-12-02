from dataclasses import dataclass
from uuid import UUID


@dataclass(frozen=True)
class SearchVersion:
    documentId: int
    versionId: int
    preparationSpec: dict[str, str | int]


@dataclass(frozen=True)
class IndexGeneration:
    generationId: UUID
    sha256: str
    chunkCount: int
    preparationSpec: dict[str, str | int]


@dataclass(frozen=True)
class SearchCatalog:
    generation: IndexGeneration | None
    activeVersions: list[SearchVersion]
    preparedVersions: list[SearchVersion]


@dataclass(frozen=True)
class IndexedVector:
    chunkId: int
    versionId: int
    embedding: bytes


@dataclass(frozen=True)
class ScoredChunk:
    chunkId: int
    score: float


@dataclass(frozen=True)
class SearchSource:
    documentId: int
    versionId: int
    title: str
    pageNumber: int | None
    chunkIndex: int


@dataclass(frozen=True)
class SearchExcerpt:
    text: str
    source: SearchSource


@dataclass(frozen=True)
class SearchMatch:
    text: str
    score: float
    source: SearchSource
