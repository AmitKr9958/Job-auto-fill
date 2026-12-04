"""Contract tests for the AI service (no network).

These pin the fix for the defect where ``_chat`` returned a raw dict while
every consumer treated the value as text, silently degrading every AI feature
to the template fallback. The provider call is monkeypatched; the parsing and
return-type contracts are what is under test.
"""
from __future__ import annotations

import asyncio

import pytest

from backend.app.services import ai
from backend.app.services.ai import AIUnavailableError


def _body(content: str, model: str = "qwen2.5:3b") -> dict:
    return {
        "id": "chatcmpl-test",
        "model": model,
        "choices": [
            {"index": 0, "message": {"role": "assistant", "content": content},
             "finish_reason": "stop"}
        ],
        "usage": {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15},
    }


@pytest.fixture(autouse=True)
def _no_usage_writes(monkeypatch):
    async def _noop(*args, **kwargs):
        return None

    monkeypatch.setattr(ai, "_log_usage", _noop)


class TestExtraction:
    def test_extracts_string_content(self):
        assert ai._extract_content(_body(" hello ")) == "hello"

    def test_extracts_list_content(self):
        body = {"choices": [{"message": {"content": [{"text": "a"}, {"text": "b"}]}}]}
        assert ai._extract_content(body) == "ab"

    def test_empty_content_raises(self):
        with pytest.raises(AIUnavailableError):
            ai._extract_content(_body(""))

    def test_no_choices_raises(self):
        with pytest.raises(AIUnavailableError):
            ai._extract_content({"choices": []})


class TestParsing:
    def test_parse_json_sections(self):
        sections = ai._parse_sections('{"summary": "x", "experience": ["y"]}')
        assert sections == {"summary": "x", "experience": ["y"]}

    def test_parse_fenced_json(self):
        sections = ai._parse_sections('```json\n{"summary": "x"}\n```')
        assert sections["summary"] == "x"

    def test_parse_markdown_sections(self):
        sections = ai._parse_sections("## Summary\nGreat analyst\n## Skills\nSQL")
        assert sections["summary"] == ["Great analyst"]
        assert sections["skills"] == ["SQL"]

    def test_parse_plain_text_falls_back_to_summary(self):
        assert ai._parse_sections("just prose") == {"summary": "just prose"}

    def test_split_answers_pads_and_truncates(self):
        assert ai._split_answers("a\nb", 2) == ["a", "b"]
        assert ai._split_answers("a", 2) == ["a", "a"]
        assert ai._split_answers("a\nb\nc", 2) == ["a", "b"]

    def test_skill_diff(self):
        matched, missing = ai._skill_diff(
            {"skills": ["Power BI", "SQL"]}, "we need power bi and sql"
        )
        assert matched == ["Power BI", "SQL"] and missing == []


class TestCapabilitiesUseProviderText:
    """The provider's text must reach the caller, not the template."""

    def test_chat_returns_text(self, monkeypatch):
        async def fake_chat(*a, **k):
            return _body("PONG")

        monkeypatch.setattr(ai, "_chat", fake_chat)
        assert asyncio.run(ai.chat([{"role": "user", "content": "hi"}])) == "PONG"

    def test_optimize_resume_parses_provider_json(self, monkeypatch):
        async def fake_chat(*a, **k):
            return _body('{"summary": "AI summary", "technical_skills": ["SQL"]}')

        monkeypatch.setattr(ai, "_chat", fake_chat)
        out = asyncio.run(
            ai.optimize_resume(
                {"summary": "orig"},
                "Power BI Lead",
                "Power BI SQL",
                profile={"skills": ["Power BI", "SQL"], "full_name": "Amit"},
            )
        )
        assert out.provider == "ollama"
        assert out.optimized_sections["summary"] == "AI summary"
        assert out.model == "qwen2.5:3b"
        assert "AI summary" not in out.revision_notes  # notes describe, not embed

    def test_optimize_resume_falls_back_on_unavailable(self, monkeypatch):
        async def fake_chat(*a, **k):
            raise AIUnavailableError("down")

        monkeypatch.setattr(ai, "_chat", fake_chat)
        out = asyncio.run(ai.optimize_resume({"summary": "orig"}, "T", "d", profile={}))
        assert out.provider == "template"
        assert out.optimized_sections["summary"] == "orig"

    def test_cover_letter_returns_provider_text(self, monkeypatch):
        async def fake_chat(*a, **k):
            return _body("Dear Hiring Team, I am excited...")

        monkeypatch.setattr(ai, "_chat", fake_chat)
        letter = asyncio.run(ai.generate_cover_letter("T", "d", profile={}))
        assert letter.startswith("Dear Hiring Team")

    def test_screening_returns_one_per_question(self, monkeypatch):
        async def fake_chat(*a, **k):
            return _body("Answer one\nAnswer two")

        monkeypatch.setattr(ai, "_chat", fake_chat)
        answers = asyncio.run(
            ai.generate_screening_answers("T", "d", {}, ["q1", "q2"])
        )
        assert answers == ["Answer one", "Answer two"]

    def test_explain_match_returns_provider_text(self, monkeypatch):
        async def fake_chat(*a, **k):
            return _body("Strong fit because...")

        monkeypatch.setattr(ai, "_chat", fake_chat)
        assert asyncio.run(ai.explain_match({"score": 0.8})) == "Strong fit because..."


class TestProxyContract:
    def test_ai_proxy_returns_provider_json(self, client, monkeypatch):
        from backend.app.services import ai as ai_mod

        async def fake_chat(*a, **k):
            return _body("PONG")

        async def fake_log(*a, **k):
            return None

        monkeypatch.setattr(ai_mod, "_chat", fake_chat)
        monkeypatch.setattr(ai_mod, "_log_usage", fake_log)

        reg = client.post(
            "/api/v1/auth/register",
            json={"email": "ai@test.com", "password": "Whatever123"},
        )
        tok = reg.json()["access_token"]
        resp = client.post(
            "/api/v1/ai/chat/completions",
            headers={"Authorization": f"Bearer {tok}"},
            json={
                "model": ai_mod._MODEL,
                "messages": [{"role": "user", "content": "hi"}],
                "max_tokens": 16,
            },
        )
        assert resp.status_code == 200, resp.text
        assert resp.json()["choices"][0]["message"]["content"] == "PONG"

    def test_ai_proxy_rejects_unlisted_model(self, client):
        reg = client.post(
            "/api/v1/auth/register",
            json={"email": "ai2@test.com", "password": "Whatever123"},
        )
        tok = reg.json()["access_token"]
        resp = client.post(
            "/api/v1/ai/chat/completions",
            headers={"Authorization": f"Bearer {tok}"},
            json={
                "model": "evil-model",
                "messages": [{"role": "user", "content": "hi"}],
                "max_tokens": 16,
            },
        )
        assert resp.status_code == 400, resp.text

    def test_ai_proxy_requires_auth(self, client):
        resp = client.post(
            "/api/v1/ai/chat/completions",
            json={
                "model": "qwen2.5:3b",
                "messages": [{"role": "user", "content": "hi"}],
                "max_tokens": 16,
            },
        )
        assert resp.status_code == 401, resp.text
