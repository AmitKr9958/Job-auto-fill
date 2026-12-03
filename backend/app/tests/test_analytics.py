import pytest
from datetime import date

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app.api.analytics_router import get_db as _analytics_get_db
from backend.app.api.auth_router import get_db as auth_get_db
from backend.app.api.job_router import get_db as job_get_db
from backend.app.api.users_router import get_db as users_get_db
from backend.app.db.base import Base
from backend.app.db.session import get_db as _app_get_db
from backend.app.main import app  # noqa: F401
from backend.app import models  # noqa: F401

_engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
    echo=True,
)
_factory = sessionmaker(bind=_engine, expire_on_commit=False)
with _engine.begin() as conn:
    Base.metadata.drop_all(bind=conn)
    Base.metadata.create_all(bind=conn)

@pytest.fixture
def client():
    """Self-contained client: isolated SQLite engine + full dependency overrides.

    The repo conftest `client` fixture is broken (`import app` — the app is
    `backend.app`), so this fixture replaces it with a clean override so every
    request (register/login/dashboard) runs against one isolated SQLite DB.
    """
    def _override_get_db():
        db = _factory()
        try:
            yield db
        finally:
            db.commit()
            db.close()

    # Route-level get_db wrappers delegate to the app's get_db, so overriding the
    # app's get_db covers every endpoint (auth, users, job, analytics).
    app.dependency_overrides[_app_get_db] = _override_get_db
    app.dependency_overrides[_analytics_get_db] = _override_get_db
    app.dependency_overrides[auth_get_db] = _override_get_db
    app.dependency_overrides[users_get_db] = _override_get_db
    app.dependency_overrides[job_get_db] = _override_get_db

    with TestClient(app) as c:
        yield c

    app.dependency_overrides.clear()

def _seed(db, user_id):
    companies = [models.Company(name=n) for n in ("Acme", "Beta", "Gamma")]
    db.add_all(companies)
    db.flush()
    jobs = [
        models.Job(id=1, url="http://j1", title="Power BI Lead", company_id=companies[0].id,
                   location="Gurugram", job_status="active", posted_date=date(2026, 11, 1), source="naukri"),
        models.Job(id=2, url="http://j2", title="BI Manager", company_id=companies[1].id,
                   location="Delhi", job_status="active", posted_date=date(2026, 11, 10), source="linkedin"),
        models.Job(id=3, url="http://j3", title="Analyst", company_id=companies[2].id,
                   location="Gurugram", job_status="closed", posted_date=date(2026, 10, 1), source="indeed"),
    ]
    db.add_all(jobs)
    db.flush()
    db.add_all([
        models.SavedJob(user_id=user_id, job_id=1, saved_at=date(2026, 11, 2)),
        models.SavedJob(user_id=user_id, job_id=2, saved_at=date(2026, 11, 3)),
        models.Application(user_id=user_id, job_id=1, status="Applied", submission_date=date(2026, 11, 5), reviewed=True),
        models.Application(user_id=user_id, job_id=2, status="Pending", submission_date=date(2026, 11, 6), reviewed=False),
        models.Application(user_id=user_id, job_id=3, status="Rejected", submission_date=date(2026, 10, 5), reviewed=True),
        models.InterviewRecord(user_id=user_id, application_id=1, job_id=1, stage="technical", status="completed", scheduled_date=date(2026, 11, 8)),
        models.JobMatchScore(job_id=1, user_id=user_id, match_score=75.0),
        models.JobMatchScore(job_id=2, user_id=user_id, match_score=52.0),
        models.JobMatchScore(job_id=3, user_id=user_id, match_score=30.0),
    ])
    db.commit()


def _register(client, email):
    return client.post("/api/v1/auth/register", json={"email": email, "password": "StrongPass123", "full_name": "Test"})

