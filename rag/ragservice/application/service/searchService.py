from collections.abc import Callable

import numpy as np

from ragservice.domain.entity.search import SearchMatch
from ragservice.domain.port.embeddingPort import EmbeddingError, EmbeddingPort, QueryTokenLimitError
from ragservice.domain.port.searchIndexPort import SearchIndexError, SearchSnapshot
from ragservice.domain.port.searchRepositoryPort import SearchRepositoryPort


DEFAULT_TOP_K = 5
MAX_TOP_K = 20
MAX_QUESTION_LENGTH = 4096


class InvalidSearchQuery(ValueError):
    pass


class SearchService:
    def __init__(
        self, repository: SearchRepositoryPort, snapshot: Callable[[], SearchSnapshot | None], embedding: EmbeddingPort,
    ) -> None:
        self.repository = repository
        self.snapshot = snapshot
        self.embedding = embedding

    def search(self, question: str, topK: int = DEFAULT_TOP_K) -> list[SearchMatch]:
        if len(question) > MAX_QUESTION_LENGTH or not question.strip():
            raise InvalidSearchQuery("Informe uma pergunta de até 4096 caracteres.")
        if type(topK) is not int or not 1 <= topK <= MAX_TOP_K:
            raise InvalidSearchQuery("Informe uma quantidade de trechos entre 1 e 20.")

        snapshot = self.snapshot()
        if snapshot is None:
            raise SearchIndexError("O índice da busca ainda está indisponível.")
        try:
            query = self.embedding.embedQuery(question.strip())
        except QueryTokenLimitError as error:
            raise InvalidSearchQuery(str(error)) from None
        except (EmbeddingError, RuntimeError):
            raise SearchIndexError("Não foi possível gerar o vetor da pergunta.") from None
        if (
            query.shape != (self.embedding.dimension,)
            or not np.isfinite(query).all()
            or not np.isclose(np.linalg.norm(query), 1.0, rtol=0, atol=1e-5)
        ):
            raise SearchIndexError("O vetor da pergunta é inválido.")

        for attempt in range(2):
            if snapshot is None:
                break
            scores = snapshot.search(query, topK)
            excerpts = self.repository.findExcerpts(snapshot.generation.generationId, [score.chunkId for score in scores])
            if excerpts is not None:
                return [
                    SearchMatch(excerpts[score.chunkId].text, score.score, excerpts[score.chunkId].source)
                    for score in scores if score.chunkId in excerpts
                ]
            if attempt == 0:
                snapshot = self.snapshot()
        raise SearchIndexError("A geração da busca mudou durante a consulta.")
