from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class RagSettings(BaseSettings):
    model_config = SettingsConfigDict(frozen=True, validate_by_name=True, validate_by_alias=True)

    embeddingModelName: str = Field(
        default="intfloat/multilingual-e5-small",
        min_length=1,
        alias="RAG_EMBEDDING_MODEL_NAME",
    )
    embeddingModelRevision: str = Field(
        default="614241f622f53c4eeff9890bdc4f31cfecc418b3",
        min_length=1,
        alias="RAG_EMBEDDING_MODEL_REVISION",
    )
    embeddingCacheDir: Path | None = Field(default=None, alias="RAG_EMBEDDING_CACHE_DIR")
    embeddingBatchSize: int = Field(default=32, gt=0, alias="RAG_EMBEDDING_BATCH_SIZE")
    chunkMaxTokens: int = Field(default=350, gt=0, alias="RAG_CHUNK_MAX_TOKENS")
    chunkOverlapTokens: int = Field(default=60, ge=0, alias="RAG_CHUNK_OVERLAP_TOKENS")
    databaseUrl: SecretStr | None = Field(default=None, alias="RAG_DATABASE_URL")
    adminToken: SecretStr | None = Field(default=None, alias="RAG_ADMIN_TOKEN")
    queryToken: SecretStr | None = Field(default=None, alias="RAG_QUERY_TOKEN")
    ingestionEnabled: bool = Field(default=False, alias="RAG_INGESTION_ENABLED")
    searchEnabled: bool = Field(default=False, alias="RAG_SEARCH_ENABLED")
    faissIndexDir: Path | None = Field(default=None, alias="RAG_FAISS_INDEX_DIR")
    generationEnabled: bool = Field(default=False, alias="RAG_GENERATION_ENABLED")
    openRouterApiKey: SecretStr | None = Field(default=None, alias="RAG_OPENROUTER_API_KEY")
    generationModel: str | None = Field(default=None, alias="RAG_GENERATION_MODEL")
    generationTimeoutSeconds: float = Field(default=30.0, gt=0, le=300, alias="RAG_GENERATION_TIMEOUT_SECONDS")
    generationMaxOutputTokens: int = Field(default=1024, gt=0, alias="RAG_GENERATION_MAX_OUTPUT_TOKENS")
    generationTemperature: float = Field(default=0.2, ge=0, le=2, alias="RAG_GENERATION_TEMPERATURE")
    generationStructuredOutput: bool = Field(default=True, alias="RAG_GENERATION_STRUCTURED_OUTPUT")
    generationDataCollection: Literal["allow", "deny"] = Field(default="deny", alias="RAG_GENERATION_DATA_COLLECTION")
    answerContextChunks: int = Field(default=5, ge=1, le=20, alias="RAG_ANSWER_CONTEXT_CHUNKS")
    answerMinScore: float = Field(default=0.0, ge=-1, le=1, alias="RAG_ANSWER_MIN_SCORE")

    @model_validator(mode="after")
    def validateChunking(self) -> "RagSettings":
        if self.chunkOverlapTokens >= self.chunkMaxTokens:
            raise ValueError("A sobreposição deve ser menor que o tamanho máximo do trecho.")
        return self


@lru_cache
def getSettings() -> RagSettings:
    return RagSettings()
