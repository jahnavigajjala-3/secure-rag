"""add pgvector extension, document_chunks table and sync schema with models

The baseline migration never created the vector store, so a database built
with `alembic upgrade head` could not ingest or search documents. It also
drifted from app/database/models.py (audit_logs columns, documents.error_message).

Revision ID: 20261215_vector_store_sync
Revises: 20261006_secure_rag_enterprise
Create Date: 2026-12-15 00:00:00.000000
"""

from alembic import op
import sqlalchemy as sa
from pgvector.sqlalchemy import Vector

revision = "20261215_vector_store_sync"
down_revision = "20261006_secure_rag_enterprise"
branch_labels = None
depends_on = None

# Must match EMBEDDING_DIMENSION (all-MiniLM-L6-v2 produces 384-d vectors).
EMBEDDING_DIMENSION = 384


def upgrade() -> None:
    # --- pgvector + chunk store -------------------------------------------
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    op.create_table(
        "document_chunks",
        sa.Column("id", sa.String(), nullable=False),
        sa.Column("document_id", sa.String(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("chunk_index", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("embedding", Vector(EMBEDDING_DIMENSION), nullable=False),
        sa.ForeignKeyConstraint(["document_id"], ["documents.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_document_chunks_document_id"), "document_chunks", ["document_id"], unique=False)
    # Approximate nearest-neighbour index for cosine distance (<=>), the operator the retriever uses.
    op.execute(
        "CREATE INDEX ix_document_chunks_embedding_hnsw "
        "ON document_chunks USING hnsw (embedding vector_cosine_ops)"
    )

    # --- documents: column the models/pipeline write on failure ------------
    op.add_column("documents", sa.Column("error_message", sa.String(), nullable=True))
    op.create_index(op.f("ix_documents_filename"), "documents", ["filename"], unique=False)

    # --- audit_logs: align with AuditLog model -----------------------------
    op.drop_index(op.f("ix_audit_logs_user_id"), table_name="audit_logs")
    op.drop_index(op.f("ix_audit_logs_timestamp"), table_name="audit_logs")
    op.alter_column("audit_logs", "user_id", new_column_name="actor_user_id")
    op.alter_column("audit_logs", "timestamp", new_column_name="created_at")
    op.add_column(
        "audit_logs",
        sa.Column("status", sa.String(), nullable=False, server_default="SUCCESS"),
    )
    op.add_column("audit_logs", sa.Column("ip_address", sa.String(), nullable=True))
    op.add_column("audit_logs", sa.Column("user_agent", sa.String(), nullable=True))
    op.create_index(op.f("ix_audit_logs_actor_user_id"), "audit_logs", ["actor_user_id"], unique=False)
    op.create_index(op.f("ix_audit_logs_created_at"), "audit_logs", ["created_at"], unique=False)
    op.create_index(op.f("ix_audit_logs_status"), "audit_logs", ["status"], unique=False)
    op.create_index(op.f("ix_audit_logs_ip_address"), "audit_logs", ["ip_address"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_audit_logs_ip_address"), table_name="audit_logs")
    op.drop_index(op.f("ix_audit_logs_status"), table_name="audit_logs")
    op.drop_index(op.f("ix_audit_logs_created_at"), table_name="audit_logs")
    op.drop_index(op.f("ix_audit_logs_actor_user_id"), table_name="audit_logs")
    op.drop_column("audit_logs", "user_agent")
    op.drop_column("audit_logs", "ip_address")
    op.drop_column("audit_logs", "status")
    op.alter_column("audit_logs", "created_at", new_column_name="timestamp")
    op.alter_column("audit_logs", "actor_user_id", new_column_name="user_id")
    op.create_index(op.f("ix_audit_logs_timestamp"), "audit_logs", ["timestamp"], unique=False)
    op.create_index(op.f("ix_audit_logs_user_id"), "audit_logs", ["user_id"], unique=False)

    op.drop_index(op.f("ix_documents_filename"), table_name="documents")
    op.drop_column("documents", "error_message")

    op.execute("DROP INDEX IF EXISTS ix_document_chunks_embedding_hnsw")
    op.drop_index(op.f("ix_document_chunks_document_id"), table_name="document_chunks")
    op.drop_table("document_chunks")
    # The vector extension is left installed: other objects may depend on it.
