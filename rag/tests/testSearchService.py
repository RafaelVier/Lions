from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import numpy as np
import pytest

from ragservice.application.service.searchService import InvalidSearchQuery, SearchService
from ragservice.domain.entity.search import ScoredChunk, SearchExcerpt, SearchMatch, SearchSource
from ragservice.domain.port.embeddingPort import QueryTokenLimitError
from ragservice.domain.port.searchIndexPort import SearchIndexError


def testRetriesGenerationChangeAndKeepsRankingForActiveExcerpts() -> None:
    first = Mock(generation=SimpleNamespace(generationId=uuid4()))
    first.search.return_value = [ScoredChunk(13, 0.99)]
    second = Mock(generation=SimpleNamespace(generationId=uuid4()))
    second.search.return_value = [ScoredChunk(40, 0.9), ScoredChunk(50, 0.8), ScoredChunk(20, 0.1)]
    source = SearchSource(3, 4, "Guia", 2, 0)
    repository = Mock()
    repository.findExcerpts.side_effect = [None, {20: SearchExcerpt("outro", source), 40: SearchExcerpt("texto", source)}]
    embedding = Mock(dimension=2)
    embedding.embedQuery.return_value = np.array([1.0, 0.0], dtype=np.float32)
    search = SearchService(repository, Mock(side_effect=[first, second]), embedding)

    assert search.search("  pergunta?  ") == [SearchMatch("texto", 0.9, source), SearchMatch("outro", 0.1, source)]
    embedding.embedQuery.assert_called_once_with("pergunta?")
    repository.findExcerpts.assert_called_with(second.generation.generationId, [40, 50, 20])
    assert second.search.call_args.args[1] == 5


@pytest.mark.parametrize("question, topK", [("  ", 5), ("a" * 4097, 5), ("pergunta", 0), ("pergunta", True)])
def testRejectsInvalidInputBeforeReadingSnapshot(question: str, topK: int) -> None:
    snapshot = Mock()
    with pytest.raises(InvalidSearchQuery):
        SearchService(Mock(), snapshot, Mock()).search(question, topK)
    snapshot.assert_not_called()


def testMapsE5TokenLimitToInvalidQuery() -> None:
    embedding = Mock()
    embedding.embedQuery.side_effect = QueryTokenLimitError("A pergunta excede o limite de 512 tokens do E5.")
    with pytest.raises(InvalidSearchQuery, match="512 tokens"):
        SearchService(Mock(), Mock(), embedding).search("pergunta")


def testRejectsMissingSnapshot() -> None:
    with pytest.raises(SearchIndexError):
        SearchService(Mock(), Mock(return_value=None), Mock()).search("pergunta")


def testFailsAfterTwoGenerationChanges() -> None:
    snapshot = Mock(generation=SimpleNamespace(generationId=uuid4()))
    snapshot.search.return_value = []
    repository = Mock()
    repository.findExcerpts.return_value = None
    embedding = Mock(dimension=2)
    embedding.embedQuery.return_value = np.array([1.0, 0.0], dtype=np.float32)

    with pytest.raises(SearchIndexError):
        SearchService(repository, Mock(return_value=snapshot), embedding).search("pergunta")
    assert repository.findExcerpts.call_count == 2
