import numpy as np
import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError

from ragservice.domain.entity.documentChunk import DocumentChunk
from ragservice.domain.entity.ingestion import ClaimedIngestionJob, PreparedDocument, PreparationSpec
from ragservice.infrastructure.persistence.postgresDocumentRepository import PostgresDocumentRepository
from ragservice.infrastructure.persistence.postgresIngestionRepository import PostgresIngestionRepository


@pytest.mark.parametrize("postgresEngine", ["0002"], indirect=True)
def testUpgradesPreparedDocumentWithoutActivatingIt(postgresEngine: Engine, alembicConfig: Config) -> None:
    documents = PostgresDocumentRepository(postgresEngine)
    registration = documents.registerDocument("Guia", "guia.txt", b"texto")
    # A reserva atual consulta colunas de revisões posteriores, então o trabalho é reservado direto no banco.
    with postgresEngine.begin() as connection:
        connection.execute(text(
            "UPDATE ingestion_jobs SET status = 'processando', attempt_count = 1, "
            "lease_expires_at = now() + interval '60 seconds'"
        ))
    ingestion = PostgresIngestionRepository(postgresEngine)
    job = ClaimedIngestionJob(registration.jobId, registration.versionId, "guia.txt", b"texto", 1)
    vector = np.eye(1, 384, dtype=np.float32)
    prepared = PreparedDocument(
        [DocumentChunk("texto", 0, None, 0, 5, 1)], vector,
        PreparationSpec("e5", "revisao", 350, 60),
    )
    assert ingestion.completePreparation(job, prepared)

    command.upgrade(alembicConfig, "head")

    with postgresEngine.connect() as connection:
        assert connection.execute(text("SELECT active_version_id FROM documents")).scalar_one() is None
        assert connection.execute(text("SELECT count(*) FROM search_index_state")).scalar_one() == 0
        assert connection.execute(text("SELECT embedding FROM document_chunks")).scalar_one() == vector.tobytes()
    status = documents.findDocumentStatus(registration.documentId)
    assert status is not None and status.processingStage == "aguardando_indexacao"


def testRejectsActiveVersionOfAnotherDocument(postgresEngine: Engine) -> None:
    documents = PostgresDocumentRepository(postgresEngine)
    first = documents.registerDocument("Primeiro", "base.txt", b"texto")
    second = documents.registerDocument("Segundo", "base.txt", b"texto")

    with pytest.raises(IntegrityError):
        with postgresEngine.begin() as connection:
            connection.execute(text(
                "UPDATE documents SET active_version_id = :versionId WHERE id = :documentId"
            ), {"versionId": second.versionId, "documentId": first.documentId})
