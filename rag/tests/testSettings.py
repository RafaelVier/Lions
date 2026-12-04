from pathlib import Path

import pytest
from pydantic import ValidationError

from ragservice.infrastructure.config.settings import RagSettings


@pytest.fixture(autouse=True)
def clearRagEnvironment(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in [
        "RAG_EMBEDDING_MODEL_NAME",
        "RAG_EMBEDDING_MODEL_REVISION",
        "RAG_EMBEDDING_CACHE_DIR",
        "RAG_EMBEDDING_BATCH_SIZE",
        "RAG_CHUNK_MAX_TOKENS",
        "RAG_CHUNK_OVERLAP_TOKENS",
        "RAG_DATABASE_URL",
        "RAG_INGESTION_ENABLED",
        "RAG_GENERATION_ENABLED",
        "RAG_OPENROUTER_API_KEY",
        "RAG_GENERATION_MODEL",
        "RAG_GENERATION_TIMEOUT_SECONDS",
        "RAG_GENERATION_MAX_OUTPUT_TOKENS",
        "RAG_GENERATION_TEMPERATURE",
        "RAG_GENERATION_STRUCTURED_OUTPUT",
        "RAG_GENERATION_DATA_COLLECTION",
        "RAG_ANSWER_CONTEXT_CHUNKS",
        "RAG_ANSWER_MIN_SCORE",
    ]:
        monkeypatch.delenv(name, raising=False)


def testUsesDefaultValues() -> None:
    settings = RagSettings()

    assert settings.embeddingModelName == "intfloat/multilingual-e5-small"
    assert len(settings.embeddingModelRevision) == 40
    assert settings.embeddingCacheDir is None
    assert settings.embeddingBatchSize == 32
    assert settings.chunkMaxTokens == 350
    assert settings.chunkOverlapTokens == 60
    assert settings.databaseUrl is None
    assert settings.ingestionEnabled is False


def testEnablesIngestionFromEnvironment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RAG_INGESTION_ENABLED", "true")
    assert RagSettings().ingestionEnabled is True


def testReadsEnvironmentVariables(monkeypatch: pytest.MonkeyPatch) -> None:
    cacheDir = Path("dados") / "modelos"
    monkeypatch.setenv("RAG_EMBEDDING_CACHE_DIR", str(cacheDir))
    monkeypatch.setenv("RAG_EMBEDDING_BATCH_SIZE", "8")
    monkeypatch.setenv("RAG_CHUNK_MAX_TOKENS", "200")
    monkeypatch.setenv("RAG_CHUNK_OVERLAP_TOKENS", "20")

    settings = RagSettings()

    assert settings.embeddingCacheDir == cacheDir
    assert settings.embeddingBatchSize == 8
    assert settings.chunkMaxTokens == 200
    assert settings.chunkOverlapTokens == 20


def testReadsDatabaseUrlAsSecret(monkeypatch: pytest.MonkeyPatch) -> None:
    databaseUrl = "postgresql://rag:senha-ficticia@localhost/rag"
    monkeypatch.setenv("RAG_DATABASE_URL", databaseUrl)

    settings = RagSettings()

    assert settings.databaseUrl is not None
    assert settings.databaseUrl.get_secret_value() == databaseUrl
    assert "senha-ficticia" not in repr(settings)


def testAcceptsFieldNames() -> None:
    settings = RagSettings(chunkMaxTokens=100, chunkOverlapTokens=10)

    assert settings.chunkMaxTokens == 100
    assert settings.chunkOverlapTokens == 10


@pytest.mark.parametrize(
    "values",
    [
        {"embeddingBatchSize": 0},
        {"chunkMaxTokens": 0},
        {"chunkOverlapTokens": -1},
        {"chunkMaxTokens": 50, "chunkOverlapTokens": 50},
        {"embeddingModelName": ""},
        {"generationTimeoutSeconds": 0},
        {"generationMaxOutputTokens": 0},
        {"generationTemperature": 2.5},
        {"generationDataCollection": "talvez"},
        {"answerContextChunks": 0},
        {"answerContextChunks": 21},
        {"answerMinScore": 1.5},
    ],
)
def testRejectsInvalidValues(values: dict) -> None:
    with pytest.raises(ValidationError):
        RagSettings(**values)


def testUsesConservativeGenerationDefaults() -> None:
    settings = RagSettings()

    assert settings.generationEnabled is False
    assert settings.openRouterApiKey is None
    assert settings.generationModel is None
    assert settings.generationTimeoutSeconds == 30
    assert settings.generationMaxOutputTokens == 1024
    assert settings.generationTemperature == 0.2
    assert settings.generationStructuredOutput is True
    assert settings.generationDataCollection == "deny"
    assert settings.answerContextChunks == 5
    assert settings.answerMinScore == 0.0


def testReadsGenerationFromEnvironment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RAG_GENERATION_ENABLED", "true")
    monkeypatch.setenv("RAG_OPENROUTER_API_KEY", "chave-ficticia")
    monkeypatch.setenv("RAG_GENERATION_MODEL", "vendor/modelo:free")
    monkeypatch.setenv("RAG_GENERATION_STRUCTURED_OUTPUT", "false")
    monkeypatch.setenv("RAG_GENERATION_DATA_COLLECTION", "allow")

    settings = RagSettings()

    assert settings.generationEnabled is True
    assert settings.openRouterApiKey is not None
    assert settings.openRouterApiKey.get_secret_value() == "chave-ficticia"
    assert "chave-ficticia" not in repr(settings)
    assert settings.generationModel == "vendor/modelo:free"
    assert settings.generationStructuredOutput is False
    assert settings.generationDataCollection == "allow"
