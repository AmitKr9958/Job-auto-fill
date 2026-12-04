"""Jobs discovery + matching router."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Jobs"])


from ..db.session import get_db


@router.post("", response_model=schemas.JobRead, status_code=status.HTTP_201_CREATED)
def create_job(payload: schemas.JobCreate, current: dict = Depends(dependency.require_admin), db: Session = Depends(get_db)):
    job = services.job.create(db, payload)
    db.commit()
    return job


@router.post("/bulk", response_model=List[schemas.JobRead])
def bulk_create(payload: schemas.JobBulkCreate, current: dict = Depends(dependency.require_admin), db: Session = Depends(get_db)):
    jobs = services.job.create_bulk(db, payload)
    db.commit()
    return jobs


@router.post("/discover", response_model=schemas.JobDiscoverOut)
async def discover_jobs(
    payload: schemas.JobDiscoverIn,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    """Pull live jobs from enabled public providers and persist real records.

    Provider failures are returned in ``unavailable`` instead of being hidden.
    No synthetic records are created, and every record keeps its source URL.
    """
    source_jobs, unavailable = await services.job_sources.discover(
        keywords=payload.keywords,
        location=payload.location,
        sources=payload.sources,
        limit=payload.limit,
    )

    created = 0
    existing = 0
    by_source: dict[str, int] = {}
    attribution: set[str] = set()
    saved: list[models.Job] = []

    for source_job in source_jobs:
        attribution.add(source_job.source_name or source_job.source)
        by_source[source_job.source] = by_source.get(source_job.source, 0) + 1
        current_job = services.job.get_by_url(db, source_job.url)
        if current_job is not None:
            existing += 1
            saved.append(current_job)
            continue

        company_id = None
        if source_job.company_name:
            company = (
                db.query(models.Company)
                .filter(
                    models.Company.name.ilike(source_job.company_name),
                    models.Company.is_deleted != True,  # noqa: E712
                )
                .first()
            )
            if company is None:
                company = models.Company(name=source_job.company_name[:255])
                db.add(company)
                db.flush()
            company_id = company.id

        job = services.job.create(
            db,
            schemas.JobCreate(**source_job.as_job_create(), company_id=company_id),
        )
        saved.append(job)
        created += 1

    db.commit()
    items = [schemas.JobRead.model_validate(job) for job in saved]
    return {
        "jobs": items,
        "created": created,
        "existing": existing,
        "unavailable": unavailable,
        "sources": by_source,
        "attribution": sorted(attribution),
    }


@router.get("/sources")
def job_sources(current: dict = Depends(dependency.get_current_user)):
    """List the supported providers and whether each one needs credentials."""
    return {"sources": services.job_sources.supported_sources()}


@router.get("", response_model=schemas.JobList)
def list_jobs(page: int = 1, page_size: int = 50, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    items, total = services.job.list_all(db, page, page_size)
    return {"total": total, "page": page, "page_size": page_size, "items": [schemas.JobRead.model_validate(j) for j in items]}


@router.get("/{job_id}", response_model=schemas.JobRead)
def get_job(job_id: int, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    job = services.job.get_by_id(db, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@router.get("/{job_id}/match", response_model=schemas.JobMatchRead)
def match_job(job_id: int, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    job = services.job.get_by_id(db, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    # Build candidate from user profile + preferences + skills + work experience
    user = current["user"]
    candidate = _build_candidate(db, user.id)
    match = services.match.upsert_match(db, job, candidate)
    db.commit()
    return schemas.JobMatchRead.model_validate(match)


@router.post("/{job_id}/match/recompute", response_model=schemas.JobMatchRead)
def recompute_match(job_id: int, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    job = services.job.get_by_id(db, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    user = current["user"]
    candidate = _build_candidate(db, user.id)
    match = services.match.upsert_match(db, job, candidate)
    db.commit()
    return schemas.JobMatchRead.model_validate(match)


@router.post("/search", response_model=List[schemas.JobRead])
def search_jobs(payload: schemas.JobSearch, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    """Search jobs by title/description keywords with advanced filters."""
    jobs = services.job.search(db, payload.keywords, payload)
    return [schemas.JobRead.model_validate(j) for j in jobs]


def _build_candidate(db: Session, user_id: int) -> dict:
    """Assemble the candidate facts used by the deterministic matcher.

    Missing data stays missing; the scoring engine reports gaps instead of
    inventing a profile.
    """
    c: dict = {"user_id": user_id}
    p = services.user.profile_get_by_user(db, user_id)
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

    exps = services.work_experience.work_get_by_user(db, user_id)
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

    educations = services.work_experience.education_get_by_user(db, user_id)
    c["education"] = [
        {
            "degree": e.degree,
            "field": e.field_of_study,
            "school": e.school,
        }
        for e in educations
    ]

    skills = services.skill_get_by_user(db, user_id)
    c["skills"] = [
        {"name": s.name, "category": s.category, "proficiency": s.proficiency}
        for s in skills
    ]

    preferences = services.user.preferences_get_by_user(db, user_id)
    if preferences:
        c["preferred_locations"] = preferences.preferred_locations
        c["remote_allowed"] = preferences.remote_allowed
        c["min_salary"] = preferences.min_salary
        c["max_salary"] = preferences.max_salary
    return c
