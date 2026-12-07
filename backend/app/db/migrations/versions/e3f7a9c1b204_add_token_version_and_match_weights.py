"""Add users.token_version and candidate_preferences.matching_weights_json.

Revision ID: e3f7a9c1b204
Revises: a1b2c3d4e5f6
Create Date: 2026-12-07
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "e3f7a9c1b204"
down_revision = "a1b2c3d4e5f6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "users" in tables:
        user_cols = {c["name"] for c in inspector.get_columns("users")}
        if "token_version" not in user_cols:
            op.add_column(
                "users",
                sa.Column("token_version", sa.Integer(), nullable=False, server_default="1"),
            )

    if "candidate_preferences" in tables:
        pref_cols = {c["name"] for c in inspector.get_columns("candidate_preferences")}
        if "matching_weights_json" not in pref_cols:
            op.add_column(
                "candidate_preferences",
                sa.Column("matching_weights_json", sa.Text(), nullable=True),
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "candidate_preferences" in tables:
        pref_cols = {c["name"] for c in inspector.get_columns("candidate_preferences")}
        if "matching_weights_json" in pref_cols:
            op.drop_column("candidate_preferences", "matching_weights_json")

    if "users" in tables:
        user_cols = {c["name"] for c in inspector.get_columns("users")}
        if "token_version" in user_cols:
            op.drop_column("users", "token_version")
