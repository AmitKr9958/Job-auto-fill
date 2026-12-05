"""Regression tests for multi-tenant bookmarks, search semantics and history."""

from __future__ import annotations

from datetime import datetime, timezone

from backend.app import models
from backend.app.services.match import compute_match


def _register(client, email: str) -> dict:
    response = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "StrongPass123", "full_name": email.split("@")[0]},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _job(db, title="Power BI Developer", company="Acme Analytics", description="Build DAX models"):
    company_row = models.Company(name=company)
    db.add(company_row)
    db.flush()
    job = models.Job(
        source="test",
        title=title,
        company_id=company_row.id,
        job_description=description,
        url=f"https://jobs.example.test/{title.replace(' ', '-').lower()}",
        location="Gurugram",
        remote_allowed=False,
        job_status="active",
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return job


def test_keyword_search_matches_title_or_description(client, test_db):
    db = test_db()
    try:
        job = _job(db, title="Senior Power BI Developer", description="Dashboards and reporting")
        token = _register(client, "search-title@example.com")["access_token"]

        # The phrase appears only in the title.  The old implementation ANDed
        # title and description and returned zero records.
        response = client.post(
            "/api/v1/jobs/search",
            json={"keywords": "Power BI"},
            headers=_auth(token),
        )
        assert response.status_code == 200, response.text
        assert [item["id"] for item in response.json()] == [job.id]
    finally:
        db.close()


def test_keyword_search_matches_company_name(client, test_db):
    db = test_db()
    try:
        job = _job(db, title="Data Analyst", company="Nova Systems", description="SQL reporting")
        token = _register(client, "search-company@example.com")["access_token"]
        response = client.post(
            "/api/v1/jobs/search",
            json={"keywords": "Nova Systems"},
            headers=_auth(token),
        )
        assert response.status_code == 200, response.text
        assert [item["id"] for item in response.json()] == [job.id]
    finally:
        db.close()


def test_location_mismatch_is_not_a_perfect_score():
    job = {
        "title": "Power BI Developer",
        "job_description": "DAX, SQL Server and Power BI",
        "location": "Gurugram",
        "experience_min": 3,
        "experience_max": 6,
        "salary_range": "10-20 LPA",
    }
    candidate = {
        "user_id": 1,
        "skills": [{"name": "Power BI"}, {"name": "SQL Server"}],
        "work_experience": [],
        "education": [],
        "relevant_experience_years": 4,
        "location": "Bengaluru",
    }
    result = compute_match(job, candidate)
    assert result["location_match"] == 0.0, result
    assert "location mismatch" in result["rationale"] or result["location_match"] == 0.0


def test_match_accepts_legacy_string_skill_records():
    job = {
        "title": "Data Analyst",
        "job_description": "Power BI, DAX and SQL",
        "location": "Remote",
    }
    candidate = {
        "user_id": 1,
        "skills": ["Power BI", "DAX"],
        "work_experience": [],
        "education": [],
        "relevant_experience_years": 2,
        "location": "Remote",
    }
    result = compute_match(job, candidate)
    assert result["skills_match"] > 0
    assert set(result["skills_matched"]).issubset({"Power BI", "DAX"})


def test_saved_jobs_are_per_user_and_idempotent(client, test_db):
    db = test_db()
    try:
        job = _job(db, title="Saved Job", company="Bookmark Co")
    finally:
        db.close()

    first = _register(client, "bookmark-a@example.com")
    second = _register(client, "bookmark-b@example.com")
    headers_a = _auth(first["access_token"])
    headers_b = _auth(second["access_token"])

    response_a = client.post("/api/v1/saved-jobs", json={"job_id": job.id}, headers=headers_a)
    response_b = client.post("/api/v1/saved-jobs", json={"job_id": job.id}, headers=headers_b)
    assert response_a.status_code == 201, response_a.text
    assert response_b.status_code == 201, response_b.text

    duplicate = client.post("/api/v1/saved-jobs", json={"job_id": job.id}, headers=headers_a)
    assert duplicate.status_code == 409

    list_a = client.get("/api/v1/saved-jobs", headers=headers_a).json()
    list_b = client.get("/api/v1/saved-jobs", headers=headers_b).json()
    assert list_a["total"] == 1
    assert list_b["total"] == 1
    assert list_a["items"][0]["job"]["title"] == "Saved Job"

    removed = client.delete(f"/api/v1/saved-jobs/{job.id}", headers=headers_a)
    assert removed.status_code == 204
    assert client.get("/api/v1/saved-jobs", headers=headers_a).json()["total"] == 0
    assert client.get("/api/v1/saved-jobs", headers=headers_b).json()["total"] == 1


def test_application_status_history_is_recorded(client, test_db):
    db = test_db()
    try:
        job = _job(db, title="History Job", company="Timeline Co")
    finally:
        db.close()

    session = _register(client, "history@example.com")
    headers = _auth(session["access_token"])
    created = client.post(
        "/api/v1/applications",
        json={"job_id": job.id, "status": "Interested", "reviewed": True},
        headers=headers,
    )
    assert created.status_code == 201, created.text
    app_id = created.json()["id"]

    updated = client.put(
        f"/api/v1/applications/{app_id}",
        json={"status": "Interview", "notes": "Panel scheduled"},
        headers=headers,
    )
    assert updated.status_code == 200, updated.text

    events = client.get(f"/api/v1/applications/{app_id}/events", headers=headers)
    assert events.status_code == 200, events.text
    event_types = [event["event_type"] for event in events.json()]
    assert "created" in event_types
    assert "updated" in event_types
    updated_event = next(event for event in events.json() if event["event_type"] == "updated")
    assert '"from_status": "Interested"' in updated_event["payload"]
    assert '"to_status": "Interview"' in updated_event["payload"]
