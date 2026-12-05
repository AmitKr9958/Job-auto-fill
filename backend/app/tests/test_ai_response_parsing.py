"""Regression tests for extracting real assistant text from AI responses."""
from __future__ import annotations

import asyncio

import pytest

from backend.app.services import ai as ai_service


def _run(coro):
    return asyncio.run(coro)


def _response(content, finish_reason="stop"):
    return {
        "model": "qwen2.5:3b",
        "choices": [{
            "index": 0,
            "message": {"role": "assistant", "content": content},
            "finish_reason": finish_reason,
        }],
        "usage": {"prompt_tokens": 5, "completion_tokens": 7, "total_tokens": 12},
    }


def test_extract_content_returns_plain_assistant_text():
    assert ai_service._extract_content(_response("  Hello from the model  ")) == "Hello from the model"


def test_extract_content_joins_text_blocks():
    assert ai_service._extract_content(_response([
        {"type": "text", "text": "Hello "},
        {"type": "text", "text": "world"},
    ])) == "Hello world"


def test_extract_content_rejects_empty_thinking_only_response():
    with pytest.raises(ai_service.AIUnavailableError, match="finish_reason=length"):
        ai_service._extract_content(_response("", finish_reason="length"))


def test_chat_returns_text_not_raw_provider_json(monkeypatch):
    async def fake_chat(*args, **kwargs):
        return _response("Chat answer")

    monkeypatch.setattr(ai_service, "_chat", fake_chat)
    result = _run(ai_service.chat([{"role": "user", "content": "Say hello"}]))
    assert result == "Chat answer"
    assert isinstance(result, str)


def test_cover_letter_returns_text_not_raw_provider_json(monkeypatch):
    async def fake_chat(*args, **kwargs):
        return _response("Dear Hiring Team, I am interested in this role.")

    async def no_usage(*args, **kwargs):
        return None

    monkeypatch.setattr(ai_service, "_chat", fake_chat)
    monkeypatch.setattr(ai_service, "_log_usage", no_usage)
    result = _run(ai_service.generate_cover_letter(
        "BI Developer", "Build Power BI dashboards", profile={"full_name": "Test User"}
    ))
    assert isinstance(result, str)
    assert result.startswith("Dear Hiring Team")


def test_screening_answers_use_generated_assistant_text(monkeypatch):
    async def fake_chat(*args, **kwargs):
        return _response("I have five years of experience.\nI use Power BI and SQL.")

    async def no_usage(*args, **kwargs):
        return None

    monkeypatch.setattr(ai_service, "_chat", fake_chat)
    monkeypatch.setattr(ai_service, "_log_usage", no_usage)
    result = _run(ai_service.generate_screening_answers(
        "BI Developer", "Power BI and SQL", {"skills": ["Power BI", "SQL"]},
        ["Describe your experience", "Which tools do you use?"],
    ))
    assert result == ["I have five years of experience.", "I use Power BI and SQL."]



def test_configured_hosted_provider_uses_server_bearer_key(monkeypatch):
    captured = {}

    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return _response("Hosted response")

    class FakeClient:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url, *, json, headers=None):
            captured.update({"url": url, "headers": headers, "payload": json})
            return FakeResponse()

    monkeypatch.setattr(ai_service.settings, "AI_PROVIDER", "groq")
    monkeypatch.setattr(ai_service.settings, "AI_BASE_URL", "https://api.groq.com/openai/v1")
    monkeypatch.setattr(ai_service.settings, "AI_PROXY_ALLOWED_HOSTS", "api.groq.com")
    monkeypatch.setattr(ai_service.settings, "AI_API_KEY", "test-secret-not-for-logs")
    monkeypatch.setattr(ai_service.httpx, "AsyncClient", FakeClient)
    result = _run(ai_service.ollama_chat(
        [{"role": "user", "content": "Say hello"}],
        model="openai/gpt-oss-20b",
    ))
    assert result["choices"][0]["message"]["content"] == "Hosted response"
    assert captured["url"] == "https://api.groq.com/openai/v1/chat/completions"
    assert captured["headers"] == {"Authorization": "Bearer test-secret-not-for-logs"}
    assert captured["payload"]["model"] == "openai/gpt-oss-20b"


def test_cover_letter_prompt_uses_full_profile_and_forbids_invention():
    prompt = ai_service._format_cover_letter_prompt(
        "Data Engineer",
        "Build pipelines",
        None,
        {
            "full_name": "Test User",
            "headline": "BI Lead",
            "location": "Delhi",
            "relevant_experience_years": 6,
            "skills": ["Power BI", "SQL"],
            "experience": ["Analyst at Acme"],
        },
    )
    assert "Power BI" in prompt
    assert "SQL" in prompt
    assert "Analyst at Acme" in prompt
    assert "Do not invent" in prompt
    assert "Dear Hiring Team" in prompt
