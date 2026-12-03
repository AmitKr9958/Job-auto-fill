"""AI provider resilience: transport failures must surface as AIUnavailableError.

Callers (matching, resume tailoring, the AI proxy) fall back on
AIUnavailableError only. A raw httpx exception would become an unhandled 500.
"""
from __future__ import annotations

import asyncio

import pytest

from backend.app.services import ai as ai_service
from backend.app.services.ai import AIUnavailableError, ollama_chat


def _run(coro):
    return asyncio.run(coro)


class TestErrorTranslation:
    def test_connection_refused_becomes_ai_unavailable(self, monkeypatch):
        # Port 9 (discard) is closed on the test host.
        monkeypatch.setattr(ai_service, "_OLLAMA_BASE", "http://127.0.0.1:9/v1")
        monkeypatch.setattr(ai_service, "_TIMEOUT", 3.0)
        with pytest.raises(AIUnavailableError):
            _run(ollama_chat([{"role": "user", "content": "hi"}]))

    def test_timeout_becomes_ai_unavailable(self, monkeypatch):
        # 10.255.255.1 is non-routable, so the connect/read blocks until timeout.
        monkeypatch.setattr(ai_service, "_OLLAMA_BASE", "http://10.255.255.1:11434/v1")
        monkeypatch.setattr(ai_service, "_TIMEOUT", 1.0)
        with pytest.raises(AIUnavailableError):
            _run(ollama_chat([{"role": "user", "content": "hi"}]))

    def test_no_raw_httpx_exception_escapes(self, monkeypatch):
        import httpx

        monkeypatch.setattr(ai_service, "_OLLAMA_BASE", "http://127.0.0.1:9/v1")
        monkeypatch.setattr(ai_service, "_TIMEOUT", 3.0)
        try:
            _run(ollama_chat([{"role": "user", "content": "hi"}]))
        except AIUnavailableError:
            pass
        except httpx.HTTPError as exc:  # pragma: no cover - this is the failure mode
            pytest.fail(f"raw httpx error escaped instead of AIUnavailableError: {exc!r}")
