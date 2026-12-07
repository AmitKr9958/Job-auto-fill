"""Live, free job-source adapters.

Only public endpoints with an explicit API are used.  No source is scraped, no
CAPTCHA/auth wall is bypassed, and records always retain their original URL and
source attribution.  A provider that is missing credentials reports itself as
unavailable rather than returning invented jobs.

Sources
-------
* Arbeitnow  https://www.arbeitnow.com/api  (public, Europe-heavy)
* Remotive   https://remotive.com/api/remote-jobs  (public, remote roles)
* Adzuna     https://developer.adzuna.com/  (free developer key required,
  India country code ``in``)
"""

from __future__ import annotations

import asyncio
import html
import os
import re
from dataclasses import asdict, dataclass
from datetime import date, datetime, timezone
from typing import Any, Iterable, Optional
from urllib.parse import urlsplit

import httpx

USER_AGENT = "JobPilotPro/1.0 (+https://github.com/AmitKr9958/Job-auto-fill)"
ARBEITNOW_URL = "https://www.arbeitnow.com/api/job-board-api"
REMOTIVE_URL = "https://remotive.com/api/remote-jobs"
ADZUNA_URL = "https://api.adzuna.com/v1/api/jobs/{country}/search/1"
GREENHOUSE_URL = "https://boards-api.greenhouse.io/v1/boards/{board}/jobs"
LEVER_URL = "https://api.lever.co/v0/postings/{board}"
ASHBY_URL = "https://api.ashbyhq.com/posting-api/job-board/{board}"
_BOARD_SLUG_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$")

_TAG_RE = re.compile(r"<[^>]+>")
_SPACE_RE = re.compile(r"\s+")


def _safe_http_url(raw: Any) -> str:
    value = str(raw or "").strip()
    if not value or len(value) > 2048:
        return ""
    parsed = urlsplit(value)
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        return ""
    return value


class JobSourceError(RuntimeError):
    """A source could not be reached or returned an unusable payload."""


class SourceNotConfigured(JobSourceError):
    """The source requires credentials that are not present."""


@dataclass(frozen=True)
class SourceJob:
    source: str
    extern_id: str
    title: str
    company_name: str
    url: str
    location: str = ""
    remote_allowed: bool = False
    employment_type: Optional[str] = None
    salary_range: Optional[str] = None
    job_description: Optional[str] = None
    posted_date: Optional[date] = None
    source_name: str = ""
    attribution_url: str = ""

    def as_job_create(self) -> dict[str, Any]:
        return {
            "source": self.source,
            "extern_id": self.extern_id,
            "title": self.title,
            "company_name": self.company_name,
            "url": self.url,
            "location": self.location or None,
            "remote_allowed": self.remote_allowed,
            "employment_type": self.employment_type,
            "salary_range": self.salary_range,
            "job_description": self.job_description,
            "posted_date": self.posted_date.isoformat() if self.posted_date else None,
            "job_status": "active",
        }


def _text(value: Any) -> str:
    if value is None:
        return ""
    value = html.unescape(_TAG_RE.sub(" ", str(value)))
    return _SPACE_RE.sub(" ", value).strip()


def _clip(value: Any, limit: int = 20_000) -> str:
    return _text(value)[:limit]


def _matches(job: SourceJob, keywords: str, location: str) -> bool:
    haystack = " ".join(
        [job.title, job.company_name, job.job_description or "", job.location]
    ).lower()
    if keywords:
        terms = [term for term in keywords.lower().split() if term]
        if not all(term in haystack for term in terms):
            return False
    if location and location.lower() not in job.location.lower():
        # Remote roles do not carry an Indian city; a location filter should
        # still be able to find them when the user searches for "remote".
        if "remote" not in location.lower() or not job.remote_allowed:
            return False
    return True


