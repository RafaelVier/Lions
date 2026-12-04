from dataclasses import dataclass
from typing import Any, Literal

from ragservice.domain.entity.search import SearchSource


AnswerStatus = Literal["fundamentada", "evidencia_insuficiente"]


@dataclass(frozen=True)
class GenerationRequest:
    instructions: str
    content: str
    responseSchema: dict[str, Any]


@dataclass(frozen=True)
class Answer:
    status: AnswerStatus
    answer: str
    sources: list[SearchSource]
