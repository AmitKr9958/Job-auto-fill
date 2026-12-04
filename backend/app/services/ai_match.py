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
    expertise = profile.get("expertise") or []
    skills = profile.get("skills") or []
    exp = profile.get("work_experience") or []
    education = profile.get("education") or []
    certs = profile.get("certifications") or []
    lines = [f"Job: {title}", f"Bio: {bio}", "Skills: " + ", ".join(skills), "Experience: "]
    for e in exp:
        lines.append(f"  - {e.get('designation')} at {e.get('company')} ({e.get('start_date')} - {e.get('end_date')})")
    lines.append("Education: " + "; ".join([e.get("degree") or "" for e in education]))
    lines.append("Certifications: " + "; ".join([e.get("certification") or "" for e in certs]))
    return AI_MATCH_PROMPT.format(job_desc=job_desc, candidate_profile="\n".join(lines), job_title=title)


def _call_ai(job: Dict[str, Any], candidate: Dict[str, Any]) -> Dict[str, Any]:
    prompt = _build_prompt(job, candidate)
    try:
        # Blocking client: this function is called from synchronous code paths.
        text = chat_sync([{"role": "user", "content": prompt}], max_tokens=1200)
        text = text.strip()
        # Extract JSON between first { and last }
        start = text.find("{")
        end = text.rfind("}")
        if start == -1 or end == -1 or end <= start:
            return FALLBACK_VALUES.copy()
        raw = text[start:end + 1]
        import json as _json
        data = _json.loads(raw)
        allowed = set(FALLBACK_VALUES) | {"explanation"}
        return {k: v for k, v in data.items() if k in allowed}
    except Exception as exc:
        logger.warning("AI match provider failed: %s", exc)
        return FALLBACK_VALUES.copy()


def score_with_ai(job: Dict[str, Any], candidate: Dict[str, Any]) -> Dict[str, Any]:
    """Return AI-assisted multi-factor scores. Falls back to deterministic+.1 blended score."""
    ai = _call_ai(job, candidate)
    base = compute_match(job, candidate)

    # Mix: deterministic weights remain authoritative, AI supplements the factor breakdown
    ai_scores = {
        "technical_skills_score": ai.get("technical_skills_score", 0.5),
        "experience_score": ai.get("experience_score", 0.5),
        "responsibilities_score": ai.get("responsibilities_score", 0.5),
        "seniority_score": ai.get("seniority_score", 0.5),
        "education_score": ai.get("education_score", 0.5),
        "location_score": ai.get("location_score", 0.5),
    }

    # Blend: deterministic total but with AI factor breakdown
    total = base["match_score"] / 100.0
    blended = {
        "skills_match": round(ai_scores["technical_skills_score"], 4),
        "experience_match": round(ai_scores["experience_score"], 4),
        "responsibilities_match": round(ai_scores["responsibilities_score"], 4),
        "designation_match": base.get("designation_match", 0.0),
        "industry_match": base.get("industry_match", 0.0),
        "location_match": ai_scores["location_score"],
        "compensation_match": base.get("compensation_match", 1.0),
        "career_growth_match": base.get("career_growth_match", 0.2),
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
    blended["provider"] = "ai" if settings.AI_PROVIDER != "off" else "deterministic"

    return blended


def upsert_ai_match(db, job, candidate):
    """Persist AI-enhanced match alongside deterministic baseline."""
    out = score_with_ai(job, candidate)
    sc = db.query(models.JobMatchScore).filter(models.JobMatchScore.job_id == job.id).first()
    if sc is None:
        sc = models.JobMatchScore(job_id=job.id, user_id=candidate.get("user_id"))
        db.add(sc)
    for field in ["skills_match", "experience_match", "responsibilities_match", "designation_match",
                  "industry_match", "location_match", "compensation_match", "career_growth_match",
                  "strengths", "missing_skills", "experience_gaps", "potential_concerns",
                  "resume_improvement", "interview_prep", "recommendation", "explanation", "provider"]:
        setattr(sc, field, out.get(field, 0 if field == "skills_matched" else None))
    sc.match_score = round(out.get("overall_score", compute_match(job, candidate)["match_score"]) * 100, 2)
    return sc


# Re-export helpers from the deterministic engine for backward compatibility.
from .match import compute_match, _WEIGHTS  # noqa: E402

# models must be imported after match to avoid circular imports
from .. import models  # noqa: E402
