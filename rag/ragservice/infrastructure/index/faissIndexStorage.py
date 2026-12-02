import hashlib
import logging
import os
from dataclasses import dataclass
from pathlib import Path
from tempfile import NamedTemporaryFile
from uuid import UUID, uuid4

import faiss
import numpy as np

from ragservice.domain.entity.ingestion import EMBEDDING_DIMENSION
from ragservice.domain.entity.search import IndexedVector, IndexGeneration, ScoredChunk
from ragservice.domain.port.searchIndexPort import SearchIndexError


logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class FaissSearchSnapshot:
    generation: IndexGeneration
    index: faiss.IndexIDMap2

    def search(self, query: np.ndarray, topK: int) -> list[ScoredChunk]:
        if self.generation.chunkCount == 0:
            return []
        try:
            matrix = np.ascontiguousarray(query.reshape(1, -1), dtype=np.float32)
            scores, chunkIds = self.index.search(matrix, min(topK, self.generation.chunkCount))
        except (RuntimeError, ValueError, AssertionError):
            raise SearchIndexError("Não foi possível consultar o índice FAISS.") from None
        return [ScoredChunk(int(chunkId), float(score)) for chunkId, score in zip(chunkIds[0], scores[0]) if chunkId > 0]


class FaissIndexStorage:
    def __init__(self, directory: Path) -> None:
        self.directory = directory

    def indexPath(self, generationId: UUID) -> Path:
        return self.directory / f"index-{generationId}.faiss"

    def load(self, generation: IndexGeneration, expectedIds: list[int]) -> FaissSearchSnapshot | None:
        if generation.chunkCount != len(expectedIds):
            return None
        try:
            payload = self.indexPath(generation.generationId).read_bytes()
            # Verifica os mesmos bytes que serão entregues ao leitor nativo.
            if hashlib.sha256(payload).hexdigest() != generation.sha256:
                return None
            index = faiss.deserialize_index(np.frombuffer(payload, dtype=np.uint8))
            if (
                not isinstance(index, faiss.IndexIDMap2)
                or index.d != EMBEDDING_DIMENSION
                or index.metric_type != faiss.METRIC_INNER_PRODUCT
                or index.ntotal != generation.chunkCount
                or sorted(faiss.vector_to_array(index.id_map).tolist()) != sorted(expectedIds)
            ):
                return None
        except (OSError, RuntimeError, ValueError):
            return None
        return FaissSearchSnapshot(generation, index)

    def build(self, vectors: list[IndexedVector], specification: dict[str, str | int]) -> FaissSearchSnapshot:
        generationId = uuid4()
        temporary = None
        try:
            index = faiss.IndexIDMap2(faiss.IndexFlatIP(EMBEDDING_DIMENSION))
            if vectors:
                chunkIds = np.asarray([vector.chunkId for vector in vectors], dtype=np.int64)
                matrix = np.stack([np.frombuffer(vector.embedding, dtype="<f4") for vector in vectors])
                matrix = np.ascontiguousarray(matrix, dtype=np.float32)
                if (
                    matrix.shape != (len(vectors), EMBEDDING_DIMENSION)
                    or not np.isfinite(matrix).all()
                    or not np.allclose(np.linalg.norm(matrix, axis=1), 1.0, rtol=0, atol=1e-5)
                    or len(set(chunkIds)) != len(vectors)
                    or (chunkIds <= 0).any()
                ):
                    raise SearchIndexError("Os vetores do PostgreSQL são inválidos para o índice FAISS.")
                index.add_with_ids(matrix, chunkIds)

            self.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
            with NamedTemporaryFile(dir=self.directory, prefix=".index-", suffix=".tmp", delete=False) as file:
                temporary = Path(file.name)
            faiss.write_index(index, str(temporary))
            with temporary.open("rb+") as file:
                digest = hashlib.file_digest(file, "sha256").hexdigest()
                os.fsync(file.fileno())
            os.replace(temporary, self.indexPath(generationId))
            if os.name == "posix":
                descriptor = os.open(self.directory, os.O_RDONLY | os.O_DIRECTORY)
                try:
                    os.fsync(descriptor)
                finally:
                    os.close(descriptor)
        except SearchIndexError:
            raise
        except (OSError, RuntimeError, ValueError, AssertionError):
            raise SearchIndexError("Não foi possível gravar o índice FAISS.") from None
        finally:
            if temporary is not None:
                self.removeFile(temporary)
        return FaissSearchSnapshot(IndexGeneration(generationId, digest, len(vectors), specification), index)

    def discard(self, generationId: UUID) -> None:
        self.removeFile(self.indexPath(generationId))

    def removeFile(self, path: Path) -> None:
        try:
            path.unlink(missing_ok=True)
        except OSError:
            logger.warning("Não foi possível limpar um arquivo do índice FAISS.")
