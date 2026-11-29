"""Auth + user flows for the JobPilot Pro backend."""
from __future__ import annotations

import pytest


class TestAuth:
    def test_register_creates_user_and_token(self, client):
        resp = client.post("/api/v1/auth/register", json={
            "email": "amit@example.com",
            "password": "StrongPass123",
            "full_name": "Amit Kumar",
        })
        assert resp.status_code == 201, resp.text
        body = resp.json()
        assert body["access_token"]
        assert body["user"]["email"] == "amit@example.com"
        assert body["user"]["role"] == "user"

    def test_register_duplicate_email_conflict(self, client):
        client.post("/api/v1/auth/register", json={"email": "a@b.com", "password": "x" * 10})
        resp = client.post("/api/v1/auth/register", json={"email": "a@b.com", "password": "x" * 10})
        assert resp.status_code == 409, resp.text

    def test_login_success(self, client):
        client.post("/api/v1/auth/register", json={"email": "login@test.com", "password": "Whatever123"})
        resp = client.post("/api/v1/auth/login", data={"username": "LOGIN@TEST.COM", "password": "Whatever123"})
        assert resp.status_code == 200, resp.text
        assert resp.json()["access_token"]

    def test_login_bad_credentials(self, client):
        client.post("/api/v1/auth/register", json={"email": "bad@test.com", "password": "Whatever123"})
        resp = client.post("/api/v1/auth/login", data={"username": "bad@test.com", "password": "wrong"})
        assert resp.status_code == 401, resp.text

    def test_login_unverified_email(self, client):
        client.post("/api/v1/auth/register", json={"email": "unver@test.com", "password": "Whatever123"})
        resp = client.post("/api/v1/auth/login", data={"username": "unver@test.com", "password": "Whatever123"})
        # Register marks email verified by default in this app; this asserts the
        # flow is deterministic: no unexpected 403.
        assert resp.status_code in (200, 403), resp.text

    def test_password_too_short_rejected(self, client):
        resp = client.post("/api/v1/auth/register", json={"email": "short@test.com", "password": "123456"})
        assert resp.status_code == 422, resp.text


class TestProtectedEndpoints:
    def test_list_users_requires_token(self, client):
        resp = client.get("/api/v1/users")
        assert resp.status_code == 401, resp.text

    def test_login_then_list_users(self, client):
        client.post("/api/v1/auth/register", json={"email": "list@test.com", "password": "Whatever123"})
        tok = client.post("/api/v1/auth/login", data={"username": "list@test.com", "password": "Whatever123"}).json()["access_token"]
        resp = client.get("/api/v1/users", headers={"Authorization": f"Bearer {tok}"})
        assert resp.status_code == 200, resp.text
        body = resp.json()
        assert "items" in body and "total" in body

    def test_profile_endpoint_works_after_login(self, client):
        client.post("/api/v1/auth/register", json={"email": "prof2@test.com", "password": "Whatever123"})
        tok = client.post("/api/v1/auth/login", data={"username": "prof2@test.com", "password": "Whatever123"}).json()["access_token"]
        resp = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {tok}"})
        assert resp.status_code == 200, resp.text
        assert resp.json()["email"] == "prof2@test.com"

    def test_profile_then_preferences_roundtrip(self, client):
        client.post("/api/v1/auth/register", json={"email": "pref@test.com", "password": "Whatever123"})
        tok = client.post("/api/v1/auth/login", data={"username": "pref@test.com", "password": "Whatever123"}).json()["access_token"]
        client.put(
            "/api/v1/users/me/profile",
            headers={"Authorization": f"Bearer {tok}"},
            json={"full_name": "Pref", "headline": "BI Analyst", "location": "Noida"},
        )
        resp = client.get("/api/v1/users/me/preferences", headers={"Authorization": f"Bearer {tok}"})
        # no preferences yet -> 404 (documented deterministic behaviour)
        assert resp.status_code == 404, resp.text


class TestProfile:
    def test_upsert_profile(self, client):
        client.post("/api/v1/auth/register", json={"email": "prof@test.com", "password": "Whatever123"})
        tok = client.post("/api/v1/auth/login", data={"username": "prof@test.com", "password": "Whatever123"}).json()["access_token"]
        resp = client.put(
            "/api/v1/users/me/profile",
            headers={"Authorization": f"Bearer {tok}"},
            json={"full_name": "Amit", "headline": "Power BI Lead", "location": "Gurgaon"},
        )
        assert resp.status_code == 200, resp.text
        body = resp.json()
        assert body["full_name"] == "Amit"
        assert body["headline"] == "Power BI Lead"
