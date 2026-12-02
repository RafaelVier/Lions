from hmac import compare_digest
import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Request, Security
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from ragservice.domain.entity.documentStatus import DocumentStatus
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError, DocumentRepositoryPort
from ragservice.infrastructure.config.settings import RagSettings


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


@router.get("/{id}", response_model=DocumentStatus, responses={404: {"model": ErrorResponse}})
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
