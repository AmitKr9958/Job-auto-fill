"""Allow different users to track the same job.

Revision ID: d9a3c4e5f601
Revises: c8e1f3a2d7b9

The legacy schema made ``applications.job_id`` globally unique in addition to
the intended ``(user_id, job_id)`` uniqueness.  As a result only one account on
the platform could ever track a given job.  Replace the single-column unique
index with a non-unique index and a unique pair index.
"""

from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "d9a3c4e5f601"
down_revision: Union[str, Sequence[str], None] = "c8e1f3a2d7b9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("DROP INDEX IF EXISTS ix_applications_job_id")
        op.execute(
            "ALTER TABLE applications "
            "DROP CONSTRAINT IF EXISTS applications_job_id_key"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_applications_job_id "
            "ON applications (job_id)"
        )
        op.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_applications_user_job "
            "ON applications (user_id, job_id)"
        )
        return

    inspector = sa.inspect(bind)
    existing_indexes = {idx["name"]: idx for idx in inspector.get_indexes("applications")}
    old_idx = existing_indexes.get("ix_applications_job_id")
    if old_idx and old_idx.get("unique"):
        op.drop_index("ix_applications_job_id", table_name="applications")
        existing_indexes.pop("ix_applications_job_id", None)
    if "ix_applications_job_id" not in existing_indexes:
        op.create_index("ix_applications_job_id", "applications", ["job_id"], unique=False)
    if "uq_applications_user_job" not in existing_indexes:
        op.create_index("uq_applications_user_job", "applications", ["user_id", "job_id"], unique=True)


def downgrade() -> None:
    raise RuntimeError("This uniqueness correction cannot be safely downgraded.")
