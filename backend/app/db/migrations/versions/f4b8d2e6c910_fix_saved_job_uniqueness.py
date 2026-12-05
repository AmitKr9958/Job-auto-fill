"""Fix saved_jobs multi-tenant uniqueness.

Revision ID: f4b8d2e6c910
Revises: d9a3c4e5f601
Create Date: 2026-12-05

The original schema made ``saved_jobs.job_id`` globally unique.  That meant only
one account could bookmark a given job, and another account's bookmark could
block it.  Replace the single-column unique index with a composite
(user_id, job_id) constraint.
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "f4b8d2e6c910"
down_revision = "d9a3c4e5f601"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_indexes = {idx["name"]: idx for idx in inspector.get_indexes("saved_jobs")}
    existing_uniques = {
        uc["name"]: uc for uc in inspector.get_unique_constraints("saved_jobs") if uc.get("name")
    }

    # Drop any single-column unique constraint on job_id (e.g., saved_jobs_job_id_key).
    for uc_name, uc in list(existing_uniques.items()):
        if uc.get("column_names") == ["job_id"]:
            if bind.dialect.name == "sqlite":
                with op.batch_alter_table("saved_jobs") as batch_op:
                    batch_op.drop_constraint(uc_name, type_="unique")
            else:
                op.drop_constraint(uc_name, "saved_jobs", type_="unique")
            existing_uniques.pop(uc_name, None)

    for idx_name, idx in list(existing_indexes.items()):
        if idx.get("unique") and idx.get("column_names") == ["job_id"]:
            if idx_name.startswith("sqlite_autoindex_"):
                with op.batch_alter_table("saved_jobs") as batch_op:
                    batch_op.drop_constraint(idx_name, type_="unique")
            else:
                op.drop_index(idx_name, table_name="saved_jobs")
            existing_indexes.pop(idx_name, None)

    if "ix_saved_jobs_job_id" not in existing_indexes:
        op.create_index("ix_saved_jobs_job_id", "saved_jobs", ["job_id"], unique=False)

    if "uq_saved_jobs_user_job" not in existing_uniques:
        if bind.dialect.name == "sqlite":
            with op.batch_alter_table("saved_jobs") as batch_op:
                batch_op.create_unique_constraint(
                    "uq_saved_jobs_user_job", ["user_id", "job_id"]
                )
        else:
            op.create_unique_constraint(
                "uq_saved_jobs_user_job", "saved_jobs", ["user_id", "job_id"]
            )


def downgrade() -> None:
    raise RuntimeError(
        "Restoring global uniqueness on saved_jobs.job_id would drop per-user bookmarks."
    )
