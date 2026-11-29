from __future__ import annotations
import sys
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

_ROOT = Path(__file__).resolve().parent.parent.parent.parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

# Remove the 'backend' directory from sys.path. If present, 'import app' would
# resolve to 'backend/app' (the loose 'app' package), which re-registers the same
# ORM tables onto Base.metadata and breaks the test suite. The package itself is
# still importable as 'backend.app' via the project-root entry below.
sys.path = [p for p in sys.path if p != str(_ROOT / 'backend')]

from backend.app import db as db_lib
from backend.app.db.session import get_db
from backend.app.main import app
from backend.app.api import auth_router, users_router, job_router
from backend.app.api.auth_router import get_db as auth_get_db
from backend.app.api.users_router import get_db as users_get_db
from backend.app.api.job_router import get_db as job_get_db
from backend.app.db.base import Base

# Purge any app/backend.app modules that may have leaked in.
for _name in list(sys.modules):
    if _name.startswith('app.') or _name.startswith('backend.app'):
        try:
            del sys.modules[_name]
        except KeyError:
            pass


@pytest.fixture
def test_db():
    """A function-scoped, fresh in-memory SQLite engine + session factory.

    Each test gets its own isolated database (in-memory, StaticPool so every
    connection shares one database). This guarantees no cross-test state
    leakage and guarantees no test touches the persistent dev.db.
    """
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool

    engine = create_engine(
        'sqlite:///:memory:',
        connect_args={'check_same_thread': False},
        poolclass=StaticPool,
    )
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    factory._engine = engine  # keep a reference so the fixture can dispose it

    with engine.begin() as conn:
        Base.metadata.drop_all(bind=conn)
        Base.metadata.create_all(bind=conn)

    return factory


@pytest.fixture
def client(test_db):
    import sys as _sys
    _debug_backend = str(_ROOT / 'backend')
    _sys.path = [p for p in _sys.path if p != _debug_backend]
    # Purge any leaked 'app' modules (the loose app package) from sys.modules so
    # they cannot be re-imported after the 'backend' path is removed.
    for _m in [m for m in _sys.modules if m == 'app' or m.startswith('app.')]:
        del _sys.modules[_m]

    print("=== FIXTURE sys.path ===")
    for i, p in enumerate(_sys.path):
        print(i, repr(p))
    print("DEBUG conftest fixture: full sys.path:")
    for i, p in enumerate(_sys.path):
        print("  ", i, repr(p))
    try:
        import app as _app
        print("FIXTURE: 'app' importable ->", _app.__name__, _app.__file__)
    except Exception as e:
        print("FIXTURE: 'app' NOT importable:", type(e).__name__)

    # Each test gets a FRESH in-memory SQLite engine (with StaticPool so every
    # connection shares ONE database). The engine and session factory are rebuilt
    # per test so cross-test state can never leak.
    def override_get_db():
        db = test_db()
        try:
            yield db
        finally:
            db.commit()
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    # The routers each define their own `get_db` wrapper that delegates to the
    # app's get_db; override those too so every request path uses the test
    # engine instead of the real (persistent dev.db) engine.
    app.dependency_overrides[auth_get_db] = override_get_db
    app.dependency_overrides[users_get_db] = override_get_db
    app.dependency_overrides[job_get_db] = override_get_db

    with TestClient(app) as c:
        yield c

    app.dependency_overrides.pop(get_db, None)
    test_db._engine.dispose()
