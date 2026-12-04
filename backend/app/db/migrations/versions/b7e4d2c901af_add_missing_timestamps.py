"""Reconcile timestamps omitted by the original migration.

Revision ID: b7e4d2c901af
Revises: 9f2c1a7d4b60

The original migration created 30 tables without ``created_at``/``updated_at``
even though every ORM model inherits them from ``Base``.  A fresh
migration-only database therefore failed on the first INSERT (for example,
registering a user failed while inserting ``user_profiles``).  Existing
databases that were bootstrapped with ``create_all`` already have the columns,
so this revision is idempotent.
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "b7e4d2c901af"
down_revision: Union[str, Sequence[str], None] = "9f2c1a7d4b60"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for table_name in inspector.get_table_names():
        if table_name == "alembic_version":
            continue
        columns = {column["name"] for column in inspector.get_columns(table_name)}
        if "created_at" not in columns:
            op.add_column(
                table_name,
                sa.Column(
                    "created_at",
                    sa.DateTime(timezone=True),
                    nullable=True,
                    server_default=sa.func.now(),
                ),
            )
        if "updated_at" not in columns:
            op.add_column(
                table_name,
                sa.Column(
                    "updated_at",
                    sa.DateTime(timezone=True),
                    nullable=True,
                    server_default=sa.func.now(),
                ),
            )
        # Base also carries soft-delete fields.  scheduled_jobs was created by
        # a later revision without them.
        if table_name == "scheduled_jobs":
            if "is_deleted" not in columns:
                op.add_column(
                    table_name,
                    sa.Column(
                        "is_deleted",
                        sa.Boolean(),
                        nullable=False,
                        server_default=sa.text("false"),
                    ),
                )
            if "deleted_at" not in columns:
                op.add_column(
                    table_name,
                    sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
                )


def downgrade() -> None:
    # Timestamps are required by the ORM; removing them would break the app.
    raise RuntimeError("Timestamp reconciliation cannot be safely downgraded.")
