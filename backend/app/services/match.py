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

    # Candidate skills are normally {name, category, proficiency} records, but
    # some legacy call sites (the scheduler) store plain strings.  Accept both.
    cand_skills = candidate.get("skills") or []
    normalized_skills: list[dict[str, Any]] = []
    for skill in cand_skills:
        if isinstance(skill, str):
            normalized_skills.append({"name": skill, "category": "", "proficiency": None})
        elif isinstance(skill, dict):
            normalized_skills.append(skill)
    cand_skill_names = [
        _norm(s.get("name") or s.get("category") or "")
        for s in normalized_skills
        if s.get("name") or s.get("category")
    ]
    # Preserve the candidate's own spelling for API/UI output while matching on
    # the normalised form.
    cand_skill_display = {
        _norm(s.get("name") or s.get("category") or ""): str(
            s.get("name") or s.get("category") or ""
        )
        for s in normalized_skills
        if s.get("name") or s.get("category")
    }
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
    for p_key in ("headline", "current_designation", "target_designations"):
        p_val = (candidate.get("profile") or {}).get(p_key) or candidate.get(p_key)
        d = _norm(p_val)
        if d:
            designations.append(d)

    # Candidate industry proxies from skill categories
    industries = _norm(" ".join(str(s.get("category") or "") for s in normalized_skills))
    cand_loc = _norm(candidate.get("location") or candidate.get("preferred_locations") or "")

    return {
        "job_description": job_description,
        "job_title": job_title,
        "cand_skills": cand_skill_names,
        "cand_skill_display": cand_skill_display,
        "cand_summary": cand_summary,
        "designations": designations,
        "industries": industries,
        # education retained as a list of {degree, field} records
        "education": candidate.get("education") or [],
        # Keep the two locations separate.  The previous implementation put the
        # job location into the candidate slot, which made every location compare
        # equal to itself and awarded a perfect location score unconditionally.
        "candidate_location": cand_loc,
        "preferred_locations": _norm(candidate.get("preferred_locations") or ""),
        "remote_allowed": candidate.get("remote_allowed"),
        "job_location": _norm(job.get("location") or ""),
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
    display = cand.get("cand_skill_display") or {}
    matched = [
        display.get(_norm(s), s)
        for s in required_skills
        if _norm(s) in cand_names
    ]
    missing = [s for s in required_skills if _norm(s) not in cand_names]
    optional = _split_optional_skills(job.get("job_description") or "")

    # Coverage is the fraction of recognised required skills that the candidate
    # actually lists. When the JD yields zero recognised skills, avoid falsely
    # awarding 1.0: keep a neutral 0.5 for profiled candidates or 0.25 if empty.
    if required_skills:
        skill_weight = min(1.0, len(matched) / len(required_skills))
    elif cand_names:
        skill_weight = 0.5
    else:
        skill_weight = 0.25

    # Small, bounded bonus if the candidate summary names the role.
    if cand["cand_summary"] and cand["job_title"] and cand["cand_summary"].startswith(cand["job_title"]):
        skill_weight = min(1.0, skill_weight + 0.05)

    return {
        "skills_match": round(skill_weight, 4),
        "skills_matched": matched,
        "skills_missing": missing,
        "missing_optional_skills": [s for s in missing if s not in optional],
        "rationale": (
            f"{len(matched)}/{len(required_skills)} required skills matched"
            if required_skills
            else ("unknown — no recognised required skills in job description" if cand_names else "insufficient skill data on profile and job")
        ),
    }


def _extract_required_skills(description: str, title: str) -> List[str]:
    """Extract recognised required skills from a job description + title.

    Matching is phrase-based rather than token-based so multi-word skills such
    as "Power BI", "Power Query M" and "data modeling" are not lost when the
    text is tokenised.  The vocabulary is deliberately conservative: it is a
    precision aid, not a claim to understand every technology in the market.
    """
    text = _norm(description + " " + title)

    vocabulary = {
        "power bi", "powerbi", "dax", "power query", "power query m",
        "power pivot", "power bi desktop", "power bi service", "sql", "t-sql",
        "sql server", "excel", "excel vba", "tableau", "looker",
        "looker studio", "etl", "elt", "data modeling", "data warehouse",
        "streamlit", "fastapi", "python", "javascript", "typescript",
        "angular", "react", "next.js", "vue", "node", "node.js", "java",
        "golang", "c#", "pandas", "numpy", "dbt", "terraform", "linux",
        "azure", "aws", "gcp", "google cloud", "databricks", "snowflake",
        "kafka", "spark", "airflow", "gitlab", "git", "ci/cd", "jira",
        "graphql", "rest", "microservices", "docker", "kubernetes", "bash",
        "powershell", "mssql", "postgresql", "mysql", "redis", "nginx",
        "machine learning", "data analysis", "pytorch", "tensorflow", "figma",
    }
    found = {
        phrase
        for phrase in vocabulary
        if re.search(r"(?<![a-z0-9])" + re.escape(phrase) + r"(?![a-z0-9])", text)
    }
    return sorted(found)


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
    jt = cand.get("job_title") or ""
    if not jt:
        return {"designation_match": 0.5, "rationale": "unknown — job title not specified"}
    matched = [d for d in cand["designations"] if d and (d in jt or jt in d)]
    score = 1.0 if matched else 0.0
    return {
        "designation_match": round(score, 4),
        "rationale": "designation overlap" if matched else "no title match",
    }


def _score_experience(job: Dict, cand: Dict) -> Dict[str, Any]:
    job_min_raw = job.get("experience_min")
    job_max_raw = job.get("experience_max")
    cand_years = candidate_years(cand)

    if job_min_raw is None and job_max_raw is None:
        return {
            "experience_match": 0.5,
            "rationale": f"unknown — job experience unspecified ({cand_years:.1f} yrs on profile)",
        }

    job_min = int(job_min_raw) if job_min_raw is not None else 0
    job_max = int(job_max_raw) if job_max_raw is not None else None
    if job_max is not None and job_max < job_min:
        job_min, job_max = job_max, job_min

    if cand_years >= job_min and (job_max is None or cand_years <= job_max + 2):
        score = 1.0
    elif cand_years < job_min:
        score = max(0.15, min(0.95, cand_years / max(1.0, float(job_min)))) if cand_years > 0 else 0.15
    else:
        score = 0.8

    max_label = str(job_max) if job_max is not None else "+"
    return {
        "experience_match": round(score, 4),
        "rationale": f"candidate {cand_years:.1f} yrs vs job {job_min}-{max_label} yrs",
    }


def candidate_years(cand: Dict[str, Any]) -> float:
    years = cand.get("relevant_experience_years")
    if years is None:
        # fallback: count exp entries as 1 year each
        return float(len(cand.get("work_experience") or []))
    return float(years)


def _score_location(job: Dict, cand: Dict) -> Dict[str, Any]:
    candidate_location = cand.get("candidate_location") or ""
    preferred_locs = cand.get("preferred_locations") or ""
    cand_remote_pref = cand.get("remote_allowed")
    job_location = cand.get("job_location") or ""
    remote_job = bool(job.get("remote_allowed")) or "remote" in job_location
    if not candidate_location and not preferred_locs:
        if remote_job:
            return {"location_match": 0.75, "rationale": "remote-friendly role (candidate location unspecified)"}
        return {"location_match": 0.5, "rationale": "unknown — candidate location not provided"}
    if not job_location:
        return {"location_match": 1.0 if remote_job else 0.5, "rationale": "remote role" if remote_job else "unknown — job location not stated"}
    loc_pool = [p for p in {candidate_location, *(x.strip() for x in preferred_locs.split(","))} if p]
    if any(loc in job_location or job_location in loc for loc in loc_pool) or (remote_job and cand_remote_pref is not False):
        return {"location_match": 1.0, "rationale": "location compatible"}
    return {"location_match": 0.0, "rationale": "location mismatch"}


def _extract_salary_numbers(raw: Any) -> List[float]:
    if not raw:
        return []
    cleaned = str(raw).lower().replace(",", "")
    nums: List[float] = []
    for match in re.finditer(r"(\d+(?:\.\d+)?)\s*(k|lpa|lac|lakhs?)?", cleaned):
        val = float(match.group(1))
        unit = match.group(2) or ""
        if unit == "k":
            val *= 1000
        elif unit in {"lpa", "lac", "lakh", "lakhs"}:
            val *= 100_000
        nums.append(val)
    return nums


def _score_compensation(job: Dict, cand: Dict) -> Dict[str, Any]:
    sal_raw = job.get("salary_range")
    if not sal_raw:
        return {"compensation_match": 0.5, "rationale": "unknown — salary range not stated on job"}
    cand_min = cand.get("min_salary")
    cand_max = cand.get("max_salary")
    if cand_min is None and cand_max is None:
        return {"compensation_match": 0.65, "rationale": "job lists compensation; candidate target not set"}
    nums = _extract_salary_numbers(sal_raw)
    if not nums:
        return {"compensation_match": 0.5, "rationale": "salary range unparseable"}
    job_hi = max(nums)
    job_lo = min(nums)
    # Handle consistent unit comparison if user typed LPA directly (e.g. 25 vs 2500000)
    eff_min = float(cand_min) if cand_min is not None else None
    eff_max = float(cand_max) if cand_max is not None else None
    if eff_min is not None and eff_min < 200 and job_hi >= 100_000:
        eff_min *= 100_000
    if eff_max is not None and eff_max < 200 and job_lo >= 100_000:
        eff_max *= 100_000
    if eff_min is not None and job_hi < eff_min:
        return {"compensation_match": 0.1, "rationale": "stated salary below minimum preference"}
    if eff_max is not None and job_lo > eff_max:
        return {"compensation_match": 0.7, "rationale": "stated salary above target range"}
    return {"compensation_match": 1.0, "rationale": "compensation aligned with target preference"}


def _score_careergrowth(job: Dict, scores: Dict) -> Dict[str, Any]:
    """Career-growth alignment is boosted when the candidate already meets the
    role's designation or a strong skill set, otherwise a smaller bonus."""
    if scores["designation_match"] and scores["designation_match"] >= 0.5:
        growth = 1.0
    elif scores["skills_match"] >= 0.6:
        growth = 0.6
    elif scores["skills_match"] >= 0.4:
        growth = 0.4
    else:
        growth = 0.2
    return {"career_growth_match": round(growth, 4), "rationale": "career-growth alignment"}


def _score_industry(job: Dict, cand: Dict) -> Dict[str, Any]:
    """Match job industry against candidate skill categories (0.5 neutral when job omits industry)."""
    job_industry = _norm(job.get("industry") or "")
    if not job_industry:
        return {"industry_match": 0.5, "rationale": "unknown — industry not stated on job"}
    cand_categories = _norm(" ".join(
        str(s.get("category") or "") if isinstance(s, dict) else ""
        for s in cand.get("skills") or []
    ))
    if not cand_categories:
        return {"industry_match": 0.5, "rationale": "unknown — no skill categories on profile"}
    if job_industry in cand_categories:
        return {"industry_match": 1.0, "rationale": "industry matched via skill category"}
    return {"industry_match": 0.0, "rationale": "industry mismatch"}


def _score_education(job: Dict, cand: Dict) -> Dict[str, Any]:
    """Match job education requirement against candidate education (0.5 neutral when unstated)."""
    job_edu = _norm(job.get("education") or "")
    if not job_edu:
        return {"education_match": 0.5, "rationale": "unknown — no stated education requirement"}
    edus = cand.get("education") or []
    if not edus:
        return {"education_match": 0.0, "rationale": "education requirement not met"}
    for e in edus:
        if isinstance(e, dict):
            cand_edu = _norm(f"{e.get('degree') or ''} {e.get('field') or ''}")
        else:
            cand_edu = _norm(str(e))
        if job_edu in cand_edu or (job_edu in {"masters", "master", "mca"} and any(t in cand_edu for t in ("master", "masters", "mca", "m tech", "mtech"))):
            return {"education_match": 1.0, "rationale": "education matched"}
    return {"education_match": 0.0, "rationale": "education requirement not met"}


def _resolve_weights(candidate: Dict[str, Any]) -> Dict[str, float]:
    import json
    import math

    raw = candidate.get("matching_weights")
    if isinstance(raw, str) and raw.strip():
        try:
            raw = json.loads(raw)
        except ValueError:
            raw = None
    if not isinstance(raw, dict):
        return dict(_WEIGHTS)
    merged: Dict[str, float] = {}
    for k, default_w in _WEIGHTS.items():
        val = raw.get(k)
        if isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(float(val)) and float(val) >= 0:
            merged[k] = float(val)
        else:
            merged[k] = default_w
    total = sum(merged.values())
    if not math.isfinite(total) or total <= 0:
        return dict(_WEIGHTS)
    return {k: round(v / total, 6) for k, v in merged.items()}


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
    disc["min_salary"] = candidate.get("min_salary")
    disc["max_salary"] = candidate.get("max_salary")
    weights = _resolve_weights(candidate)
    out: Dict[str, Any] = {"weights": weights}

    skills_res = _score_skills(job, disc)
    desig_res = _score_designation(job, disc)
    exp_res = _score_experience(job, disc)
    loc_res = _score_location(job, disc)
    ind_res = _score_industry(job, disc)
    edu_res = _score_education(job, disc)
    comp_res = _score_compensation(job, disc)
    growth_res = _score_careergrowth(job, {**skills_res, **desig_res})

    out.update(skills_res)
    out.update(desig_res)
    out.update(exp_res)
    out.update(loc_res)
    out.update(ind_res)
    out.update(edu_res)
    out.update(comp_res)
    out.update(growth_res)

    # responsibilities: heuristic based on description depth (0.25 if empty)
    desc_text = (job.get("job_description") or "").strip()
    if len(desc_text) > 500:
        resp = 0.8
    elif len(desc_text) > 0:
        resp = 0.5
    else:
        resp = 0.25
    out["responsibilities_match"] = round(resp, 4)

    factor_rationales = [
        skills_res.get("rationale"),
        exp_res.get("rationale"),
        loc_res.get("rationale"),
        ind_res.get("rationale"),
        comp_res.get("rationale"),
    ]
    out["rationale"] = "; ".join(r for r in factor_rationales if r)
    out["unknown_factors"] = [
        name
        for name, res in (
            ("skills", skills_res),
            ("experience", exp_res),
            ("location", loc_res),
            ("industry", ind_res),
            ("education", edu_res),
            ("compensation", comp_res),
        )
        if str(res.get("rationale") or "").startswith("unknown")
    ]

    # Weighted total (0-100)
    total = sum(out.get(k, 0.0) * w for k, w in weights.items())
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


def build_candidate_dict(db: Session, user_id: int) -> Dict[str, Any]:
    """Assemble the complete candidate facts + preferences for deterministic matching."""
    from . import user as user_svc
    from . import work_experience as we_svc

    c: Dict[str, Any] = {"user_id": user_id}
    p = user_svc.profile_get_by_user(db, user_id)
    if p:
        c["profile"] = {
            key: getattr(p, key)
            for key in (
                "full_name",
                "headline",
                "bio_summary",
                "location",
                "total_experience_years",
                "relevant_experience_years",
            )
            if getattr(p, key, None) is not None
        }
        c["full_name"] = p.full_name
        c["headline"] = p.headline
        c["bio_summary"] = p.bio_summary
        c["location"] = p.location
        c["total_experience_years"] = p.total_experience_years
        c["relevant_experience_years"] = p.relevant_experience_years

    exps = we_svc.work_get_by_user(db, user_id)
    c["work_experience"] = [
        {
            "designation": e.designation,
            "company": e.company,
            "location": e.location,
            "start_date": str(e.start_date) if e.start_date else None,
            "end_date": str(e.end_date) if e.end_date else None,
        }
        for e in exps
    ]

    educations = we_svc.education_get_by_user(db, user_id)
    c["education"] = [
        {
            "degree": e.degree,
            "field": e.field_of_study,
            "school": e.school,
        }
        for e in educations
    ]

    skills = we_svc.skill_get_by_user(db, user_id)
    c["skills"] = [
        {"name": s.name, "category": s.category, "proficiency": s.proficiency}
        for s in skills
    ]

    preferences = user_svc.preferences_get_by_user(db, user_id)
    if preferences:
        c["preferred_locations"] = preferences.preferred_locations
        c["remote_allowed"] = preferences.remote_allowed
        c["min_salary"] = preferences.min_salary
        c["max_salary"] = preferences.max_salary
        if getattr(preferences, "target_designations", None):
            c.setdefault("profile", {})["target_designations"] = preferences.target_designations
        if getattr(preferences, "matching_weights_json", None):
            c["matching_weights"] = preferences.matching_weights_json
    return c


def upsert_match(db: Session, job: models.Job, candidate: Dict[str, Any]) -> models.JobMatchScore:
    """Persist the match for one (user, job) pair.

    A given job can be scored independently by many users, so the lookup must
    include user_id. List-valued explainability fields are stored as a
    human-readable comma-separated string (the columns are VARCHAR, not JSON).
    """
    from sqlalchemy.exc import IntegrityError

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
    is_new = sc is None
    if is_new:
        sc = models.JobMatchScore(job_id=job.id, user_id=user_id)
    else:
        sc.is_deleted = False
        sc.deleted_at = None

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
    if is_new:
        try:
            with db.begin_nested():
                db.add(sc)
                db.flush()
        except IntegrityError:
            sc = (
                db.query(models.JobMatchScore)
                .filter(
                    models.JobMatchScore.job_id == job.id,
                    models.JobMatchScore.user_id == user_id,
                )
                .first()
            )
            if sc is None:
                raise
            sc.is_deleted = False
            sc.deleted_at = None
            for field in scalar_fields:
                value = match.get(field)
                if value is not None:
                    setattr(sc, field, value)
            sc.match_score = match["match_score"]
            db.flush()
    else:
        db.flush()
    return sc
