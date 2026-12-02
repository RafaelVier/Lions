import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.infrastructure.config.settings import RagSettings
from ragservice.infrastructure.http.adminDocuments import (
    handleDocumentPersistenceError,
    handleRequestValidationError,
    router as adminDocumentsRouter,
)
from ragservice.infrastructure.persistence.database import DatabaseConfigurationError, createDatabaseEngine
from ragservice.infrastructure.persistence.postgresDocumentRepository import PostgresDocumentRepository


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    settings = RagSettings()
    application.state.ragSettings = settings
    try:
        engine = createDatabaseEngine(settings)
    except DatabaseConfigurationError:
        engine = None

    application.state.documentRepository = PostgresDocumentRepository(engine) if engine is not None else None
    worker = None
    workerTask = None
    try:
        if settings.ingestionEnabled:
            if engine is None:
                raise RuntimeError("Configure RAG_DATABASE_URL para habilitar a ingestão.")
            from ragservice.infrastructure.config.ingestionRuntime import createIngestionWorker

            worker = await asyncio.to_thread(createIngestionWorker, settings, engine)
            workerTask = asyncio.create_task(worker.run())
        yield
    finally:
        try:
            if worker is not None and workerTask is not None:
                worker.stop()
                await workerTask
        finally:
            if engine is not None:
                engine.dispose()


app = FastAPI(title="Lions RAG", lifespan=lifespan)
app.include_router(adminDocumentsRouter)
app.add_exception_handler(DocumentPersistenceError, handleDocumentPersistenceError)
app.add_exception_handler(RequestValidationError, handleRequestValidationError)


@app.get("/health/live")
def live() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/ready", status_code=status.HTTP_503_SERVICE_UNAVAILABLE)
def ready() -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"status": "not_ready"},
    )
