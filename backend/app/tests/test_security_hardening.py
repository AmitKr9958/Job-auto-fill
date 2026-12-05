"""Security and hardening regression tests for JobPilot Pro."""

from __future__ import annotations

import io
import zipfile

from fastapi.testclient import TestClient

from backend.app import companion, models
from backend.app.services import ai_providers


def _register(client: TestClient, email: str) -> dict:
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "StrongPass123", "full_name": "Hardening User"},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_oversized_password_returns_422_not_500(client: TestClient):
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": "longpw@example.com", "password": "A" * 80, "full_name": "Long Pw"},
    )
    assert resp.status_code == 422, resp.text


def test_login_throttle_blocks_spoofed_xff_flood(client: TestClient):
    _register(client, "victim@example.com")
    for idx in range(16):
        resp = client.post(
            "/api/v1/auth/login",
            data={"username": "victim@example.com", "password": "wrong-password"},
            headers={"X-Forwarded-For": f"198.51.100.{idx + 1}"},
        )
        assert resp.status_code == 401
    blocked = client.post(
        "/api/v1/auth/login",
        data={"username": "victim@example.com", "password": "wrong-password"},
        headers={"X-Forwarded-For": "203.0.113.99"},
    )
    assert blocked.status_code == 429


def test_subscription_blocks_self_service_paid_upgrade(client: TestClient):
    tok = _register(client, "sub@example.com")["access_token"]
    headers = {"Authorization": f"Bearer {tok}"}

    denied = client.post(
        "/api/v1/subscriptions",
        json={"plan": "enterprise", "status": "active"},
        headers=headers,
    )
    assert denied.status_code == 403

    free_ok = client.post(
        "/api/v1/subscriptions",
        json={"plan": "free", "status": "active"},
        headers=headers,
    )
    assert free_ok.status_code == 201, free_ok.text


def test_interview_create_commits_and_lists(client: TestClient, test_db):
    db = test_db()
    try:
        job = models.Job(
            source="test",
            title="BI Lead",
            url="https://jobs.example.test/bi-lead",
            job_status="active",
        )
        db.add(job)
        db.flush()
        sess = _register(client, "interview@example.com")
        app_row = models.Application(
            user_id=sess["user"]["id"],
            job_id=job.id,
            status="Interview",
            reviewed=True,
        )
        db.add(app_row)
        db.commit()
        job_id = job.id
    finally:
        db.close()

    headers = {"Authorization": f"Bearer {sess['access_token']}"}
    created = client.post(
        "/api/v1/interviews",
        json={"job_id": job_id, "stage": "Technical", "status": "Scheduled"},
        headers=headers,
    )
    assert created.status_code == 201, created.text
    listed = client.get("/api/v1/interviews", headers=headers)
    assert listed.status_code == 200
    assert len(listed.json()) == 1


def test_analytics_both_date_filters_succeed(client: TestClient):
    tok = _register(client, "dates@example.com")["access_token"]
    resp = client.get(
        "/api/v1/analytics/dashboard?start_date=2026-01-01&end_date=2026-12-31",
        headers={"Authorization": f"Bearer {tok}"},
    )
    assert resp.status_code == 200, resp.text
    assert "match_score_distribution" in resp.json()