async def fetch_arbeitnow(
    client: httpx.AsyncClient,
    *,
    keywords: str = "",
    location: str = "",
    limit: int = 50,
) -> list[SourceJob]:
    """Fetch the public Arbeitnow feed (one page, newest first)."""
    response = await client.get(ARBEITNOW_URL, headers={"User-Agent": USER_AGENT})
    response.raise_for_status()
    payload = response.json()
    rows = payload.get("data") if isinstance(payload, dict) else None
    if not isinstance(rows, list):
        raise JobSourceError("Arbeitnow returned an unexpected payload")

    jobs: list[SourceJob] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        slug = str(row.get("slug") or "").strip()
        url = _safe_http_url(row.get("url"))
        title = _text(row.get("title"))
        company = _text(row.get("company_name"))
        if not (slug and url and title and company):
            continue
        created = row.get("created_at")
        posted: Optional[date] = None
        if isinstance(created, (int, float)):
            try:
                posted = datetime.fromtimestamp(created, tz=timezone.utc).date()
            except (OverflowError, OSError, ValueError):
                posted = None
        job_types = row.get("job_types") or []
        job = SourceJob(
            source="arbeitnow",
            extern_id=slug,
            title=title[:512],
            company_name=company[:255],
            url=url,
            location=_text(row.get("location"))[:512],
            remote_allowed=bool(row.get("remote")),
            employment_type=", ".join(_text(x) for x in job_types if x)[:128] or None,
            job_description=_clip(row.get("description")),
            posted_date=posted,
            source_name="Arbeitnow",
            attribution_url="https://www.arbeitnow.com/",
        )
        if _matches(job, keywords, location):
            jobs.append(job)
        if len(jobs) >= limit:
            break
    return jobs


async def fetch_remotive(
    client: httpx.AsyncClient,
    *,
    keywords: str = "",
    location: str = "",
    limit: int = 50,
) -> list[SourceJob]:
    """Fetch public remote jobs from Remotive."""
    params: dict[str, Any] = {"limit": min(limit, 100)}
    if keywords:
        params["search"] = keywords
    response = await client.get(
        REMOTIVE_URL, params=params, headers={"User-Agent": USER_AGENT}
    )
    response.raise_for_status()
    payload = response.json()
    rows = payload.get("jobs") if isinstance(payload, dict) else None
    if not isinstance(rows, list):
        raise JobSourceError("Remotive returned an unexpected payload")

    jobs: list[SourceJob] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        job_id = row.get("id")
        url = _safe_http_url(row.get("url"))
        title = _text(row.get("title"))
        company = _text(row.get("company_name"))
        if not (job_id and url and title and company):
            continue
        posted: Optional[date] = None
        raw_date = row.get("publication_date")
        if isinstance(raw_date, str):
            try:
                posted = datetime.fromisoformat(raw_date.replace("Z", "+00:00")).date()
            except ValueError:
                posted = None
        tags = row.get("tags") or []
        description = _clip(row.get("description"))
        if tags:
            description = f"{description}\nTags: {', '.join(map(str, tags))}"[:20_000]
        remote_location = _text(row.get("candidate_required_location"))
        job = SourceJob(
            source="remotive",
            extern_id=str(job_id),
            title=title[:512],
            company_name=company[:255],
            url=url,
            location=remote_location or "Remote",
            remote_allowed=True,
            employment_type=_text(row.get("job_type"))[:128] or None,
            salary_range=_text(row.get("salary"))[:255] or None,
            job_description=description,
            posted_date=posted,
            source_name="Remotive",
            attribution_url="https://remotive.com/",
        )
        if _matches(job, keywords, location):
            jobs.append(job)
        if len(jobs) >= limit:
            break
    return jobs


def _adzuna_credentials() -> tuple[str, str]:
    app_id = os.environ.get("ADZUNA_APP_ID", "").strip()
    app_key = os.environ.get("ADZUNA_APP_KEY", "").strip()
    if not app_id or not app_key:
        raise SourceNotConfigured(
            "Adzuna requires ADZUNA_APP_ID and ADZUNA_APP_KEY (free developer account)"
        )
    return app_id, app_key


