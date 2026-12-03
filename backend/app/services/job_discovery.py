"""Job discovery integration interface.

Public surface
--------------
PROVIDER_REGISTRY  -> dict[str, provider_fn]
fetch_source_jobs(source, *, config) -> ProviderResult

Every source is one of:
  * synthetic fixture data (SFD)   -> clearly-labeled test records used to
                                       exercise the storage + search + filter
                                       layer against real returned records;
                                       intentionally never passed off as live;
  * live source                    -> requires API credentials and/or is
                                       protected by anti-bot / CAPTCHA / geo
                                       restrictions.  These are NOT bypassed
                                       and they never fabricate records.
                                       When no live credentials are present the
                                       controller returns available=False and a
                                       specific reason naming the missing
                                       credential, so the gap is explicit.

The controller never fabricates a live result.  If no live provider is
reachable it returns available=False and lists the missing credential(s) so the
gap is explicit rather than silently faking jobs.
"""

from __future__ import annotations

from typing import Any, Callable, Dict, List, Optional

# Source identifiers currently understood (mirrors the Job.model `source` enum).
LIVE_SOURCES = {
    "naukri",
    "indeed",
    "linkedin",
    "foundit",
    "glassdoor",
    "wellfound",
    "instahyre",
    "cutshort",
    "greenhouse",
    "lever",
    "workday",
    "smartrecruiters",
    "ashby",
    "career_portal",
}

# Labeled synthetic fixture data.  These are ONLY for testing the storage +
# search + filter layer; they must never be routed to a real job poster.
SFD_JOBS: List[Dict[str, Any]] = [
    {
        "source": "sfd",
        "title": "Senior Power BI Developer",
        "url": "https://sfd.example.com/job/powerbi-001",
        "location": "Gurugram, Delhi NCR",
        "employment_type": "Full Time",
        "salary_range": "28-42 LPA",
        "experience_min": 6,
        "experience_max": 12,
        "seniority": "Senior",
        "job_description": "Build and maintain Power BI data models, DAX measures, "
        "Power Query M pipelines, and paginated reports. Work with SQL Server "
        "and Azure SQL. Strong data modeling and performance-tuning skills.",
        "company_name": "Example Corp",
    },
    {
        "source": "sfd",
        "title": "BI Lead",
        "url": "https://sfd.example.com/job/bi-lead-002",
        "location": "Remote",
        "employment_type": "Full Time",
        "salary_range": "36-54 LPA",
        "experience_min": 8,
        "experience_max": 15,
        "seniority": "Lead",
        "job_description": "Lead a team of analysts building BI dashboards on "
        "Microsoft Fabric and Power BI Service. Translate business requirements "
        "into data models, enforce governance, and mentor staff.",
        "company_name": "Example Corp",
    },
    {
        "source": "sfd",
        "title": "Data Analyst (SQL + Tableau)",
        "url": "https://sfd.example.com/job/da-003",
        "location": "Noida",
        "employment_type": "Contract",
        "salary_range": "10-18 LPA",
        "experience_min": 3,
        "experience_max": 6,
        "seniority": "Mid",
        "job_description": "Write complex SQL queries, build Tableau dashboards, "
        "and support ETL workloads. Familiarity with Power BI is a plus.",
        "company_name": "Example Ltd",
    },
]

PROVIDER_RESULT_LABEL = (
    "SYNTHETIC FIXTURE DATA (SFD) - do not present as live"
)


class ProviderResult:
    """Outcome of a single source fetch.

    available=False always means "no fabricated records"; the caller should
    surface `reason` to the user and route to SFD or skip.
    """

    def __init__(
        self,
        source: str,
        url: str,
        available: bool,
        matches: List[Dict[str, Any]],
        reason: str = "",
        credentials: Optional[List[str]] = None,
    ) -> None:
        self.source = source
        self.url = url
        self.available = available
        self.matches = matches
        self.reason = reason
        self.credentials = credentials or []

    def dict(self) -> Dict[str, Any]:
        return {
            "source": self.source,
            "url": self.url,
            "available": self.available,
            "matches": self.matches,
            "reason": self.reason,
            "credentials": self.credentials,
        }


ProviderFn = Callable[[str, Dict[str, Any]], "ProviderResult"]


def _sfd_provider(source: str, config: Dict[str, Any]) -> ProviderResult:
    matches = [
        {
            **job,
            "_label": "SYNTHETIC FIXTURE DATA (SFD) - do not present as live",
        }
        for job in SFD_JOBS
    ]
    return ProviderResult(
        source=source,
        url="https://sfd.example.com/synthetic",
        available=True,
        matches=matches,
        reason="synthetic fixture data (SFD); for testing only",
    )


def _live_provider(
    source: str, config: Dict[str, Any]
) -> ProviderResult:
    """Return the live-provider result.

    Every live source in this codebase requires API credentials and is protected
    by anti-bot / CAPTCHA / geo controls.  We deliberately do NOT bypass them.
    When credentials are absent (the normal local state) we return available=False
    with the missing credential named, so the gap is explicit and no records are
    fabricated.
    """
    credential = {
        "naukri": "NAUKRI_API_TOKEN",
        "indeed": "INDEED_API_KEY",
        "linkedin": "LINKEDIN_DEV_KEY + session cookies",
        "foundit": "FOUNDIT_API_KEY",
        "glassdoor": "GLASSDOOR_API_KEY",
        "wellfound": "WELLFOUND_API_KEY",
        "instahyre": "INSTAHYRE_API_KEY",
        "cutshort": "CUTSHORT_API_KEY",
        "greenhouse": "GREENHOUSE_API_TOKEN",
        "lever": "LEVER_API_TOKEN",
        "workday": "WORKDAY_API_CLIENT_ID + SECRET",
        "smartrecruiters": "SMARTRECRUITERS_API_KEY",
        "ashby": "ASHBY_OAUTH_TOKEN",
        "career_portal": "ENTERPRISE_CERT + SSO",
    }.get(source)

    if not credential:
        return ProviderResult(
            source=source,
            url="",
            available=False,
            matches=[],
            reason=f"unsupported source: {source}",
            credentials=["unsupported source"],
        )

    return ProviderResult(
        source=source,
        url="",
        available=False,
        matches=[],
        reason=f"requires API credentials ({credential}) and is protected by "
        "anti-bot/CAPTCHA/geo controls; not bypassed",
        credentials=[credential],
    )


PROVIDER_REGISTRY: Dict[str, ProviderFn] = {
    "sfd": _sfd_provider,
    **{s: _live_provider for s in LIVE_SOURCES},
}


def fetch_source_jobs(
    source: str, *, config: Optional[Dict[str, Any]] = None
) -> ProviderResult:
    """Fetch jobs from `source` via the integration interface.

    Args:
        source: Lowercased source identifier.
        config: Optional source-specific config (credentials, filters, etc.).

    Returns:
        ProviderResult.  available=True only for the SFD source (clearly
        labeled); every live source returns available=False.
    """
    config = config or {}
    provider = PROVIDER_REGISTRY.get(source.lower())
    if provider is None:
        return ProviderResult(
            source=source,
            url="",
            available=False,
            matches=[],
            reason=f"unsupported source: {source}",
            credentials=["unsupported source"],
        )
    return provider(source.lower(), config)
