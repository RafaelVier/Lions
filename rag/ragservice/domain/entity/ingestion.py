from dataclasses import dataclass

import numpy as np

from ragservice.domain.entity.documentChunk import DocumentChunk


EMBEDDING_DIMENSION = 384


@dataclass(frozen=True)
class ClaimedIngestionJob:
    jobId: int
    versionId: int
    fileName: str
    content: bytes
    attempt: int


@dataclass(frozen=True)
class PreparationSpec:
    modelName: str
    modelRevision: str
    chunkMaxTokens: int
    chunkOverlapTokens: int
    dimension: int = EMBEDDING_DIMENSION
    pipelineVersion: int = 1


@dataclass(frozen=True)
class PreparedDocument:
    chunks: list[DocumentChunk]
    embeddings: np.ndarray
    specification: PreparationSpec
