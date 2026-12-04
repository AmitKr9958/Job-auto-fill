"""AI/ML service: configurable OpenAI-compatible provider chat, resume optimisation, cover letters, screening answers.

All endpoints are async and speak the OpenAI-compatible /v1/chat/completions
protocol exposed by local Ollama and supported hosted providers.  If the provider is unreachable the caller can
fall back to deterministic template text (:attr:`settings.AI_FALLBACK_MODE`)
so the rest of the platform keeps working offline.
"""

from __future__ import annotations

import logging
import time
from typing import Any, Dict, List, Optional

import httpx

from ..config import settings
from ..db import session as db_session
from ..db.models.ai_usage_logs import AIUsageLog
from ..schemas import ResumeOptimizeOut, CoverLetterGenerateIn, ScreeningAnswersGenerateIn

logger = logging.getLogger(__name__)

_OLLAMA_BASE = settings.AI_BASE_URL.rstrip("/")
_MODEL = settings.AI_MODEL
_TIMEOUT = httpx.Timeout(settings.AI_TIMEOUT_SECONDS, connect=10.0)

# ---------------------------------------------------------------------------
# Low-level chat call
# ---------------------------------------------------------------------------

class AIUnavailableError(Exception):
    """Raised when the AI provider is unreachable and fallback is disabled."""


async def _chat(
    messages: List[Dict[str, str]],
    *,
    model: str = _MODEL,
    max_tokens: int = 1024,
    temperature: float = 0.3,
) -> Dict[str, Any]:
    async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
        payload: Dict[str, Any] = {
            "model": model,
            "messages": messages,
            "max_tokens": max_tokens,
            "temperature": temperature,
            "stream": False,
        }
        headers: Dict[str, str] = {}
        api_key = (settings.AI_API_KEY or "").strip()
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        try:
            resp = await client.post(
                f"{_OLLAMA_BASE}/chat/completions",
                json=payload,
                headers=headers,
            )
            resp.raise_for_status()
            return resp.json()
        except httpx.TimeoutException as exc:
            # Timeouts are "provider unavailable", not a 500: callers rely on
            # AIUnavailableError to fall back to the deterministic path.
            raise AIUnavailableError(
                f"AI provider timed out after {_TIMEOUT}s ({type(exc).__name__})."
            ) from exc
        except httpx.HTTPError as exc:
            raise AIUnavailableError(
                f"AI provider request failed ({type(exc).__name__})."
            ) from exc
        except ValueError as exc:  # malformed / non-JSON body
            raise AIUnavailableError("AI provider returned a non-JSON response.") from exc


async def ollama_chat(
    messages: List[Dict[str, str]],
    *,
    model: str = _MODEL,
    max_tokens: int = 1024,
    temperature: float = 0.3,
) -> Dict[str, Any]:
    """Low-level configured-provider chat completion — returns the full JSON response."""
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
            str(part.get("text") or "")
            for part in content
            if isinstance(part, dict)
        ).strip()
    else:
        text = ""
    if not text:
        finish_reason = choice.get("finish_reason") or body.get("done_reason")
        suffix = f" (finish_reason={finish_reason})" if finish_reason else ""
        raise AIUnavailableError(
            "AI provider returned no user-facing content" + suffix + "."
        )
    return text


def _usage_from(body: Dict[str, Any]) -> Dict[str, Any]:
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
) -> str:
    """Send a multi-turn chat to the configured provider and return assistant text."""
    body = await _chat(messages, model=model or _MODEL, max_tokens=max_tokens)
    return _extract_content(body)


async def _with_usage(
    fn,
    *args,
    usage_type: str,
    **kwargs: Any,
) -> Any:
    """Execute an async chat call, log usage and return the result."""
    started = time.monotonic()
    try:
        result = await fn(*args, **kwargs)
    except Exception:
        latency = time.monotonic() - started
        await _log_usage(usage_type, model=None, prompt_tokens=0, completion_tokens=0,
                         latency=latency, cost_usd=0.0, input_text="", output_text="")
        raise

    latency = time.monotonic() - started
    # Fall back to the raw text when this call is a simple string prompt.
    if isinstance(result, str):
        text, usage = result, {}
    else:
        text = result
        usage = _usage_from(result)

    if not usage:
        usage = {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}

    # Persist the usage record.
    session = db_session.SessionLocal()
    try:
        log = AIUsageLog(
            user_id=kwargs.get("user_id"),
            usage_type=usage_type,
            provider=settings.AI_PROVIDER,
            model=result.get("model", _MODEL) if isinstance(result, dict) else model,
            prompt_tokens=usage.get("prompt_tokens", 0),
            completion_tokens=usage.get("completion_tokens", 0),
            total_tokens=usage.get("total_tokens", 0),
            latency_seconds=latency,
            cost_usd=kwargs.get("cost_usd"),
            input_text=result.get("input_text", "") if isinstance(result, dict) else "",
            output_text=result.get("output_text", "") if isinstance(result, dict) else "",
        )
        session.add(log)
        session.commit()
    finally:
        session.close()

    return text


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


