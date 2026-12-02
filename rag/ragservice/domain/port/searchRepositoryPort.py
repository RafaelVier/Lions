from typing import Protocol
from uuid import UUID

from ragservice.domain.entity.search import IndexedVector, IndexGeneration, SearchCatalog, SearchExcerpt, SearchVersion


class SearchRepositoryPort(Protocol):
    def readCatalog(self) -> SearchCatalog:
        ...

    def readChunkIds(self, versionIds: list[int]) -> list[int]:
        ...

    def readVectors(self, versionIds: list[int]) -> list[IndexedVector]:
        ...

    def findExcerpts(self, generationId: UUID, chunkIds: list[int]) -> dict[int, SearchExcerpt] | None:
        ...

    def activate(
        self, generation: IndexGeneration, versions: list[SearchVersion], expectedGenerationId: UUID | None,
    ) -> bool:
        ...
