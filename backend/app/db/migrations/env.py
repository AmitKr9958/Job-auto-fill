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
    from backend.app import models as _models  # noqa: F401, E402
except ModuleNotFoundError:
    # The production Docker image copies backend/app to /app/app.
    from app.config import settings  # type: ignore[no-redef]  # noqa: E402
    from app.db.base import Base  # type: ignore[no-redef]  # noqa: E402
    from app import models as _models  # type: ignore[no-redef]  # noqa: F401, E402
from alembic import context  # noqa: E402

target_metadata = Base.metadata

# Use the same engine/session strategy as the app's sync fallback path.
_settings = settings


def get_url() -> str:
    url = settings.DATABASE_URL
    if url.startswith("postgres://"):
        url = "postgresql+psycopg2://" + url[len("postgres://"):]
    # Alembic runs in a synchronous context; strip async driver suffixes from
    # the URL scheme (e.g. sqlite+aiosqlite:// -> sqlite://, postgresql+asyncpg:// -> postgresql://).
    if "://" in url:
        scheme, rest = url.split("://", 1)
        if "+" in scheme:
            base_scheme, driver = scheme.split("+", 1)
            if driver in {"aiosqlite", "asyncpg"}:
                return f"{base_scheme}://{rest}"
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
    """Online mode: connect + emit migrations against PostgreSQL or SQLite."""
    from sqlalchemy import create_engine

    url = get_url()
    connect_args = {"connect_timeout": 10} if url.startswith("postgresql") else {}
    engine = create_engine(url, connect_args=connect_args, pool_pre_ping=True)
    connection = engine.connect()
    try:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            render_as_batch=connection.dialect.name == "sqlite",
        )
        with context.begin_transaction():
            context.run_migrations()
    finally:
        connection.close()
        engine.dispose()

if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
