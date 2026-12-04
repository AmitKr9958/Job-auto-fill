"""AI/ML service: configurable OpenAI-compatible provider chat, resume optimisation,
cover letters and screening answers.

All calls speak the OpenAI-compatible /v1/chat/completions protocol exposed by
local Ollama and supported hosted providers. If the provider is unreachable the
caller falls back to deterministic template text so the platform keeps working
offline.

Contract (kept explicit on purpose):

* ``_chat()`` returns the *raw provider JSON body* (a dict).
* ``chat()`` is async and returns the assistant **text** (str).
* ``chat_sync()`` is the blocking equivalent for synchronous call sites.
* ``ollama_chat()`` returns the raw JSON body (used by the AI proxy).
* Empty completions, timeouts and transport errors all surface as
  :class:`AIUnavailableError` so callers can fall back deterministically.
"""

from __future__ import annotations

import json
import logging
import time
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlsplit

import httpx

from ..config import settings
from ..db import session as db_session
from ..db.models.ai_usage_logs import AIUsageLog
from ..schemas import ResumeOptimizeOut

logger = logging.getLogger(__name__)

# Read at import time but re-read inside call bodies so tests can monkeypatch.
_OLLAMA_BASE = settings.AI_BASE_URL.rstrip("/")
_MODEL = settings.AI_MODEL
_TIMEOUT = settings.AI_TIMEOUT_SECONDS


class AIUnavailableError(Exception):
    """Raised when the AI provider is unreachable or returns no usable text."""


# ---------------------------------------------------------------------------
# Low-level chat call
# ---------------------------------------------------------------------------


def _timeout() -> httpx.Timeout:
    """Build a timeout from the current module-level value (monkeypatchable)."""
    value = _TIMEOUT
    if isinstance(value, httpx.Timeout):
        return value
    return httpx.Timeout(float(value), connect=10.0)


def _headers() -> Dict[str, str]:
    key = (settings.AI_API_KEY or "").strip()
    return {"Authorization": f"Bearer {key}"} if key else {}


def _build_payload(
    messages: List[Dict[str, str]],
    *,
    model: Optional[str],
    max_tokens: int,
    temperature: float,
    think: Optional[bool],
) -> Dict[str, Any]:
    payload: Dict[str, Any] = {
        "model": model or _MODEL,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "stream": False,
    }
    # `think` is an Ollama extension; other OpenAI-compatible providers reject
    # unknown keys, so only send it when the configured provider is Ollama.
    effective_think = settings.AI_THINKING if think is None else think
    if effective_think is False and (settings.AI_PROVIDER or "").lower() == "ollama":
        payload["think"] = False
    return payload


def _translate_error(exc: Exception) -> AIUnavailableError:
    if isinstance(exc, httpx.TimeoutException):
        return AIUnavailableError(
            f"AI provider timed out after {_TIMEOUT}s ({type(exc).__name__})."
        )
    if isinstance(exc, httpx.HTTPStatusError):
        return AIUnavailableError(
            f"AI provider returned HTTP {exc.response.status_code}."
        )
    if isinstance(exc, httpx.HTTPError):
        return AIUnavailableError(
            f"AI provider request failed ({type(exc).__name__})."
        )
    if isinstance(exc, ValueError):
        return AIUnavailableError("AI provider returned a non-JSON response.")
    return AIUnavailableError(f"AI provider request failed ({type(exc).__name__}).")


async def _chat(
    messages: List[Dict[str, str]],
    *,
    model: Optional[str] = None,
    max_tokens: int = 1024,
    temperature: float = 0.3,
    think: Optional[bool] = None,
) -> Dict[str, Any]:
    """POST to the OpenAI-compatible endpoint and return the raw JSON body."""
    payload = _build_payload(
        messages, model=model, max_tokens=max_tokens, temperature=temperature, think=think
    )
    async with httpx.AsyncClient(timeout=_timeout()) as client:
        try:
            resp = await client.post(
                f"{_OLLAMA_BASE}/chat/completions", json=payload, headers=_headers()
            )
            resp.raise_for_status()
            body = resp.json()
        except Exception as exc:  # noqa: BLE001 - translated below
            raise _translate_error(exc) from exc
    if not isinstance(body, dict):
        raise AIUnavailableError("AI provider returned a non-object response.")
    return body


