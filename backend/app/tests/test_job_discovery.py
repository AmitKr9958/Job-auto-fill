"""Tests for job discovery: SFD source interface + storage/search/filter layer.

These tests exercise the *layer* using labeled synthetic fixture data (SFD).
They never claim to be live integrations: live sources (Naukri, Indeed, ...) are
explicitly blocked behind credentials + anti-bot/CAPTCHA/geo controls and are
reported as available=False with the missing credential named.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

_ROOT = Path(__file__).resolve().parent.parent.parent.parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from backend.app import services  # noqa: E402
from backend.app.db import session as db_session  # noqa: E402
from backend.app.main import app  # noqa: E402
from backend.app.schemas import JobCreate, UserCreate  # noqa: E402
from backend.app.services.job_discovery import (  # noqa: E402
    PROVIDER_REGISTRY,
    fetch_source_jobs,
)

EMAIL = "sfduser@example.com"
PASSWORD = "StrongPass123!"


class TestJobDiscoveryInterface:
    """The integration interface behaviour (no live records are fabricated)."""

    @pytest.mark.parametrize("source", ["sfd", "naukri", "indeed", "linkedin"])
    def test_sfd_available_labeled_but_live_not(self, source):
        res = fetch_source_jobs(source)
        if source == "sfd":
            assert res.available is True
            assert res.matches, "SFD should return labeled fixture records"
            assert any("_label" in m for m in res.matches)
            assert "do not present as live" in res.matches[0]["_label"]
        else:
            assert res.available is False
            assert res.matches == []
            # Live sources are identified by the missing credential, never by
            # fabricated records.
            assert res.credentials, f"{source} should name a missing credential"

    def test_unsupported_source(self):
        res = fetch_source_jobs("nota-real-source")
        assert res.available is False
        assert "unsupported" in res.reason

    def test_registry_covers_known_sources(self):
        known = {"sfd"} | services.job_discovery.LIVE_SOURCES
        assert set(PROVIDER_REGISTRY) == known

    def test_sfd_matches_are_real_records_not_mocked_api(self):
        # The SFD source returns records taken from a static, clearly-labelled
        # fixture list (no HTTP call, no mocked API response).
        res = fetch_source_jobs("sfd")
        assert res.available is True
        titles = [m["title"] for m in res.matches]
        assert "Senior Power BI Developer" in titles
        assert "BI Lead" in titles
        assert "Data Analyst (SQL + Tableau)" in titles


class TestSearchFiltersLayer:
    """The DB storage + search + filter layer is exercised with SFD records."""

    @pytest.fixture(scope="function")
    def seed(self, client, test_db):
        # Register + login a test user, then seed SFD records directly.
        db = test_db()
        user = services.user.create(
            db, UserCreate(email=EMAIL, password=PASSWORD, full_name="SFD User"))
        db.flush()
        for job in services.job_discovery.SFD_JOBS:
            services.job.create(
                db,
                JobCreate(
                    source=job["source"],
                    extern_id=None,
                    title=job["title"],
                    location=job["location"],
                    remote_allowed=(job["location"] == "Remote"),
                    employment_type=job["employment_type"],
                    salary_range=job["salary_range"],
                    experience_min=job["experience_min"],
                    experience_max=job["experience_max"],
                    seniority=job["seniority"],
                    job_description=job["job_description"],
                    url=job["url"],
                    career_url=None,
                    posted_date=None,
                    expires_date=None,
                    job_status="active",
                ),
            )
        db.commit()
        return user

    def login(self, client):
        # Register is idempotent here: the seed fixture already created the user;
        # a duplicate register returns 409 which is ignored.
        client.post("/api/v1/auth/register", json={
            "email": EMAIL, "password": PASSWORD, "full_name": "SFD User",
        })
        resp = client.post(
            "/api/v1/auth/login", data={"username": EMAIL, "password": PASSWORD},
        )
        assert resp.status_code == 200, resp.text
        return resp.json()["access_token"]

    def _search(self, client, token, payload):
        return client.post(
            "/api/v1/jobs/search",
            headers={"Authorization": f"Bearer {token}"},
            json=payload,
        )

    def test_search_by_keywords_and_location(self, client, seed):
        token = self.login(client)
        res = self._search(client, token, {"keywords": "Power BI", "location": "Gurugram"})
        assert res.status_code == 200
        items = res.json()
        assert any("Power BI" in i["title"] and "Gurugram" in i["location"] for i in items)

    def test_search_filter_remote(self, client, seed):
        token = self.login(client)
        res = self._search(client, token, {"remote": True})
        assert res.status_code == 200
        items = res.json()
        assert any(i["location"] == "Remote" and i["employment_type"] == "Full Time" for i in items)

    def test_search_filter_employment_type(self, client, seed):
        token = self.login(client)
        res = self._search(client, token, {"employment_type": "Contract"})
        assert res.status_code == 200
        items = res.json()
        assert any(i["location"] == "Noida" and i["employment_type"] == "Contract" for i in items)

    def test_search_filter_experience_max(self, client, seed):
        token = self.login(client)
        res = self._search(client, token, {"max_experience": 6})
        assert res.status_code == 200
        items = res.json()
        # Only Data Analyst (3-6 yrs) qualifies.
        assert len(items) == 1
        assert items[0]["title"] == "Data Analyst (SQL + Tableau)"

    def test_search_filter_seniority(self, client, seed):
        token = self.login(client)
        res = self._search(client, token, {"seniority": "Lead"})
        assert res.status_code == 200
        titles = [i["title"] for i in res.json()]
        assert "BI Lead" in titles
