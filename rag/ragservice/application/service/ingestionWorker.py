import asyncio
import logging
from contextlib import suppress
from time import monotonic

from ragservice.application.service.documentPreparationService import DocumentPreparationService
from ragservice.domain.entity.ingestion import ClaimedIngestionJob
from ragservice.domain.port.documentExtractorPort import DocumentExtractionError
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.domain.port.ingestionRepositoryPort import IngestionRepositoryPort


IDLE_SECONDS = 2
HEARTBEAT_SECONDS = 20
logger = logging.getLogger(__name__)


async def waitForEvent(event: asyncio.Event, seconds: int) -> None:
    with suppress(TimeoutError):
        await asyncio.wait_for(event.wait(), timeout=seconds)


class IngestionWorker:
    def __init__(self, repository: IngestionRepositoryPort, preparation: DocumentPreparationService) -> None:
        self.repository = repository
        self.preparation = preparation
        self.stopRequested = asyncio.Event()
        self.outdatedRequeued = False

    def stop(self) -> None:
        self.stopRequested.set()

    async def run(self) -> None:
        while not self.stopRequested.is_set():
            try:
                if not self.outdatedRequeued:
                    await self.requeueOutdated()
                job = await asyncio.to_thread(self.repository.claimJob)
                if job is not None:
                    await self.processJob(job)
                    continue
            except DocumentPersistenceError:
                logger.warning("fila_ingestao_indisponivel")
            await waitForEvent(self.stopRequested, IDLE_SECONDS)

    async def requeueOutdated(self) -> None:
        # A configuração só muda com o reinício, então basta uma execução bem-sucedida por processo.
        count = await asyncio.to_thread(self.repository.requeueOutdated, self.preparation.specification)
        self.outdatedRequeued = True
        if count:
            logger.info("trabalhos_reenfileirados quantidade=%d", count)

    async def processJob(self, job: ClaimedIngestionJob) -> None:
        started = monotonic()
        finished = asyncio.Event()
        heartbeat = asyncio.create_task(self.maintainLease(job, finished))
        logger.info("ingestao_iniciada job_id=%d tentativa=%d", job.jobId, job.attempt)

        try:
            try:
                prepared = await asyncio.to_thread(self.preparation.prepare, job)
            except DocumentExtractionError:
                await self.recordFailure(job, "documento_invalido", retryable=False)
            except Exception:
                await self.recordFailure(job, "falha_processamento", retryable=True)
            else:
                # A gravação verifica novamente a reserva, inclusive após uma queda de conexão.
                if await asyncio.to_thread(self.repository.completePreparation, job, prepared):
                    logger.info(
                        "ingestao_preparada job_id=%d trechos=%d duracao_s=%.2f",
                        job.jobId, len(prepared.chunks), monotonic() - started,
                    )
        finally:
            finished.set()
            await heartbeat

    async def recordFailure(self, job: ClaimedIngestionJob, code: str, retryable: bool) -> None:
        if await asyncio.to_thread(self.repository.recordFailure, job, code, retryable):
            logger.warning("ingestao_falhou job_id=%d tentativa=%d codigo=%s", job.jobId, job.attempt, code)

    async def maintainLease(self, job: ClaimedIngestionJob, finished: asyncio.Event) -> None:
        while not finished.is_set():
            await waitForEvent(finished, HEARTBEAT_SECONDS)
            if finished.is_set():
                return
            try:
                if not await asyncio.to_thread(self.repository.renewLease, job):
                    logger.warning("reserva_ingestao_expirada job_id=%d tentativa=%d", job.jobId, job.attempt)
                    return
            except DocumentPersistenceError:
                logger.warning("reserva_ingestao_indisponivel job_id=%d tentativa=%d", job.jobId, job.attempt)