def chat_sync(
    messages: List[Dict[str, str]],
    *,
    model: Optional[str] = None,
    max_tokens: int = 1024,
    temperature: float = 0.3,
    think: Optional[bool] = None,
) -> str:
    """Blocking chat completion returning assistant text (for sync call sites)."""
    payload = _build_payload(
        messages, model=model, max_tokens=max_tokens, temperature=temperature, think=think
    )
    with httpx.Client(timeout=_timeout()) as client:
        try:
            resp = client.post(
                f"{_OLLAMA_BASE}/chat/completions", json=payload, headers=_headers()
            )
            resp.raise_for_status()
            body = resp.json()
        except Exception as exc:  # noqa: BLE001 - translated below
            raise _translate_error(exc) from exc
    if not isinstance(body, dict):
        raise AIUnavailableError("AI provider returned a non-object response.")
    return _extract_content(body)


async def ollama_chat(
    messages: List[Dict[str, str]],
    *,
    model: Optional[str] = None,
    max_tokens: int = 1024,
    temperature: float = 0.3,
) -> Dict[str, Any]:
    """Low-level configured-provider chat completion — returns full JSON response."""
    return await _chat(messages, model=model, max_tokens=max_tokens, temperature=temperature)


def _extract_content(body: Dict[str, Any]) -> str:
    """Extract only user-facing assistant text from an OpenAI-compatible response."""
    if not isinstance(body, dict):
        raise AIUnavailableError("AI provider returned an invalid response shape.")
    choices = body.get("choices") or []
    if not choices or not isinstance(choices[0], dict):
        raise AIUnavailableError("AI provider returned no completion choices.")
    choice = choices[0]
    message = choice.get("message") or {}
    content = message.get("content")
    if isinstance(content, str):
        text = content.strip()
    elif isinstance(content, list):
        text = "".join(
            str(part.get("text") or "") for part in content if isinstance(part, dict)
        ).strip()
    else:
        text = ""

    if not text and settings.AI_REASONING_AS_CONTENT:
        # Some reasoning models emit only a reasoning/thinking field.
        for key in ("reasoning", "thinking", "reasoning_content"):
            candidate = message.get(key)
            if isinstance(candidate, str) and candidate.strip():
                text = candidate.strip()
                break

    if not text:
        finish_reason = choice.get("finish_reason") or body.get("done_reason")
        suffix = f" (finish_reason={finish_reason})" if finish_reason else ""
        raise AIUnavailableError(
            "AI provider returned no user-facing content" + suffix + "."
        )
    return text


def _usage_from(body: Dict[str, Any]) -> Dict[str, int]:
    usage = body.get("usage") or {}
    return {
        "prompt_tokens": int(usage.get("prompt_tokens") or 0),
        "completion_tokens": int(usage.get("completion_tokens") or 0),
        "total_tokens": int(usage.get("total_tokens") or 0),
    }


# ---------------------------------------------------------------------------
# High-level AI capabilities
# ---------------------------------------------------------------------------


async def chat(
    messages: List[Dict[str, str]],
    *,
    model: Optional[str] = None,
    max_tokens: int = 1024,
    temperature: float = 0.3,
    think: Optional[bool] = None,
) -> str:
    """Send a multi-turn chat to the configured provider and return assistant text."""
    body = await _chat(
        messages,
        model=model or _MODEL,
        max_tokens=max_tokens,
        temperature=temperature,
        think=think,
    )
    return _extract_content(body)


async def list_models() -> List[str]:
    """Discover model IDs from the configured Ollama/native server."""
    parsed = urlsplit(_OLLAMA_BASE)
    tags_url = f"{parsed.scheme}://{parsed.netloc}/api/tags"
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(tags_url, headers=_headers())
            resp.raise_for_status()
            body = resp.json()
    except Exception as exc:  # noqa: BLE001 - surfaced as unavailable
        raise AIUnavailableError(
            f"AI model discovery failed ({type(exc).__name__})."
        ) from exc
    models: List[str] = []
    for item in body.get("models") or []:
        if isinstance(item, dict):
            name = item.get("name") or item.get("model")
            if name:
                models.append(str(name))
    return sorted(set(models))


