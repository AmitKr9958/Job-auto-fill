"""AI-enhanced job matching engine.

This module provides an augmented matching layer on top of the deterministic
engine.  It uses the configured AI provider (Ollama or OpenAI-compatible) to:
  1. Generate a weighted multi-factor score breakdown
  2. Explain match strengths and concerns
  3. Recommend resume improvements
  4. Predict interview preparation needs
  5. Assign confidence and explainability labels

The deterministic engine remains the baseline (no AI provider = no match).
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional

from ..config import settings
from ..services.ai import AIUnavailableError, chat_sync
from .match import compute_match, upsert_match, _WEIGHTS

logger = logging.getLogger(__name__)

# Prompt template for the AI scoring engine.
AI_MATCH_PROMPT = """You are a senior recruitment AI. Analyse the job description and the candidate's profile and produce a transparent, explainable match analysis.

Return JSON with exactly these keys:
  - technical_skills_score: 0-1 float
  - experience_score: 0-1 float
  - responsibilities_score: 0-1 float
  - seniority_score: 0-1 float
  - education_score: 0-1 float
  - location_score: 0-1 float
  - overall_score: 0-1 float (weighted blend of the above + deterministic factors)
  - strengths: list of strings
  - missing_skills: list of strings
  - experience_gaps: list of strings
  - potential_concerns: list of strings
  - resume_improvement: list of strings
  - interview_prep: list of strings
  - recommendation: "apply" | "review" | "skip"
  - explanation: short human-readable paragraph

Constraints:
  - Do not invent experience, skills, degrees, employers, or dates.
  - If information is unavailable, say "unknown" or use empty arrays.
  - Respond with valid JSON only, no markdown fences.

Job description: {job_desc}
Candidate profile: {candidate_profile}
Job title: {job_title}
"""

PROMPT_FALLBACK = """Analyze this job:candidate pair and return a JSON summary of match factors.

Job description: {job_desc}
Candidate profile: {candidate_profile}

