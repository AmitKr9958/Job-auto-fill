"""Tests for token_version revocation, preferences PUT, honest match scoring,
batch matching, public ATS board adapters, notification read & interview CRUD.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
import json

import httpx

from backend.app import models
from backend.app.core.security import create_access_token, create_purpose_token, hash_password
from backend.app.services.job_sources import SourceNotConfigured, discover
from backend.app.services.match import compute_match


def _seed_user(test_db, email="hardening@example.com"):
    db = test_db()
    try:
        u = models.User(
            email=email,
            password_hash=hash_password("StrongPass123!"),
            role="user",
            is_active=True,
            is_email_verified=True,
            token_version=1,
        )
        db.add(u)
        db.commit()
        db.refresh(u)
        return u.id, create_access_token(u.id, token_version=u.token_version)
    finally:
        db.close()


def _seed_job(test_db, title="Senior Data Engineer", description="Python SQL PostgreSQL FastAPI", idx=1):
    db = test_db()
    try:
        j = models.Job(
            source="test",
            extern_id=f"hard-{idx}",
            title=title,
            location="Remote",
            remote_allowed=True,
            job_description=description,
            url=f"https://example.com/jobs/{idx}",
            job_status="active",
        )
        db.add(j)
        db.commit()
        db.refresh(j)
        return j.id
    finally:
        db.close()


def test_token_version_revokes_existing_sessions_on_change_password(client, test_db):
    user_id, tok_a = _seed_user(test_db, "tv-change@example.com")
    tok_b = create_access_token(user_id, token_version=1)

    res_change = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "StrongPass123!", "new_password": "NewStrongPass456!"},
        headers={"Authorization": f"Bearer {tok_a}"},
    )
    assert res_change.status_code == 200
    tok_new = res_change.json()["access_token"]

    # Both prior session tokens (tok_a revoked via jti, tok_b via token_version) fail
    assert client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {tok_a}"}).status_code == 401
    assert client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {tok_b}"}).status_code == 401
    assert client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {tok_new}"}).status_code == 200


def test_token_version_revokes_existing_sessions_on_reset_password(client, test_db):
    user_id, old_tok = _seed_user(test_db, "tv-reset@example.com")
    reset_tok = create_purpose_token(user_id, "password_reset")

    res_reset = client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_tok, "new_password": "ResetStrongPass789!"},
    )
    assert res_reset.status_code == 200
    assert client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {old_tok}"}).status_code == 401


def test_preferences_put_create_and_update_no_unbound_local(client, test_db):
    _, tok = _seed_user(test_db, "prefs-put@example.com")
    headers = {"Authorization": f"Bearer {tok}"}

    first = client.put(
        "/api/v1/users/me/preferences",
        json={
            "preferred_locations": "Bengaluru, Remote",
            "min_salary": 2500000,
            "max_salary": 4500000,
            "target_designations": "Staff Data Engineer, Analytics Engineer",
            "matching_weights_json": json.dumps({"skills_match": 0.4, "experience_match": 0.2}),
        },
        headers=headers,
    )
    assert first.status_code == 200
    assert first.json()["preferred_locations"] == "Bengaluru, Remote"

    # Second PUT exercises update branch where previously created=False was missing
    second = client.put(
        "/api/v1/users/me/preferences",
        json={"min_salary": 3000000, "remote_allowed": True},
        headers=headers,
    )
    assert second.status_code == 200
    assert second.json()["min_salary"] == 3000000

    # Invalid min > max rejected with 422
    bad = client.put(
        "/api/v1/users/me/preferences",
        json={"min_salary": 500, "max_salary": 100},
        headers=headers,
    )
    assert bad.status_code == 422


def test_match_missing_metadata_is_neutral_and_honest():
    empty_candidate = {
        "user_id": 99,
        "skills": [],
        "bio_summary": "",
        "work_experience": [],
        "profile": {},
        "education": [],
        "relevant_experience_years": 0,
        "location": "",
    }
    blank_job = {
        "id": 999,
        "title": "Generalist",
        "job_description": "",
        "location": "",
        "remote_allowed": False,
        "salary_range": None,
        "experience_min": None,
        "experience_max": None,
        "industry": None,
    }
    res = compute_match(blank_job, empty_candidate)
    assert res["match_score"] < 45.0
    assert res["recommendation"] == "skip"
    assert res["unknown_factors"]

    # Degree normalization: MCA / Masters matches uppercase requirement
    edu_job = {
        "id": 1000,
        "title": "Python Developer",
        "job_description": "Build FastAPI services with PostgreSQL and Python.",
        "education": "MCA",
        "location": "Remote",
        "remote_allowed": True,
    }
    edu_cand = {
        "user_id": 100,
        "skills": [{"name": "Python"}, {"name": "FastAPI"}, {"name": "PostgreSQL"}],
        "education": [{"degree": "mca"}],
        "relevant_experience_years": 4,
        "location": "Remote",
        "matching_weights": {"skills_match": 0.6, "location_match": 0.2, "education_match": 0.2},
    }
    res_edu = compute_match(edu_job, edu_cand)
    assert res_edu["education_match"] == 1.0
    assert res_edu["match_score"] >= 70.0


def test_batch_match_endpoint_and_notifications_and_interviews(client, test_db):
    user_id, tok = _seed_user(test_db, "batch@example.com")
    j1 = _seed_job(test_db, "FastAPI Engineer", "Python FastAPI SQL", 11)
    j2 = _seed_job(test_db, "React Engineer", "React TypeScript", 12)
    headers = {"Authorization": f"Bearer {tok}"}

    res_batch = client.post(
        "/api/v1/jobs/match/batch",
        json={"job_ids": [j1, j2, 999999]},
        headers=headers,
    )
    assert res_batch.status_code == 200
    body = res_batch.json()
    assert len(body["matches"]) == 2
    assert body["missing_job_ids"] == [999999]

    # Save -> Unsave (soft-delete) -> Re-save works
    assert client.post("/api/v1/saved-jobs", json={"job_id": j1}, headers=headers).status_code == 201
    assert client.delete(f"/api/v1/saved-jobs/{j1}", headers=headers).status_code == 204
    assert client.post("/api/v1/saved-jobs", json={"job_id": j1}, headers=headers).status_code == 201

    # Interview create, patch, delete
    ir_create = client.post(
        "/api/v1/interviews",
        json={"job_id": j1, "stage": "technical", "interviewer": "Engineering Lead"},
        headers=headers,
    )
    assert ir_create.status_code == 201
    ir_id = ir_create.json()["id"]
    ir_patch = client.patch(
        f"/api/v1/interviews/{ir_id}",
        json={"status": "completed", "notes": "Strong system design"},
        headers=headers,
    )
    assert ir_patch.status_code == 200
    assert ir_patch.json()["status"] == "completed"
    assert client.delete(f"/api/v1/interviews/{ir_id}", headers=headers).status_code == 204

    # Notification mark-read
    db = test_db()
    try:
        n = models.Notification(user_id=user_id, channel="in_app", title="Alert", body="Match found", severity="info")
        db.add(n)
        db.commit()
        db.refresh(n)
        notif_id = n.id
    finally:
        db.close()

    read_res = client.post(f"/api/v1/notifications/{notif_id}/read", headers=headers)
    assert read_res.status_code == 200
    assert read_res.json()["is_read"] is True


def test_greenhouse_lever_ashby_adapters_and_slug_guard():
    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "boards-api.greenhouse.io/v1/boards/acme/jobs" in url:
            return httpx.Response(200, json={
                "jobs": [{
                    "id": 101,
                    "title": "Backend Engineer",
                    "absolute_url": "https://boards.greenhouse.io/acme/jobs/101",
                    "location": {"name": "Remote - India"},
                    "content": "<p>Python and FastAPI</p>",
                    "updated_at": "2026-12-01T10:00:00Z",
                }]
            })
        if "api.lever.co/v0/postings/beta" in url:
            return httpx.Response(200, json=[{
                "id": "lev-1",
                "text": "Data Platform Engineer",
                "hostedUrl": "https://jobs.lever.co/beta/lev-1",
                "categories": {"location": "Bengaluru", "commitment": "Full Time"},
                "descriptionPlain": "Spark and Airflow",
            }])
        if "api.ashbyhq.com/posting-api/job-board/gamma" in url:
            return httpx.Response(200, json={
                "jobs": [{
                    "id": "ash-1",
                    "title": "ML Infrastructure Engineer",
                    "jobUrl": "https://jobs.ashbyhq.com/gamma/ash-1",
                    "location": "Remote",
                    "isRemote": True,
                    "employmentType": "FullTime",
                    "descriptionPlain": "PyTorch and Kubernetes",
                }]
            })
        return httpx.Response(404)

    async def _run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http_client:
            jobs, unavail = await discover(
                sources=["greenhouse:acme", "lever:beta", "ashby:gamma", "greenhouse:bad/slug"],
                limit=20,
                client=http_client,
            )
            return jobs, unavail

    jobs, unavail = asyncio.run(_run())
    assert len(jobs) == 3
    assert {j.source for j in jobs} == {"greenhouse:acme", "lever:beta", "ashby:gamma"}
    assert any(u["source"] == "greenhouse:bad/slug" for u in unavail)


def test_preferences_rejects_nan_unknown_keys_and_partial_range_violation(client, test_db):
    _, tok = _seed_user(test_db, "prefs-strict@example.com")
    headers = {"Authorization": f"Bearer {tok}"}

    # Initialize max_salary = 3000000
    assert client.put("/api/v1/users/me/preferences", json={"min_salary": 1000000, "max_salary": 3000000}, headers=headers).status_code == 200
    # Partial update raising min_salary above stored max_salary must return 422
    assert client.put("/api/v1/users/me/preferences", json={"min_salary": 5000000}, headers=headers).status_code == 422
    # NaN weight must return 422
    assert client.put("/api/v1/users/me/preferences", json={"matching_weights_json": '{"skills_match": NaN}'}, headers=headers).status_code == 422
    # Unknown weight key must return 422
    assert client.put("/api/v1/users/me/preferences", json={"matching_weights_json": '{"evil_key": 1.0}'}, headers=headers).status_code == 422


def test_soft_delete_and_scheduled_active_only_and_email_verification(client, test_db):
    # Create unverified user and verify email via purpose token
    db = test_db()
    try:
        u = models.User(
            email="verifyme@example.com",
            password_hash=hash_password("StrongPass123!"),
            role="user",
            is_active=True,
            is_email_verified=False,
            token_version=1,
        )
        db.add(u)
        db.commit()
        db.refresh(u)
        uid = u.id
    finally:
        db.close()

    vtok = create_purpose_token(uid, "email_verify")
    assert client.post("/api/v1/auth/verify-email/confirm", json={"token": vtok}).status_code == 200
    login_res = client.post(
        "/api/v1/auth/login",
        data={"username": "verifyme@example.com", "password": "StrongPass123!"},
    )
    assert login_res.status_code == 200
    tok = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {tok}"}

    # Work experience, education, certification CRUD
    we = client.post("/api/v1/users/me/work-experience", json={"company": "Acme", "designation": "Engineer"}, headers=headers)
    assert we.status_code == 201
    assert client.get("/api/v1/users/me/work-experience", headers=headers).json()["total"] == 1
    assert client.delete(f"/api/v1/users/me/work-experience/{we.json()['id']}", headers=headers).status_code == 204

    # Scheduled job toggle + active_only=false retains paused schedules
    sj = client.post("/api/v1/automation/scheduled-jobs", json={"job_type": "send_job_alerts", "cron_expression": "0 9 * * *", "timezone": "UTC"}, headers=headers)
    assert sj.status_code == 201
    sj_id = sj.json()["id"]
    assert client.post(f"/api/v1/automation/scheduled-jobs/{sj_id}/toggle", headers=headers).status_code == 200
    assert len(client.get("/api/v1/automation/scheduled-jobs?active_only=true", headers=headers).json()) == 0
    assert len(client.get("/api/v1/automation/scheduled-jobs?active_only=false", headers=headers).json()) == 1

    # Notification prefs GET + PUT + read-all
    assert client.put("/api/v1/notifications/pref/in_app", json={"is_enabled": True, "frequency": "daily"}, headers=headers).status_code == 200
    assert len(client.get("/api/v1/notifications/pref", headers=headers).json()) == 1
    assert client.post("/api/v1/notifications/read-all", headers=headers).status_code == 200


def test_settings_cors_accepts_json_and_csv(monkeypatch):
    from backend.app.config import Settings

    monkeypatch.setenv("BACKEND_CORS_ORIGINS", '["https://a.example.com", "https://b.example.com"]')
    s_json = Settings()
    assert s_json.BACKEND_CORS_ORIGINS == ["https://a.example.com", "https://b.example.com"]

    monkeypatch.setenv("BACKEND_CORS_ORIGINS", "https://c.example.com, https://d.example.com")
    s_csv = Settings()
    assert s_csv.BACKEND_CORS_ORIGINS == ["https://c.example.com", "https://d.example.com"]


def test_sqli_expired_jwt_and_cross_user_idor_matrix(client, test_db):
    uid_a, tok_a = _seed_user(test_db, "idor_a@example.com")
    uid_b, tok_b = _seed_user(test_db, "idor_b@example.com")
    expired = create_access_token(
        uid_a,
        expires_delta=timedelta(minutes=-5),
        token_version=1,
    )
    assert client.get(
        "/api/v1/users/me/profile",
        headers={"Authorization": f"Bearer {expired}"},
    ).status_code == 401

    headers_a = {"Authorization": f"Bearer {tok_a}"}
    headers_b = {"Authorization": f"Bearer {tok_b}"}

    # Cross-user IDOR + SQLi payload on parameterized /jobs/search
    db = test_db()
    try:
        job = models.Job(source="manual", title="Sec Job", url="https://example.com/secjob")
        db.add(job)
        db.flush()
        notif = models.Notification(user_id=uid_a, channel="in_app", title="Private alert", severity="info")
        db.add(notif)
        db.commit()
        job_id = job.id
        notif_id = notif.id
    finally:
        db.close()

    sqli = "' OR '1'='1; DROP TABLE users; --"
    res_search = client.post("/api/v1/jobs/search", json={"keywords": sqli}, headers=headers_a)
    assert res_search.status_code == 200
    assert len(res_search.json()) == 0
    res_list = client.get("/api/v1/jobs", headers=headers_a)
    assert res_list.status_code == 200 and res_list.json()["total"] == 1

    iv = client.post("/api/v1/interviews", json={"job_id": job_id, "stage": "technical"}, headers=headers_a)
    assert iv.status_code == 201
    iv_id = iv.json()["id"]
    sj = client.post(
        "/api/v1/automation/scheduled-jobs",
        json={"job_type": "send_job_alerts", "cron_expression": "0 9 * * *", "timezone": "UTC"},
        headers=headers_a,
    )
    assert sj.status_code == 201
    sj_id = sj.json()["id"]

    assert client.patch(f"/api/v1/interviews/{iv_id}", json={"status": "passed"}, headers=headers_b).status_code == 404
    assert client.delete(f"/api/v1/interviews/{iv_id}", headers=headers_b).status_code == 404
    assert client.post(f"/api/v1/automation/scheduled-jobs/{sj_id}/toggle", headers=headers_b).status_code == 404
    assert client.get(f"/api/v1/automation/scheduled-jobs/{sj_id}/runs", headers=headers_b).status_code == 404
    assert client.post(f"/api/v1/notifications/{notif_id}/read", headers=headers_b).status_code == 404