async def fetch_adzuna(
    client: httpx.AsyncClient,
    *,
    keywords: str = "",
    location: str = "",
    country: str = "in",
    limit: int = 50,
) -> list[SourceJob]:
    """Fetch Adzuna results for India (or another configured country)."""
    app_id, app_key = _adzuna_credentials()
    country = (country or "in").lower()
    if not re.fullmatch(r"[a-z]{2}", country):
        raise JobSourceError("Invalid Adzuna country code")
    params = {
        "app_id": app_id,
        "app_key": app_key,
        "results_per_page": min(limit, 50),
        "what": keywords or None,
        "where": location or None,
        "content-type": "application/json",
    }
    response = await client.get(
        ADZUNA_URL.format(country=country),
        params={k: v for k, v in params.items() if v is not None},
        headers={"User-Agent": USER_AGENT},
    )
    if response.status_code in {401, 403}:
        raise SourceNotConfigured("Adzuna rejected the configured credentials")
    response.raise_for_status()
    payload = response.json()
    rows = payload.get("results") if isinstance(payload, dict) else None
    if not isinstance(rows, list):
        raise JobSourceError("Adzuna returned an unexpected payload")

    jobs: list[SourceJob] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        job_id = row.get("id")
        url = _safe_http_url(row.get("redirect_url"))
        title = _text(row.get("title"))
        company = _text((row.get("company") or {}).get("display_name"))
        if not (job_id and url and title and company):
            continue
        posted: Optional[date] = None
        raw_date = row.get("created")
        if isinstance(raw_date, str):
            try:
                posted = datetime.fromisoformat(raw_date.replace("Z", "+00:00")).date()
            except ValueError:
                posted = None
        location_name = _text((row.get("location") or {}).get("display_name"))
        salary_min = row.get("salary_min")
        salary_max = row.get("salary_max")
        salary = None
        if salary_min or salary_max:
            salary = f"{salary_min or '?'} - {salary_max or '?'} INR"
        job = SourceJob(
            source="adzuna",
            extern_id=str(job_id),
            title=title[:512],
            company_name=company[:255],
            url=url,
            location=location_name[:512],
            remote_allowed="remote" in (location_name or "").lower(),
            employment_type=_text(row.get("contract_time"))[:128] or None,
            salary_range=salary,
            job_description=_clip(row.get("description")),
            posted_date=posted,
            source_name="Adzuna",
            attribution_url="https://www.adzuna.com/",
        )
        if _matches(job, keywords, location):
            jobs.append(job)
        if len(jobs) >= limit:
            break
    return jobs


def _parse_board_slugs(provider: str, explicit_slug: Optional[str] = None) -> list[str]:
    env_key = f"JOB_BOARD_{provider.upper()}_SLUGS"
    raw = explicit_slug or os.environ.get(env_key, "")
    slugs: list[str] = []
    for item in raw.split(","):
        token = item.strip()
        if not token:
            continue
        if not _BOARD_SLUG_RE.fullmatch(token):
            raise JobSourceError(f"Invalid {provider} board slug")
        slugs.append(token)
    if not slugs:
        raise SourceNotConfigured(
            f"Pass board token as '{provider}:<company_slug>' or configure {env_key}"
        )
    return slugs[:5]


async def fetch_greenhouse(
    client: httpx.AsyncClient,
    *,
    keywords: str = "",
    location: str = "",
    limit: int = 50,
    board_slug: Optional[str] = None,
) -> list[SourceJob]:
    """Fetch public jobs from official Greenhouse Boards JSON API (boards-api.greenhouse.io)."""
    slugs = _parse_board_slugs("greenhouse", board_slug)
    jobs: list[SourceJob] = []
    for slug in slugs:
        response = await client.get(
            GREENHOUSE_URL.format(board=slug),
            params={"content": "true"},
            headers={"User-Agent": USER_AGENT},
        )
        if response.status_code == 404:
            continue
        response.raise_for_status()
        payload = response.json()
        rows = payload.get("jobs") if isinstance(payload, dict) else None
        if not isinstance(rows, list):
            continue
        for row in rows:
            if not isinstance(row, dict):
                continue
            url = _safe_http_url(row.get("absolute_url"))
            title = _text(row.get("title"))
            loc_name = _text((row.get("location") or {}).get("name"))
            if not (url and title):
                continue
            posted: Optional[date] = None
            raw_dt = row.get("updated_at")
            if isinstance(raw_dt, str):
                try:
                    posted = datetime.fromisoformat(raw_dt.replace("Z", "+00:00")).date()
                except ValueError:
                    posted = None
            job = SourceJob(
                source=f"greenhouse:{slug}",
                extern_id=str(row.get("id") or url),
                title=title[:512],
                company_name=_text(row.get("company_name") or slug)[:255],
                url=url,
                location=loc_name[:512],
                remote_allowed="remote" in loc_name.lower(),
                job_description=_clip(row.get("content")),
                posted_date=posted,
                source_name="Greenhouse Board API",
                attribution_url=f"https://boards.greenhouse.io/{slug}",
            )
            if _matches(job, keywords, location):
                jobs.append(job)
            if len(jobs) >= limit:
                return jobs
    return jobs


