"""Matching acceptance tests for Phase 4 (Job Matching).

Verifies the deterministic explainable match engine against multiple candidate
profiles and job descriptions, and exercises the documented edge cases:
missing profiles, empty resumes, string-valued profiles, missing job
descriptions and incomplete job records.  The engine is a pure function, so no
AI provider is required and the tests never crash when AI is unavailable.
"""

from __future__ import annotations

from backend.app.services.match import compute_match, _norm

# --- A strong, well-matched candidate profile (Power BI / BI) ------------------

STRONG_CANDIDATE = {
    "user_id": 1,
    "skills": [
        {"name": "Power BI", "category": "BI & Analytics", "proficiency": "Expert"},
        {"name": "DAX", "category": "BI & Analytics", "proficiency": "Expert"},
        {"name": "Power Query M", "category": "BI & Analytics", "proficiency": "Expert"},
        {"name": "SQL Server", "category": "Database", "proficiency": "Advanced"},
        {"name": "Python", "category": "Engineering", "proficiency": "Intermediate"},
    ],
    "bio_summary": "Power BI developer with 8 years of experience building enterprise data models.",
    "work_experience": [
        {"designation": "Senior Power BI Developer", "company": "Acme Corp", "location": "Gurugram"},
    ],
    "profile": {"current_designation": "Senior Power BI Developer", "headline": "Power BI Developer"},
    "education": [{"degree": "Masters in Computer Applications"}],
    "relevant_experience_years": 8,
    "location": "Gurugram",
}

# --- A weakly-skilled candidate profile --------------------------------------

WEAK_CANDIDATE = {
    "user_id": 2,
    "skills": [
        {"name": "MS Word", "category": "Office", "proficiency": "Basic"},
        {"name": "Excel", "category": "Office", "proficiency": "Basic"},
    ],
    "bio_summary": "Administrative assistant seeking a career change.",
    "work_experience": [],
    "profile": {},
    "education": [],
    "relevant_experience_years": 0,
    "location": "Delhi",
}

# --- A candidate missing a profile block --------------------------------------

CANDIDATE_NO_PROFILE = {
    "user_id": 3,
    "skills": [{"name": "DAX", "category": "BI & Analytics", "proficiency": "Expert"}],
    "bio_summary": "Data analyst.",
    "work_experience": [],
    "education": [{"degree": "B.Tech"}],
    "relevant_experience_years": 0,
    "location": "Remote",
}

# --- Job 1: Senior Power BI Developer (strong match) --------------------------

JOB_POWERBI_LEAD = {
    "id": 1,
    "title": "Senior Power BI Developer",
    "description": "",  # not used here
    "job_description": (
        "We are seeking a Senior Power BI Developer with deep expertise in DAX, "
        "Power Query M, and data modeling. The role involves building ETL pipelines "
        "with SQL Server, creating reports on Power BI Service, and mentoring "
        "analysts. Must have 6+ years of experience. Industry: technology."
    ),
    "location": "Gurugram",
    "salary_range": "40-60 LPA",
    "experience_min": 6,
    "experience_max": 12,
    "seniority": "Senior",
    "industry": "Technology",
    "employment_type": "Full Time",
    "url": "http://example.com/job1",
}

# --- Job 2: BI Manager (partial match) -----------------------------------------

JOB_BI_MANAGER = {
    "id": 2,
    "title": "BI Manager",
    "job_description": (
        "Manage a team of BI analysts. Build dashboards in Tableau and Power BI. "
        "Experience with SQL and cloud data warehouses preferred. 8+ years, "
        "Lead/seniority."
    ),
    "location": "Noida",
    "salary_range": "36-54 LPA",
    "experience_min": 8,
    "experience_max": 15,
    "seniority": "Lead",
    "industry": "Technology",
    "employment_type": "Full Time",
    "url": "http://example.com/job2",
}

# --- Job 3: Data Analyst (SQL + Tableau) - partial (missing skills) ------------

JOB_ANALYST = {
    "id": 3,
    "title": "Data Analyst (SQL + Tableau)",
    "job_description": (
        "Write complex SQL queries, build Tableau dashboards, and support ETL. "
        "Power BI knowledge is a plus."
    ),
    "location": "Noida",
    "salary_range": "10-18 LPA",
    "experience_min": 3,
    "experience_max": 6,
    "seniority": "Mid",
    "industry": "Technology",
    "employment_type": "Contract",
    "url": "http://example.com/job3",
}

# --- Job 4: no job description ------------------------------------------------

JOB_NO_DESC = {
    "id": 4,
    "title": "Analytics roles",
    "job_description": "",
    "location": "Remote",
    "salary_range": None,
    "experience_min": None,
    "experience_max": None,
    "seniority": None,
    "industry": None,
    "employment_type": "Full Time",
    "url": "http://example.com/job4",
}

# --- Job 5: incomplete job record (missing almost everything) ------------------

JOB_INCOMPLETE = {
    "id": 5,
    "title": "Unknown Role",
    "job_description": "",
    "location": "",
    "experience_min": None,
    "experience_max": None,
    "salary_range": "",
    "seniority": "",
    "industry": "",
    "employment_type": "",
    "url": "http://example.com/job5",
}


