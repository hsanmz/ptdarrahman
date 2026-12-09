"""Add info_source and info_source_detail columns to ppdb_applicants.

Revision ID: 0080
Revises: 0079
Create Date: 2026-12-09
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0080"
down_revision: str | None = "0079"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_cols = {
        c["name"] for c in inspector.get_columns("ppdb_applicants")
    }
    if "info_source" not in existing_cols:
        op.add_column(
            "ppdb_applicants",
            sa.Column("info_source", sa.String(length=100), nullable=True),
        )
    if "info_source_detail" not in existing_cols:
        op.add_column(
            "ppdb_applicants",
            sa.Column("info_source_detail", sa.String(length=255), nullable=True),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_cols = {
        c["name"] for c in inspector.get_columns("ppdb_applicants")
    }
    if "info_source_detail" in existing_cols:
        op.drop_column("ppdb_applicants", "info_source_detail")
    if "info_source" in existing_cols:
        op.drop_column("ppdb_applicants", "info_source")
