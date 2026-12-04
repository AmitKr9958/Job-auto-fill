"""Live AI verification against the real configured provider (opt-in).

Run with:  RUN_AI_LIVE=1 pytest app/tests/test_ai_live.py -q -s

These tests are skipped by default because they require a running provider.
A skip is NOT a pass: the final report records them separately.
"""
from __future__ import annotations

import asyncio
import os

import pytest

from backend.app.services import ai

RUN_LIVE = os.environ.get("RUN_AI_LIVE", "").strip().lower() in {"1", "true", "yes"}
pytestmark = pytest.mark.skipif(
    not RUN_LIVE,
    reason="Live AI tests require RUN_AI_LIVE=1 and a running Ollama provider.",
)


@pytest.fixture(autouse=True)
def _no_usage_writes(monkeypatch):
    async def _noop(*args, **kwargs):
        return None

    monkeypatch.setattr(ai, "_log_usage", _noop)


def test_provider_health_reports_configured_model():
    health = asyncio.run(ai.health())
    print("\n[health]", health)
    assert health["provider"] == "ollama"
    assert health["model_available"] is True, health


def test_real_chat_returns_non_empty_text():
    import time

    started = time.monotonic()
    text = asyncio.run(ai.chat([{"role": "user", "content": "Reply with exactly: PONG"}]))
    elapsed = time.monotonic() - started
    print(f"\n[chat] {elapsed:.1f}s -> {text!r}")
    assert text.strip(), "provider returned empty text"
    assert "pong" in text.lower()


def test_real_cover_letter_is_generated():
    import time

    started = time.monotonic()
    letter = asyncio.run(
        ai.generate_cover_letter(
            job_title="Senior Power BI Developer",
            job_description=(
                "Build Power BI dashboards, model data with DAX, and partner with "
                "stakeholders in a BFSI environment. Requires 7+ years BI experience."
            ),
            profile={
                "full_name": "Taylor Example",
                "headline": "Senior Power BI Developer",
                "location": "Sample City",
                "relevant_experience_years": 7,
                "skills": ["Power BI", "DAX", "SQL"],
            },
        )
    )
    elapsed = time.monotonic() - started
    print(f"\n[cover-letter] {elapsed:.1f}s, {len(letter)} chars")
    assert len(letter) > 120, letter
    # The template fallback has this exact opening; a generated letter should
    # be longer and reference the role or the company context.
    assert "Senior Power BI Developer" in letter or "Power BI" in letter