async def health() -> Dict[str, Any]:
    """Provider health: is the configured model installed, and discovery latency."""
    started = time.monotonic()
    models = await list_models()
    return {
        "provider": settings.AI_PROVIDER,
        "configured_model": _MODEL,
        "model_available": _MODEL in models,
        "models": models,
        "latency_seconds": round(time.monotonic() - started, 3),
    }


# ---------------------------------------------------------------------------
# Resume optimisation
# ---------------------------------------------------------------------------


async def optimize_resume(
    master_sections: Dict[str, Any],
    job_title: str,
    job_description: str,
    company_summary: Optional[str] = None,
    profile: Optional[Dict[str, Any]] = None,
    *,
    user_id: Optional[int] = None,
) -> ResumeOptimizeOut:
    """Return an AI-tailored resume for a job (with deterministic fallback)."""
    profile = profile or {}
    input_text = _format_resume_prompt(
        master_sections, job_title, job_description, company_summary, profile
    )
    system_prompt = (
        "You are an ATS-optimized resume coach. Respond with RAW JSON ONLY "
        "(no markdown fences, no commentary). The JSON object must contain these "
        "keys as strings or arrays of strings: summary, experience, education, "
        "technical_skills, projects, achievements. Never invent dates, companies, "
        "or qualifications; use the candidate's real data and mirror the job's "
        "keywords and seniority."
    )
    started = time.monotonic()
    try:
        body = await _chat(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": input_text},
            ],
            model=_MODEL,
            max_tokens=4096,
        )
        text = _extract_content(body)
        latency = time.monotonic() - started
        usage = _usage_from(body)
        sections = _parse_sections(text)
        matched, missing = _skill_diff(profile, job_description)
        prompt_tokens = usage["prompt_tokens"] or len(input_text) // 4
        completion_tokens = usage["completion_tokens"] or len(text) // 4
        await _log_usage(
            "resume_generate",
            model=body.get("model") or _MODEL,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            latency=latency,
            cost_usd=0.0,
            input_text=input_text,
            output_text=text,
            user_id=user_id,
        )
        return ResumeOptimizeOut(
            optimized_sections=sections,
            revision_notes=(
                f"AI-optimized using {settings.AI_PROVIDER} "
                f"({body.get('model') or _MODEL})."
            ),
            matched_skills=matched,
            missing_skills=missing,
            provider=settings.AI_PROVIDER,
            model=body.get("model") or _MODEL,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            latency_seconds=latency,
        )
    except AIUnavailableError:
        latency = time.monotonic() - started
        matched, missing = _skill_diff(profile, job_description)
        template = _template_optimize(master_sections, job_title, job_description, profile)
        await _log_usage(
            "resume_generate",
            model=None,
            prompt_tokens=0,
            completion_tokens=0,
            latency=latency,
            cost_usd=0.0,
            input_text=input_text,
            output_text=json.dumps(template["optimized_sections"], default=str)[:2000],
            user_id=user_id,
        )
        return ResumeOptimizeOut(
            optimized_sections=template["optimized_sections"],
            revision_notes=template["revision_notes"],
            matched_skills=matched,
            missing_skills=missing,
            provider="template",
            model=None,
            prompt_tokens=0,
            completion_tokens=0,
            latency_seconds=latency,
        )


# Backwards-compatible sync wrapper (legacy call sites only).
def optimize_resume_sync(
    master_sections: Dict[str, Any],
    job_title: str,
    job_description: str,
    company_summary: Optional[str] = None,
    profile: Optional[Dict[str, Any]] = None,
    *,
    user_id: Optional[int] = None,
) -> ResumeOptimizeOut:
    import asyncio

    return asyncio.run(
        optimize_resume(
            master_sections,
            job_title,
            job_description,
            company_summary,
            profile,
            user_id=user_id,
        )
    )


# ---------------------------------------------------------------------------
# Cover letters
# ---------------------------------------------------------------------------


