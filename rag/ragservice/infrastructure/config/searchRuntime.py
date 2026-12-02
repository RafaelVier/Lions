from dataclasses import asdict
from pathlib import Path

from sqlalchemy.engine import Engine

from ragservice.application.service.indexPublisher import IndexPublisher
from ragservice.application.service.searchService import SearchService
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.infrastructure.config.embeddingRuntime import EmbeddingRuntime
from ragservice.infrastructure.config.serviceTokens import hasDistinctServiceToken, serviceTokenBytes
from ragservice.infrastructure.config.settings import RagSettings
from ragservice.infrastructure.index.faissIndexStorage import FaissIndexStorage
from ragservice.infrastructure.persistence.postgresSearchRepository import PostgresSearchRepository


def searchIndexDirectory(settings: RagSettings) -> Path:
    if not hasDistinctServiceToken(serviceTokenBytes(settings.queryToken), serviceTokenBytes(settings.adminToken)):
        raise RuntimeError("Configure RAG_QUERY_TOKEN com um valor distinto do token administrativo.")
    directory = settings.faissIndexDir
    if directory is None or not directory.is_absolute():
        raise RuntimeError("Configure RAG_FAISS_INDEX_DIR com o caminho absoluto do índice FAISS.")
    return directory


def createSearchRuntime(engine: Engine, directory: Path, runtime: EmbeddingRuntime) -> tuple[IndexPublisher, SearchService]:
    repository = PostgresSearchRepository(engine)
    try:
        repository.readCatalog()
    except DocumentPersistenceError:
        raise RuntimeError("Busca indisponível. Confira o PostgreSQL e a migração 0003.") from None
    publisher = IndexPublisher(repository, FaissIndexStorage(directory), asdict(runtime.specification))
    return publisher, SearchService(repository, publisher.snapshot, runtime.adapter)
