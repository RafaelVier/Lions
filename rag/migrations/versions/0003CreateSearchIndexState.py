from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("documents", sa.Column("active_version_id", sa.BigInteger()))
    op.create_unique_constraint("uq_document_versions_document_id", "document_versions", ["document_id", "id"])
    op.create_foreign_key(
        "fk_documents_active_version", "documents", "document_versions",
        ["id", "active_version_id"], ["document_id", "id"],
    )
    op.create_table(
        "search_index_state",
        sa.Column("slot", sa.SmallInteger(), primary_key=True),
        sa.Column("generation_id", sa.Uuid(), nullable=False),
        sa.Column("sha256", sa.String(64), nullable=False),
        sa.Column("chunk_count", sa.BigInteger(), nullable=False),
        sa.Column("preparation_spec", JSONB(), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("slot = 1", name="ck_search_index_state_singleton"),
        sa.CheckConstraint("chunk_count >= 0", name="ck_search_index_state_count"),
        sa.CheckConstraint("sha256 ~ '^[a-f0-9]{64}$'", name="ck_search_index_state_sha256"),
    )


def downgrade() -> None:
    op.drop_table("search_index_state")
    op.drop_constraint("fk_documents_active_version", "documents", type_="foreignkey")
    op.drop_constraint("uq_document_versions_document_id", "document_versions", type_="unique")
    op.drop_column("documents", "active_version_id")