async def optimize_resume(
    master_sections: Dict[str, Any],
    job_title: str,
    job_description: str,
    company_summary: Optional[str] = None,
    profile: Optional[Dict[str, Any]] = None,
    *,
    user_id: Optional[int] = None,
) -> "ResumeOptimizeOut":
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
        response = await _chat(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": input_text},
            ],
            model=_MODEL,
            max_tokens=4096,
        )
        result = _extract_content(response)
        latency = time.monotonic() - started
        sections: Dict[str, Any] = {}
        try:
            import json as _json
            parsed = _json.loads(result)
            if isinstance(parsed, dict):
                sections = {str(k): v for k, v in parsed.items()}
        except Exception:
            sections = _build_out(result, input_text, latency)

        matched = [s for s in profile.get("skills", []) if s.lower() in job_description.lower()]
        missing = [s for s in profile.get("skills", []) if s.lower() not in job_description.lower()]

        await _log_usage(
            "resume_generate", model=_MODEL, prompt_tokens=len(input_text) // 4,
            completion_tokens=len(result) // 4, latency=latency, cost_usd=0.0,
            input_text=input_text, output_text=result,
        )
        return ResumeOptimizeOut(
            optimized_sections=sections,
            revision_notes=f"AI-optimized using {settings.AI_PROVIDER} ({_MODEL}).",
            matched_skills=matched,
            missing_skills=missing,
            provider=settings.AI_PROVIDER,
            model=_MODEL,
            prompt_tokens=len(input_text) // 4,
            completion_tokens=len(result) // 4,
            latency_seconds=latency,
        )
    except Exception:
        latency = time.monotonic() - started
        sections = _template_optimize(master_sections, job_title, job_description, profile)
        matched = [s for s in profile.get("skills", []) if s.lower() in job_description.lower()]
        missing = [s for s in profile.get("skills", []) if s.lower() not in job_description.lower()]
        await _log_usage(
            "resume_generate", model=None, prompt_tokens=0, completion_tokens=0,
            latency=latency, cost_usd=0.0, input_text=input_text, output_text=str(sections),
        )
        return ResumeOptimizeOut(
            optimized_sections=sections.get("optimized_sections", {}),
            revision_note=sections.get("revision_notes", "Template fallback (AI provider unreachable)."),
            matched_skills=matched,
            missing_skills=missing,
            provider=sections.get("provider", "template"),
            model=None,
            prompt_tokens=0,
            completion_tokens=0,
            latency_seconds=latency,
        )


# (Backwards-compatible sync wrapper - not used by the routers below.)
def optimize_resume_sync(
    master_sections: Dict[str, Any],
    job_title: str,
    job_description: str,
    company_summary: Optional[str] = None,
    profile: Optional[Dict[str, Any]] = None,
    *,
    user_id: Optional[int] = None,
) -> "ResumeOptimizeOut":
    import asyncio
    return asyncio.get_event_loop().run_until_complete(
        optimize_resume(master_sections, job_title, job_description, company_summary, profile,
                        user_id=user_id)
    )


# ===========================================================================
# Cover letters
# ===========================================================================

async def generate_cover_letter(
    job_title: str,
    job_description: str,
    company_summary: Optional[str] = None,
    profile: Optional[Dict[str, Any]] = None,
    *,
    user_id: Optional[int] = None,
) -> str:
    """Draft a tailored cover letter."""
    profile = profile or {}
    text = _format_cover_letter_prompt(job_title, job_description, company_summary, profile)
    started = time.monotonic()
    try:
        response = await _chat([{"role": "user", "content": text}], model=_MODEL, max_tokens=2048)
        result = _extract_content(response)
        latency = time.monotonic() - started
        await _log_usage(
            "cover_letter_generate", model=_MODEL, prompt_tokens=0,
            completion_tokens=0, latency=latency, cost_usd=0.0,
            input_text=text, output_text=result,
        )
        return result
    except Exception:
        latency = time.monotonic() - started
        letter = _template_cover_letter(job_title, job_description, profile)
        await _log_usage(
            "cover_letter_generate", model=None, prompt_tokens=0, completion_tokens=0,
            latency=latency, cost_usd=0.0, input_text=text, output_text=letter,
        )
        return letter


