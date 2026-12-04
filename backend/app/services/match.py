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
    "designation_match": 0.05,
    "industry_match": 0.10,
    "location_match": 0.05,
    "compensation_match": 0.10,
    "career_growth_match": 0.05,
    "education_match": 0.05,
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
    cand_education = _norm(
        " ".join(str(e.get("degree") or e.get("field") or "") for e in candidate.get("education") or [])
    )

    # Candidate designations: work-experience designations plus any profile
    # values (e.g. headline).  The profile dict is flat (string values), so
    # iterating over its values keeps the scoring heuristics from raising
    # AttributeError on key access of a plain string.
    designations = []
    for exp in candidate.get("work_experience") or []:
        d = _norm(exp.get("designation") or exp.get("company") or "")
        if d:
            designations.append(d)
    for p in (candidate.get("profile") or {}).values():
        d = _norm(p)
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
        # education retained as a list of {degree, field} records
        "education": candidate.get("education") or [],
        "location": _norm(job.get("location") or candidate.get("location") or ""),
        # Raw candidate fields needed by the scoring heuristics (experience,
        # work history, skills) so the scoring layer never key the raw job dict.
        "relevant_experience_years": candidate.get("relevant_experience_years"),
        "work_experience": candidate.get("work_experience") or [],
    }


def _overlap_bonus(job_range: Optional[int], cand_range: Optional[int]) -> float:
    if job_range is None or cand_range is None:
        return 1.0
    if job_range <= cand_range:
        return 1.0
    # job needs a bit more than candidate offers -> penalty
    return max(0.0, 1.0 - (job_range - cand_range) / 10.0)


def _score_skills(job: Dict, cand: Dict) -> Dict[str, Any]:
    # `cand` is the extracted candidate dict (has job_title/job_description);
    # the original `job` uses `title`, not `job_title`, so read the extracted
    # fields instead of keying the raw job dict.
    required_skills = _extract_required_skills(cand["job_description"], cand["job_title"])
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


def _score_careergrowth(job: Dict, scores: Dict) -> Dict[str, Any]:
    """Career-growth alignment is boosted when the candidate already meets the
    role's designiation or a strong skill set, otherwise a smaller bonus."""
    if scores["designation_match"] and scores["designation_match"] >= 0.5:
        growth = 1.0
    elif scores["skills_match"] >= 0.5:
        growth = 0.6
    else:
        growth = 0.2
    return {"career_growth_match": round(growth, 4), "rationale": "career-growth alignment"}


def _score_industry(job: Dict, cand: Dict) -> Dict[str, Any]:
    """Match job industry against candidate skill categories. 1.0 if any skill
    category overlaps, else 0.0 (no stated industry on the job = open)."""
    job_industry = _norm(job.get("industry") or "")
    if not job_industry:
        return {"industry_match": 1.0, "rationale": "no stated industry on job (open match)"}
    cand_categories = _norm(" ".join(
        str(s.get("category") or "") for s in cand.get("skills") or []
    ))
    if cand_categories and job_industry in cand_categories:
        return {"industry_match": 1.0, "rationale": "industry matched via skill category"}
    return {"industry_match": 0.0, "rationale": "industry mismatch"}


def _score_education(job: Dict, cand: Dict) -> Dict[str, Any]:
    """Match job education requirement against candidate education. 1.0 if the
    candidate meets the requirement, 0.0 if the job states a requirement and the
    candidate lacks it, 1.0 if the job has no stated requirement."""
    job_edu = _norm(job.get("education") or "")
    if not job_edu:
        return {"education_match": 1.0, "rationale": "job states no education requirement"}
    if cand.get("education") and any(job_edu in str(e.get("degree") or e.get("field") or "") for e in cand["education"]):
        return {"education_match": 1.0, "rationale": "education matched"}
    return {"education_match": 0.0, "rationale": "education requirement not met"}


def compute_match(job: Any, candidate: Dict[str, Any]) -> Dict[str, Any]:
    """Compute an explainable 0-100 match. Pure function (no DB).

    Callers may pass an ORM ``Job`` or a mapping; normalize once here so every
    scoring helper can safely use ``job.get(...)``.
    """
    if not isinstance(job, dict):
        job = {
            column.name: getattr(job, column.name)
            for column in job.__table__.columns
        }
    disc = _extract_candidates(job, candidate)
    out: Dict[str, Any] = {"weights": dict(_WEIGHTS)}

    out.update(_score_skills(job, disc))
    out.update(_score_designation(job, disc))
    out.update(_score_experience(job, disc))
    out.update(_score_location(job, disc))
    out.update(_score_industry(job, disc))
    out.update(_score_education(job, disc))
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
    """Persist the match for one (user, job) pair.

    A given job can be scored independently by many users, so the lookup must
    include user_id.  List-valued explainability fields are stored as a
    human-readable comma-separated string (the columns are VARCHAR, not JSON).
    """
    user_id = candidate.get("user_id")
    if user_id is None:
        raise ValueError("candidate.user_id is required to persist a match")

    match = compute_match(job, candidate)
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

    scalar_fields = [
        "skills_match", "experience_match", "responsibilities_match",
        "designation_match", "industry_match", "location_match",
        "compensation_match", "career_growth_match", "education_match",
        "rationale", "recommendation", "weighting_version",
    ]
    for field in scalar_fields:
        value = match.get(field)
        if value is not None:
            setattr(sc, field, value)

    for field in ("skills_matched", "skills_missing", "missing_optional_skills"):
        value = match.get(field) or []
        if isinstance(value, (list, tuple, set)):
            value = ", ".join(str(item) for item in value)
        setattr(sc, field, str(value)[:2048] if value else None)

    sc.match_score = match["match_score"]
    db.flush()
    return sc
