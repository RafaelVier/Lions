import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from ragservice.application.service.searchService import (
    DEFAULT_TOP_K, MAX_QUESTION_LENGTH, MAX_TOP_K, InvalidSearchQuery, SearchService,
)
from ragservice.domain.entity.search import SearchMatch
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.domain.port.searchIndexPort import SearchIndexError
from ragservice.infrastructure.config.settings import RagSettings
from ragservice.infrastructure.http.apiErrors import ErrorResponse, apiError
from ragservice.infrastructure.http.serviceAuthentication import requireServiceToken


class SearchRequest(BaseModel):
    question: str = Field(min_length=1, max_length=MAX_QUESTION_LENGTH)
    topK: int = Field(default=DEFAULT_TOP_K, strict=True, ge=1, le=MAX_TOP_K)


class SearchResponse(BaseModel):
    matches: list[SearchMatch]


logger = logging.getLogger(__name__)
queryBearer = HTTPBearer(scheme_name="QueryBearer", auto_error=False)
router = APIRouter(
    prefix="/api/v1/busca",
    tags=["Busca"],
    responses={
        401: {"model": ErrorResponse, "description": "Credencial inválida ou ausente"},
        403: {"model": ErrorResponse, "description": "Credencial sem permissão de busca"},
        422: {"model": ErrorResponse, "description": "Dados inválidos"},
        503: {"model": ErrorResponse, "description": "Busca indisponível"},
    },
)


def searchUnavailable() -> HTTPException:
    return apiError(503, "search_unavailable", "A busca de trechos está indisponível.")


def requireSearchService(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Security(queryBearer)],
) -> SearchService:
    settings: RagSettings = request.app.state.ragSettings
    requireServiceToken(
        request, credentials, settings.queryToken, settings.adminToken, searchUnavailable(),
        "A credencial não tem permissão de busca.",
    )
    service: SearchService | None = request.app.state.searchService
    if service is None:
        raise searchUnavailable()
    return service


@router.post("", response_model=SearchResponse)
def searchDocuments(body: SearchRequest, service: Annotated[SearchService, Depends(requireSearchService)]) -> SearchResponse:
    try:
        return SearchResponse(matches=service.search(body.question, body.topK))
    except InvalidSearchQuery as error:
        raise apiError(422, "invalid_search", str(error)) from None
    except (SearchIndexError, DocumentPersistenceError):
        logger.warning("Falha ao consultar os trechos do RAG.")
        raise searchUnavailable() from None