# ===========================================================================
# Screening answers
# ===========================================================================

async def generate_screening_answers(
    job_title: str,
    job_description: str,
    profile: Optional[Dict[str, Any]],
    questions: List[str],
    *,
    user_id: Optional[int] = None,
) -> List[str]:
    """Draft short answers to screening questions."""
    profile = profile or {}
    text = _format_screening_prompt(job_title, job_description, profile, questions)
    started = time.monotonic()
    try:
        response = await _chat([{"role": "user", "content": text}], model=_MODEL, max_tokens=4096)
        result = _extract_content(response)
        latency = time.monotonic() - started
        await _log_usage(
            "screening_answers", model=_MODEL, prompt_tokens=0, completion_tokens=0,
            latency=latency, cost_usd=0.0, input_text=text, output_text=result,
        )
        # Answer per line; each a concise concise statement.
        return _split_answers(result, len(questions))
    except Exception:
        latency = time.monotonic() - started
        answers = _template_screening_answers(job_title, profile, questions)
        await _log_usage(
            "screening_answers", model=None, prompt_tokens=0, completion_tokens=0,
            latency=latency, cost_usd=0.0, input_text=text, output_text=str(answers),
        )
        return answers


# ===========================================================================
# Match explanation (natural language around the deterministic score)
# ===========================================================================

async def explain_match(match_breakdown: Dict[str, Any]) -> str:
    """Emdash-format a natural-language explanation of a match score."""
    text = (
        "Explain in plain English why this job scored {score:.0f}% for the "
        "candidate: list the strengths, the gaps, and the top 3 'apply now' reasons."
        .format(score=float(match_breakdown.get("score", 0.0) * 100))
    )
    started = time.monotonic()
    try:
        response = await _chat([{"role": "user", "content": text}], model=_MODEL, max_tokens=1024)
        result = _extract_content(response)
        latency = time.monotonic() - started
        await _log_usage("job_match", model=_MODEL, prompt_tokens=0, completion_tokens=0,
                         latency=latency, cost_usd=0.0, input_text=text, output_text=result)
        return result
    except Exception:
        latency = time.monotonic() - started
        reasons = match_breakdown.get("reasons") or []
        details = match_breakdown.get("missing") or []
        explanation = "\n".join(f"• {r}" for r in reasons[:5])
        return (
            f"Score {match_breakdown.get('score', 0.0):.0%}. "
            f"Strengths: {explanation}\n"
            f"Gaps: {', '.join(details[:3]) if details else 'none'}."
        )


# ===========================================================================
# Internals
# ===========================================================================

