import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from ragservice.application.service.answerService import AnswerService
from ragservice.application.service.searchService import MAX_QUESTION_LENGTH, InvalidSearchQuery
from ragservice.domain.entity.answer import AnswerStatus
from ragservice.domain.entity.search import SearchSource
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.domain.port.generationPort import GenerationError, GenerationRateLimitError, GenerationTimeoutError
from ragservice.domain.port.searchIndexPort import SearchIndexError
from ragservice.infrastructure.config.settings import RagSettings
from ragservice.infrastructure.http.apiErrors import ErrorResponse, apiError
from ragservice.infrastructure.http.serviceAuthentication import requireServiceToken


class AnswerRequest(BaseModel):
    question: str = Field(min_length=1, max_length=MAX_QUESTION_LENGTH)


class AnswerResponse(BaseModel):
    status: AnswerStatus
    answer: str
    sources: list[SearchSource]


logger = logging.getLogger(__name__)
queryBearer = HTTPBearer(scheme_name="QueryBearer", auto_error=False)
router = APIRouter(
    prefix="/api/v1/respostas",
    tags=["Respostas"],
    responses={
        401: {"model": ErrorResponse, "description": "Credencial inválida ou ausente"},
        403: {"model": ErrorResponse, "description": "Credencial sem permissão de consulta"},
        422: {"model": ErrorResponse, "description": "Pergunta inválida"},
        429: {"model": ErrorResponse, "description": "Limite de uso do provedor de geração atingido"},
        503: {"model": ErrorResponse, "description": "Respostas indisponíveis"},
        504: {"model": ErrorResponse, "description": "Provedor de geração sem resposta a tempo"},
    },
)


def answersUnavailable() -> HTTPException:
    return apiError(503, "answer_unavailable", "As respostas estão indisponíveis.")


def requireAnswerService(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Security(queryBearer)],
) -> AnswerService:
    settings: RagSettings = request.app.state.ragSettings
    requireServiceToken(
        request, credentials, settings.queryToken, settings.adminToken, answersUnavailable(),
        "A credencial não tem permissão de consulta.",
    )
    service: AnswerService | None = request.app.state.answerService
    if service is None:
        raise answersUnavailable()
    return service


@router.post("", response_model=AnswerResponse)
def answerQuestion(body: AnswerRequest, service: Annotated[AnswerService, Depends(requireAnswerService)]) -> AnswerResponse:
    try:
        answer = service.answer(body.question)
    except InvalidSearchQuery as error:
        raise apiError(422, "invalid_question", str(error)) from None
    except (SearchIndexError, DocumentPersistenceError):
        logger.warning("Falha ao recuperar os trechos da resposta.")
        raise answersUnavailable() from None
    except GenerationRateLimitError:
        raise apiError(429, "generation_rate_limited", "O limite de uso do provedor de geração foi atingido.") from None
    except GenerationTimeoutError:
        raise apiError(504, "generation_timeout", "O provedor de geração não respondeu a tempo.") from None
    except GenerationError as error:
        logger.warning("Falha ao gerar a resposta: %s", error)
        raise apiError(503, "generation_unavailable", "A geração de respostas está indisponível.") from None
    return AnswerResponse(status=answer.status, answer=answer.answer, sources=answer.sources)