async def generate_cover_letter(
    job_title: str,
    job_description: str,
    company_summary: Optional[str] = None,
    profile: Optional[Dict[str, Any]] = None,
    *,
    user_id: Optional[int] = None,
) -> str:
    """Draft a tailored cover letter and return its text."""
    profile = profile or {}
    text = _format_cover_letter_prompt(job_title, job_description, company_summary, profile)
    started = time.monotonic()
    try:
        body = await _chat([{"role": "user", "content": text}], model=_MODEL, max_tokens=2048)
        letter = _extract_content(body)
        latency = time.monotonic() - started
        usage = _usage_from(body)
        await _log_usage(
            "cover_letter_generate",
            model=body.get("model") or _MODEL,
            prompt_tokens=usage["prompt_tokens"],
            completion_tokens=usage["completion_tokens"],
            latency=latency,
            cost_usd=0.0,
            input_text=text,
            output_text=letter,
            user_id=user_id,
        )
        return letter
    except AIUnavailableError:
        latency = time.monotonic() - started
        letter = _template_cover_letter(job_title, job_description, profile)
        await _log_usage(
            "cover_letter_generate",
            model=None,
            prompt_tokens=0,
            completion_tokens=0,
            latency=latency,
            cost_usd=0.0,
            input_text=text,
            output_text=letter,
            user_id=user_id,
        )
        return letter


# ---------------------------------------------------------------------------
# Screening answers
# ---------------------------------------------------------------------------


async def generate_screening_answers(
    job_title: str,
    job_description: str,
    profile: Optional[Dict[str, Any]],
    questions: List[str],
    *,
    user_id: Optional[int] = None,
) -> List[str]:
    """Draft short answers to screening questions (one answer per line)."""
    profile = profile or {}
    text = _format_screening_prompt(job_title, job_description, profile, questions)
    started = time.monotonic()
    try:
        body = await _chat([{"role": "user", "content": text}], model=_MODEL, max_tokens=4096)
        raw = _extract_content(body)
        latency = time.monotonic() - started
        usage = _usage_from(body)
        await _log_usage(
            "screening_answers",
            model=body.get("model") or _MODEL,
            prompt_tokens=usage["prompt_tokens"],
            completion_tokens=usage["completion_tokens"],
            latency=latency,
            cost_usd=0.0,
            input_text=text,
            output_text=raw,
            user_id=user_id,
        )
        return _split_answers(raw, len(questions))
    except AIUnavailableError:
        latency = time.monotonic() - started
        answers = _template_screening_answers(job_title, profile, questions)
        await _log_usage(
            "screening_answers",
            model=None,
            prompt_tokens=0,
            completion_tokens=0,
            latency=latency,
            cost_usd=0.0,
            input_text=text,
            output_text=str(answers),
            user_id=user_id,
        )
        return answers


# ---------------------------------------------------------------------------
# Match explanation
# ---------------------------------------------------------------------------


async def explain_match(match_breakdown: Dict[str, Any]) -> str:
    """Return a natural-language explanation of a match score."""
    text = (
        "Explain in plain English why this job scored {score:.0f}% for the "
        "candidate: list the strengths, the gaps, and the top 3 'apply now' reasons."
    ).format(score=float(match_breakdown.get("score", 0.0) * 100))
    started = time.monotonic()
    try:
        body = await _chat([{"role": "user", "content": text}], model=_MODEL, max_tokens=1024)
        explanation = _extract_content(body)
        latency = time.monotonic() - started
        await _log_usage(
            "job_match",
            model=body.get("model") or _MODEL,
            prompt_tokens=0,
            completion_tokens=0,
            latency=latency,
            cost_usd=0.0,
            input_text=text,
            output_text=explanation,
        )
        return explanation
    except AIUnavailableError:
        reasons = match_breakdown.get("reasons") or []
        details = match_breakdown.get("missing") or []
        bullet = "\n".join(f"• {r}" for r in reasons[:5])
        return (
            f"Score {match_breakdown.get('score', 0.0):.0%}. "
            f"Strengths: {bullet}\n"
            f"Gaps: {', '.join(details[:3]) if details else 'none'}."
        )


# ---------------------------------------------------------------------------
# Internals
# ---------------------------------------------------------------------------


def _skill_diff(
    profile: Dict[str, Any], job_description: str
) -> Tuple[List[str], List[str]]:
    skills = list(profile.get("skills") or [])
    desc = (job_description or "").lower()
    matched = [s for s in skills if s and s.lower() in desc]
    missing = [s for s in skills if s and s.lower() not in desc]
    return matched, missing