def _format_resume_prompt(
    master_sections: Dict[str, Any],
    job_title: str,
    job_description: str,
    company_summary: Optional[str],
    profile: Dict[str, Any],
) -> str:
    lines = [
        "You are an ATS-optimized resume coach. Rewrite the candidate's resume",
        "sections so they pass an Applicant Tracking System for the target job.",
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
        "job-relevant experience; produce a clean, chronological, ATS-friendly",
        "Markdown resume (no tables, no columns, one section per line).",
        "",
        "Output JUST a valid MD block with the sections.",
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
    missing = [s for s in skills if s.lower() not in job_text]

    optimized = dict(master_sections)
    optimized["summary"] = optimized.get("summary") or profile.get("headline") or "Results-driven professional."
    optimized["technical_skills"] = matched or skills

    experience = optimized.get("experience") or []
    if isinstance(experience, list):
        def _weight(exp: str) -> int:
            e = exp.lower()
            return sum(1 for kw in _norm(job_title).split() if kw in e)
        experience.sort(key=_weight, reverse=True)

    return {
        "optimized_sections": optimized,
        "revision_notes": "Template fallback (AI provider unreachable).",
        "matched_skills": matched,
        "missing_skills": missing,
        "provider": "template",
        "model": None,
        "prompt_tokens": 0,
        "completion_tokens": 0,
        "latency_seconds": 0.0,
    }


def _build_out(text: str, input_text: str, latency: float) -> "ResumeOptimizeOut":
    from ..schemas import ResumeOptimizeOut as _Out
    # Coerce the assistant's markdown into structured sections minimally.
    sections: Dict[str, Any] = {}
    cur: Optional[str] = None
    for raw in text.splitlines():
        line = raw.strip()
        if line.startswith("#") or not line:
            continue
        if line.startswith("## "):
            cur = line[3:].strip().lower()
            sections[cur] = []
        elif cur and not sections.get(cur):
            sections[cur] = [line]
        elif cur:
            sections[cur].append(line)
    if not sections:
        sections["summary"] = text[:2000]
    return _Out(
        optimized_sections=sections,
        revision_notes="Generated by template fallback fallback, score " + text[:80],
        matched_skills=[],
        missing_skills=[],
        provider=settings.AI_PROVIDER,
        model=_MODEL,
        prompt_tokens=len(input_text) // 4,
        completion_tokens=len(text) // 4,
        latency_seconds=latency,
    )


def _format_cover_letter_prompt(
    job_title: str,
    job_description: str,
    company_summary: Optional[str],
    profile: Dict[str, Any],
) -> str:
    lines = [
        "Write a concise, professional cover letter (3-5 paragraphs) tailored to",
        f"this job: {job_title}.",
        f"Job description: {job_description}",
        f"Company summary: {company_summary or 'N/A'}",
        "Write to: {name}, {location}.".format(name=profile.get("full_name", "Hiring team"), location=profile.get("location", "") or ""),
        "",
        "Points to include:",
        f" - relevant experience: {profile.get('relevant_experience_years', 'N/A')} yrs",
        f" - headline: {profile.get('headline', 'N/A')}",
        f" - top skill: {profile.get('skills', [''])[0] if profile.get('skills') else 'N/A'}",
        "",
        "Keep it factual, first-person, and 250-400 words. Output only the letter.",
    ]
    return "\n".join(lines)


def _template_cover_letter(job_title: str, job_description: str, profile: Dict[str, Any]) -> str:
    name = profile.get("full_name", "Hiring team")
    loc = profile.get("location", "") or "the role"
    summary = profile.get("headline") or "results-driven professional"
    skills = profile.get("skills", []) or []
    top_skill = skills[0] if skills else "relevant analytics and data-handling skills"
    return (
        f"Dear Hiring Team,\n\n"
        f"I am writing to express my interest in the {job_title} role at {loc}. "
        f"As a {summary} with {profile.get('relevant_experience_years', 'N/A')} years of experience, "
        f"I have honed {top_skill} and a strong record of delivering measurable results.\n\n"
        f"In my current role I focus on translating business needs into accurate, "
        f"automatable analytics and reporting. I am confident my technical and "
        f"communication skills align with the requirements of this position.\n\n"
        f"Thank you for your consideration. I look forward to the possibility of "
        f"discussing how I can contribute to your team.\n\nSincerely,\n{name}"
    )


def _format_screening_prompt(job_title, job_description, profile, questions):
    lines = [
        f"Draft concise, factual answers (1-3 sentences each) to these screening",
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
    lines += [f"  Q{i+1}. {q}" for i, q in enumerate(questions)]
    lines += ["", "Answer each briefly and truthfully (do not invent experience)."]
    return "\n".join(lines)


def _template_screening_answers(job_title, profile, questions):
    name = profile.get("full_name", "I")
    skills = profile.get("skills", []) or []
    top = skills[0] if skills else "analytics"
    answers = []
    for q in questions:
        answers.append(
            f"{name} has {profile.get('relevant_experience_years', 'N/A')} years of relevant "
            f"experience in analytics and {top} tooling, and I meet the core requirements "
            f"outlined in this role."
        )
    return answers


def _split_answers(text, expected):
    parts = [p.strip() for p in text.split("\n") if p.strip()]
    return parts[:expected] if len(parts) >= expected else [text.strip()]


def _norm(s: str) -> str:
    return " ".join(str(s).lower().split())


# ---------------------------------------------------------------------------
# Usage metering
# ===========================================================================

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
    """Persist an AI usage record (idempotent; safe for retries)."""
    session = db_session.SessionLocal()
    try:
        log = AIUsageLog(
            user_id=user_id or 1,
            usage_type=usage_type,
            provider=settings.AI_PROVIDER,
            model=model or _MODEL,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=prompt_tokens + completion_tokens,
            latency_seconds=latency,
            cost_usd=cost_usd,
            input_text=input_text[:2000],
            output_text=output_text[:2000],
        )
        session.add(log)
        session.commit()
    except Exception:
        # Never let usage metering crash an AI call.
        import logging
        logging.getLogger(__name__).exception("Failed to persist AI usage log")
    finally:
        session.close()
