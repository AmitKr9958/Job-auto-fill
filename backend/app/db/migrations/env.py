"""Alembic env — uses the app's Settings + declarative Base (33 tables)."""
from __future__ import annotations

import os
import sys
from pathlib import Path

# Make the app package importable regardless of CWD.
BASE_DIR = Path(__file__).resolve().parent.parent.parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

try:
    from backend.app.config import settings  # noqa: E402
    from backend.app.db.base import Base  # noqa: E402
except ModuleNotFoundError:
    # The production Docker image copies backend/app to /app/app.
    from app.config import settings  # type: ignore[no-redef]  # noqa: E402
    from app.db.base import Base  # type: ignore[no-redef]  # noqa: E402
from alembic import context  # noqa: E402

# Alembic context (used by run_migrations_online / offline)
from alembic import context  # noqa: E402

target_metadata = Base.metadata

# Use the same engine/session strategy as the app's sync fallback path.
_settings = settings

def get_url() -> str:
    url = settings.DATABASE_URL
    # Alembic runs in a synchronous context; drop the async driver suffix
    # (sqlite+aiosqlite -> sqlite:///, postgresql+psycopg2 -> postgresql://...).
    for suffix in ("+aiosqlite", "+asyncpg", "+psycopg2"):
        if url.endswith(suffix):
            return url[: -len(suffix)]
    return url

def run_migrations_offline() -> None:
    """Offline mode: emit SQL, no DB connection."""
    url = get_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()

def run_migrations_online() -> None:
    """Online mode: connect + emit migrations against PostgreSQL."""
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    engine = create_engine(get_url(), pool_pre_ping=True)
    connection = engine.connect()
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
    )
    with context.begin_transaction():
        context.run_migrations()
    connection.close()
    engine.dispose()

if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
