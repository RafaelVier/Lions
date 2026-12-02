from typing import Protocol
from uuid import UUID

from ragservice.domain.entity.search import IndexedVector, IndexGeneration, SearchCatalog, SearchVersion


class SearchRepositoryPort(Protocol):
    def readCatalog(self) -> SearchCatalog:
        ...

    def readChunkIds(self, versionIds: list[int]) -> list[int]:
        ...

    def readVectors(self, versionIds: list[int]) -> list[IndexedVector]:
        ...

    def activate(
        self, generation: IndexGeneration, versions: list[SearchVersion], expectedGenerationId: UUID | None,
    ) -> bool:
        ...
