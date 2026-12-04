"""Harden match uniqueness and add query indexes.

Revision ID: 9f2c1a7d4b60
Revises: 3806ee51c4d5

The original schema made ``job_match_scores.job_id`` globally unique.  That
means only the first user could ever be scored for a job, and one user's score
could be returned to another.  Uniqueness must be on ``(user_id, job_id)``.

This migration is additive for data (it never deletes rows).  Downgrading
would require deleting all but one user's score per job, so the downgrade is
guarded and refuses to run unless an operator explicitly accepts that data
loss.
"""

from __future__ import annotations

import os
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "9f2c1a7d4b60"
down_revision: Union[str, Sequence[str], None] = "3806ee51c4d5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    dialect = bind.dialect.name
    inspector = sa.inspect(bind)

    # The initial revision creates 33 tables, but the ORM has a 34th
    # (`scheduled_jobs`) that older databases gained through create_all().
    # Add it explicitly and idempotently so a fresh migration-only database and
    # an existing development database converge on the same schema.
    if not inspector.has_table("scheduled_jobs"):
        op.create_table(
            "scheduled_jobs",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column("job_type", sa.String(length=128), nullable=False),
            sa.Column(
                "cron_expression",
                sa.String(length=128),
                nullable=False,
                server_default="0 */6 * * *",
            ),
            sa.Column("timezone", sa.String(length=64), nullable=False, server_default="UTC"),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="queued"),
            sa.Column("next_run_at", sa.DateTime(), nullable=True),
            sa.Column("error_message", sa.String(length=500), nullable=True),
            sa.Column("last_run_at", sa.DateTime(), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_scheduled_jobs_user_id", "scheduled_jobs", ["user_id"])
        op.create_index(
            "ix_scheduled_jobs_user_type", "scheduled_jobs", ["user_id", "job_type"]
        )

    match_columns = {
        column["name"]
        for column in sa.inspect(bind).get_columns("job_match_scores")
    }
    if "education_match" not in match_columns:
        op.add_column(
            "job_match_scores",
            sa.Column(
                "education_match",
                sa.Float(),
                nullable=False,
                server_default=sa.text("0"),
            ),
        )

    if dialect == "postgresql":
        # The original unique constraint was created inline and is therefore
        # named by PostgreSQL.  Drop it by its conventional name; either name
        # form is safe with IF EXISTS.
        op.execute(
            "ALTER TABLE job_match_scores "
            "DROP CONSTRAINT IF EXISTS job_match_scores_job_id_key"
        )
        op.execute(
            "ALTER TABLE job_match_scores "
            "DROP CONSTRAINT IF EXISTS uq_job_match_scores_job_id"
        )
        op.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_job_match_scores_user_job "
            "ON job_match_scores (user_id, job_id)"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_applications_user_status "
            "ON applications (user_id, status)"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_jobs_source_posted "
            "ON jobs (source, posted_date DESC)"
        )
    else:
        # SQLite is used for fast unit tests via create_all(); this branch keeps
        # migration smoke tests portable without pretending to alter constraints
        # that SQLite cannot express.
        with op.batch_alter_table("job_match_scores") as batch:
            batch.create_unique_constraint(
                "uq_job_match_scores_user_job", ["user_id", "job_id"]
            )


def downgrade() -> None:
    if os.environ.get("ALLOW_DESTRUCTIVE_DOWNGRADE", "").lower() not in {
        "1",
        "true",
        "yes",
    }:
        raise RuntimeError(
            "Downgrade would delete per-user match scores. Set "
            "ALLOW_DESTRUCTIVE_DOWNGRADE=1 only after taking a backup."
        )
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("DROP INDEX IF EXISTS ix_jobs_source_posted")
        op.execute("DROP INDEX IF EXISTS ix_applications_user_status")
        op.execute("DROP INDEX IF EXISTS uq_job_match_scores_user_job")
        op.execute(
            "ALTER TABLE job_match_scores "
            "ADD CONSTRAINT job_match_scores_job_id_key UNIQUE (job_id)"
        )
    op.drop_column("job_match_scores", "education_match")
