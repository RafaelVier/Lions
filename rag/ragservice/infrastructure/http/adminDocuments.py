from collections.abc import AsyncIterator
from hmac import compare_digest
import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Request, Response, Security
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
from python_multipart.multipart import parse_options_header
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartException, MultiPartParser

from ragservice.application.service.documentRegistrationService import DocumentRegistrationError, DocumentRegistrationService
from ragservice.domain.documentLimits import MAX_DOCUMENT_SIZE_BYTES
from ragservice.domain.entity.documentRegistration import DocumentRegistration
from ragservice.domain.entity.documentStatus import DocumentStatus
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError, DocumentRepositoryPort
from ragservice.infrastructure.config.settings import RagSettings
from ragservice.infrastructure.extraction.documentFormat import (
    InvalidDocumentFormat,
    UnsupportedDocumentFormat,
    validateDocumentFormat,
)


class ErrorDetail(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    detail: ErrorDetail


logger = logging.getLogger(__name__)
adminBearer = HTTPBearer(scheme_name="AdminBearer", auto_error=False)
router = APIRouter(
    prefix="/api/v1/admin/documentos",
    tags=["Documentos"],
    responses={
        401: {"model": ErrorResponse, "description": "Credencial inválida ou ausente"},
        403: {"model": ErrorResponse, "description": "Credencial sem permissão administrativa"},
        422: {"model": ErrorResponse, "description": "Dados inválidos"},
        503: {"model": ErrorResponse, "description": "Administração indisponível"},
    },
)


def apiError(statusCode: int, code: str, message: str, headers: dict[str, str] | None = None) -> HTTPException:
    return HTTPException(status_code=statusCode, detail={"code": code, "message": message}, headers=headers)


def adminUnavailable() -> HTTPException:
    return apiError(503, "admin_unavailable", "A administração de documentos está indisponível.")


def requireAdminRepository(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Security(adminBearer)],
) -> DocumentRepositoryPort:
    settings: RagSettings = request.app.state.ragSettings
    adminToken = settings.adminToken.get_secret_value().encode() if settings.adminToken is not None else b""
    queryToken = settings.queryToken.get_secret_value().encode() if settings.queryToken is not None else b""
    if not adminToken.strip() or compare_digest(adminToken, queryToken):
        raise adminUnavailable()

    if credentials is None or len(request.headers.getlist("authorization")) != 1:
        raise apiError(401, "unauthorized", "Informe um token Bearer válido.", {"WWW-Authenticate": "Bearer"})

    suppliedToken = credentials.credentials.encode()
    if not compare_digest(suppliedToken, adminToken):
        if queryToken.strip() and compare_digest(suppliedToken, queryToken):
            raise apiError(403, "forbidden", "A credencial não tem permissão administrativa.")
        raise apiError(401, "unauthorized", "Informe um token Bearer válido.", {"WWW-Authenticate": "Bearer"})

    repository: DocumentRepositoryPort | None = request.app.state.documentRepository
    if repository is None:
        raise adminUnavailable()
    return repository


AdminRepository = Annotated[DocumentRepositoryPort, Depends(requireAdminRepository)]
MAX_MULTIPART_OVERHEAD_BYTES = 64 * 1024
MAX_UPLOAD_BODY_BYTES = MAX_DOCUMENT_SIZE_BYTES + MAX_MULTIPART_OVERHEAD_BYTES


class DocumentMultipartParser(MultiPartParser):
    def __init__(self, request: Request) -> None:
        super().__init__(
            request.headers, self.readBody(request), max_files=1, max_fields=1, max_part_size=MAX_UPLOAD_BODY_BYTES,
        )
        self.bodySize = 0
        self.completed = False

    async def readBody(self, request: Request) -> AsyncIterator[bytes]:
        async for chunk in request.stream():
            self.bodySize += len(chunk)
            if self.bodySize > MAX_UPLOAD_BODY_BYTES:
                raise uploadTooLarge()
            yield chunk

    def on_end(self) -> None:
        self.completed = True


def uploadTooLarge() -> HTTPException:
    return apiError(413, "upload_too_large", "O envio excede o limite de 5 MiB por arquivo ou a margem do formulário.")


async def readDocumentUpload(request: Request) -> tuple[str, str, bytes]:
    mediaType, _ = parse_options_header(request.headers.get("content-type", ""))
    if mediaType.lower() != b"multipart/form-data":
        raise apiError(415, "unsupported_media_type", "Envie o documento como multipart/form-data.")

    parser = DocumentMultipartParser(request)
    try:
        form = await parser.parse()
    except MultiPartException:
        raise apiError(400, "invalid_multipart", "O formulário multipart é inválido.") from None

    try:
        if not parser.completed:
            raise apiError(400, "invalid_multipart", "O formulário multipart está incompleto.")
        title = form.get("title")
        file = form.get("file")
        if len(form) != 2 or not isinstance(title, str) or not isinstance(file, UploadFile):
            raise apiError(422, "invalid_document", "Informe o título e um arquivo.")

        content = await file.read(MAX_DOCUMENT_SIZE_BYTES + 1)
        if len(content) > MAX_DOCUMENT_SIZE_BYTES or parser.bodySize - len(content) > MAX_MULTIPART_OVERHEAD_BYTES:
            raise uploadTooLarge()
        if not file.filename or not file.filename.strip() or not content:
            raise apiError(422, "invalid_document", "Informe um arquivo com nome e conteúdo.")

        return title, file.filename, content
    finally:
        await form.close()


@router.post(
    "",
    status_code=202,
    response_model=DocumentRegistration,
    responses={
        202: {"headers": {"Location": {"description": "Rota de consulta do documento", "schema": {"type": "string"}}}},
        400: {"model": ErrorResponse},
        413: {"model": ErrorResponse},
        415: {"model": ErrorResponse},
    },
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "multipart/form-data": {
                    "schema": {
                        "type": "object",
                        "required": ["title", "file"],
                        "properties": {
                            "title": {"type": "string"},
                            "file": {"type": "string", "format": "binary"},
                        },
                    },
                },
            },
        },
    },
)
async def postDocument(request: Request, response: Response, repository: AdminRepository) -> DocumentRegistration:
    title, fileName, content = await readDocumentUpload(request)
    service = DocumentRegistrationService(repository)
    try:
        await run_in_threadpool(validateDocumentFormat, fileName, content)
        registration = await run_in_threadpool(service.registerDocument, title, fileName, content)
    except UnsupportedDocumentFormat as error:
        raise apiError(415, "unsupported_document_format", str(error)) from None
    except (InvalidDocumentFormat, DocumentRegistrationError) as error:
        raise apiError(422, "invalid_document", str(error)) from None

    response.headers["Location"] = request.url_for("getDocument", id=registration.documentId).path
    return registration


@router.get(
    "/{id}", response_model=DocumentStatus, response_model_exclude_none=True, responses={404: {"model": ErrorResponse}},
)
def getDocument(id: Annotated[int, Path(gt=0, le=2**63 - 1)], repository: AdminRepository) -> DocumentStatus:
    document = repository.findDocumentStatus(id)
    if document is None:
        raise apiError(404, "document_not_found", "Documento não encontrado.")
    return document


async def handleDocumentPersistenceError(request: Request, error: DocumentPersistenceError) -> JSONResponse:
    logger.warning("Falha de persistência no banco do RAG.")
    unavailable = adminUnavailable()
    return JSONResponse(status_code=unavailable.status_code, content={"detail": unavailable.detail})


async def handleRequestValidationError(request: Request, error: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={"detail": {"code": "invalid_request", "message": "Os dados da requisição são inválidos."}},
    )
