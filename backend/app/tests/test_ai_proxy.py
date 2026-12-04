"""Security and contract tests for the authenticated AI proxy."""
from __future__ import annotations

from datetime import timedelta
import sys
import importlib

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.app import models
from backend.app.core.security import create_access_token, hash_password
from backend.app.db import session as db_session

proxy_module = importlib.import_module("backend.app.api.ai_proxy_router")


@pytest.fixture
def proxy_client(test_db):
    """Mount the real proxy router against an isolated in-memory test DB."""
    app = FastAPI()
    app.include_router(proxy_module.router, prefix="/api/v1/ai")

    def override_get_db():
        db = test_db()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[db_session.get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_proxy_routes_are_registered_in_main_application():
    main_app = sys.modules["conftest"].app
    paths = main_app.openapi()["paths"]
    assert "/api/v1/ai/chat/completions" in paths
    assert "/api/v1/ai/models" in paths


def _register_and_token(test_db, email="proxy@example.com", active=True):
    db = test_db()
    try:
        user = models.User(
            email=email,
            password_hash=hash_password("StrongProxyPass123"),
            role="user",
            is_active=active,
            is_email_verified=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        token = create_access_token(user.id)
        return token, user.id
    finally:
        db.close()


def _payload(**overrides):
    body = {
        "model": proxy_module.settings.AI_MODEL,
        "messages": [{"role": "user", "content": "Reply with OK"}],
        "max_tokens": 32,
        "temperature": 0,
        "stream": False,
    }
    body.update(overrides)
    return body


def test_proxy_requires_bearer_token(proxy_client, monkeypatch):
    called = False

    async def fake_chat(**kwargs):
        nonlocal called
        called = True
        return {"choices": [{"message": {"content": "OK"}}]}

    monkeypatch.setattr(proxy_module, "ollama_chat", fake_chat)
    response = proxy_client.post("/api/v1/ai/chat/completions", json=_payload())
    assert response.status_code == 401
    assert called is False


def test_proxy_rejects_invalid_token(proxy_client):
    response = proxy_client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": "Bearer not-a-valid-token"},
        json=_payload(),
    )
    assert response.status_code == 401


def test_proxy_rejects_expired_token(proxy_client):
    token = create_access_token(1, expires_delta=timedelta(seconds=-1))
    response = proxy_client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=_payload(),
    )
    assert response.status_code == 401


def test_proxy_rejects_disabled_user(proxy_client, test_db):
    token, user_id = _register_and_token(test_db, "disabled@example.com")
    db = test_db()
    try:
        user = db.query(models.User).filter(models.User.id == user_id).first()
        assert user is not None
        user.is_active = False
        db.commit()
    finally:
        db.close()

    response = proxy_client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=_payload(),
    )
    assert response.status_code == 401


def test_proxy_success_uses_server_configured_provider(proxy_client, test_db, monkeypatch):
    token, _ = _register_and_token(test_db)
    captured = {}

    async def fake_chat(**kwargs):
        captured.update(kwargs)
        return {
            "id": "test-completion",
            "choices": [{"index": 0, "message": {"role": "assistant", "content": "OK"}, "finish_reason": "stop"}],
            "usage": {"prompt_tokens": 3, "completion_tokens": 1, "total_tokens": 4},
        }

    monkeypatch.setattr(proxy_module, "ollama_chat", fake_chat)
    monkeypatch.setattr(proxy_module.settings, "AI_PROXY_ALLOWED_HOSTS", "127.0.0.1")
    response = proxy_client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=_payload(),
    )
    assert response.status_code == 200, response.text
    assert response.json()["choices"][0]["message"]["content"] == "OK"
    assert captured["model"] == proxy_module.settings.AI_MODEL
    assert captured["max_tokens"] == 32
    assert captured["temperature"] == 0
    assert "url" not in captured


def test_proxy_rejects_untrusted_server_upstream_host(proxy_client, test_db, monkeypatch):
    token, _ = _register_and_token(test_db)
    called = False

    async def fake_chat(**kwargs):
        nonlocal called
        called = True
        return {}

    monkeypatch.setattr(proxy_module, "ollama_chat", fake_chat)
    monkeypatch.setattr(proxy_module.settings, "AI_BASE_URL", "http://169.254.169.254/latest")
    monkeypatch.setattr(proxy_module.settings, "AI_PROXY_ALLOWED_HOSTS", "127.0.0.1,localhost")
    response = proxy_client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=_payload(),
    )
    assert response.status_code == 503
    assert called is False