async def fetch_lever(
    client: httpx.AsyncClient,
    *,
    keywords: str = "",
    location: str = "",
    limit: int = 50,
    board_slug: Optional[str] = None,
) -> list[SourceJob]:
    """Fetch public jobs from official Lever Postings JSON API (api.lever.co)."""
    slugs = _parse_board_slugs("lever", board_slug)
    jobs: list[SourceJob] = []
    for slug in slugs:
        response = await client.get(
            LEVER_URL.format(board=slug),
            params={"mode": "json"},
            headers={"User-Agent": USER_AGENT},
        )
        if response.status_code == 404:
            continue
        response.raise_for_status()
        rows = response.json()
        if not isinstance(rows, list):
            continue
        for row in rows:
            if not isinstance(row, dict):
                continue
            url = _safe_http_url(row.get("hostedUrl"))
            title = _text(row.get("text"))
            cats = row.get("categories") or {}
            loc_name = _text(cats.get("location"))
            if not (url and title):
                continue
            posted: Optional[date] = None
            created_ms = row.get("createdAt")
            if isinstance(created_ms, (int, float)):
                try:
                    posted = datetime.fromtimestamp(created_ms / 1000.0, tz=timezone.utc).date()
                except (OverflowError, OSError, ValueError):
                    posted = None
            desc = _clip(row.get("descriptionPlain") or row.get("description"))
            job = SourceJob(
                source=f"lever:{slug}",
                extern_id=str(row.get("id") or url),
                title=title[:512],
                company_name=slug[:255],
                url=url,
                location=loc_name[:512],
                remote_allowed="remote" in loc_name.lower() or str(row.get("workplaceType") or "").lower() == "remote",
                employment_type=_text(cats.get("commitment"))[:128] or None,
                job_description=desc,
                posted_date=posted,
                source_name="Lever Postings API",
                attribution_url=f"https://jobs.lever.co/{slug}",
            )
            if _matches(job, keywords, location):
                jobs.append(job)
            if len(jobs) >= limit:
                return jobs
    return jobs


async def fetch_ashby(
    client: httpx.AsyncClient,
    *,
    keywords: str = "",
    location: str = "",
    limit: int = 50,
    board_slug: Optional[str] = None,
) -> list[SourceJob]:
    """Fetch public jobs from official Ashby Posting JSON API (api.ashbyhq.com)."""
    slugs = _parse_board_slugs("ashby", board_slug)
    jobs: list[SourceJob] = []
    for slug in slugs:
        response = await client.get(
            ASHBY_URL.format(board=slug),
            headers={"User-Agent": USER_AGENT},
        )
        if response.status_code == 404:
            continue
        response.raise_for_status()
        payload = response.json()
        rows = payload.get("jobs") if isinstance(payload, dict) else None
        if not isinstance(rows, list):
            continue
        for row in rows:
            if not isinstance(row, dict):
                continue
            url = _safe_http_url(row.get("jobUrl") or row.get("applyUrl"))
            title = _text(row.get("title"))
            loc_name = _text(row.get("location"))
            if not (url and title):
                continue
            posted: Optional[date] = None
            raw_dt = row.get("publishedAt")
            if isinstance(raw_dt, str):
                try:
                    posted = datetime.fromisoformat(raw_dt.replace("Z", "+00:00")).date()
                except ValueError:
                    posted = None
            job = SourceJob(
                source=f"ashby:{slug}",
                extern_id=str(row.get("id") or url),
                title=title[:512],
                company_name=slug[:255],
                url=url,
                location=loc_name[:512],
                remote_allowed=bool(row.get("isRemote")) or "remote" in loc_name.lower(),
                employment_type=_text(row.get("employmentType"))[:128] or None,
                job_description=_clip(row.get("descriptionPlain") or row.get("descriptionHtml")),
                posted_date=posted,
                source_name="Ashby Posting API",
                attribution_url=f"https://jobs.ashbyhq.com/{slug}",
            )
            if _matches(job, keywords, location):
                jobs.append(job)
            if len(jobs) >= limit:
                return jobs
    return jobs


_FETCHERS = {
    "arbeitnow": fetch_arbeitnow,
    "remotive": fetch_remotive,
    "adzuna": fetch_adzuna,
    "greenhouse": fetch_greenhouse,
    "lever": fetch_lever,
    "ashby": fetch_ashby,
}


def _split_source_token(token: str) -> tuple[str, Optional[str]]:
    clean = token.strip()
    if ":" in clean:
        base, slug = clean.split(":", 1)
        return base.strip().lower(), slug.strip() or None
    return clean.lower(), None


