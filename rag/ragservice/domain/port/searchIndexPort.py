from typing import Protocol
from uuid import UUID

import numpy as np

from ragservice.domain.entity.search import IndexedVector, IndexGeneration, ScoredChunk


class SearchIndexError(RuntimeError):
    pass


class SearchSnapshot(Protocol):
    @property
    def generation(self) -> IndexGeneration:
        ...

    def search(self, query: np.ndarray, topK: int) -> list[ScoredChunk]:
        ...


class SearchIndexStoragePort(Protocol):
    def load(self, generation: IndexGeneration, expectedIds: list[int]) -> SearchSnapshot | None:
        ...

    def build(self, vectors: list[IndexedVector], specification: dict[str, str | int]) -> SearchSnapshot:
        ...

    def discard(self, generationId: UUID) -> None:
        ...
