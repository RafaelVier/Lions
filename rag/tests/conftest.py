import os
from collections.abc import Iterator
from contextlib import ExitStack
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy.engine import Engine
from sqlalchemy.schema import CreateSchema, DropSchema

from ragservice.infrastructure.config.settings import RagSettings
from ragservice.infrastructure.persistence.database import createDatabaseEngine

RUN_MODEL_TESTS_VARIABLE = "RAG_RUN_MODEL_TESTS"


@pytest.fixture
def indexDirectory() -> Iterator[Path]:
    with TemporaryDirectory(prefix="lions-rag-faiss-") as directory:
        yield Path(directory)


@pytest.fixture
def alembicConfig() -> Config:
    return Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))


def dropTestSchema(engine: Engine, schemaName: str) -> None:
    with engine.begin() as connection:
        connection.execute(DropSchema(schemaName, cascade=True))


@pytest.fixture
def postgresEngine(
    monkeypatch: pytest.MonkeyPatch, request: pytest.FixtureRequest, alembicConfig: Config,
) -> Iterator[Engine]:
    databaseUrl = os.environ.get("RAG_TEST_DATABASE_URL")
    if not databaseUrl:
        pytest.skip("Defina RAG_TEST_DATABASE_URL para rodar com PostgreSQL.")

    schemaName = f"rag_test_{uuid4().hex}"
    with ExitStack() as cleanup:
        baseEngine = createDatabaseEngine(RagSettings(databaseUrl=databaseUrl))
        cleanup.callback(baseEngine.dispose)
        with baseEngine.begin() as connection:
            connection.execute(CreateSchema(schemaName))
        cleanup.callback(dropTestSchema, baseEngine, schemaName)

        testUrl = baseEngine.url.update_query_dict({"options": f"-csearch_path={schemaName}"})
        isolatedUrl = testUrl.render_as_string(hide_password=False)
        engine = createDatabaseEngine(RagSettings(databaseUrl=isolatedUrl))
        cleanup.callback(engine.dispose)

        monkeypatch.setenv("RAG_DATABASE_URL", isolatedUrl)
        command.upgrade(alembicConfig, getattr(request, "param", "head"))
        yield engine


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line("markers", "model: testes que carregam o modelo real de embeddings")


def pytest_collection_modifyitems(config: pytest.Config, items: list[pytest.Item]) -> None:
    if os.environ.get(RUN_MODEL_TESTS_VARIABLE) == "1":
        return

    skipModel = pytest.mark.skip(reason=f"Defina {RUN_MODEL_TESTS_VARIABLE}=1 para usar o modelo real.")
    for item in items:
        if "model" in item.keywords:
            item.add_marker(skipModel)
