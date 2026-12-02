from io import BytesIO
from zipfile import ZipFile

import numpy as np
import pytest
from docx import Document

from ragservice.application.service.chunkingService import ChunkingService
from ragservice.application.service.documentPreparationService import DocumentPreparationService
from ragservice.domain.entity.ingestion import ClaimedIngestionJob, PreparationSpec
from ragservice.domain.port.documentExtractorPort import DocumentExtractionError
from ragservice.domain.port.embeddingPort import EmbeddingError, EmbeddingPort
from ragservice.domain.port.tokenCounterPort import TokenCounterPort
from ragservice.infrastructure.extraction.documentExtractor import DocumentExtractor


class WordCounter(TokenCounterPort):
    def countTokens(self, texts: list[str]) -> list[int]:
        return [len(text.split()) for text in texts]


class EmbeddingStub(EmbeddingPort):
    def __init__(self, vector: np.ndarray | None = None) -> None:
        self.calls: list[list[str]] = []
        self.vector = vector if vector is not None else np.eye(1, 384, dtype=np.float32)[0]

    @property
    def dimension(self) -> int:
        return 384

    def embedPassages(self, texts: list[str]) -> np.ndarray:
        self.calls.append(texts)
        return np.tile(self.vector, (len(texts), 1))

    def embedQuery(self, text: str) -> np.ndarray:
        raise NotImplementedError


def prepareService(embedding: EmbeddingPort) -> DocumentPreparationService:
    return DocumentPreparationService(
        DocumentExtractor(), ChunkingService(WordCounter(), 2, 0), embedding,
        PreparationSpec("e5", "revisao-teste", 2, 0), batchSize=2,
    )


@pytest.mark.parametrize("extension", ["txt", "md"])
def testPreparesTextAndMarkdownInBatches(extension: str) -> None:
    embedding = EmbeddingStub()
    original = "um dois três quatro cinco seis sete"
    prepared = prepareService(embedding).prepare(
        ClaimedIngestionJob(1, 1, f"base.{extension}", original.encode(), 1),
    )

    assert embedding.calls == [["um dois", "três quatro"], ["cinco seis", "sete"]]
    assert prepared.embeddings.shape == (4, 384)
    assert prepared.specification.modelRevision == "revisao-teste"
    assert all(original[chunk.startOffset:chunk.endOffset] == chunk.text for chunk in prepared.chunks)


def testPreparesDocxAndRejectsMalformedXml() -> None:
    docx = Document()
    docx.add_paragraph("Orientações do Lions")
    content = BytesIO()
    docx.save(content)
    service = prepareService(EmbeddingStub())

    result = service.prepare(ClaimedIngestionJob(1, 1, "base.docx", content.getvalue(), 1))
    assert " ".join(chunk.text for chunk in result.chunks) == "Orientações do Lions"

    malformed = BytesIO()
    with ZipFile(content) as original, ZipFile(malformed, "w") as broken:
        for entry in original.namelist():
            broken.writestr(entry, b"<w:document" if entry == "word/document.xml" else original.read(entry))

    with pytest.raises(DocumentExtractionError, match="DOCX"):
        service.prepare(ClaimedIngestionJob(1, 1, "base.docx", malformed.getvalue(), 1))


@pytest.mark.parametrize("vector", [np.zeros(383), np.full(384, np.nan), np.ones(384)])
def testRejectsInvalidDimensionsNonFiniteAndUnnormalizedEmbeddings(vector: np.ndarray) -> None:
    service = prepareService(EmbeddingStub(vector))

    with pytest.raises(EmbeddingError):
        service.prepare(ClaimedIngestionJob(1, 1, "base.txt", b"texto", 1))
