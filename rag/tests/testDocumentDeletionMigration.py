import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import text
from sqlalchemy.engine import Engine

from ragservice.infrastructure.persistence.postgresDocumentRepository import PostgresDocumentRepository


@pytest.mark.parametrize("postgresEngine", ["0003"], indirect=True)
def testUpgradesExistingDocumentsAsNotDeleted(postgresEngine: Engine, alembicConfig: Config) -> None:
    registration = PostgresDocumentRepository(postgresEngine).registerDocument("Guia", "guia.txt", b"texto")

    command.upgrade(alembicConfig, "head")

    with postgresEngine.connect() as connection:
        row = connection.execute(text("SELECT id, title, deleted_at FROM documents")).one()
    assert tuple(row) == (registration.documentId, "Guia", None)

    command.downgrade(alembicConfig, "0003")
    with postgresEngine.connect() as connection:
        columns = connection.execute(text(
            "SELECT column_name FROM information_schema.columns "
            "WHERE table_schema = current_schema() AND table_name = 'documents'"
        )).scalars().all()
    assert "deleted_at" not in columns
