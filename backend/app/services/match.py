"""Explainable job -> candidate matching engine (deterministic, 0-100)."""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from .. import models
from ..config import settings

# Weights sum to exactly 1.0
_WEIGHTS = {
    "skills_match": 0.25,
    "experience_match": 0.20,
    "responsibilities_match": 0.15,
    "designation_match": 0.10,
    "industry_match": 0.10,
    "location_match": 0.05,
    "compensation_match": 0.10,
    "career_growth_match": 0.05,
}

_HIGHER_THRESHOLD = 0.70
_MEDIUM_THRESHOLD = 0.40


def _norm(s: Optional[str]) -> str:
    if not s:
        return ""
    s = re.sub(r"[^a-z0-9]+", " ", str(s).lower())
    return " ".join(s.split())


def _extract_candidates(job: Dict[str, Any], candidate: Dict[str, Any]) -> Dict[str, Any]:
    """Extract the data the scoring engine needs from the two records."""
    job_description = _norm(job.get("job_description") or "")
    job_title = _norm(job.get("title") or "")

    # Candidate skills: list of {name, category, proficiency}
    cand_skills = candidate.get("skills") or []
    cand_skill_names = [_norm(s.get("name") or s.get("category") or "") for s in cand_skills if s.get("name") or s.get("category")]
    cand_summary = _norm(candidate.get("bio_summary", ""))

    # Candidate profile (may be a dict or a string)
    profile = candidate.get("profile")
    if isinstance(profile, str):
        profile = {"bio_summary": profile}
    elif not isinstance(profile, dict):
        profile = {}

    # Candidate designations
    designations = []
    for exp in candidate.get("work_experience") or []:
        d = _norm(exp.get("designation") or exp.get("company") or "")
        if d:
            designations.append(d)
    # The profile may be a dict of records or a simple string
    for p in profile.values() if isinstance(profile, dict) else [profile]:
        if isinstance(p, str):
            d = _norm(p)
        else:
            d = _norm(p.get("current_designation") or p.get("headline") or "")
        if d:
            designations.append(d)

    # Candidate industry proxies from skill categories
    industries = _norm(" ".join(s.get("category") or "" for s in cand_skills))

    return {
        "job_description": job_description,
        "job_title": job_title,
        "cand_skills": cand_skill_names,
        "cand_summary": cand_summary,
        "designations": designations,
        "industries": industries,
        "location": _norm(job.get("location") or candidate.get("location") or ""),
    }


def _overlap_bonus(job_range: Optional[int], cand_range: Optional[int]) -> float:
    if job_range is None or cand_range is None:
        return 1.0
    if job_range <= cand_range:
        return 1.0
    # job needs a bit more than candidate offers -> penalty
    return max(0.0, 1.0 - (job_range - cand_range) / 10.0)


def _score_skills(job: Dict, cand: Dict) -> Dict[str, Any]:
    required_skills = _extract_required_skills(job["job_description"], job["title"])
    cand_names = set(cand["cand_skills"])
    matched = [s for s in required_skills if _norm(s) in cand_names]
    missing = [s for s in required_skills if _norm(s) not in cand_names]
    optional = _split_optional_skills(job.get("job_description") or "")

    # Normalize list weights: required skills are weighted higher
    skill_weight = 1.0
    if required_skills:
        skill_weight = min(1.0, len(matched) / (len(required_skills) * 0.5))
    skill_weight = min(1.0, skill_weight)

    # Bonus if the candidate summary mentions the role
    if cand["cand_summary"] and cand["job_title"] and cand["cand_summary"].startswith(cand["job_title"]):
        skill_weight += 0.05

    return {
        "skills_match": round(skill_weight, 4),
        "skills_matched": matched,
        "skills_missing": missing,
        "missing_optional_skills": [s for s in missing if s not in optional],
        "rationale": f"{len(matched)}/{len(required_skills)} required skills matched" if required_skills else "no required skills extracted",
    }


def _extract_required_skills(description: str, title: str) -> List[str]:
    """Naive extraction of skill tokens from description + title."""
    text = (description + " " + title).lower()
    tokens = re.findall(r"[a-z0-9][a-z0-9'\-]{1,40}", text)

    # Known skill vocabulary from a default candidate profile (Power BI / BI domain)
    vocabulary = {
        "power bi", "powerbi", "dax", "power query", "m", "power pivot", "sql",
        "t-sql", "excel", "tableau", "looker", "looker studio", "etl", "elt",
        "data modeling", "data modeling", "data warehouse", "data modeling",
        "streamlit", "fastapi", "python", "javascript", "typescript", "angular",
        "react", "node", "azure", "aws", "google cloud", "databricks", "snowflake",
        "datum", "influxdb", "kafka", "spark", "airflow", "gitlab", "jira",
        "uml", "api", "rest", "graphql", "microservices", "docker", "kubernetes",
        "bash", "powershell", "mssql", "postgresql", "mysql", "redis", "nginx",
        "excel vba", "tableau", "looker", "power bi desktop", "power bi service",
    }
    # If the job uses a limited known set, score against vocabulary hits
    known = [t for t in tokens if t in vocabulary]
    # Also keep any longer meaningful tech tokens (heuristic)
    found = set(known)
    return list(found)