def supported_sources() -> list[dict[str, Any]]:
    """Describe every source without exposing credentials."""
    return [
        {
            "id": "arbeitnow",
            "name": "Arbeitnow",
            "url": "https://www.arbeitnow.com/api",
            "free": True,
            "credentials_required": False,
            "coverage": "Europe-heavy; remote roles included",
        },
        {
            "id": "remotive",
            "name": "Remotive",
            "url": "https://remotive.com/api/remote-jobs",
            "free": True,
            "credentials_required": False,
            "coverage": "Remote roles worldwide",
        },
        {
            "id": "adzuna",
            "name": "Adzuna",
            "url": "https://developer.adzuna.com/activedocs/",
            "free": True,
            "credentials_required": True,
            "coverage": "Country-specific; India (in) supported",
        },
        {
            "id": "greenhouse",
            "name": "Greenhouse Public Boards",
            "url": "https://boards-api.greenhouse.io/v1/boards",
            "free": True,
            "credentials_required": False,
            "coverage": "Company career boards via 'greenhouse:<board_slug>'",
        },
        {
            "id": "lever",
            "name": "Lever Public Postings",
            "url": "https://api.lever.co/v0/postings",
            "free": True,
            "credentials_required": False,
            "coverage": "Company career boards via 'lever:<board_slug>'",
        },
        {
            "id": "ashby",
            "name": "Ashby Public Boards",
            "url": "https://api.ashbyhq.com/posting-api/job-board",
            "free": True,
            "credentials_required": False,
            "coverage": "Company career boards via 'ashby:<board_slug>'",
        },
    ]


async def discover(
    *,
    keywords: str = "",
    location: str = "",
    sources: Iterable[str] = ("arbeitnow", "remotive"),
    limit: int = 50,
    client: Optional[httpx.AsyncClient] = None,
) -> tuple[list[SourceJob], list[dict[str, str]]]:
    """Fetch enabled sources, isolating failures per source.

    Returns the normalized jobs and a list of ``{source, reason}`` entries for
    sources that were unavailable.  The caller can display those reasons without
    pretending the search succeeded everywhere.
    """
    selected = [s.strip() for s in sources if s and s.strip()]
    parsed_selected = [(raw, *_split_source_token(raw)) for raw in selected]
    unknown = sorted({raw for raw, base, _ in parsed_selected if base not in _FETCHERS})
    unavailable: list[dict[str, str]] = [
        {"source": source, "reason": "unsupported source"} for source in unknown
    ]

    jobs: list[SourceJob] = []
    seen_urls: set[str] = set()
    seen_externs: set[tuple[str, str]] = set()
    owns_client = client is None
    http_client = client or httpx.AsyncClient(
        timeout=httpx.Timeout(30.0, connect=10.0),
        follow_redirects=False,
    )
    try:
        active_items = [(raw, base, slug) for raw, base, slug in parsed_selected if base in _FETCHERS]
        coros = []
        for _, base, slug in active_items:
            if base in {"greenhouse", "lever", "ashby"}:
                coros.append(
                    _FETCHERS[base](
                        http_client,
                        keywords=keywords,
                        location=location,
                        limit=limit,
                        board_slug=slug,
                    )
                )
            else:
                coros.append(
                    _FETCHERS[base](
                        http_client,
                        keywords=keywords,
                        location=location,
                        limit=limit,
                    )
                )
        results = await asyncio.gather(*coros, return_exceptions=True)
        batches: list[list[SourceJob]] = []
        for (raw, _, _), res in zip(active_items, results):
            if isinstance(res, SourceNotConfigured):
                unavailable.append({"source": raw, "reason": str(res)})
            elif isinstance(res, Exception):
                unavailable.append(
                    {
                        "source": raw,
                        "reason": f"source unavailable ({type(res).__name__})",
                    }
                )
            else:
                batches.append(list(res))

        # Round-robin interleave so earlier sources do not starve later sources.
        idx = 0
        while len(jobs) < limit:
            progressed = False
            for batch in batches:
                if idx < len(batch):
                    progressed = True
                    job = batch[idx]
                    ext_key = (job.source, job.extern_id) if job.extern_id else None
                    if job.url and job.url not in seen_urls and (ext_key is None or ext_key not in seen_externs):
                        seen_urls.add(job.url)
                        if ext_key is not None:
                            seen_externs.add(ext_key)
                        jobs.append(job)
                        if len(jobs) >= limit:
                            break
            if not progressed:
                break
            idx += 1
    finally:
        if owns_client:
            await http_client.aclose()
    return jobs[:limit], unavailable
