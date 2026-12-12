"""Add invoice_url and payment_channel columns to ppdb_payment_transactions and widen method.

Revision ID: 0081
Revises: 0080
Create Date: 2026-12-12
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0081"
down_revision: str | None = "0080"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "ppdb_payment_transactions" not in set(inspector.get_table_names()):
        return

    existing_cols = {
        c["name"] for c in inspector.get_columns("ppdb_payment_transactions")
    }

    if "invoice_url" not in existing_cols:
        op.add_column(
            "ppdb_payment_transactions",
            sa.Column("invoice_url", sa.Text(), nullable=True),
        )
    if "payment_channel" not in existing_cols:
        op.add_column(
            "ppdb_payment_transactions",
            sa.Column("payment_channel", sa.String(length=50), nullable=True),
        )

    # Widen method column from String(20) to String(50) to safely store channel labels.
    with op.batch_alter_table("ppdb_payment_transactions") as batch:
        batch.alter_column(
            "method",
            existing_type=sa.String(length=20),
            type_=sa.String(length=50),
            existing_nullable=False,
        )

    # Backfill invoice_url from legacy qr_string rows that actually stored an HTTP URL.
    if "qr_string" in existing_cols:
        op.execute(
            sa.text(
                "UPDATE ppdb_payment_transactions "
                "SET invoice_url = qr_string "
                "WHERE invoice_url IS NULL "
                "AND (qr_string LIKE 'http://%' OR qr_string LIKE 'https://%')"
            )
        )

    # Sinkronkan template WA (upgrade body lama payment_success_formulir tanpa menimpa edit custom).
    if "notification_templates" in set(inspector.get_table_names()):
        from src.core.notification_templates import sync_notification_templates

        sync_notification_templates(bind, force=False)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "ppdb_payment_transactions" not in set(inspector.get_table_names()):
        return

    existing_cols = {
        c["name"] for c in inspector.get_columns("ppdb_payment_transactions")
    }
    if "payment_channel" in existing_cols:
        op.drop_column("ppdb_payment_transactions", "payment_channel")
    if "invoice_url" in existing_cols:
        op.drop_column("ppdb_payment_transactions", "invoice_url")
