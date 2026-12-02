import numpy as np

from ragservice.application.service.chunkingService import ChunkingError, ChunkingService
from ragservice.domain.entity.ingestion import EMBEDDING_DIMENSION, ClaimedIngestionJob, PreparedDocument, PreparationSpec
from ragservice.domain.port.documentExtractorPort import DocumentExtractionError, DocumentExtractorPort
from ragservice.domain.port.embeddingPort import EmbeddingError, EmbeddingPort


class DocumentPreparationService:
    def __init__(
        self, extractor: DocumentExtractorPort, chunker: ChunkingService, embedding: EmbeddingPort,
        specification: PreparationSpec, batchSize: int,
    ) -> None:
        if batchSize <= 0:
            raise EmbeddingError("O tamanho do lote deve ser positivo.")
        if specification.dimension != EMBEDDING_DIMENSION or embedding.dimension != EMBEDDING_DIMENSION:
            raise EmbeddingError("A ingestão exige vetores com 384 dimensões.")

        self.extractor = extractor
        self.chunker = chunker
        self.embedding = embedding
        self.specification = specification
        self.batchSize = batchSize

    def prepare(self, job: ClaimedIngestionJob) -> PreparedDocument:
        sections = self.extractor.extractSections(job.fileName, job.content)
        try:
            chunks = self.chunker.splitSections(sections)
        except ChunkingError as error:
            raise DocumentExtractionError(str(error)) from None
        if not chunks:
            raise DocumentExtractionError("O documento não contém texto extraível.")

        vectors = np.empty((len(chunks), EMBEDDING_DIMENSION), dtype=np.float32)
        for start in range(0, len(chunks), self.batchSize):
            batch = chunks[start:start + self.batchSize]
            encoded = np.asarray(self.embedding.embedPassages([chunk.text for chunk in batch]), dtype=np.float32)
            if encoded.shape != (len(batch), EMBEDDING_DIMENSION) or not np.isfinite(encoded).all():
                raise EmbeddingError("O modelo retornou vetores inválidos para o documento.")
            if not np.allclose(np.linalg.norm(encoded, axis=1), 1.0, rtol=0, atol=1e-5):
                raise EmbeddingError("O modelo retornou vetores sem normalização.")
            vectors[start:start + len(batch)] = encoded
        return PreparedDocument(chunks, vectors, self.specification)
