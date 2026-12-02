import re
from collections.abc import Callable
from dataclasses import dataclass

from ragservice.domain.entity.documentChunk import DocumentChunk
from ragservice.domain.entity.documentSection import DocumentSection
from ragservice.domain.port.tokenCounterPort import TokenCounterPort

WORD_PATTERN = re.compile(r"\S+")
BLANK_LINE_PATTERN = re.compile(r"\n[^\S\n]*\n")
SENTENCE_ENDINGS = (".", "!", "?", ";", ":")
BOUNDARY_SEARCH_RATIO = 0.4


class ChunkingError(ValueError):
    pass


@dataclass(frozen=True)
class TextWord:
    start: int
    end: int
    tokenCount: int
    endsBoundary: bool


class ChunkingService:

    def __init__(
        self, tokenCounterPort: TokenCounterPort, maxTokens: int, overlapTokens: int,
        passageFits: Callable[[str], bool] | None = None,
    ) -> None:
        if maxTokens <= 0:
            raise ChunkingError("O tamanho máximo do trecho deve ser positivo.")
        if overlapTokens < 0 or overlapTokens >= maxTokens:
            raise ChunkingError("A sobreposição deve ser menor que o tamanho máximo do trecho.")

        self.tokenCounterPort = tokenCounterPort
        self.maxTokens = maxTokens
        self.overlapTokens = overlapTokens
        self.passageFits = passageFits

    def splitSections(self, sections: list[DocumentSection]) -> list[DocumentChunk]:
        chunks: list[DocumentChunk] = []
        for section in sections:
            for start, end, tokenCount in self.splitText(section.text):
                chunks.append(DocumentChunk(
                    text=section.text[start:end],
                    chunkIndex=len(chunks),
                    pageNumber=section.pageNumber,
                    startOffset=start,
                    endOffset=end,
                    tokenCount=tokenCount,
                ))
        return chunks

    def splitText(self, text: str) -> list[tuple[int, int, int]]:
        words = self.findWords(text)
        ranges: list[tuple[int, int]] = []
        first = 0

        while first < len(words):
            last = self.findLastWord(words, first)
            ranges.append((words[first].start, words[last].end))
            if last == len(words) - 1:
                break
            first = self.findNextFirstWord(words, first, last)

        if not ranges:
            return []

        exactCounts = self.tokenCounterPort.countTokens([text[start:end] for start, end in ranges])
        if len(exactCounts) != len(ranges):
            raise ChunkingError("O contador de tokens retornou uma quantidade inválida.")

        fittedRanges: list[tuple[int, int, int]] = []
        for (start, end), count in zip(ranges, exactCounts):
            fittedRanges.extend(self.fitRange(text, start, end, count))
        return fittedRanges

    def fitRange(self, text: str, start: int, end: int, tokenCount: int) -> list[tuple[int, int, int]]:
        if 0 < tokenCount <= self.maxTokens and (self.passageFits is None or self.passageFits(text[start:end])):
            return [(start, end, tokenCount)]
        if tokenCount <= 0 or end - start <= 1:
            raise ChunkingError("O trecho contém texto que não cabe no limite de tokens configurado.")

        # Procura espaços perto do meio para garantir progresso também em palavras longas.
        middle = (start + end) // 2
        margin = (end - start) // 4
        low, high = max(start + 1, middle - margin), min(end, middle + margin + 1)
        split = min(
            (position for position in range(low, high) if text[position].isspace()),
            key=lambda position: abs(position - middle), default=middle,
        )
        slices = []
        for left, right in ((start, split), (split, end)):
            while left < right and text[left].isspace():
                left += 1
            while right > left and text[right - 1].isspace():
                right -= 1
            if left < right:
                slices.append((left, right))

        counts = self.tokenCounterPort.countTokens([text[left:right] for left, right in slices])
        if len(counts) != len(slices):
            raise ChunkingError("O contador de tokens retornou uma quantidade inválida.")
        return [
            fitted
            for (left, right), count in zip(slices, counts)
            for fitted in self.fitRange(text, left, right, count)
        ]

    def findWords(self, text: str) -> list[TextWord]:
        matches = list(WORD_PATTERN.finditer(text))
        if not matches:
            return []

        tokenCounts = self.tokenCounterPort.countTokens([match.group() for match in matches])
        if len(tokenCounts) != len(matches):
            raise ChunkingError("O contador de tokens retornou uma quantidade inválida.")

        words = []
        for index, (match, tokenCount) in enumerate(zip(matches, tokenCounts)):
            nextStart = matches[index + 1].start() if index + 1 < len(matches) else len(text)
            endsBoundary = (
                match.group().endswith(SENTENCE_ENDINGS)
                or BLANK_LINE_PATTERN.search(text, match.end(), nextStart) is not None
            )
            words.append(TextWord(match.start(), match.end(), tokenCount, endsBoundary))
        return words

    def findLastWord(self, words: list[TextWord], first: int) -> int:
        total = 0
        last = first
        for index in range(first, len(words)):
            if index > first and total + words[index].tokenCount > self.maxTokens:
                break
            total += words[index].tokenCount
            last = index
        else:
            return last

        # Prefere encerrar o trecho em fim de frase ou parágrafo próximo ao limite
        minimumTokens = self.maxTokens * (1 - BOUNDARY_SEARCH_RATIO)
        running = total
        for index in range(last, first, -1):
            if running < minimumTokens:
                break
            if words[index].endsBoundary:
                return index
            running -= words[index].tokenCount
        return last

    def findNextFirstWord(self, words: list[TextWord], first: int, last: int) -> int:
        nextFirst = last + 1
        overlap = 0
        while nextFirst - 1 > first and overlap + words[nextFirst - 1].tokenCount <= self.overlapTokens:
            nextFirst -= 1
            overlap += words[nextFirst].tokenCount
        return nextFirst
