"""Engine, session factory and request-scoped DB dependency."""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator, Generator

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker

from ..config import settings  # noqa: E402
from urllib.parse import urlparse, urlunparse

# Synchronous engine (for Alembic + sync scripts) + async engine (for the app).
_settings = settings
_db_url = _settings.DATABASE_URL
if _db_url.startswith("postgres://"):
    _db_url = "postgresql+psycopg2://" + _db_url[len("postgres://"):]
elif _db_url.startswith("postgresql://"):
    _db_url = "postgresql+psycopg2://" + _db_url[len("postgresql://"):]

if _db_url.startswith("sqlite"):
    # sync: plain sqlite:///..., async: sqlite+aiosqlite:///...
    _sync_url = _db_url.replace("+aiosqlite", "")
    _async_url = _db_url if "+aiosqlite" in _db_url else "sqlite+aiosqlite://" + _db_url.split("sqlite://", 1)[1]
    _sync_connect_args = {"check_same_thread": False}
else:
    _sync_url = _db_url
    _async_url = _db_url.replace("+psycopg2", "+asyncpg") if "+psycopg2" in _db_url else _db_url
    _sync_connect_args = {"connect_timeout": 10} if "psycopg2" in _sync_url or _sync_url.startswith("postgresql") else {}

engine = create_engine(
    _sync_url,
    connect_args=_sync_connect_args,
    pool_pre_ping=True,
    pool_recycle=3600,
    echo=settings.ENVIRONMENT == "development",
)

async_engine = create_async_engine(
    _async_url,
    pool_pre_ping=True,
    pool_recycle=3600,
    echo=settings.ENVIRONMENT == "development",
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
AsyncSessionLocal = async_sessionmaker(bind=async_engine, autoflush=False, expire_on_commit=False)


def get_db():
    """Synchronous, request-scoped DB dependency (FastAPIDepends)."""
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


async def get_async_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


# Lightweight async lifespans used by tests + `alembic` don't need this; kept
# minimal to avoid deadlocks in local dev.
def current_timestamp() -> datetime:
    from datetime import datetime, timezone

    return datetime.now(timezone.utc)


# Alias used by the ORM base mixin (see .db.base).
now = current_timestamp


logger = logging.getLogger("jobpilot.pro.db")
