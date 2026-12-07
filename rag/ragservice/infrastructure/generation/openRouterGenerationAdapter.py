import logging
from typing import Any, Literal

import httpx

from ragservice.domain.entity.answer import GenerationRequest
from ragservice.domain.port.generationPort import (
    GenerationError, GenerationPort, GenerationRateLimitError, GenerationTimeoutError,
)


OPENROUTER_CHAT_URL = "https://openrouter.ai/api/v1/chat/completions"
CONNECT_TIMEOUT_SECONDS = 10.0
MAX_LOGGED_MESSAGE_LENGTH = 200

logger = logging.getLogger(__name__)


class OpenRouterGenerationAdapter(GenerationPort):

    def __init__(
        self, apiKey: str, model: str, timeoutSeconds: float, maxOutputTokens: int, temperature: float,
        structuredOutput: bool, dataCollection: Literal["allow", "deny"], transport: httpx.BaseTransport | None = None,
    ) -> None:
        if not apiKey.strip() or not model.strip():
            raise GenerationError("Configure a chave e o modelo do OpenRouter.")

        self.model = model.strip()
        self.maxOutputTokens = maxOutputTokens
        self.temperature = temperature
        self.structuredOutput = structuredOutput
        self.dataCollection = dataCollection
        # O transporte repete somente falhas de conexão, antes de a requisição chegar ao provedor.
        self.client = httpx.Client(
            transport=transport or httpx.HTTPTransport(retries=1),
            timeout=httpx.Timeout(timeoutSeconds, connect=min(timeoutSeconds, CONNECT_TIMEOUT_SECONDS)),
            headers={"Authorization": f"Bearer {apiKey.strip()}", "X-OpenRouter-Title": "Lions RAG"},
        )

    def close(self) -> None:
        self.client.close()

    def generate(self, request: GenerationRequest) -> str:
        payload: dict[str, Any] = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": request.instructions},
                {"role": "user", "content": request.content},
            ],
            # Com require_parameters, o provedor precisa declarar cada parâmetro; quase todos declaram max_tokens.
            "max_tokens": self.maxOutputTokens,
            "temperature": self.temperature,
            "provider": {"data_collection": self.dataCollection, "require_parameters": self.structuredOutput},
        }
        if self.structuredOutput:
            payload["response_format"] = {
                "type": "json_schema",
                "json_schema": {"name": "resposta_fundamentada", "strict": True, "schema": request.responseSchema},
            }

        try:
            response = self.client.post(OPENROUTER_CHAT_URL, json=payload)
        except httpx.TimeoutException:
            raise GenerationTimeoutError("O provedor de geração não respondeu a tempo.") from None
        except httpx.HTTPError:
            raise GenerationError("Não foi possível contatar o provedor de geração.") from None
        return readContent(response)


def readContent(response: httpx.Response) -> str:
    try:
        body = response.json()
    except ValueError:
        body = None

    # O OpenRouter também informa falhas da geração dentro de respostas 200.
    error = body.get("error") if isinstance(body, dict) else None
    choices = body.get("choices") if isinstance(body, dict) else None
    choice = choices[0] if isinstance(choices, list) and choices and isinstance(choices[0], dict) else {}
    error = error or choice.get("error")
    if response.is_error or error is not None:
        raise providerError(response.status_code, error)

    message = choice.get("message")
    content = message.get("content") if isinstance(message, dict) else None
    finishReason = choice.get("finish_reason")
    if not isinstance(content, str) or not content.strip() or finishReason not in ("stop", None):
        logger.warning("O OpenRouter não concluiu a geração (finish_reason=%s).", finishReason)
        raise GenerationError("O provedor de geração não concluiu a resposta.")
    return content


def providerError(statusCode: int, error: Any) -> GenerationError:
    details = error if isinstance(error, dict) else {}
    metadata = details.get("metadata") if isinstance(details.get("metadata"), dict) else {}
    code = details.get("code") if isinstance(details.get("code"), int) else statusCode
    message = details.get("message") if isinstance(details.get("message"), str) else ""
    logger.warning(
        "O OpenRouter recusou a geração (HTTP %s, código %s, tipo %s): %s",
        statusCode, code, metadata.get("error_type"), message[:MAX_LOGGED_MESSAGE_LENGTH],
    )
    if code == 429:
        return GenerationRateLimitError("O limite de uso do provedor de geração foi atingido.")
    if code in (408, 524):
        return GenerationTimeoutError("O provedor de geração não respondeu a tempo.")
    return GenerationError("O provedor de geração está indisponível.")
