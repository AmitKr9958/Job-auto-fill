"""Acceptance tests for the machine-authenticated scheduler endpoint.

Covers the contract the GitHub Actions workflow depends on:
auth (fail-closed, constant-time bearer), task allowlist, and idempotent
alert digests.
"""
from __future__ import annotations

from datetime import datetime, timedelta

import pytest

from backend.app import models
from backend.app.config import settings


def _auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def scheduler_token(monkeypatch):
    monkeypatch.setenv("SCHEDULER_TOKEN", "test-scheduler-token")
    return "test-scheduler-token"


class TestAuth:
    def test_disabled_when_token_not_configured(self, client, monkeypatch):
        monkeypatch.delenv("SCHEDULER_TOKEN", raising=False)
        monkeypatch.setattr(settings, "SCHEDULER_TOKEN", "", raising=False)
        r = client.post("/api/v1/tasks/run", json={"task_type": "cleanup_expired_jobs"})
        assert r.status_code == 503
        assert "disabled" in r.json()["detail"].lower()

    def test_missing_token_rejected(self, client, scheduler_token):
        r = client.post("/api/v1/tasks/run", json={"task_type": "cleanup_expired_jobs"})
        assert r.status_code == 401

    def test_wrong_token_rejected(self, client, scheduler_token):
        r = client.post(
            "/api/v1/tasks/run",
            json={"task_type": "cleanup_expired_jobs"},
            headers=_auth("nope"),
        )
        assert r.status_code == 401

    def test_scheme_must_be_bearer(self, client, scheduler_token):
        r = client.post(
            "/api/v1/tasks/run",
            json={"task_type": "cleanup_expired_jobs"},
            headers={"Authorization": f"Basic {scheduler_token}"},
        )
        assert r.status_code == 401


class TestContract:
    def test_route_is_registered(self, client):
        assert "/api/v1/tasks/run" in client.app.openapi()["paths"]

    def test_unsupported_task_rejected(self, client, scheduler_token):
        r = client.post(
            "/api/v1/tasks/run",
            json={"task_type": "drop_all_tables"},
            headers=_auth(scheduler_token),
        )
        assert r.status_code == 422

    def test_extra_fields_rejected(self, client, scheduler_token):
        r = client.post(
            "/api/v1/tasks/run",
            json={"task_type": "cleanup_expired_jobs", "user_id": 1},
            headers=_auth(scheduler_token),
        )
        assert r.status_code == 422

    def test_cleanup_expired_deactivates_old_jobs(self, client, scheduler_token, test_db):
        db = test_db()
        try:
            user = models.User(
                email="sched@example.com",
                password_hash="x",
                role="user",
                is_active=True,
            )
            db.add(user)
            db.commit()
            db.refresh(user)

            old = models.Job(
                title="Old Role",
                source="synthetic",
                url="https://example.test/jobs/old-role",
                job_status="active",
                updated_at=datetime.now() - timedelta(days=30),
            )
            db.add(old)
            db.commit()
            job_id = old.id
        finally:
            db.close()

        r = client.post(
            "/api/v1/tasks/run",
            json={"task_type": "cleanup_expired_jobs"},
            headers=_auth(scheduler_token),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["task_type"] == "cleanup_expired_jobs"
        assert body["users_processed"] >= 1
        assert body["affected"] >= 1

        db = test_db()
        try:
            assert db.get(models.Job, job_id).job_status == "expired"
        finally:
            db.close()


class TestAlertDigestIdempotency:
    def test_second_run_creates_no_duplicate(self, client, scheduler_token, test_db):
        db = test_db()
        try:
            user = models.User(
                email="digest@example.com",
                password_hash="x",
                role="user",
                is_active=True,
            )
            db.add(user)
            db.commit()
            db.refresh(user)

            job = models.Job(
                title="Power BI Lead",
                source="synthetic",
                url="https://example.test/jobs/power-bi-lead",
                job_status="active",
                updated_at=datetime.now(),
            )
            db.add(job)
            db.commit()
            db.refresh(job)

            db.add(models.JobMatchScore(
                job_id=job.id,
                user_id=user.id,
                match_score=88.0,
                recommendation="apply",
            ))
            db.commit()
            uid = user.id
        finally:
            db.close()

        first = client.post("/api/v1/tasks/run", json={"task_type": "send_job_alerts"},
                            headers=_auth(scheduler_token))
        assert first.status_code == 200, first.text
        second = client.post("/api/v1/tasks/run", json={"task_type": "send_job_alerts"},
                             headers=_auth(scheduler_token))
        assert second.status_code == 200, second.text

        db = test_db()
        try:
            digests = db.query(models.Notification).filter(
                models.Notification.user_id == uid,
                models.Notification.title.like("New job matches%"),
            ).all()
            assert len(digests) == 1, f"expected 1 digest, found {len(digests)}"
            assert "88" in (digests[0].body or "")
        finally:
            db.close()