def test_analytics_dashboard_per_user_and_date(client):
    # Register both users (engine A) so password hashes come from the app's own
    # hashing (policy requires >= 8 chars). Seed analytics records and jobs
    # into the isolated engine for user1.
    reg_u1 = _register(client, "u1@example.com")
    assert reg_u1.status_code == 201, reg_u1.text
    user1_id = reg_u1.json()["user"]["id"]

    # Seed analytics records and jobs into the isolated engine for user1.
    db = _factory()
    try:
        _seed(db, user1_id)
        _register(client, "u2@example.com")
        print("ENGINE_A counts:", {
            "jobs": db.query(models.Job).count(),
            "saved": db.query(models.SavedJob).count(),
            "apps": db.query(models.Application).count(),
            "interviews": db.query(models.InterviewRecord).count(),
            "match": db.query(models.JobMatchScore).count(),
        })
    finally:
        db.close()

    logged = client.post(
        "/api/v1/auth/login", data={"username": "u1@example.com", "password": "StrongPass123"})
    print("LOGIN RESP:", logged.status_code, logged.text)
    assert logged.status_code == 200, logged.text
    token = logged.json()["access_token"]

    res = client.get("/api/v1/analytics/dashboard", headers={"Authorization": f"Bearer {token}"})
    body = res.json()
    print("BODY:", body)
    print("AFTER-dashboard engine counts:", {
        "jobs": db.query(models.Job).count(),
        "saved": db.query(models.SavedJob).count(),
    })
    assert res.status_code == 200, f"404/500: {res.text}"

    checks = []
    def check(name, cond):
        checks.append((name, bool(cond)))
        print(("PASS" if cond else "FAIL"), "-", name)

    check("user_id == 1", body["user_id"] == 1)
    check("saved_jobs == 2", body["saved_jobs"] == 2)
    check("applications.total == 3", body["applications"]["total"] == 3)
    check("applications.by_status Applied/Pending/Rejected == 1,1,1",
          body["applications"]["by_status"] == {"Applied": 1, "Pending": 1, "Rejected": 1})
    check("interviews == 1", body["interviews"] == 1)
    check("rejections == 1", body["rejections"] == 1)
    check("total_jobs == 3 (deduplicated)", body["total_jobs"] == 3)
    check("match_score_distribution == {0:1,40:2,80:0}",
          body["match_score_distribution"] == {"0": 1, "40": 2, "80": 0})
    check("applications_by_company == Acme1,Beta1,Gamma1",
          body["applications_by_company"] == [
              {"company": "Acme", "count": 1}, {"company": "Beta", "count": 1}, {"company": "Gamma", "count": 1},
          ])
    check("status_distribution active2,closed1",
          body["status_distribution"] == {"active": 2, "closed": 1})

    filtered = client.get("/api/v1/analytics/dashboard?start_date=2026-11-01&end_date=2026-11-10", headers={"Authorization": f"Bearer {token}"})
    assert filtered.status_code == 200, filtered.text
    fb = filtered.json()
    check("filtered: applications.total == 2", fb["applications"]["total"] == 2)
    check("filtered: by_status Applied/Pending == 1,1", fb["applications"]["by_status"] == {"Applied": 1, "Pending": 1})
    check("filtered: applications_by_company Acme1,Beta1",
          fb["applications_by_company"] == [{"company": "Acme", "count": 1}, {"company": "Beta", "count": 1}])

    # cross-user isolation: user2 is registered but has no analytics data, so
    # both the dashboard and the calculations must return zero (no leakage).
    u2_token = client.post("/api/v1/auth/login", data={"username": "u2@example.com", "password": "StrongPass123"}).json()["access_token"]
    res_u2 = client.get("/api/v1/analytics/dashboard", headers={"Authorization": f"Bearer {u2_token}"})
    assert res_u2.status_code == 200, res_u2.text
    u2b = res_u2.json()
    check("u2 user_id == 2 (user2's own id)", u2b["user_id"] == 2)
    check("u2 saved_jobs == 0 (isolated)", u2b["saved_jobs"] == 0)
    check("u2 applications.total == 0 (isolated)", u2b["applications"]["total"] == 0)

    npass = sum(1 for _, ok in checks if ok)
    print(f"\nRESULT: {npass}/{len(checks)} checks passed")
    assert npass == len(checks)
