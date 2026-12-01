"""Security and contract tests for the authenticated AI proxy."""
from __future__ import annotations

from datetime import timedelta
import sys

from backend.app.core.security import create_access_token


def _all_routes(routes):
    for route in routes:
        yield route
        nested = getattr(route, "router", None)
        if nested is not None and hasattr(nested, "routes"):
            yield from _all_routes(nested.routes)


def _proxy_globals(client):
    test_app = sys.modules["conftest"].app
    routes = list(_all_routes(test_app.routes))
    route = next(
        route for route in routes
        if getattr(route, "name", None) == "proxy_chat_completions"
        or str(getattr(route, "path", "")).endswith("/chat/completions")
    )
    return route.endpoint.__globals__


def _register_and_token(client, email="proxy@example.com"):
    response = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "StrongProxyPass123", "full_name": "Proxy Test"},
    )
    assert response.status_code == 201, response.text
    return response.json()["access_token"]


def _payload(**overrides):
    body = {
        "model": "gemma4:12b",
        "messages": [{"role": "user", "content": "Reply with OK"}],
        "max_tokens": 32,
        "temperature": 0,
        "stream": False,
    }
    body.update(overrides)
    return body


def test_proxy_requires_bearer_token(client, monkeypatch):
    proxy_globals = _proxy_globals(client)
    called = False

    async def fake_chat(**kwargs):
        nonlocal called
        called = True
        return {"choices": [{"message": {"content": "OK"}}]}

    monkeypatch.setitem(proxy_globals, "ollama_chat", fake_chat)
    response = client.post("/api/v1/ai/chat/completions", json=_payload())
    assert response.status_code == 401
    assert called is False


def test_proxy_rejects_invalid_token(client):
    response = client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": "Bearer not-a-valid-token"},
        json=_payload(),
    )
    assert response.status_code == 401


def test_proxy_rejects_disabled_user(client, test_db):
    from backend.app import models

    token = _register_and_token(client, "disabled@example.com")
    db = test_db()
    try:
        user = db.query(models.User).filter(models.User.email == "disabled@example.com").first()
        assert user is not None
        user.is_active = False
        db.commit()
    finally:
        db.close()

    response = client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=_payload(),
    )
    assert response.status_code == 401


def test_proxy_rejects_expired_token(client, monkeypatch):
    token = create_access_token(1, expires_delta=timedelta(seconds=-1))
    response = client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=_payload(),
    )
    assert response.status_code == 401


def test_proxy_success_uses_server_configured_provider(client, monkeypatch):
    proxy_globals = _proxy_globals(client)
    token = _register_and_token(client)
    captured = {}

    async def fake_chat(**kwargs):
        captured.update(kwargs)
        return {
            "id": "test-completion",
            "choices": [{"index": 0, "message": {"role": "assistant", "content": "OK"}, "finish_reason": "stop"}],
            "usage": {"prompt_tokens": 3, "completion_tokens": 1, "total_tokens": 4},
        }

    monkeypatch.setitem(proxy_globals, "ollama_chat", fake_chat)
    monkeypatch.setattr(proxy_globals["settings"], "AI_PROXY_ALLOWED_HOSTS", "127.0.0.1")
    response = client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=_payload(),
    )
    assert response.status_code == 200, response.text
    assert response.json()["choices"][0]["message"]["content"] == "OK"
    assert captured["model"] == "gemma4:12b"
    assert captured["max_tokens"] == 32
    assert captured["temperature"] == 0
    assert "url" not in captured


def test_proxy_rejects_untrusted_server_upstream_host(client, monkeypatch):
    proxy_globals = _proxy_globals(client)
    token = _register_and_token(client)
    called = False

    async def fake_chat(**kwargs):
        nonlocal called
        called = True
        return {}

    monkeypatch.setitem(proxy_globals, "ollama_chat", fake_chat)
    monkeypatch.setattr(proxy_globals["settings"], "AI_BASE_URL", "http://169.254.169.254/latest")
    monkeypatch.setattr(proxy_globals["settings"], "AI_PROXY_ALLOWED_HOSTS", "127.0.0.1,localhost")
    response = client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=_payload(),
    )
    assert response.status_code == 503
    assert called is False


def test_proxy_rejects_unapproved_model(client, monkeypatch):
    proxy_globals = _proxy_globals(client)
    token = _register_and_token(client)
    called = False

    async def fake_chat(**kwargs):
        nonlocal called
        called = True
        return {}

    monkeypatch.setitem(proxy_globals, "ollama_chat", fake_chat)
    response = client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=_payload(model="http://169.254.169.254/latest/meta-data/"),
    )
    assert response.status_code == 400
    assert called is False


def test_proxy_rejects_client_supplied_upstream_url(client):
    token = _register_and_token(client)
    payload = _payload(upstream_url="http://169.254.169.254/latest/meta-data/")
    response = client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=payload,
    )
    assert response.status_code == 422


def test_proxy_rejects_oversized_body(client):
    token = _register_and_token(client)
    payload = _payload(messages=[{"role": "user", "content": "x" * 70_000}])
    response = client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=payload,
    )
    assert response.status_code in (413, 422)


def test_proxy_returns_sanitized_upstream_failure(client, monkeypatch):
    proxy_globals = _proxy_globals(client)
    token = _register_and_token(client)

    async def failed_chat(**kwargs):
        raise RuntimeError("sensitive upstream detail")

    monkeypatch.setitem(proxy_globals, "ollama_chat", failed_chat)
    monkeypatch.setattr(proxy_globals["settings"], "AI_PROXY_ALLOWED_HOSTS", "127.0.0.1")
    response = client.post(
        "/api/v1/ai/chat/completions",
        headers={"Authorization": f"Bearer {token}"},
        json=_payload(),
    )
    assert response.status_code == 502
    assert "sensitive upstream detail" not in response.text