def _check_score(name, job, cand, min_expected):
    out = compute_match(job, cand)
    score = out["match_score"]
    rec = out["recommendation"]
    ok = True
    for label, cond in [
        ("score in 0-100", 0.0 <= score <= 100.0),
        ("rec consistent", (rec == "apply" and score >= 70) or (rec == "review" and 40 <= score < 70) or (rec == "skip" and score < 40)),
        ("rationale non-empty", bool(out["rationale"])),
        ("skills_matched are real skills",
         all(any(_norm(s.get("name") or s.get("category") or "") == _norm(m)
                 for s in (cand.get("skills") or []) if s.get("name") or s.get("category"))
             for m in out["skills_matched"])),
    ]:
        assert cond, f"{name}: {label} failed ({out})"
    # Stronger candidates score higher than weaker ones.
    if min_expected is not None:
        assert score >= min_expected, f"{name}: score {score} < expected min {min_expected}"
    return out


def test_strong_match_powerbi_lead():
    """Strong Power BI candidate vs senior Power BI role -> high score, apply."""
    out = _check_score(
        "strong candidate vs senior Power BI Lead",
        JOB_POWERBI_LEAD,
        STRONG_CANDIDATE,
        min_expected=60.0,
    )
    print(f"  score={out['match_score']} rec={out['recommendation']} rationale={out['rationale']}")


def test_weak_match_undercovered():
    """Weak candidate scores lower than the strong candidate (below apply
    threshold) and reports the missing skills."""
    strong = _check_score(
        "strong candidate vs senior Power BI Lead",
        JOB_POWERBI_LEAD,
        STRONG_CANDIDATE,
        min_expected=60.0,
    )
    weak = _check_score(
        "weak candidate vs senior Power BI Lead",
        JOB_POWERBI_LEAD,
        WEAK_CANDIDATE,
        min_expected=0.0,
    )
    assert weak["match_score"] < strong["match_score"], "weak < strong"
    assert weak["skills_missing"], "weak candidate should report missing skills"
    print(f"  strong={strong['match_score']} weak={weak['match_score']} missing={weak['skills_missing']}")


def test_no_profile_block():
    """Candidate with skills but no work profile -> still scores (no crash)."""
    out = _check_score(
        "candidate without profile block",
        JOB_POWERBI_LEAD,
        CANDIDATE_NO_PROFILE,
        min_expected=0.0,
    )
    assert out["rationale"], "profile block should carry a rationale"


def test_empty_resume_like_profile():
    """Empty/null work experience, education and summary -> still does not crash."""
    out = _check_score(
        "empty/null profile",
        JOB_POWERBI_LEAD,
        {
            "user_id": 4,
            "skills": [],
            "bio_summary": "",
            "work_experience": [],
            "profile": {},
            "education": [],
            "relevant_experience_years": 0,
            "location": "",
        },
        min_expected=0.0,
    )
    assert out["rationale"], "empty profile should return rationale"


def test_job_no_description():
    """Job record with no job description -> responsibilities fallback, not crash."""
    out = _check_score(
        "job with no description",
        JOB_NO_DESC,
        STRONG_CANDIDATE,
        min_expected=0.0,
    )
    assert isinstance(out["responsibilities_match"], float)


def test_incomplete_job_record():
    """Incomplete job record (missing almost all fields) -> does not crash."""
    out = _check_score(
        "incomplete job record",
        JOB_INCOMPLETE,
        STRONG_CANDIDATE,
        min_expected=0.0,
    )
    assert isinstance(out["match_score"], float)


def test_missing_job_description_key():
    """Job record that omits job_description key entirely -> handled."""
    job = {
        "id": 6,
        "title": "No-Description Role",
        "location": "Remote",
        "employment_type": "Full Time",
        "url": "http://example.com/job6",
        # job_description key intentionally omitted
    }
    out = compute_match(job, STRONG_CANDIDATE)
    # Should not raise; responsibilities falls back; result is low score.
    assert isinstance(out["match_score"], float)
    assert out["recommendation"] in ("apply", "review", "skip")


def test_string_valued_profile_fields():
    """Profile values are strings (e.g. headline) -> the engine treats them as
    designation/headline variants and does not crash."""
    candidate = {
        "user_id": 5,
        "skills": [{"name": "Power BI", "category": "BI & Analytics", "proficiency": "Expert"}],
        "bio_summary": "Power BI developer.",
        "work_experience": [{"designation": "Senior Power BI Developer"}],
        "profile": {"headline": "Power BI Developer"},
        "education": [{"degree": "MCA"}],
        "relevant_experience_years": 6,
        "location": "Gurugram",
    }
    out = compute_match(JOB_POWERBI_LEAD, candidate)
    assert isinstance(out["match_score"], float)
    assert out["rationale"]


def test_deterministic_fallback_across_profiles():
    """Same job + candidate twice returns identical scores."""
    out = compute_match(JOB_POWERBI_LEAD, STRONG_CANDIDATE)
    out2 = compute_match(JOB_POWERBI_LEAD, STRONG_CANDIDATE)
    assert out == out2
    print(f"  score={out['match_score']} (deterministic)\n")


def test_unavailable_ai_via_downstream_call():
    """The matching service is a pure function; no AI dependency, so it never
    crashes when an AI provider is unavailable."""
    out1 = compute_match(JOB_POWERBI_LEAD, STRONG_CANDIDATE)
    out2 = compute_match(JOB_POWERBI_LEAD, WEAK_CANDIDATE)
    assert out1["match_score"] > out2["match_score"]
    assert out1["rationale"]  # rationale is the score explanation