def test_proxy_rejects_unapproved_model(proxy_client, test_db, monkeypatch):
    token, _ = _register_and_token(test_db)
    called = False

    async def fake_chat(**kwargs):
        nonlocal called
        called = True
        return {}

    monkeypatch.setattr(proxy_module, "ollama_chat", fake_chat)
    response = proxy_client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=_payload(model="http://169.254.169.254/latest/meta-data/"),
    )
    assert response.status_code == 400
    assert called is False


def test_proxy_rejects_client_supplied_upstream_url(proxy_client, test_db):
    token, _ = _register_and_token(test_db)
    payload = _payload(upstream_url="http://169.254.169.254/latest/meta-data/")
    response = proxy_client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=payload,
    )
    assert response.status_code == 422


def test_proxy_rejects_oversized_body(proxy_client, test_db):
    token, _ = _register_and_token(test_db)
    payload = _payload(messages=[{"role": "user", "content": "x" * 70_000}])
    response = proxy_client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=payload,
    )
    assert response.status_code in (413, 422)


def test_proxy_returns_sanitized_upstream_failure(proxy_client, test_db, monkeypatch):
    token, _ = _register_and_token(test_db)

    async def failed_chat(**kwargs):
        raise RuntimeError("sensitive upstream detail")

    monkeypatch.setattr(proxy_module, "ollama_chat", failed_chat)
    monkeypatch.setattr(proxy_module.settings, "AI_PROXY_ALLOWED_HOSTS", "127.0.0.1")
    response = proxy_client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=_payload(),
    )
    assert response.status_code == 502
    assert "sensitive upstream detail" not in response.text



def test_hosted_provider_model_discovery_uses_bearer_key_and_allowlist(
    proxy_client, test_db, monkeypatch
):
    token, _ = _register_and_token(test_db)
    captured = {}

    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {"data": [
                {"id": "openai/gpt-oss-20b"},
                {"id": "unapproved/model"},
            ]}

    class FakeClient:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def get(self, url, headers=None):
            captured.update({"url": url, "headers": headers})
            return FakeResponse()

    monkeypatch.setattr(proxy_module.settings, "AI_PROVIDER", "groq")
    monkeypatch.setattr(proxy_module.settings, "AI_BASE_URL", "https://api.groq.com/openai/v1")
    monkeypatch.setattr(proxy_module.settings, "AI_PROXY_ALLOWED_HOSTS", "api.groq.com")
    monkeypatch.setattr(proxy_module.settings, "AI_API_KEY", "test-secret-not-for-logs")
    monkeypatch.setattr(proxy_module.settings, "AI_MODEL", "openai/gpt-oss-20b")
    monkeypatch.setattr(proxy_module.settings, "AI_ALLOWED_MODELS", "openai/gpt-oss-20b")
    monkeypatch.setattr(proxy_module.httpx, "AsyncClient", FakeClient)

    response = proxy_client.get(
        "/api/v1/ai/models",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 200, response.text
    assert response.json() == {
        "provider": "groq",
        "models": ["openai/gpt-oss-20b"],
    }
    assert captured["url"] == "https://api.groq.com/openai/v1/models"
    assert captured["headers"] == {"Authorization": "Bearer test-secret-not-for-logs"}


def test_hosted_provider_requires_https_and_server_key(
    proxy_client, test_db, monkeypatch
):
    token, _ = _register_and_token(test_db)
    monkeypatch.setattr(proxy_module.settings, "AI_PROVIDER", "groq")
    monkeypatch.setattr(proxy_module.settings, "AI_BASE_URL", "http://api.groq.com/openai/v1")
    monkeypatch.setattr(proxy_module.settings, "AI_PROXY_ALLOWED_HOSTS", "api.groq.com")
    monkeypatch.setattr(proxy_module.settings, "AI_API_KEY", "")
    response = proxy_client.get(
        "/api/v1/ai/models",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 503
