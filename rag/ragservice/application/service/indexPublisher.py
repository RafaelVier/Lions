import asyncio
import logging

from ragservice.application.service.ingestionWorker import waitForEvent
from ragservice.domain.entity.search import IndexGeneration, SearchVersion
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.domain.port.searchIndexPort import SearchIndexError, SearchIndexStoragePort, SearchSnapshot
from ragservice.domain.port.searchRepositoryPort import SearchRepositoryPort


INDEX_POLL_SECONDS = 2
logger = logging.getLogger(__name__)


class IndexPublisher:
    def __init__(
        self, repository: SearchRepositoryPort, storage: SearchIndexStoragePort, specification: dict[str, str | int],
    ) -> None:
        self.repository = repository
        self.storage = storage
        self.specification = specification
        self.current: SearchSnapshot | None = None
        self.ignoredCount = 0
        self.stopRequested = asyncio.Event()

    def snapshot(self) -> SearchSnapshot | None:
        return self.current

    def stop(self) -> None:
        self.stopRequested.set()

    async def run(self) -> None:
        lastError = None
        while not self.stopRequested.is_set():
            try:
                await asyncio.to_thread(self.refresh)
                lastError = None
            except (DocumentPersistenceError, SearchIndexError) as error:
                if str(error) != lastError:
                    logger.warning("%s", error)
                    lastError = str(error)
            await waitForEvent(self.stopRequested, INDEX_POLL_SECONDS)

    def refresh(self) -> None:
        catalog = self.repository.readCatalog()
        generation = catalog.generation
        if self.current is not None and self.current.generation != generation:
            self.current = None

        if (
            self.current is None
            and generation is not None
            and generation.preparationSpec == self.specification
            and all(version.preparationSpec == self.specification for version in catalog.activeVersions)
        ):
            ids = self.repository.readChunkIds([version.versionId for version in catalog.activeVersions])
            self.current = self.storage.load(generation, ids)
            if self.current is None:
                self.publish(catalog.activeVersions, generation)
                return

        # Versões de outra configuração ficam fora do índice até a ingestão refazê-las.
        compatible = [version for version in catalog.preparedVersions if version.preparationSpec == self.specification]
        self.reportIgnored(len(catalog.preparedVersions) - len(compatible))
        if self.current is None or compatible != catalog.activeVersions:
            self.publish(compatible, generation)

    def reportIgnored(self, count: int) -> None:
        if count and count != self.ignoredCount:
            logger.warning("versoes_ignoradas_no_indice quantidade=%d", count)
        self.ignoredCount = count

    def publish(self, versions: list[SearchVersion], previous: IndexGeneration | None) -> None:
        if any(version.preparationSpec != self.specification for version in versions):
            raise SearchIndexError("A indexação aguarda vetores compatíveis com a configuração do E5.")
        versionIds = [version.versionId for version in versions]
        vectors = self.repository.readVectors(versionIds)
        if {vector.versionId for vector in vectors} != set(versionIds):
            raise SearchIndexError("Uma versão preparada está sem trechos no PostgreSQL.")

        staged = self.storage.build(vectors, self.specification)
        expected = previous.generationId if previous is not None else None
        # O arquivo já está durável. Se a confirmação do banco falhar, a próxima leitura decide qual geração usar.
        if not self.repository.activate(staged.generation, versions, expected):
            self.storage.discard(staged.generation.generationId)
            return

        self.current = staged
        if previous is not None:
            self.storage.discard(previous.generationId)
        logger.info("indice_publicado geracao=%s trechos=%d", staged.generation.generationId, staged.generation.chunkCount)
