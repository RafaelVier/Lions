import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import TYPE_CHECKING

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.infrastructure.config.settings import RagSettings
from ragservice.infrastructure.http.adminDocuments import (
    handleDocumentPersistenceError,
    handleRequestValidationError,
    router as adminDocumentsRouter,
)
from ragservice.infrastructure.http.answerQuestions import router as answerQuestionsRouter
from ragservice.infrastructure.http.searchDocuments import router as searchDocumentsRouter
from ragservice.infrastructure.persistence.database import DatabaseConfigurationError, createDatabaseEngine
from ragservice.infrastructure.persistence.postgresDocumentRepository import PostgresDocumentRepository

if TYPE_CHECKING:
    from ragservice.application.service.indexPublisher import IndexPublisher
    from ragservice.application.service.ingestionWorker import IngestionWorker
    from ragservice.infrastructure.generation.openRouterGenerationAdapter import OpenRouterGenerationAdapter


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    settings = RagSettings()
    application.state.ragSettings = settings
    try:
        engine = createDatabaseEngine(settings)
    except DatabaseConfigurationError:
        engine = None

    application.state.documentRepository = PostgresDocumentRepository(engine) if engine is not None else None
    application.state.searchService = None
    application.state.answerService = None
    generation: OpenRouterGenerationAdapter | None = None
    workers: list[IngestionWorker | IndexPublisher] = []
    tasks: list[asyncio.Task[None]] = []
    try:
        if settings.generationEnabled:
            from ragservice.infrastructure.config.generationRuntime import createGenerationAdapter

            generation = createGenerationAdapter(settings)
        if settings.ingestionEnabled or settings.searchEnabled:
            if engine is None:
                raise RuntimeError("Configure RAG_DATABASE_URL para habilitar a ingestão ou a busca.")

            from ragservice.infrastructure.config.embeddingRuntime import createEmbeddingRuntime

            indexDirectory = None
            if settings.searchEnabled:
                from ragservice.infrastructure.config.searchRuntime import createSearchRuntime, searchIndexDirectory

                indexDirectory = searchIndexDirectory(settings)
            runtime = await asyncio.to_thread(createEmbeddingRuntime, settings)
            if settings.ingestionEnabled:
                from ragservice.infrastructure.config.ingestionRuntime import createIngestionWorker

                workers.append(await asyncio.to_thread(createIngestionWorker, settings, engine, runtime))
            if indexDirectory is not None:
                publisher, service = await asyncio.to_thread(createSearchRuntime, engine, indexDirectory, runtime)
                workers.append(publisher)
                application.state.searchService = service
                if generation is not None:
                    from ragservice.infrastructure.config.generationRuntime import createAnswerService

                    application.state.answerService = createAnswerService(settings, service, generation)
            tasks = [asyncio.create_task(worker.run()) for worker in workers]
        yield
    finally:
        try:
            for worker in workers:
                worker.stop()
            await asyncio.gather(*tasks, return_exceptions=True)
            for task in tasks:
                task.result()
        finally:
            if generation is not None:
                generation.close()
            if engine is not None:
                engine.dispose()


app = FastAPI(title="Lions RAG", lifespan=lifespan)
app.include_router(adminDocumentsRouter)
app.include_router(searchDocumentsRouter)
app.include_router(answerQuestionsRouter)
app.add_exception_handler(DocumentPersistenceError, handleDocumentPersistenceError)
app.add_exception_handler(RequestValidationError, handleRequestValidationError)


@app.get("/health/live")
def live() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/ready")
def ready(request: Request) -> JSONResponse:
    # Pronto somente com a busca publicada e a geração configurada; o provedor não é consultado aqui.
    service = request.app.state.answerService
    if service is not None and service.isReady():
        return JSONResponse(status_code=status.HTTP_200_OK, content={"status": "ready"})
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"status": "not_ready"},
    )
