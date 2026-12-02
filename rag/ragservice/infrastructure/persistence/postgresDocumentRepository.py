from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError

from ragservice.domain.entity.documentRegistration import DocumentRegistration
from ragservice.domain.entity.documentStatus import DocumentStatus
from ragservice.domain.port.documentRepositoryPort import (
    DocumentPersistenceError,
    DocumentRepositoryPort,
)


class PostgresDocumentRepository(DocumentRepositoryPort):
    def __init__(self, engine: Engine) -> None:
        self.engine = engine

    def findDocumentStatus(self, documentId: int) -> DocumentStatus | None:
        try:
            with self.engine.connect() as connection:
                row = connection.execute(
                    text(
                        "SELECT d.id AS document_id, d.title, v.id AS version_id, v.version_number, "
                        "v.file_name, j.id AS job_id, j.status, j.prepared_at "
                        "FROM documents AS d "
                        "JOIN document_versions AS v ON v.document_id = d.id "
                        "JOIN ingestion_jobs AS j ON j.version_id = v.id "
                        "WHERE d.id = :documentId ORDER BY v.version_number DESC LIMIT 1"
                    ),
                    {"documentId": documentId},
                ).one_or_none()
        except SQLAlchemyError:
            raise DocumentPersistenceError("Não foi possível consultar o documento no banco do RAG.") from None

        if row is None:
            return None

        return DocumentStatus(
            documentId=row.document_id,
            title=row.title,
            versionId=row.version_id,
            versionNumber=row.version_number,
            fileName=row.file_name,
            jobId=row.job_id,
            status=row.status,
            processingStage="aguardando_indexacao" if row.status == "processando" and row.prepared_at is not None else None,
        )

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