def _parse_sections(text: str) -> Dict[str, Any]:
    """Parse model output into resume sections (JSON first, then markdown)."""
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.split("\n", 1)[-1]
        if cleaned.endswith("```"):
            cleaned = cleaned[:-3]
        cleaned = cleaned.strip()
    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict) and parsed:
            return {str(k): v for k, v in parsed.items()}
    except (ValueError, TypeError):
        pass

    sections: Dict[str, Any] = {}
    current: Optional[str] = None
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("## "):
            current = line[3:].strip().lower()
            sections[current] = []
        elif line.startswith("# "):
            continue
        elif current:
            sections[current].append(line)
    if not sections:
        sections["summary"] = text[:2000]
    return sections


def _format_resume_prompt(
    master_sections: Dict[str, Any],
    job_title: str,
    job_description: str,
    company_summary: Optional[str],
    profile: Dict[str, Any],
) -> str:
    lines = [
        "Rewrite the candidate's resume sections so they pass an Applicant",
        "Tracking System for the target job.",
        "",
        f"Target job: {job_title}",
        f"Job description: {job_description}",
        f"Company summary: {company_summary or 'N/A'}",
        "",
        "Master resume sections (verbatim text):",
    ]
    for key, val in master_sections.items():
        if isinstance(val, list):
            lines.append(f"[{key.upper()}]:")
            for item in val:
                lines.append(f"  - {item}")
        else:
            lines.append(f"[{key.upper()}]: {val}")
    lines += [
        "",
        "Candidate profile:",
        f"  Name: {profile.get('full_name', 'N/A')}",
        f"  Headline: {profile.get('headline', 'N/A')}",
        f"  Location: {profile.get('location', 'N/A')}",
        f"  Total experience (yrs): {profile.get('total_experience_years', 'N/A')}",
        f"  Relevant experience (yrs): {profile.get('relevant_experience_years', 'N/A')}",
        f"  Current designation: {profile.get('current_designation', 'N/A')}",
        f"  Skills: {', '.join(profile.get('skills', [])) or 'N/A'}",
        "",
        "Rules: keep all facts verbatim (never invent dates or qualifications);",
        "mirror the job's keywords and seniority; reorder sections to highlight",
        "job-relevant experience.",
        "",
        "Output ONLY a JSON object with keys summary, experience, education,",
        "technical_skills, projects, achievements.",
    ]
    return "\n".join(lines)


def _template_optimize(
    master_sections: Dict[str, Any],
    job_title: str,
    job_description: str,
    profile: Dict[str, Any],
) -> Dict[str, Any]:
    """Deterministic fallback: keyword-injection and reordering without AI."""
    job_text = f"{job_title} {job_description}".lower()
    skills = profile.get("skills", []) or []
    matched = [s for s in skills if s.lower() in job_text]

    optimized = dict(master_sections)
    optimized["summary"] = (
        optimized.get("summary")
        or profile.get("headline")
        or "Results-driven professional."
    )
    optimized["technical_skills"] = matched or skills

    experience = optimized.get("experience") or []
    if isinstance(experience, list):

        def _weight(exp: Any) -> int:
            e = str(exp).lower()
            return sum(1 for kw in _norm(job_title).split() if kw in e)

        try:
            experience.sort(key=_weight, reverse=True)
        except TypeError:
            pass

    return {
        "optimized_sections": optimized,
        "revision_notes": (
            "Template fallback (AI provider unavailable or returned no usable text)."
        ),
        "provider": "template",
    }


def _format_cover_letter_prompt(
    job_title: str,
    job_description: str,
    company_summary: Optional[str],
    profile: Dict[str, Any],
) -> str:
    skills = profile.get("skills") or []
    lines = [
        "Write a concise, professional cover letter (3-5 paragraphs) tailored to",
        f"this job: {job_title}.",
        f"Job description: {job_description}",
        f"Company summary: {company_summary or 'N/A'}",
        "Write to: {name}, {location}.".format(
            name=profile.get("full_name", "Hiring team"),
            location=profile.get("location", "") or "",
        ),
        "",
        "Points to include:",
        f" - relevant experience: {profile.get('relevant_experience_years', 'N/A')} yrs",
        f" - headline: {profile.get('headline', 'N/A')}",
        f" - top skill: {skills[0] if skills else 'N/A'}",
        "",
        "Keep it factual, first-person, and 250-400 words. Output only the letter.",
    ]
    return "\n".join(lines)


