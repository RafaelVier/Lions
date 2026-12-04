import json
import logging

import httpx
import pytest

from ragservice.domain.entity.answer import GenerationRequest
from ragservice.domain.port.generationPort import GenerationError, GenerationRateLimitError, GenerationTimeoutError
from ragservice.infrastructure.generation.openRouterGenerationAdapter import (
    OPENROUTER_CHAT_URL, OpenRouterGenerationAdapter,
)


REQUEST = GenerationRequest("Regras", "Pergunta: Quando?", {"type": "object"})
CONTENT = '{"fundamentada": true, "resposta": "Às terças.", "fontes": ["T1"]}'


def completion(content: str | None = CONTENT, finishReason: str | None = "stop") -> dict:
    return {"model": "vendor/modelo:free", "choices": [{
        "finish_reason": finishReason, "message": {"role": "assistant", "content": content},
    }]}


def createAdapter(handler, structuredOutput: bool = True, dataCollection: str = "deny") -> OpenRouterGenerationAdapter:
    return OpenRouterGenerationAdapter(
        " chave-teste ", " vendor/modelo:free ", 30, 700, 0.2, structuredOutput, dataCollection,
        httpx.MockTransport(handler),
    )


def testSendsConfiguredModelAndStructuredOutput() -> None:
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(200, json=completion())

    assert createAdapter(handler).generate(REQUEST) == CONTENT
    request, = requests
    assert str(request.url) == OPENROUTER_CHAT_URL
    assert request.headers["authorization"] == "Bearer chave-teste"
    assert json.loads(request.content) == {
        "model": "vendor/modelo:free",
        "messages": [{"role": "system", "content": "Regras"}, {"role": "user", "content": "Pergunta: Quando?"}],
        "max_completion_tokens": 700,
        "temperature": 0.2,
        "provider": {"data_collection": "deny", "require_parameters": True},
        "response_format": {"type": "json_schema", "json_schema": {
            "name": "resposta_fundamentada", "strict": True, "schema": {"type": "object"},
        }},
    }


def testOmitsStructuredOutputForModelsWithoutSupport() -> None:
    bodies: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        bodies.append(json.loads(request.content))
        return httpx.Response(200, json=completion())

    createAdapter(handler, structuredOutput=False, dataCollection="allow").generate(REQUEST)
    assert "response_format" not in bodies[0]
    assert bodies[0]["provider"] == {"data_collection": "allow", "require_parameters": False}


@pytest.mark.parametrize("status, body, expected", [
    (429, {"error": {"code": 429, "message": "Rate limit exceeded"}}, GenerationRateLimitError),
    (408, {"error": {"code": 408, "message": "Timeout"}}, GenerationTimeoutError),
    (401, {"error": {"code": 401, "message": "Invalid key"}}, GenerationError),
    (402, {"error": {"code": 402, "message": "Insufficient credits"}}, GenerationError),
    (503, {"error": {"code": 503, "message": "No provider"}}, GenerationError),
    (502, "erro", GenerationError),
    (200, {"error": {"code": 429, "message": "Upstream rate limit"}}, GenerationRateLimitError),
    (200, {"choices": [{"finish_reason": "error", "error": {"code": 502, "message": "falhou"}}]}, GenerationError),
    (200, completion(finishReason="length"), GenerationError),
    (200, completion(content=None), GenerationError),
    (200, completion(content="  "), GenerationError),
    (200, {"choices": []}, GenerationError),
])
def testTranslatesProviderFailures(status: int, body, expected: type[GenerationError]) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if isinstance(body, str):
            return httpx.Response(status, text=body)
        return httpx.Response(status, json=body)

    with pytest.raises(expected) as raised:
        createAdapter(handler).generate(REQUEST)
    assert "chave-teste" not in str(raised.value)


@pytest.mark.parametrize("failure, expected", [
    (httpx.ReadTimeout("lento"), GenerationTimeoutError),
    (httpx.ConnectError("recusado"), GenerationError),
])
def testTranslatesTransportFailures(failure: Exception, expected: type[GenerationError]) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise failure

    with pytest.raises(expected):
        createAdapter(handler).generate(REQUEST)


def testLogsProviderDiagnosisWithoutPromptOrKey(caplog: pytest.LogCaptureFixture) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(404, json={"error": {
            "code": 404, "message": "No endpoints found that support response_format",
            "metadata": {"error_type": "provider_unavailable"},
        }})

    with caplog.at_level(logging.WARNING), pytest.raises(GenerationError):
        createAdapter(handler).generate(REQUEST)
    assert "response_format" in caplog.text and "provider_unavailable" in caplog.text
    assert "chave-teste" not in caplog.text and "Pergunta" not in caplog.text


@pytest.mark.parametrize("apiKey, model", [("", "vendor/modelo"), ("chave", " ")])
def testRequiresKeyAndModel(apiKey: str, model: str) -> None:
    with pytest.raises(GenerationError):
        OpenRouterGenerationAdapter(apiKey, model, 30, 700, 0.2, True, "deny")
