from sqlalchemy.engine import Engine

from ragservice.application.service.chunkingService import ChunkingService
from ragservice.application.service.documentPreparationService import DocumentPreparationService
from ragservice.application.service.ingestionWorker import IngestionWorker
from ragservice.domain.entity.ingestion import PreparationSpec
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.infrastructure.config.settings import RagSettings
from ragservice.infrastructure.embedding.e5EmbeddingAdapter import E5EmbeddingAdapter
from ragservice.infrastructure.embedding.e5Model import loadE5Model
from ragservice.infrastructure.embedding.e5TokenCounter import E5TokenCounter
from ragservice.infrastructure.extraction.documentExtractor import DocumentExtractor
from ragservice.infrastructure.persistence.postgresIngestionRepository import PostgresIngestionRepository


def createIngestionWorker(settings: RagSettings, engine: Engine) -> IngestionWorker:
    repository = PostgresIngestionRepository(engine)
    try:
        repository.checkSchema()
    except DocumentPersistenceError:
        raise RuntimeError("Ingestão indisponível. Confira o PostgreSQL e a migração 0002.") from None

    try:
        model = loadE5Model(settings)
        embedding = E5EmbeddingAdapter(model, settings.embeddingBatchSize)
        embedding.ensurePassageLimit(settings.chunkMaxTokens)
        chunker = ChunkingService(
            E5TokenCounter(model.tokenizer), settings.chunkMaxTokens, settings.chunkOverlapTokens,
            passageFits=embedding.passageFits,
        )
        specification = PreparationSpec(
            settings.embeddingModelName, settings.embeddingModelRevision,
            settings.chunkMaxTokens, settings.chunkOverlapTokens,
        )
        preparation = DocumentPreparationService(
            DocumentExtractor(), chunker, embedding, specification, settings.embeddingBatchSize,
        )
    except Exception:
        raise RuntimeError("Ingestão indisponível. Prepare o E5 no cache do serviço e confira as configurações.") from None
    return IngestionWorker(repository, preparation)
