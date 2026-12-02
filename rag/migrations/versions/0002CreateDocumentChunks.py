from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "ingestion_jobs", sa.Column("attempt_count", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column("ingestion_jobs", sa.Column("lease_expires_at", sa.DateTime(timezone=True)))
    op.add_column(
        "ingestion_jobs",
        sa.Column("next_attempt_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.add_column("ingestion_jobs", sa.Column("last_error_code", sa.Text()))
    op.add_column("ingestion_jobs", sa.Column("prepared_at", sa.DateTime(timezone=True)))
    op.add_column("ingestion_jobs", sa.Column("preparation_spec", JSONB()))
    op.create_check_constraint("ck_ingestion_jobs_attempt_count", "ingestion_jobs", "attempt_count >= 0")
    op.create_check_constraint(
        "ck_ingestion_jobs_preparation_spec", "ingestion_jobs",
        "(prepared_at IS NULL) = (preparation_spec IS NULL)",
    )
    op.create_index(
        "ix_ingestion_jobs_pending", "ingestion_jobs", ["next_attempt_at", "id"],
        postgresql_where=sa.text("status = 'pendente' AND prepared_at IS NULL"),
    )
    op.create_index(
        "ix_ingestion_jobs_leases", "ingestion_jobs", ["lease_expires_at", "id"],
        postgresql_where=sa.text("status = 'processando' AND prepared_at IS NULL"),
    )

    op.create_table(
        "document_chunks",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("version_id", sa.BigInteger(), sa.ForeignKey("document_versions.id"), nullable=False),
        sa.Column("chunk_index", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("page_number", sa.Integer()),
        sa.Column("start_offset", sa.Integer(), nullable=False),
        sa.Column("end_offset", sa.Integer(), nullable=False),
        sa.Column("token_count", sa.Integer(), nullable=False),
        sa.Column("embedding", sa.LargeBinary(), nullable=False),
        sa.UniqueConstraint("version_id", "chunk_index", name="uq_document_chunks_version_index"),
        sa.CheckConstraint("chunk_index >= 0", name="ck_document_chunks_index"),
        sa.CheckConstraint("page_number > 0", name="ck_document_chunks_page_number"),
        sa.CheckConstraint("start_offset >= 0 AND end_offset > start_offset", name="ck_document_chunks_offsets"),
        sa.CheckConstraint("token_count > 0", name="ck_document_chunks_token_count"),
        sa.CheckConstraint("octet_length(embedding) = 1536", name="ck_document_chunks_embedding_size"),
    )


def downgrade() -> None:
    op.drop_table("document_chunks")
    op.drop_index("ix_ingestion_jobs_leases", table_name="ingestion_jobs")
    op.drop_index("ix_ingestion_jobs_pending", table_name="ingestion_jobs")
    op.drop_constraint("ck_ingestion_jobs_preparation_spec", "ingestion_jobs", type_="check")
    op.drop_constraint("ck_ingestion_jobs_attempt_count", "ingestion_jobs", type_="check")
    op.drop_column("ingestion_jobs", "preparation_spec")
    op.drop_column("ingestion_jobs", "prepared_at")
    op.drop_column("ingestion_jobs", "last_error_code")
    op.drop_column("ingestion_jobs", "next_attempt_at")
    op.drop_column("ingestion_jobs", "lease_expires_at")
    op.drop_column("ingestion_jobs", "attempt_count")
