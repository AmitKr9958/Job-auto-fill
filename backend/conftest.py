"""Global pytest bootstrap.

The production settings deliberately refuse short JWT signing keys.  A fresh
checkout often has a short local ``SECRET_KEY`` (or no ``.env`` at all), so the
test process must supply a strong, unmistakably test-only value *before* the
application package is imported.  Tests never use the real database: the
in-memory SQLite URL below also prevents accidental connections to the
developer's local PostgreSQL instance during collection.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parent.parent
_BACKEND = Path(__file__).resolve().parent

# Import the application as ``backend.app`` so its ORM tables are registered
# exactly once.  Keeping ``backend/`` on sys.path creates a second, loose
# ``app`` package that redefines the same SQLAlchemy tables.
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))
sys.path = [p for p in sys.path if Path(p).resolve() != _BACKEND]

# Environment variables outrank .env in pydantic-settings.  Only fill values
# that are missing or too short; CI's explicit values remain authoritative.
if len(os.environ.get("SECRET_KEY", "")) < 32:
    os.environ["SECRET_KEY"] = "test-only-secret-key-not-for-any-deployment-0123456789"
os.environ.setdefault(
    "RESUME_ENCRYPTION_KEY",
    "test-resume-key-0123456789abcdef0123456789abcdef",
)
os.environ.setdefault(
    "OAUTH_ENCRYPTION_KEY",
    "test-oauth-key-fedcba9876543210fedcba9876543210",
)
os.environ.setdefault("ENVIRONMENT", "test")
os.environ.setdefault("CREATE_ALL_ON_START", "false")
os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")
os.environ.setdefault("SCHEDULER_ENABLED", "false")