Return JSON with keys: technical_skills_score, experience_score, responsibilities_score, seniority_score, education_score, location_score, overall_score, strengths, missing_skills, experience_gaps, potential_concerns, resume_improvement, interview_prep, recommendation."""

# Fallback when no AI provider is configured.
FALLBACK_VALUES = {
    "technical_skills_score": 0.50,
    "experience_score": 0.50,
    "responsibilities_score": 0.50,
    "seniority_score": 0.50,
    "education_score": 0.50,
    "location_score": 0.50,
    "overall_score": 0.50,
    "strengths": [],
    "missing_skills": [],
    "experience_gaps": [],
    "potential_concerns": [],
    "resume_improvement": [],
    "interview_prep": [],
    "recommendation": "review",
}


def _build_prompt(job: Dict[str, Any], candidate: Dict[str, Any]) -> str:
    job_desc = job.get("job_description") or ""
    title = job.get("title") or "Untitled"
    profile = candidate.get("profile")
    if isinstance(profile, str):
        profile = {"bio_summary": profile}
    elif not isinstance(profile, dict):
        profile = {}

    bio = profile.get("bio_summary") or "No bio summary."
    raw_skills = candidate.get("skills") or profile.get("skills") or []
    skills = [
        (skill if isinstance(skill, str) else skill.get("name") or skill.get("category") or "")
        for skill in raw_skills
    ]
    skills = [skill for skill in skills if skill]
    exp = candidate.get("work_experience") or profile.get("work_experience") or []
    education = profile.get("education") or []
    certs = profile.get("certifications") or []
    lines = [f"Job: {title}", f"Bio: {bio}", "Skills: " + ", ".join(skills), "Experience: "]
    for e in exp:
        lines.append(f"  - {e.get('designation')} at {e.get('company')} ({e.get('start_date')} - {e.get('end_date')})")
    lines.append("Education: " + "; ".join([e.get("degree") or "" for e in education]))
    lines.append("Certifications: " + "; ".join([e.get("certification") or "" for e in certs]))
    return AI_MATCH_PROMPT.format(job_desc=job_desc, candidate_profile="\n".join(lines), job_title=title)


def _call_ai(job: Dict[str, Any], candidate: Dict[str, Any]) -> tuple[Dict[str, Any], bool]:
    if (settings.AI_PROVIDER or "").strip().lower() == "off":
        return FALLBACK_VALUES.copy(), True
    prompt = _build_prompt(job, candidate)
    try:
        # Blocking client: this function is called from synchronous code paths.
        text = chat_sync([{"role": "user", "content": prompt}], max_tokens=1200)
        text = text.strip()
        # Extract JSON between first { and last }
        start = text.find("{")
        end = text.rfind("}")
        if start == -1 or end == -1 or end <= start:
            return FALLBACK_VALUES.copy(), True
        raw = text[start:end + 1]
        import json as _json
        data = _json.loads(raw)
        allowed = set(FALLBACK_VALUES) | {"explanation"}
        return {k: v for k, v in data.items() if k in allowed}, False
    except Exception as exc:
        logger.warning("AI match provider failed (%s)", type(exc).__name__)
        return FALLBACK_VALUES.copy(), True


def _clamp01(value: Any, default: float = 0.5) -> float:
    try:
        num = float(value)
    except (TypeError, ValueError):
        return default
    if num != num:  # NaN
        return default
    return round(min(1.0, max(0.0, num)), 4)


def score_with_ai(job: Dict[str, Any], candidate: Dict[str, Any]) -> Dict[str, Any]:
    """Return AI-assisted multi-factor scores. Falls back cleanly to deterministic scoring."""
    ai, used_fallback = _call_ai(job, candidate)
    base = compute_match(job, candidate)

    if used_fallback:
        overall = round(float(base.get("overall_score", 0.0)), 4)
        return {
            "skills_match": base.get("skills_match", 0.0),
            "experience_match": base.get("experience_match", 0.0),
            "responsibilities_match": base.get("responsibilities_match", 0.0),
            "designation_match": base.get("designation_match", 0.0),
            "industry_match": base.get("industry_match", 0.0),
            "location_match": base.get("location_match", 0.0),
            "compensation_match": base.get("compensation_match", 1.0),
            "career_growth_match": base.get("career_growth_match", 0.2),
            "education_match": base.get("education_match", 0.0),
            "overall_score": overall,
            "recommendation": "review" if overall < 0.6 else "apply",
            "strengths": [],
            "missing_skills": base.get("missing_skills", []),
            "experience_gaps": [],
            "potential_concerns": [],
            "resume_improvement": [],
            "interview_prep": [],
            "explanation": base.get("rationale", "Deterministic match."),
            "provider": "deterministic",
        }

    # Mix: deterministic weights remain authoritative, AI supplements the factor breakdown
    ai_scores = {
        "technical_skills_score": _clamp01(ai.get("technical_skills_score"), 0.5),
        "experience_score": _clamp01(ai.get("experience_score"), 0.5),
        "responsibilities_score": _clamp01(ai.get("responsibilities_score"), 0.5),
        "seniority_score": _clamp01(ai.get("seniority_score"), 0.5),
        "education_score": _clamp01(ai.get("education_score"), 0.5),
        "location_score": _clamp01(ai.get("location_score"), 0.5),
    }

    # Blend: deterministic total but with AI factor breakdown
    blended = {
        "skills_match": ai_scores["technical_skills_score"],
        "experience_match": ai_scores["experience_score"],
        "responsibilities_match": ai_scores["responsibilities_score"],
        "designation_match": base.get("designation_match", 0.0),
        "industry_match": base.get("industry_match", 0.0),
        "location_match": ai_scores["location_score"],
        "compensation_match": base.get("compensation_match", 1.0),
        "career_growth_match": base.get("career_growth_match", 0.2),
        "education_match": ai_scores["education_score"],
    }

    overall = round(sum(blended.values()) / len(blended), 4)
    blended["overall_score"] = round(min(1.0, max(0.0, overall)), 4)
    blended["recommendation"] = ai.get("recommendation", "review" if overall < 0.6 else "apply")
    blended["strengths"] = ai.get("strengths", [])
    blended["missing_skills"] = ai.get("missing_skills", [])
    blended["experience_gaps"] = ai.get("experience_gaps", [])
    blended["potential_concerns"] = ai.get("potential_concerns", [])
    blended["resume_improvement"] = ai.get("resume_improvement", [])
    blended["interview_prep"] = ai.get("interview_prep", [])
    blended["explanation"] = ai.get("explanation", base.get("rationale", "Blind match."))
    blended["provider"] = "ai"

    return blended


def upsert_ai_match(db, job, candidate):
    """Persist AI-enhanced match alongside deterministic baseline."""
    out = score_with_ai(job, candidate)
    user_id = candidate.get("user_id")
    if user_id is None:
        raise ValueError("candidate.user_id is required to persist an AI match")
    sc = (
        db.query(models.JobMatchScore)
        .filter(
            models.JobMatchScore.job_id == job.id,
            models.JobMatchScore.user_id == user_id,
        )
        .first()
    )
    if sc is None:
        sc = models.JobMatchScore(job_id=job.id, user_id=user_id)
        db.add(sc)
    for field in [
        "skills_match", "experience_match", "responsibilities_match",
        "designation_match", "industry_match", "location_match",
        "compensation_match", "career_growth_match", "education_match",
        "recommendation",
    ]:
        setattr(sc, field, out.get(field))
    missing = out.get("missing_skills") or []
    strengths = out.get("strengths") or []
    sc.skills_matched = ", ".join(str(x) for x in strengths)[:2048] if strengths else None
    sc.skills_missing = ", ".join(str(x) for x in missing)[:2048] if missing else None
    sc.rationale = str(out.get("explanation") or "")[:4000] or None
    sc.weighting_version = "ai_v1"
    sc.match_score = round(float(out.get("overall_score", 0.5)) * 100, 2)
    return sc


# Re-export helpers from the deterministic engine for backward compatibility.
from .match import compute_match, _WEIGHTS  # noqa: E402

# models must be imported after match to avoid circular imports
from .. import models  # noqa: E402
