from abc import ABC, abstractmethod

from ragservice.domain.entity.answer import GenerationRequest


class GenerationError(RuntimeError):
    pass


class GenerationRateLimitError(GenerationError):
    pass


class GenerationTimeoutError(GenerationError):
    pass


class GenerationPort(ABC):
    @abstractmethod
    def generate(self, request: GenerationRequest) -> str:
        pass