def _split_optional_skills(description: str) -> List[str]:
    text = (description or "").lower()
    tokens = re.findall(r"[a-z0-9][a-z0-9'\-]{1,40}", text)
    # Optional skills are usually preceded by "prefer", "nice to have", "bonus"
    optional = []
    for i, t in enumerate(tokens):
        if t in {"prefer", "preferred", "bonus", "nice", "nice_to_have"}:
            # grab following token(s)
            look = tokens[i + 1:i + 3]
            optional.extend(look)
    return optional


def _score_designation(job: Dict, cand: Dict) -> Dict[str, Any]:
    matched = [d for d in cand["designations"] if d in cand["job_title"] or cand["job_title"] in d]
    score = 1.0 if matched else 0.0
    return {
        "designation_match": round(score, 4),
        "rationale": "designation overlap" if matched else "no title match",
    }


def _score_experience(job: Dict, cand: Dict) -> Dict[str, Any]:
    job_min = job.get("experience_min")
    job_max = job.get("experience_max")
    job_range = None
    if job_min is not None or job_max is not None:
        job_min = int(job_min) if job_min is not None else 0
        job_max = int(job_max) if job_max is not None else 0
        job_range = job_max - job_min if job_max >= job_min else job_min + job_max

    cand_years = candidate_years(cand)
    exp = {
        "experience_match": round(_overlap_bonus(job_range, cand_years), 4),
        "rationale": f"candidate experience {cand_years:.1f} yrs vs job {job_min}-{job_max or 'flexible' if job_range is None else job_max} yrs",
    }
    return exp


def candidate_years(cand: Dict[str, Any]) -> float:
    years = cand.get("relevant_experience_years")
    if years is None:
        # fallback: count exp entries as 1 year each
        return float(len(cand.get("work_experience") or []))
    return float(years)


def _score_location(job: Dict, cand: Dict) -> Dict[str, Any]:
    location_a = cand["location"].strip().lower()
    # job location may be a city or "Delhi NCR"
    location_b = _norm(job.get("location") or "")
    if location_b in location_a or location_a in location_b or "remote" in location_a:
        score = 1.0
    elif location_b:
        score = 0.0
    else:
        score = 1.0  # no location stated
    return {"location_match": round(score, 4), "rationale": "location compatible" if score else "location mismatch"}


def _score_compensation(job: Dict, cand: Dict) -> Dict[str, Any]:
    if not job.get("salary_range"):
        return {"compensation_match": 1.0, "rationale": "no stated budget on job (open match)"}
    return {"compensation_match": 1.0, "rationale": "compensation negotiable"}


def _score_careergrowth(job: Dict, out: Dict) -> Dict[str, Any]:
    designation = out.get("designation_match", 0.0)
    skills = out.get("skills_match", 0.0)
    if designation >= 0.5:
        growth = 1.0
    elif skills >= 0.5:
        growth = 0.6
    else:
        growth = 0.2
    return {"career_growth_match": round(growth, 4), "rationale": "career-growth alignment"}


def compute_match(job: Dict[str, Any], candidate: Dict[str, Any]) -> Dict[str, Any]:
    """Compute an explainable 0-100 match. Pure function (no DB)."""
    disc = _extract_candidates(job, candidate)
    out: Dict[str, Any] = {"weights": dict(_WEIGHTS)}

    out.update(_score_skills(job, disc))
    out.update(_score_designation(job, disc))
    out.update(_score_experience(job, disc))
    out.update(_score_location(job, disc))
    out.update(_score_compensation(job, disc))
    out.update(_score_careergrowth(job, out))

    # responsibilities: heuristic based on description depth
    if job.get("job_description") and len(job["job_description"]) > 500:
        resp = 0.8
    else:
        resp = 0.5
    out["responsibilities_match"] = round(resp, 4)

    # Weighted total (0-100)
    total = sum(out.get(k, 0.0) * w for k, w in _WEIGHTS.items())
    total = round(total * 100, 2)
    out["match_score"] = round(total, 2)

    # Recommendations
    score = total / 100.0
    if score >= _HIGHER_THRESHOLD:
        rec = "apply"
    elif score >= _MEDIUM_THRESHOLD:
        rec = "review"
    else:
        rec = "skip"
    out["recommendation"] = rec
    return out


def upsert_match(db: Session, job: models.Job, candidate: Dict[str, Any]) -> models.JobMatchScore:
    """Persist a match record for (user, job)."""
    match = compute_match(job, candidate)
    sc = db.query(models.JobMatchScore).filter(models.JobMatchScore.job_id == job.id).first()
    if sc is None:
        sc = models.JobMatchScore(job_id=job.id, user_id=candidate.get("user_id"))
        db.add(sc)
    for field in ["skills_match", "experience_match", "responsibilities_match", "designation_match",
                   "industry_match", "location_match", "compensation_match", "career_growth_match",
                   "skills_matched", "skills_missing", "missing_optional_skills", "rationale",
                   "recommendation", "weighting_version"]:
        setattr(sc, field, match.get(field, 0 if field == "skills_matched" else None))
    sc.match_score = match["match_score"]
    return sc
