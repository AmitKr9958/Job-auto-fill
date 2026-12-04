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

revision: str = "d9a3c4e5f601"
down_revision: Union[str, Sequence[str], None] = "c8e1f3a2d7b9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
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


def downgrade() -> None:
    raise RuntimeError("This uniqueness correction cannot be safely downgraded.")
