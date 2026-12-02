import json
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError

from ragservice.domain.entity.search import IndexedVector, IndexGeneration, SearchCatalog, SearchVersion
from ragservice.domain.port.documentRepositoryPort import DocumentPersistenceError


DATABASE_ERROR = "Não foi possível acessar os dados de busca no PostgreSQL do RAG."


class PostgresSearchRepository:
    def __init__(self, engine: Engine) -> None:
        self.engine = engine

    def readCatalog(self) -> SearchCatalog:
        try:
            with self.engine.connect().execution_options(isolation_level="REPEATABLE READ") as connection:
                generation = connection.execute(text(
                    "SELECT generation_id, sha256, chunk_count, preparation_spec FROM search_index_state WHERE slot = 1"
                )).one_or_none()
                active = connection.execute(text(
                    "SELECT d.id, d.active_version_id, j.preparation_spec FROM documents AS d "
                    "LEFT JOIN ingestion_jobs AS j ON j.version_id = d.active_version_id "
                    "WHERE d.active_version_id IS NOT NULL ORDER BY d.id"
                )).all()
                prepared = connection.execute(text(
                    "SELECT DISTINCT ON (v.document_id) v.document_id, v.id, j.preparation_spec "
                    "FROM document_versions AS v JOIN ingestion_jobs AS j ON j.version_id = v.id "
                    "JOIN documents AS d ON d.id = v.document_id "
                    "WHERE j.prepared_at IS NOT NULL AND (j.status = 'processando' "
                    "OR (j.status = 'pronto' AND d.active_version_id = v.id)) "
                    "ORDER BY v.document_id, v.version_number DESC"
                )).all()
        except SQLAlchemyError:
            raise DocumentPersistenceError(DATABASE_ERROR) from None

        return SearchCatalog(
            IndexGeneration(*generation) if generation is not None else None,
            [SearchVersion(documentId, versionId, spec or {}) for documentId, versionId, spec in active],
            [SearchVersion(*row) for row in prepared],
        )

    def readChunkIds(self, versionIds: list[int]) -> list[int]:
        try:
            with self.engine.connect() as connection:
                return list(connection.execute(text(
                    "SELECT id FROM document_chunks WHERE version_id = ANY(CAST(:versionIds AS bigint[])) ORDER BY id"
                ), {"versionIds": versionIds}).scalars())
        except SQLAlchemyError:
            raise DocumentPersistenceError(DATABASE_ERROR) from None

    def readVectors(self, versionIds: list[int]) -> list[IndexedVector]:
        try:
            with self.engine.connect() as connection:
                return [IndexedVector(*row) for row in connection.execute(text(
                    "SELECT id, version_id, embedding FROM document_chunks "
                    "WHERE version_id = ANY(CAST(:versionIds AS bigint[])) ORDER BY id"
                ), {"versionIds": versionIds})]
        except SQLAlchemyError:
            raise DocumentPersistenceError(DATABASE_ERROR) from None

    def activate(
        self, generation: IndexGeneration, versions: list[SearchVersion], expectedGenerationId: UUID | None,
    ) -> bool:
        values = {
            "generationId": generation.generationId, "sha256": generation.sha256,
            "chunkCount": generation.chunkCount, "spec": json.dumps(generation.preparationSpec),
        }
        try:
            with self.engine.begin() as connection:
                if expectedGenerationId is None:
                    activated = connection.execute(text(
                        "INSERT INTO search_index_state (slot, generation_id, sha256, chunk_count, preparation_spec) "
                        "VALUES (1, :generationId, :sha256, :chunkCount, CAST(:spec AS jsonb)) "
                        "ON CONFLICT (slot) DO NOTHING RETURNING slot"
                    ), values).scalar_one_or_none()
                else:
                    activated = connection.execute(text(
                        "UPDATE search_index_state SET generation_id = :generationId, sha256 = :sha256, "
                        "chunk_count = :chunkCount, preparation_spec = CAST(:spec AS jsonb), published_at = now() "
                        "WHERE slot = 1 AND generation_id = :expectedGenerationId RETURNING slot"
                    ), {**values, "expectedGenerationId": expectedGenerationId}).scalar_one_or_none()
                if activated is None:
                    return False

                documentIds = [version.documentId for version in versions]
                versionIds = [version.versionId for version in versions]
                connection.execute(text(
                    "UPDATE documents SET active_version_id = NULL WHERE active_version_id IS NOT NULL "
                    "AND NOT (id = ANY(CAST(:documentIds AS bigint[])))"
                ), {"documentIds": documentIds})
                connection.execute(text(
                    "UPDATE documents AS d SET active_version_id = selected.version_id "
                    "FROM unnest(CAST(:documentIds AS bigint[]), CAST(:versionIds AS bigint[])) "
                    "AS selected(document_id, version_id) WHERE d.id = selected.document_id "
                    "AND d.active_version_id IS DISTINCT FROM selected.version_id"
                ), {"documentIds": documentIds, "versionIds": versionIds})
                connection.execute(text(
                    "UPDATE ingestion_jobs SET status = 'pronto' WHERE status = 'processando' "
                    "AND prepared_at IS NOT NULL AND version_id = ANY(CAST(:versionIds AS bigint[]))"
                ), {"versionIds": versionIds})
        except SQLAlchemyError:
            raise DocumentPersistenceError(DATABASE_ERROR) from None
        return True
