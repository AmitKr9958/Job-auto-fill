from __future__ import annotations
import sys
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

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
from backend.app.db.base import Base

# Purge any app/backend.app modules that may have leaked in.
for _name in list(sys.modules):
    if _name.startswith('app.') or _name.startswith('backend.app'):
        try:
            del sys.modules[_name]
        except KeyError:
            pass

SQLITE_URL = 'sqlite:///:memory:'
ENGINE = create_engine(SQLITE_URL, connect_args={'check_same_thread': False})
SessionLocal = sessionmaker(bind=ENGINE, expire_on_commit=False)


def override_get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db
Base.metadata.create_all(bind=ENGINE)


@pytest.fixture(scope='function')
def client():
    import sys as _sys
    _debug_backend = str(_ROOT / 'backend')
    _sys.path = [p for p in _sys.path if p != _debug_backend]
    # Purge any leaked 'app' modules (the loose app package) from sys.modules so
    # they cannot be re-imported after the 'backend' path is removed. We purge the
    # exact 'app' module and any 'app.*' submodules.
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
    Base.metadata.drop_all(bind=ENGINE)
    Base.metadata.create_all(bind=ENGINE)
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.pop(get_db, None)
