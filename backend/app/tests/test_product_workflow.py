"""End-to-end API workflow for the core product surface.

These are HTTP integration tests (FastAPI TestClient + isolated SQLite).  They
exercise the actual routes the dashboard calls, not service functions in
isolation.
"""

from __future__ import annotations

from datetime import date

import pytest

from backend.app import models, services
from backend.app.services.job_sources import SourceJob


def _register(client, email: str = "flow@example.com") -> str:
    response = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "SyntheticPass123", "full_name": "Flow User"},
    )
    assert response.status_code == 201, response.text
    return response.json()["access_token"]


def _headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def workflow_client(client):
    token = _register(client)
    return client, token


def test_profile_skill_resume_and_application_journey(workflow_client, test_db):
    client, token = workflow_client
    headers = _headers(token)

    profile = client.put(
        "/api/v1/users/me/profile",
        headers=headers,
        json={
            "full_name": "Flow User",
            "headline": "BI Analyst",
            "location": "Delhi, India",
            "total_experience_years": 4,
            "relevant_experience_years": 4,
            "bio_summary": "Synthetic analytics profile.",
        },
    )
    assert profile.status_code == 200, profile.text
    assert profile.json()["headline"] == "BI Analyst"

    skill = client.post(
        "/api/v1/users/me/skills",
        headers=headers,
        json={"name": "Power BI", "proficiency": 4},
    )
    assert skill.status_code == 201, skill.text

    resume_text = (
        "Jordan Example\nBI Analyst\njordan@example.com\n"
        "SUMMARY\nSynthetic analytics professional.\n"
        "SKILLS\nPower BI, SQL, DAX\n"
        "EXPERIENCE\nExample Corp - BI Analyst (2021 - Present)\n"
        "EDUCATION\nExample University - B.Sc Statistics\n"
    )
    upload = client.post(
        "/api/v1/resumes/upload",
        headers=headers,
        files={"file": ("resume.txt", resume_text.encode(), "text/plain")},
        data={"title": "Synthetic Resume"},
    )
    assert upload.status_code == 201, upload.text
    resume = upload.json()
    assert resume["id"]
    assert resume["file_type"] == "txt"

    download = client.get(f"/api/v1/resumes/{resume['id']}/download", headers=headers)
    assert download.status_code == 200
    assert download.content == resume_text.encode()

    # Seed one real-shaped job directly (job creation itself is admin-only).
    db = test_db()
    try:
        job = models.Job(
            source="test",
            title="Power BI Analyst",
            location="Delhi, India",
            remote_allowed=False,
            job_description="Power BI, SQL and DAX dashboards.",
            url="https://example.com/jobs/power-bi-analyst",
            job_status="active",
            posted_date=date(2026, 12, 1),
        )
        db.add(job)
        db.commit()
        job_id = job.id
    finally:
        db.close()

    match = client.get(f"/api/v1/jobs/{job_id}/match", headers=headers)
    assert match.status_code == 200, match.text
    body = match.json()
    assert 0 <= body["match_percent"] <= 100
    assert "subscores" in body
    assert "education_match" in body["subscores"]

    application = client.post(
        "/api/v1/applications",
        headers=headers,
        json={"job_id": job_id, "status": "Review Required"},
    )
    assert application.status_code == 201, application.text
    app_id = application.json()["id"]

    duplicate = client.post(
        "/api/v1/applications",
        headers=headers,
        json={"job_id": job_id, "status": "Review Required"},
    )
    assert duplicate.status_code == 409

    # Recording a submission requires explicit confirmation and a reviewed record.
    no_confirm = client.put(
        f"/api/v1/applications/{app_id}/submit", headers=headers
    )
    assert no_confirm.status_code == 409
    reviewed = client.put(
        f"/api/v1/applications/{app_id}",
        headers=headers,
        json={"reviewed": True, "status": "Interested"},
    )
    assert reviewed.status_code == 200, reviewed.text
    confirmed = client.put(
        f"/api/v1/applications/{app_id}/submit?confirm=true", headers=headers
    )
    assert confirmed.status_code == 200, confirmed.text
    assert confirmed.json()["status"] == "Applied"

    analytics = client.get("/api/v1/analytics/dashboard", headers=headers)
    assert analytics.status_code == 200, analytics.text
    assert analytics.json()["applications"]["total"] == 1

    # A second account can independently match and track the same job.
    other_token = _register(client, "other@example.com")
    other_headers = _headers(other_token)
    other_match = client.get(f"/api/v1/jobs/{job_id}/match", headers=other_headers)
    assert other_match.status_code == 200, other_match.text
    assert other_match.json()["user_id"] != body["user_id"]

    other_application = client.post(
        "/api/v1/applications",
        headers=other_headers,
        json={"job_id": job_id, "status": "Review Required"},
    )
    assert other_application.status_code == 201, other_application.text
    assert other_application.json()["id"] != app_id

    # A second account cannot read the first account's application.
    forbidden = client.get(f"/api/v1/applications/{app_id}", headers=other_headers)
    assert forbidden.status_code == 404
    other_list = client.get("/api/v1/applications", headers=other_headers)
    assert other_list.status_code == 200
    assert other_list.json()["total"] == 1

    # Stored OAuth credentials are write-only and must never be serialized.
    integration = client.put(
        "/api/v1/integrations/linkedin",
        headers=headers,
        json={
            "access_token": "synthetic-access-value",
            "refresh_token": "synthetic-refresh-value",
            "expires_at": "2026-12-31",
        },
    )
    assert integration.status_code == 200, integration.text
    integration_body = integration.json()
    assert "access_token" not in integration_body
    assert "refresh_token" not in integration_body
    assert "credentials_json" not in integration_body
    assert "synthetic-access-value" not in integration.text
    fetched = client.get("/api/v1/integrations/linkedin", headers=headers)
    assert fetched.status_code == 200
    assert "synthetic-access-value" not in fetched.text
    assert "synthetic-refresh-value" not in fetched.text


@pytest.mark.asyncio
async def test_live_source_import_is_persisted_with_attribution(client, test_db, monkeypatch):
    token = _register(client, "discover@example.com")
    headers = _headers(token)

    async def fake_discover(*, keywords="", location="", sources=(), limit=50, client=None):
        return (
            [
                SourceJob(
                    source="remotive",
                    extern_id="synthetic-1",
                    title="Remote BI Analyst",
                    company_name="Synthetic Remote Co",
                    url="https://remotive.com/remote-jobs/synthetic-1",
                    location="Worldwide",
                    remote_allowed=True,
                    employment_type="full_time",
                    job_description="Synthetic test description with Power BI.",
                    posted_date=date(2026, 12, 1),
                    source_name="Remotive",
                    attribution_url="https://remotive.com/",
                )
            ],
            [{"source": "adzuna", "reason": "credentials missing"}],
        )

    monkeypatch.setattr(services.job_sources, "discover", fake_discover)
    response = client.post(
        "/api/v1/jobs/discover",
        headers=headers,
        json={"keywords": "Power BI", "limit": 10},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["created"] == 1
    assert body["jobs"][0]["source"] == "remotive"
    assert body["attribution"] == ["Remotive"]
    assert body["unavailable"][0]["source"] == "adzuna"

    listed = client.get("/api/v1/jobs?page_size=10", headers=headers)
    assert listed.status_code == 200
    assert listed.json()["total"] == 1