def _template_cover_letter(
    job_title: str, job_description: str, profile: Dict[str, Any]
) -> str:
    name = profile.get("full_name", "Hiring team")
    loc = profile.get("location", "") or "the role"
    summary = profile.get("headline") or "results-driven professional"
    skills = profile.get("skills", []) or []
    top_skill = skills[0] if skills else "relevant analytics and data-handling skills"
    return (
        f"Dear Hiring Team,\n\n"
        f"I am writing to express my interest in the {job_title} role at {loc}. "
        f"As a {summary} with {profile.get('relevant_experience_years', 'N/A')} years of "
        f"experience, I have honed {top_skill} and a strong record of delivering "
        f"measurable results.\n\n"
        f"In my current role I focus on translating business needs into accurate, "
        f"automatable analytics and reporting. I am confident my technical and "
        f"communication skills align with the requirements of this position.\n\n"
        f"Thank you for your consideration. I look forward to the possibility of "
        f"discussing how I can contribute to your team.\n\nSincerely,\n{name}"
    )


def _format_screening_prompt(job_title, job_description, profile, questions):
    lines = [
        "Draft concise, factual answers (1-3 sentences each) to these screening",
        f"questions about a {job_title} role.",
        f"Job description: {job_description}",
        "Candidate profile:",
        f"  Name: {profile.get('full_name', 'N/A')}",
        f"  Headline: {profile.get('headline', 'N/A')}",
        f"  Location: {profile.get('location', 'N/A')}",
        f"  Relevant experience: {profile.get('relevant_experience_years', 'N/A')} yrs",
        f"  Skills: {', '.join(profile.get('skills', [])) or 'N/A'}",
        "Questions:",
    ]
    lines += [f"  Q{i + 1}. {q}" for i, q in enumerate(questions)]
    lines += [
        "",
        "Answer each briefly and truthfully (do not invent experience).",
        "Output exactly one answer per line, in question order, with no numbering.",
    ]
    return "\n".join(lines)


def _template_screening_answers(job_title, profile, questions):
    years = profile.get("relevant_experience_years", "several")
    skills = profile.get("skills", []) or []
    top = skills[0] if skills else "analytics"
    return [
        f"I have {years} years of relevant experience and strong hands-on {top} "
        f"skills, which align with the core requirements of this role."
        for _ in questions
    ]


def _split_answers(text: str, expected: int) -> List[str]:
    parts = [p.strip() for p in text.split("\n") if p.strip()]
    if not parts:
        return [text.strip()]
    if len(parts) == expected:
        return parts
    if len(parts) > expected:
        return parts[:expected]
    return parts + [parts[-1]] * (expected - len(parts))


def _norm(s: str) -> str:
    return " ".join(str(s).lower().split())


# ---------------------------------------------------------------------------
# Usage metering
# ---------------------------------------------------------------------------


async def _log_usage(
    usage_type: str,
    *,
    model: Optional[str],
    prompt_tokens: int,
    completion_tokens: int,
    latency: float,
    cost_usd: Optional[float],
    input_text: str,
    output_text: str,
    user_id: Optional[int] = None,
) -> None:
    """Persist an AI usage record. Never let metering crash an AI call."""
    session = None
    try:
        session = db_session.SessionLocal()
        log = AIUsageLog(
            user_id=user_id,
            usage_type=usage_type,
            provider=settings.AI_PROVIDER,
            model=model or _MODEL,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=prompt_tokens + completion_tokens,
            latency_seconds=latency,
            cost_usd=cost_usd,
            input_text=input_text[:2000] if settings.AI_LOG_CONTENT else "",
            output_text=output_text[:2000] if settings.AI_LOG_CONTENT else "",
        )
        session.add(log)
        session.commit()
    except Exception:  # noqa: BLE001 - metering must never break generation
        logger.exception("Failed to persist AI usage log")
    finally:
        if session is not None:
            session.close()
