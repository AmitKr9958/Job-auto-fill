"""Replace the legacy unique job_id index on match scores.

Revision ID: c8e1f3a2d7b9
Revises: b7e4d2c901af

The initial migration declared ``job_match_scores.job_id`` with both
``unique=True`` and ``index=True``.  PostgreSQL materialised that as a unique
index named ``ix_job_match_scores_job_id``.  A prior revision only dropped the
constraint-style name, so the unique index survived and still prevented a
second user (or a recomputation) from being scored for the same job.
"""

from __future__ import annotations

from typing import Sequence, Union

from alembic import op

revision: str = "c8e1f3a2d7b9"
down_revision: Union[str, Sequence[str], None] = "b7e4d2c901af"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    op.execute("DROP INDEX IF EXISTS ix_job_match_scores_job_id")
    op.execute(
        "ALTER TABLE job_match_scores "
        "DROP CONSTRAINT IF EXISTS job_match_scores_job_id_key"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_job_match_scores_job_id "
        "ON job_match_scores (job_id)"
    )
    op.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS uq_job_match_scores_user_job "
        "ON job_match_scores (user_id, job_id)"
    )


def downgrade() -> None:
    raise RuntimeError("This uniqueness correction cannot be safely downgraded.")
