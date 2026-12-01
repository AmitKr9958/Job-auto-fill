"""Resumes router."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi import File, UploadFile, Form
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
import logging
import os

from .. import models, schemas, services
from ..services.resume import resume_create, parse_resume
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Resumes"])


def get_db():
    yield from db_session.get_db()


@router.get("", response_model=schemas.Paginated[schemas.ResumeRead])
def list_resumes(is_master: bool = True, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    items = services.resume_list_by_user(db, current["user"].id, is_master=is_master)
    return {"total": len(items), "page": 1, "page_size": 50, "items": [schemas.ResumeRead.model_validate(r) for r in items]}


@router.post("", response_model=schemas.ResumeRead, status_code=status.HTTP_201_CREATED)
def create_resume(payload: schemas.ResumeCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    resume = resume_create(db, current["user"].id, payload)
    db.commit()
    return resume


@router.get("/{r_id}", response_model=schemas.ResumeRead)
def get_resume(r_id: int, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    r = services.resume_list_by_user(db, current["user"].id, is_master=True)
    r = next((x for x in r if x.id == r_id), None)
    if not r:
        raise HTTPException(status_code=404, detail="Resume not found")
    return r


@router.post("/{r_id}/optimize", response_model=schemas.ResumeOptimizeOut)
def optimize_for_job(r_id: int, payload: schemas.ResumeOptimizeIn, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    """Generate an ATS-tailored resume version for a job with the Ollama AI model."""
    resumes = services.resume_list_by_user(db, current["user"].id, is_master=True)
    resume = next((r for r in resumes if r.id == r_id), None)
    if not resume:
        raise HTTPException(status_code=404, detail="Master resume not found")

    master_sections = payload.master_sections or {}
    # If the caller did not supply the parsed resume text, fall back to the
    # uploaded file's stored metadata (no AI until sections are extracted).
    if not master_sections:
        master_sections = {
            "summary": resume.title or "Untitled Resume",
            "experience": [],
            "education": [],
            "skills": [],
        }

    try:
        result = services.ai.optimize_resume(
            master_sections=master_sections,
            job_title=payload.job_title,
            job_description=payload.job_description,
            company_summary=payload.company_summary,
            profile=payload.profile or {},
            user_id=current["user"].id,
        )
    except Exception as exc:  # pragma: no cover - defensive
        logger = logging.getLogger(__name__)
        logger.exception("AI resume optimisation failed: %s", exc)
        raise HTTPException(status_code=502, detail="AI optimisation failed (downstream service error)") from exc

    # Persist a version snapshot for audit + export.
    services.resume_generate_version(
        db,
        resume_id=r_id,
        version_name="ai-optimized",
        content=result.revision_notes,
        content_json=__import__("json").dumps(result.optimized_sections),
        generated_from_job_id=payload.job_id,
        keyword_coverage=result.keyword_coverage if hasattr(result, "keyword_coverage") else None,
    )
    return result


@router.post("/{r_id}/generate-version", response_model=schemas.ResumeVersionRead)
def generate_version(r_id: int, payload: schemas.ResumeVersionCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    resume = services.resume_list_by_user(db, current["user"].id, is_master=True)
    resume = next((x for x in resume if x.id == r_id), None)
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found")
    v = services.resume_generate_version(db, resume_id=r_id, **payload.model_dump())
    db.commit()
    return v


# ---------------------------------------------------------------------------
# Resume upload (PDF / DOCX / TXT) → parse → create master resume + update profile
# ---------------------------------------------------------------------------
@router.post("/upload", response_model=schemas.ResumeRead, status_code=status.HTTP_201_CREATED)
async def upload_resume(
    file: UploadFile = File(...),
    title: str = Form("Uploaded Resume"),
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    """Upload a resume file (PDF/DOCX/TXT), parse it, and store as master resume."""
    allowed_types = {"pdf", "docx", "txt"}
    file_ext = file.filename.rsplit(".", 1)[-1].lower() if file.filename else ""
    if file_ext not in allowed_types:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {file_ext}. Allowed: {allowed_types}")

    # Save to a temporary file
    import tempfile
    import shutil
    with tempfile.NamedTemporaryFile(delete=False, suffix=f".{file_ext}") as tmp:
        shutil.copyfileobj(file.file, tmp)
        tmp_path = tmp.name

    try:
        # Parse the resume
        parsed = services.resume.parse_resume(tmp_path, file_ext)

        # Create the resume record
        resume = resume_create(
            db,
            current["user"].id,
            schemas.ResumeCreate(
                title=title,
                file_path=tmp_path,
                file_type=file_ext,
            ),
        )
        db.commit()

        # Update the master profile with parsed data
        from .. import models
        profile = db.query(models.UserProfile).filter(
            models.UserProfile.user_id == current["user"].id,
            models.UserProfile.is_deleted != True,
        ).first()

        if profile:
            updates = {}
            if parsed.get("full_name"):
                updates["full_name"] = parsed["full_name"]
            if parsed.get("email"):
                updates["email"] = parsed["email"]
            if parsed.get("phone"):
                updates["phone"] = parsed["phone"]
            if parsed.get("headline"):
                updates["headline"] = parsed["headline"]
            if parsed.get("summary"):
                updates["bio_summary"] = parsed["summary"]
            if parsed.get("skills"):
                updates["skills"] = parsed["skills"]
            if parsed.get("experience"):
                # Flatten experience into a single string for profile
                updates["experience"] = " | ".join(parsed["experience"])
            if parsed.get("education"):
                updates["education"] = " | ".join(parsed["education"])
            if parsed.get("certifications"):
                updates["certifications"] = " | ".join(parsed["certifications"])

            if updates:
                for field, value in updates.items():
                    setattr(profile, field, value)
                db.commit()

        return resume
    finally:
        # Clean up the temp file
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
