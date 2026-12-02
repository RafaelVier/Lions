from dataclasses import dataclass

from ragservice.domain.entity.ingestion import EMBEDDING_DIMENSION, PreparationSpec
from ragservice.domain.port.embeddingPort import EmbeddingError
from ragservice.infrastructure.config.settings import RagSettings
from ragservice.infrastructure.embedding.e5EmbeddingAdapter import E5EmbeddingAdapter
from ragservice.infrastructure.embedding.e5Model import loadE5Model


@dataclass(frozen=True)
class EmbeddingRuntime:
    adapter: E5EmbeddingAdapter
    specification: PreparationSpec


def createEmbeddingRuntime(settings: RagSettings) -> EmbeddingRuntime:
    try:
        embedding = E5EmbeddingAdapter(loadE5Model(settings), settings.embeddingBatchSize)
        embedding.ensurePassageLimit(settings.chunkMaxTokens)
        if embedding.dimension != EMBEDDING_DIMENSION:
            raise EmbeddingError("A dimensão do E5 é incompatível com os trechos persistidos.")
    except Exception:
        raise RuntimeError("Prepare o E5 no cache do serviço e confira as configurações de embeddings.") from None

    return EmbeddingRuntime(embedding, PreparationSpec(
        settings.embeddingModelName, settings.embeddingModelRevision,
        settings.chunkMaxTokens, settings.chunkOverlapTokens,
    ))
