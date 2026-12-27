"""Add device_id column to refresh_tokens for per-browser session deduplication.

Revision ID: 0082
Revises: 0081
Create Date: 2026-12-27
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0082"
down_revision: str | None = "0081"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "refresh_tokens" not in set(inspector.get_table_names()):
        return

    existing_cols = {c["name"] for c in inspector.get_columns("refresh_tokens")}
    if "device_id" not in existing_cols:
        op.add_column(
            "refresh_tokens",
            sa.Column("device_id", sa.String(length=64), nullable=True),
        )

    existing_indexes = {
        idx["name"]
        for idx in inspector.get_indexes("refresh_tokens")
        if idx.get("name")
    }
    if "ix_refresh_tokens_device_id" not in existing_indexes:
        op.create_index(
            "ix_refresh_tokens_device_id",
            "refresh_tokens",
            ["device_id"],
            unique=False,
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "refresh_tokens" not in set(inspector.get_table_names()):
        return

    existing_indexes = {
        idx["name"]
        for idx in inspector.get_indexes("refresh_tokens")
        if idx.get("name")
    }
    if "ix_refresh_tokens_device_id" in existing_indexes:
        op.drop_index("ix_refresh_tokens_device_id", table_name="refresh_tokens")

    existing_cols = {c["name"] for c in inspector.get_columns("refresh_tokens")}
    if "device_id" in existing_cols:
        op.drop_column("refresh_tokens", "device_id")
