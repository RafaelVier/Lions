from sqlalchemy.engine import Engine

from ragservice.application.service.chunkingService import ChunkingService
from ragservice.application.service.documentPreparationService import DocumentPreparationService
from ragservice.application.service.ingestionWorker import IngestionWorker
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.infrastructure.config.embeddingRuntime import EmbeddingRuntime
from ragservice.infrastructure.config.settings import RagSettings
from ragservice.infrastructure.extraction.documentExtractor import DocumentExtractor
from ragservice.infrastructure.persistence.postgresIngestionRepository import PostgresIngestionRepository


def createIngestionWorker(settings: RagSettings, engine: Engine, runtime: EmbeddingRuntime) -> IngestionWorker:
    repository = PostgresIngestionRepository(engine)
    try:
        repository.checkSchema()
    except DocumentPersistenceError:
        raise RuntimeError("Ingestão indisponível. Confira o PostgreSQL e a migração 0002.") from None

    embedding = runtime.adapter
    chunker = ChunkingService(
        embedding.tokenCounter, settings.chunkMaxTokens, settings.chunkOverlapTokens,
        passageFits=embedding.passageFits,
    )
    preparation = DocumentPreparationService(
        DocumentExtractor(), chunker, embedding, runtime.specification, settings.embeddingBatchSize,
    )
    return IngestionWorker(repository, preparation)
