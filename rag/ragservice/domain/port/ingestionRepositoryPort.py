from abc import ABC, abstractmethod

from ragservice.domain.entity.ingestion import ClaimedIngestionJob, PreparationSpec, PreparedDocument


class IngestionRepositoryPort(ABC):
    @abstractmethod
    def requeueOutdated(self, specification: PreparationSpec) -> int:
        pass

    @abstractmethod
    def claimJob(self) -> ClaimedIngestionJob | None:
        pass

    @abstractmethod
    def renewLease(self, job: ClaimedIngestionJob) -> bool:
        pass

    @abstractmethod
    def completePreparation(self, job: ClaimedIngestionJob, prepared: PreparedDocument) -> bool:
        pass

    @abstractmethod
    def recordFailure(self, job: ClaimedIngestionJob, failureCode: str, retryable: bool) -> bool:
        pass
