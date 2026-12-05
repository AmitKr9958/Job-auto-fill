"""Add token revocation, scheduler run history, saved searches, recently viewed, and app reminders.

Revision ID: a1b2c3d4e5f6
Revises: f4b8d2e6c910
Create Date: 2026-12-05
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "a1b2c3d4e5f6"
down_revision = "f4b8d2e6c910"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "revoked_tokens" not in tables:
        op.create_table(
            "revoked_tokens",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("jti", sa.String(128), nullable=False),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
            sa.Column("token_type", sa.String(32), nullable=False, server_default="access"),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("revoked_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_revoked_tokens_jti", "revoked_tokens", ["jti"], unique=True)
        op.create_index("ix_revoked_tokens_user_id", "revoked_tokens", ["user_id"], unique=False)
        op.create_index("ix_revoked_tokens_is_deleted", "revoked_tokens", ["is_deleted"], unique=False)

    if "scheduled_job_runs" not in tables:
        op.create_table(
            "scheduled_job_runs",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column(
                "scheduled_job_id",
                sa.Integer(),
                sa.ForeignKey("scheduled_jobs.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("job_type", sa.String(128), nullable=False),
            sa.Column("status", sa.String(32), nullable=False, server_default="running"),
            sa.Column("attempt", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("affected_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("error_message", sa.String(500), nullable=True),
            sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_scheduled_job_runs_job_id", "scheduled_job_runs", ["scheduled_job_id"], unique=False)
        op.create_index("ix_scheduled_job_runs_user_id", "scheduled_job_runs", ["user_id"], unique=False)

    if "saved_searches" not in tables:
        op.create_table(
            "saved_searches",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("name", sa.String(200), nullable=False),
            sa.Column("query", sa.String(512), nullable=False, server_default=""),
            sa.Column("filters_json", sa.String(10000), nullable=True),
            sa.Column("is_alert_enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_saved_searches_user_id", "saved_searches", ["user_id"], unique=False)

    if "recently_viewed_jobs" not in tables:
        op.create_table(
            "recently_viewed_jobs",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("job_id", sa.Integer(), sa.ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False),
            sa.Column("viewed_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
            sa.UniqueConstraint("user_id", "job_id", name="uq_recently_viewed_user_job"),
        )
        op.create_index("ix_recently_viewed_jobs_user_id", "recently_viewed_jobs", ["user_id"], unique=False)
        op.create_index("ix_recently_viewed_jobs_job_id", "recently_viewed_jobs", ["job_id"], unique=False)

    if "scheduled_jobs" in tables:
        sj_cols = {c["name"] for c in inspector.get_columns("scheduled_jobs")}
        if "run_count" not in sj_cols:
            op.add_column("scheduled_jobs", sa.Column("run_count", sa.Integer(), nullable=False, server_default="0"))
        if "failure_count" not in sj_cols:
            op.add_column("scheduled_jobs", sa.Column("failure_count", sa.Integer(), nullable=False, server_default="0"))

    if "applications" in tables:
        app_cols = {c["name"] for c in inspector.get_columns("applications")}
        if "reminder_at" not in app_cols:
            op.add_column("applications", sa.Column("reminder_at", sa.DateTime(timezone=True), nullable=True))
        if "reminder_note" not in app_cols:
            op.add_column("applications", sa.Column("reminder_note", sa.String(500), nullable=True))

    if "user_integrations" in tables and bind.dialect.name != "sqlite":
        op.alter_column(
            "user_integrations",
            "access_token",
            existing_type=sa.String(2048),
            type_=sa.String(4096),
            existing_nullable=True,
        )
        op.alter_column(
            "user_integrations",
            "refresh_token",
            existing_type=sa.String(2048),
            type_=sa.String(4096),
            existing_nullable=True,
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "applications" in tables:
        app_cols = {c["name"] for c in inspector.get_columns("applications")}
        if "reminder_note" in app_cols:
            op.drop_column("applications", "reminder_note")
        if "reminder_at" in app_cols:
            op.drop_column("applications", "reminder_at")

    if "scheduled_jobs" in tables:
        sj_cols = {c["name"] for c in inspector.get_columns("scheduled_jobs")}
        if "failure_count" in sj_cols:
            op.drop_column("scheduled_jobs", "failure_count")
        if "run_count" in sj_cols:
            op.drop_column("scheduled_jobs", "run_count")

    for tbl in ("recently_viewed_jobs", "saved_searches", "scheduled_job_runs", "revoked_tokens"):
        if tbl in tables:
            op.drop_table(tbl)
