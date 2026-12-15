from sqlalchemy import text
from sqlalchemy.engine import Connection


# Mantém por documento a versão ativa e a mais recente; documentos excluídos mantêm só a ativa até sair do índice.
def purgeObsoleteVersions(connection: Connection, documentIds: list[int] | None = None) -> int:
    versionIds = list(connection.execute(text(
        "SELECT v.id FROM document_versions AS v JOIN documents AS d ON d.id = v.document_id "
        "WHERE v.id IS DISTINCT FROM d.active_version_id "
        "AND (CAST(:documentIds AS bigint[]) IS NULL OR d.id = ANY(CAST(:documentIds AS bigint[]))) "
        "AND (d.deleted_at IS NOT NULL OR v.version_number < ("
        " SELECT max(latest.version_number) FROM document_versions AS latest WHERE latest.document_id = d.id"
        ")) ORDER BY v.id"
    ), {"documentIds": documentIds}).scalars())
    if not versionIds:
        return 0

    parameters = {"versionIds": versionIds}
    # Trava os trabalhos antes de apagar os trechos para não perder uma preparação confirmada em paralelo.
    connection.execute(text(
        "SELECT id FROM ingestion_jobs WHERE version_id = ANY(CAST(:versionIds AS bigint[])) ORDER BY id FOR UPDATE"
    ), parameters)
    connection.execute(text(
        "DELETE FROM document_chunks WHERE version_id = ANY(CAST(:versionIds AS bigint[]))"
    ), parameters)
    connection.execute(text(
        "DELETE FROM ingestion_jobs WHERE version_id = ANY(CAST(:versionIds AS bigint[]))"
    ), parameters)
    connection.execute(text(
        "DELETE FROM document_versions WHERE id = ANY(CAST(:versionIds AS bigint[]))"
    ), parameters)
    return len(versionIds)
