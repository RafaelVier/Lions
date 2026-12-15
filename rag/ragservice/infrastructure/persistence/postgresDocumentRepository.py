from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError

from ragservice.domain.entity.documentRegistration import DocumentRegistration
from ragservice.domain.entity.documentStatus import DocumentStatus
from ragservice.domain.port.documentRepositoryPort import (
    DocumentPersistenceError,
    DocumentRepositoryPort,
)
from ragservice.infrastructure.persistence.documentPurge import purgeObsoleteVersions


# Resumo da versão mais recente de documentos não excluídos; quem usa completa o filtro e a ordem.
DOCUMENT_STATUS_QUERY = (
    "SELECT d.id AS document_id, d.title, v.id AS version_id, v.version_number, v.file_name, "
    "j.id AS job_id, j.status, j.prepared_at, active.version_number AS active_version_number "
    "FROM documents AS d "
    "CROSS JOIN LATERAL ("
    " SELECT id, version_number, file_name FROM document_versions"
    " WHERE document_id = d.id ORDER BY version_number DESC LIMIT 1"
    ") AS v "
    "JOIN ingestion_jobs AS j ON j.version_id = v.id "
    "LEFT JOIN document_versions AS active ON active.id = d.active_version_id "
    "WHERE d.deleted_at IS NULL "
)


class PostgresDocumentRepository(DocumentRepositoryPort):
    def __init__(self, engine: Engine) -> None:
        self.engine = engine

    def findDocumentStatus(self, documentId: int) -> DocumentStatus | None:
        try:
            with self.engine.connect() as connection:
                row = connection.execute(
                    text(DOCUMENT_STATUS_QUERY + "AND d.id = :documentId"), {"documentId": documentId},
                ).one_or_none()
        except SQLAlchemyError:
            raise DocumentPersistenceError("Não foi possível consultar o documento no banco do RAG.") from None

        return documentStatus(row) if row is not None else None

    def listDocuments(self, limit: int, afterId: int) -> list[DocumentStatus]:
        try:
            with self.engine.connect() as connection:
                rows = connection.execute(
                    text(DOCUMENT_STATUS_QUERY + "AND d.id > :afterId ORDER BY d.id LIMIT :limit"),
                    {"afterId": afterId, "limit": limit},
                ).all()
        except SQLAlchemyError:
            raise DocumentPersistenceError("Não foi possível listar os documentos no banco do RAG.") from None
        return [documentStatus(row) for row in rows]

    def registerDocument(self, title: str, fileName: str, content: bytes) -> DocumentRegistration:
        try:
            with self.engine.begin() as connection:
                documentId = connection.execute(
                    text("INSERT INTO documents (title) VALUES (:title) RETURNING id"),
                    {"title": title},
                ).scalar_one()
                versionId = connection.execute(
                    text(
                        "INSERT INTO document_versions (document_id, version_number, file_name, content) "
                        "VALUES (:documentId, 1, :fileName, :content) RETURNING id"
                    ),
                    {"documentId": documentId, "fileName": fileName, "content": content},
                ).scalar_one()
                jobId, status = connection.execute(
                    text("INSERT INTO ingestion_jobs (version_id) VALUES (:versionId) RETURNING id, status"),
                    {"versionId": versionId},
                ).one()
        except SQLAlchemyError:
            raise DocumentPersistenceError("Não foi possível registrar o documento no banco do RAG.") from None

        return DocumentRegistration(documentId, versionId, jobId, status)

    def registerVersion(
        self, documentId: int, title: str | None, fileName: str, content: bytes,
    ) -> DocumentRegistration | None:
        try:
            with self.engine.begin() as connection:
                found = connection.execute(
                    text("SELECT id FROM documents WHERE id = :documentId AND deleted_at IS NULL FOR UPDATE"),
                    {"documentId": documentId},
                ).scalar_one_or_none()
                if found is None:
                    return None
                if title is not None:
                    connection.execute(
                        text("UPDATE documents SET title = :title WHERE id = :documentId"),
                        {"title": title, "documentId": documentId},
                    )
                versionId = connection.execute(
                    text(
                        "INSERT INTO document_versions (document_id, version_number, file_name, content) "
                        "SELECT :documentId, max(version_number) + 1, :fileName, :content "
                        "FROM document_versions WHERE document_id = :documentId RETURNING id"
                    ),
                    {"documentId": documentId, "fileName": fileName, "content": content},
                ).scalar_one()
                jobId, status = connection.execute(
                    text("INSERT INTO ingestion_jobs (version_id) VALUES (:versionId) RETURNING id, status"),
                    {"versionId": versionId},
                ).one()
                # A versão ativa continua servindo; só versões intermediárias ainda não publicadas saem.
                purgeObsoleteVersions(connection, [documentId])
        except SQLAlchemyError:
            raise DocumentPersistenceError("Não foi possível registrar a nova versão no banco do RAG.") from None

        return DocumentRegistration(documentId, versionId, jobId, status)

    def deleteDocument(self, documentId: int) -> bool:
        try:
            with self.engine.begin() as connection:
                row = connection.execute(
                    text("SELECT deleted_at FROM documents WHERE id = :documentId FOR UPDATE"),
                    {"documentId": documentId},
                ).one_or_none()
                if row is None:
                    return False
                if row.deleted_at is None:
                    # A busca ignora o documento a partir daqui; a versão ativa sai na próxima publicação do índice.
                    connection.execute(
                        text("UPDATE documents SET deleted_at = statement_timestamp() WHERE id = :documentId"),
                        {"documentId": documentId},
                    )
                    purgeObsoleteVersions(connection, [documentId])
        except SQLAlchemyError:
            raise DocumentPersistenceError("Não foi possível excluir o documento no banco do RAG.") from None
        return True


def documentStatus(row) -> DocumentStatus:
    return DocumentStatus(
        documentId=row.document_id,
        title=row.title,
        versionId=row.version_id,
        versionNumber=row.version_number,
        fileName=row.file_name,
        jobId=row.job_id,
        status=row.status,
        processingStage="aguardando_indexacao" if row.status == "processando" and row.prepared_at is not None else None,
        activeVersionNumber=row.active_version_number,
    )