def test_docx_rejects_doctype_entity_injection(client: TestClient):
    tok = _register(client, "xxe@example.com")["access_token"]
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr(
            "word/document.xml",
            '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><w:document/>',
        )
    buf.seek(0)
    resp = client.post(
        "/api/v1/resumes/upload",
        files={"file": ("evil.docx", buf.read(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        headers={"Authorization": f"Bearer {tok}"},
    )
    assert resp.status_code == 400, resp.text


def test_javascript_url_rejected_in_application(client: TestClient, test_db):
    db = test_db()
    try:
        job = models.Job(
            source="test",
            title="Data Engineer",
            url="https://jobs.example.test/de",
            job_status="active",
        )
        db.add(job)
        db.commit()
        job_id = job.id
    finally:
        db.close()

    tok = _register(client, "xss@example.com")["access_token"]
    resp = client.post(
        "/api/v1/applications",
        json={"job_id": job_id, "application_url": "javascript:alert(1)"},
        headers={"Authorization": f"Bearer {tok}"},
    )
    assert resp.status_code == 422


def test_openrouter_requires_free_model_suffix(monkeypatch):
    monkeypatch.setattr(ai_providers.settings, "AI_PROVIDER", "openrouter")
    monkeypatch.setattr(ai_providers.settings, "AI_BASE_URL", "https://openrouter.ai/api/v1")
    monkeypatch.setattr(ai_providers.settings, "AI_PROXY_ALLOWED_HOSTS", "openrouter.ai")
    monkeypatch.setattr(ai_providers.settings, "AI_API_KEY", "test-key")
    monkeypatch.setattr(ai_providers.settings, "AI_MODEL", "openai/gpt-4o-mini")
    ok, _ = ai_providers.is_trusted_destination()
    assert ok is False

    monkeypatch.setattr(ai_providers.settings, "AI_MODEL", "google/gemma-4-26b-a4b-it:free")
    ok2, _ = ai_providers.is_trusted_destination()
    assert ok2 is True


def test_companion_origin_pna_and_auth():
    c = TestClient(companion.app)
    bad_origin = c.get("/health", headers={"Origin": "https://evil.example.com"})
    assert bad_origin.status_code == 403

    pna = c.options(
        "/v1/chat/completions",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Private-Network": "true",
        },
    )
    assert pna.status_code == 204
    assert pna.headers.get("access-control-allow-origin") == "http://localhost:3000"
    assert pna.headers.get("access-control-allow-private-network") == "true"

    unauth = c.post(
        "/v1/chat/completions",
        json={"model": "qwen2.5:3b", "messages": [{"role": "user", "content": "hi"}]},
    )
    assert unauth.status_code == 401

    bad_host = c.get("/health", headers={"Host": "evil.attacker.example:11435"})
    assert bad_host.status_code == 403


def test_cover_letter_rejects_cross_user_resume_id(client: TestClient, test_db):
    db = test_db()
    try:
        job = models.Job(
            source="test",
            title="Analytics Engineer",
            url="https://jobs.example.test/ae",
            job_status="active",
        )
        db.add(job)
        db.commit()
        job_id = job.id
    finally:
        db.close()

    user_a = _register(client, "cl_a@example.com")
    user_b = _register(client, "cl_b@example.com")
    headers_a = {"Authorization": f"Bearer {user_a['access_token']}"}
    headers_b = {"Authorization": f"Bearer {user_b['access_token']}"}

    r = client.post(
        "/api/v1/resumes",
        json={"title": "A Resume", "file_path": "a.txt", "file_type": "txt"},
        headers=headers_a,
    )
    assert r.status_code == 201, r.text
    resume_id = r.json()["id"]

    denied = client.post(
        "/api/v1/cover-letters",
        json={"job_id": job_id, "resume_id": resume_id, "content": "hello"},
        headers=headers_b,
    )
    assert denied.status_code == 404


def test_soft_deleted_skill_hidden_and_readd_succeeds(client: TestClient):
    tok = _register(client, "skills_iso@example.com")["access_token"]
    headers = {"Authorization": f"Bearer {tok}"}

    created = client.post(
        "/api/v1/users/me/skills",
        json={"name": "Python", "category": "lang", "proficiency": 4.0},
        headers=headers,
    )
    assert created.status_code == 201, created.text
    sid = created.json()["id"]

    assert client.delete(f"/api/v1/users/me/skills/{sid}", headers=headers).status_code == 204
    listed = client.get("/api/v1/users/me/skills", headers=headers)
    assert listed.status_code == 200
    assert listed.json()["total"] == 0

    readded = client.post(
        "/api/v1/users/me/skills",
        json={"name": "Python", "category": "lang", "proficiency": 5.0},
        headers=headers,
    )
    assert readded.status_code == 201, readded.text
    assert readded.json()["proficiency"] == 5.0


def test_interview_with_date_and_missing_job_404(client: TestClient, test_db):
    db = test_db()
    try:
        job = models.Job(
            source="test",
            title="Staff Engineer",
            url="https://jobs.example.test/staff",
            job_status="active",
        )
        db.add(job)
        db.commit()
        job_id = job.id
    finally:
        db.close()

    tok = _register(client, "iv_date@example.com")["access_token"]
    headers = {"Authorization": f"Bearer {tok}"}

    missing = client.post(
        "/api/v1/interviews",
        json={"job_id": 999999, "stage": "Phone", "scheduled_date": "2026-12-10"},
        headers=headers,
    )
    assert missing.status_code == 404

    ok = client.post(
        "/api/v1/interviews",
        json={"job_id": job_id, "stage": "Phone", "scheduled_date": "2026-12-10"},
        headers=headers,
    )
    assert ok.status_code == 201, ok.text
    assert ok.json()["scheduled_date"] == "2026-12-10"
    listed = client.get("/api/v1/interviews", headers=headers)
    assert listed.status_code == 200
    assert listed.json()[0]["scheduled_date"] == "2026-12-10"


def test_ai_match_fallback_labels_deterministic(monkeypatch):
    from backend.app.services import ai_match

    monkeypatch.setattr(ai_match.settings, "AI_PROVIDER", "off")
    res = ai_match.score_with_ai(
        {"title": "Python Engineer", "job_description": "Python SQL"},
        {"skills": ["Python"], "location": "Remote"},
    )
    assert res["provider"] == "deterministic"


def test_profile_url_rejects_javascript_scheme(client: TestClient):
    tok = _register(client, "prof_xss@example.com")["access_token"]
    headers = {"Authorization": f"Bearer {tok}"}
    resp = client.put(
        "/api/v1/users/me/profile",
        json={"full_name": "Test User", "linkedin_url": "javascript:alert(1)"},
        headers=headers,
    )
    assert resp.status_code == 422
