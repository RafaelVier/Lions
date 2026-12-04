from ragservice.application.service.answerService import AnswerService
from ragservice.application.service.searchService import SearchService
from ragservice.infrastructure.config.settings import RagSettings
from ragservice.infrastructure.generation.openRouterGenerationAdapter import OpenRouterGenerationAdapter


def createGenerationAdapter(settings: RagSettings) -> OpenRouterGenerationAdapter:
    if not settings.searchEnabled:
        raise RuntimeError("Habilite RAG_SEARCH_ENABLED para gerar respostas.")
    apiKey = settings.openRouterApiKey.get_secret_value().strip() if settings.openRouterApiKey is not None else ""
    if not apiKey:
        raise RuntimeError("Configure RAG_OPENROUTER_API_KEY para gerar respostas.")
    model = (settings.generationModel or "").strip()
    if not model:
        raise RuntimeError("Configure RAG_GENERATION_MODEL com o identificador do modelo no OpenRouter.")

    return OpenRouterGenerationAdapter(
        apiKey, model, settings.generationTimeoutSeconds, settings.generationMaxOutputTokens,
        settings.generationTemperature, settings.generationStructuredOutput, settings.generationDataCollection,
    )


def createAnswerService(
    settings: RagSettings, searchService: SearchService, generation: OpenRouterGenerationAdapter,
) -> AnswerService:
    return AnswerService(searchService, generation, settings.answerContextChunks, settings.answerMinScore)
