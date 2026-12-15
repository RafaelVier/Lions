import json
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import asdict

from sqlalchemy import text
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.exc import SQLAlchemyError

from ragservice.domain.entity.ingestion import ClaimedIngestionJob, PreparationSpec, PreparedDocument
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError
from ragservice.domain.port.ingestionRepositoryPort import IngestionRepositoryPort


LEASE_SECONDS = 60
RETRY_DELAYS_SECONDS = (5, 30)
MAX_ATTEMPTS = len(RETRY_DELAYS_SECONDS) + 1
OWNED_JOB = (
    "WHERE id = :jobId AND attempt_count = :attempt AND status = 'processando' "
    "AND prepared_at IS NULL AND lease_expires_at > statement_timestamp()"
)


class PostgresIngestionRepository(IngestionRepositoryPort):
    def __init__(self, engine: Engine) -> None:
        self.engine = engine

    @contextmanager
    def transaction(self) -> Iterator[Connection]:
        try:
            with self.engine.begin() as connection:
                yield connection
        except SQLAlchemyError:
            raise DocumentPersistenceError("Não foi possível acessar a fila de ingestão do RAG.") from None

    def checkSchema(self) -> None:
        with self.transaction() as connection:
            connection.execute(text(
                "SELECT jobs.prepared_at, chunks.embedding FROM ingestion_jobs AS jobs "
                "CROSS JOIN document_chunks AS chunks LIMIT 0"
            ))

    def requeueOutdated(self, specification: PreparationSpec) -> int:
        # Vetores de outra configuração não podem entrar no índice; a versão volta à fila para ser refeita.
        with self.transaction() as connection:
            versionIds = list(connection.execute(text(
                "SELECT j.version_id FROM ingestion_jobs AS j "
                "JOIN document_versions AS v ON v.id = j.version_id "
                "JOIN documents AS d ON d.id = v.document_id AND d.deleted_at IS NULL "
                "WHERE j.prepared_at IS NOT NULL AND j.preparation_spec <> CAST(:specification AS jsonb) "
                "ORDER BY j.id FOR UPDATE OF j"
            ), {"specification": json.dumps(asdict(specification))}).scalars())
            if not versionIds:
                return 0

            connection.execute(text(
                "DELETE FROM document_chunks WHERE version_id = ANY(CAST(:versionIds AS bigint[]))"
            ), {"versionIds": versionIds})
            connection.execute(text(
                "UPDATE ingestion_jobs SET status = 'pendente', prepared_at = NULL, preparation_spec = NULL, "
                "lease_expires_at = NULL, last_error_code = NULL, attempt_count = 0, "
                "next_attempt_at = statement_timestamp() "
                "WHERE version_id = ANY(CAST(:versionIds AS bigint[]))"
            ), {"versionIds": versionIds})
        return len(versionIds)

    def claimJob(self) -> ClaimedIngestionJob | None:
        with self.transaction() as connection:
            connection.execute(text(
                "UPDATE ingestion_jobs SET status = 'falhou', lease_expires_at = NULL, "
                "last_error_code = 'tentativas_esgotadas' "
                "WHERE id IN ("
                " SELECT id FROM ingestion_jobs"
                " WHERE status = 'processando' AND prepared_at IS NULL AND attempt_count >= :maxAttempts"
                " AND (lease_expires_at IS NULL OR lease_expires_at <= statement_timestamp())"
                " ORDER BY id LIMIT 100 FOR UPDATE SKIP LOCKED"
                ")"
            ), {"maxAttempts": MAX_ATTEMPTS})

            row = connection.execute(text(
                "WITH candidate AS ("
                " SELECT j.id FROM ingestion_jobs AS j"
                " JOIN document_versions AS v ON v.id = j.version_id"
                " JOIN documents AS d ON d.id = v.document_id AND d.deleted_at IS NULL"
                " WHERE j.prepared_at IS NULL AND j.attempt_count < :maxAttempts AND ("
                "   (j.status = 'pendente' AND j.next_attempt_at <= statement_timestamp()) OR"
                "   (j.status = 'processando' AND (j.lease_expires_at IS NULL OR j.lease_expires_at <= statement_timestamp()))"
                " ) ORDER BY j.next_attempt_at, j.id LIMIT 1 FOR UPDATE OF j SKIP LOCKED"
                "), claimed AS ("
                " UPDATE ingestion_jobs AS jobs SET status = 'processando',"
                " attempt_count = jobs.attempt_count + 1,"
                " lease_expires_at = statement_timestamp() + :leaseSeconds * interval '1 second'"
                " FROM candidate WHERE jobs.id = candidate.id"
                " RETURNING jobs.id, jobs.version_id, jobs.attempt_count"
                ") SELECT claimed.id, claimed.version_id, versions.file_name, versions.content, claimed.attempt_count"
                " FROM claimed JOIN document_versions AS versions ON versions.id = claimed.version_id"
            ), {"maxAttempts": MAX_ATTEMPTS, "leaseSeconds": LEASE_SECONDS}).one_or_none()

        if row is None:
            return None
        return ClaimedIngestionJob(row.id, row.version_id, row.file_name, row.content, row.attempt_count)

    def renewLease(self, job: ClaimedIngestionJob) -> bool:
        with self.transaction() as connection:
            result = connection.execute(text(
                "UPDATE ingestion_jobs SET lease_expires_at = statement_timestamp() + :leaseSeconds * interval '1 second' "
                + OWNED_JOB + " RETURNING id"
            ), {"jobId": job.jobId, "attempt": job.attempt, "leaseSeconds": LEASE_SECONDS})
            return result.scalar_one_or_none() is not None

    def completePreparation(self, job: ClaimedIngestionJob, prepared: PreparedDocument) -> bool:
        chunkRows = [
            {
                "versionId": job.versionId, "chunkIndex": chunk.chunkIndex, "text": chunk.text,
                "pageNumber": chunk.pageNumber, "startOffset": chunk.startOffset, "endOffset": chunk.endOffset,
                "tokenCount": chunk.tokenCount, "embedding": vector.astype("<f4", copy=False).tobytes(),
            }
            for chunk, vector in zip(prepared.chunks, prepared.embeddings, strict=True)
        ]
        if not chunkRows:
            raise ValueError("A preparação deve conter ao menos um trecho.")

        with self.transaction() as connection:
            updated = connection.execute(text(
                "UPDATE ingestion_jobs SET prepared_at = statement_timestamp(), lease_expires_at = NULL, "
                "preparation_spec = CAST(:specification AS jsonb), last_error_code = NULL "
                + OWNED_JOB + " RETURNING id"
            ), {
                "jobId": job.jobId, "attempt": job.attempt,
                "specification": json.dumps(asdict(prepared.specification)),
            }).scalar_one_or_none()
            if updated is None:
                return False

            connection.execute(text(
                "INSERT INTO document_chunks "
                "(version_id, chunk_index, text, page_number, start_offset, end_offset, token_count, embedding) "
                "VALUES (:versionId, :chunkIndex, :text, :pageNumber, :startOffset, :endOffset, :tokenCount, :embedding)"
            ), chunkRows)
        return True

    def recordFailure(self, job: ClaimedIngestionJob, failureCode: str, retryable: bool) -> bool:
        retry = retryable and job.attempt < MAX_ATTEMPTS
        delay = RETRY_DELAYS_SECONDS[job.attempt - 1] if retry else 0
        with self.transaction() as connection:
            result = connection.execute(text(
                "UPDATE ingestion_jobs SET status = :status, lease_expires_at = NULL, last_error_code = :failureCode, "
                "next_attempt_at = statement_timestamp() + :delay * interval '1 second' "
                + OWNED_JOB + " RETURNING id"
            ), {
                "jobId": job.jobId, "attempt": job.attempt, "status": "pendente" if retry else "falhou",
                "delay": delay, "failureCode": failureCode,
            })
            return result.scalar_one_or_none() is not None
