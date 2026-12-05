"""Resume upload, parsing, safe storage and AI tailoring routes."""

from __future__ import annotations

import json
import logging
import re
import shutil
import uuid
import zipfile
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..config import settings
from ..core import dependency
from ..db.session import get_db
from ..services.resume import parse_resume, resume_create

logger = logging.getLogger(__name__)

router = APIRouter(prefix="", tags=["Resumes"])

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_DOCX_ENTRIES = 200
MAX_DOCX_ENTRY_BYTES = 10 * 1024 * 1024
MAX_DOCX_TOTAL_BYTES = 25 * 1024 * 1024
_ALLOWED = {"pdf", "docx", "txt"}
_MIME = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "txt": "text/plain",
}


def _owned_resume(db: Session, user_id: int, resume_id: int) -> models.Resume:
    resume = (
        db.query(models.Resume)
        .filter(
            models.Resume.id == resume_id,
            models.Resume.user_id == user_id,
            models.Resume.is_deleted != True,  # noqa: E712
        )
        .first()
    )
    if resume is None:
        raise HTTPException(status_code=404, detail="Resume not found")
    return resume


def _safe_artifact_path(relative_path: str, user_id: int) -> Path:
    root = settings.artifacts_path.resolve()
    candidate = (root / relative_path).resolve()
    user_root = (root / "resumes" / str(user_id)).resolve()
    if user_root not in candidate.parents or not candidate.is_file():
        raise HTTPException(status_code=404, detail="Resume file not found")
    return candidate


def _validate_magic(data: bytes, ext: str) -> None:
    if ext == "pdf" and not data.lstrip().startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="File content is not a valid PDF")
    if ext == "docx":
        if not data.startswith(b"PK"):
            raise HTTPException(status_code=400, detail="File content is not a valid DOCX")
        try:
            import io

            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                infos = archive.infolist()
                if len(infos) > MAX_DOCX_ENTRIES:
                    raise HTTPException(status_code=400, detail="DOCX archive has too many entries")
                total_uncompressed = 0
                names: set[str] = set()
                for info in infos:
                    if info.file_size > MAX_DOCX_ENTRY_BYTES:
                        raise HTTPException(status_code=400, detail="DOCX entry exceeds size limit")
                    total_uncompressed += info.file_size
                    if total_uncompressed > MAX_DOCX_TOTAL_BYTES:
                        raise HTTPException(status_code=400, detail="DOCX expanded size exceeds limit")
                    names.add(info.filename)
                    lower_name = info.filename.lower()
                    if lower_name.endswith(".xml") or lower_name.endswith(".rels"):
                        chunks: list[bytes] = []
                        entry_bytes = 0
                        with archive.open(info) as member:
                            while True:
                                chunk = member.read(65_536)
                                if not chunk:
                                    break
                                entry_bytes += len(chunk)
                                if entry_bytes > MAX_DOCX_ENTRY_BYTES:
                                    raise HTTPException(status_code=400, detail="DOCX entry exceeds size limit")
                                chunks.append(chunk)
                        raw_xml = b"".join(chunks)
                        decoded = ""
                        for enc in ("utf-8-sig", "utf-16", "latin-1"):
                            try:
                                decoded = raw_xml.decode(enc)
                                break
                            except UnicodeDecodeError:
                                continue
                        low = decoded.lower()
                        if "<!doctype" in low or "<!entity" in low:
                            raise HTTPException(status_code=400, detail="DOCX XML contains disallowed entity declarations")
                if "word/document.xml" not in names:
                    raise HTTPException(status_code=400, detail="DOCX is missing document.xml")
        except zipfile.BadZipFile:
            raise HTTPException(status_code=400, detail="File content is not a valid DOCX") from None
    if ext == "txt":
        if b"\x00" in data:
            raise HTTPException(status_code=400, detail="Text resume contains binary data")
        try:
            data.decode("utf-8-sig")
        except UnicodeDecodeError:
            raise HTTPException(status_code=400, detail="Text resume must be UTF-8") from None


@router.get("", response_model=schemas.Paginated[schemas.ResumeRead])
def list_resumes(
    is_master: bool = True,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    items = services.resume_list_by_user(db, current["user"].id, is_master=is_master)
    return {
        "total": len(items),
        "page": 1,
        "page_size": 50,
        "items": [schemas.ResumeRead.model_validate(r) for r in items],
    }


@router.post("", response_model=schemas.ResumeRead, status_code=status.HTTP_201_CREATED)
def create_resume(
    payload: schemas.ResumeCreate,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    resume = resume_create(db, current["user"].id, payload)
    db.commit()
    db.refresh(resume)
    return resume


@router.post("/upload", response_model=schemas.ResumeRead, status_code=status.HTTP_201_CREATED)
async def upload_resume(
    file: UploadFile = File(...),
    title: str = Form("Uploaded Resume"),
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    """Validate, persistently store and parse a PDF/DOCX/TXT resume.

    The previous implementation deleted the temporary file immediately after
    saving its path, so downloads and re-parsing were impossible.  Files now
    live under the artifacts directory, scoped to the owning user.
    """
    filename = file.filename or ""
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in _ALLOWED:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type. Allowed: {sorted(_ALLOWED)}",
        )

    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Resume exceeds the 10 MB limit")
    _validate_magic(data, ext)

    user_id = current["user"].id
    relative_dir = Path("resumes") / str(user_id)
    absolute_dir = (settings.artifacts_path / relative_dir).resolve()
    absolute_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}.{ext}"
    absolute_path = absolute_dir / stored_name
    absolute_path.write_bytes(data)
    absolute_dir.chmod(0o700)
    absolute_path.chmod(0o600)
    relative_path = str(relative_dir / stored_name)

    try:
        import asyncio

        parsed = await asyncio.to_thread(parse_resume, str(absolute_path), ext)
        word_count = len((parsed.get("summary") or "").split()) + sum(
            len(str(item).split())
            for key in ("experience", "education", "certifications")
            for item in (parsed.get(key) or [])
        ) + sum(
            len(str(skill).split())
            for skill in (parsed.get("skills") or [])
        )

        resume = resume_create(
            db,
            user_id,
            schemas.ResumeCreate(
                title=(title or "Uploaded Resume")[:255],
                file_path=relative_path,
                file_type=ext,
            ),
        )
        resume.mime_type = _MIME[ext]
        resume.word_count = word_count
        resume.status = "ready"
        db.add(resume)
        db.flush()

        # Store each parsed section as editable structured data.
        section_values = {
            "summary": parsed.get("summary") or "",
            "skills": json.dumps(parsed.get("skills") or []),
            "experience": json.dumps(parsed.get("experience") or []),
            "education": json.dumps(parsed.get("education") or []),
            "certifications": json.dumps(parsed.get("certifications") or []),
        }
        for index, (section_type, content) in enumerate(section_values.items()):
            if content and content != "[]":
                db.add(
                    models.ResumeSection(
                        resume_id=resume.id,
                        section_type=section_type,
                        title=section_type.replace("_", " ").title(),
                        content=content,
                        order_index=index,
                    )
                )

        profile = services.user.profile_get_by_user(db, user_id)
        if profile is None and parsed.get("full_name"):
            profile = models.UserProfile(
                user_id=user_id, full_name=str(parsed["full_name"])[:255]
            )
            db.add(profile)
        if profile is not None:
            for field in ("full_name", "email", "phone", "headline"):
                value = parsed.get(field)
                if value:
                    setattr(profile, field, str(value)[:255] if field != "email" else str(value)[:320])
            if parsed.get("summary"):
                profile.bio_summary = str(parsed["summary"])[:5000]

        db.commit()
        db.refresh(resume)
        return resume
    except HTTPException:
        db.rollback()
        absolute_path.unlink(missing_ok=True)
        raise
    except Exception:
        db.rollback()
        absolute_path.unlink(missing_ok=True)
        logger.exception("Resume upload/parse failed")
        raise HTTPException(status_code=422, detail="Resume could not be parsed") from None


@router.get("/{r_id}", response_model=schemas.ResumeRead)
def get_resume(
    r_id: int,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    return _owned_resume(db, current["user"].id, r_id)


@router.get("/{r_id}/download")
def download_resume(
    r_id: int,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    resume = _owned_resume(db, current["user"].id, r_id)
    path = _safe_artifact_path(resume.file_path, current["user"].id)
    safe_stem = re.sub(r"[^A-Za-z0-9._-]+", "_", resume.title or "resume").strip("._") or "resume"
    safe_ext = resume.file_type if resume.file_type in _ALLOWED else "bin"
    return FileResponse(
        path,
        media_type=resume.mime_type or "application/octet-stream",
        filename=f"{safe_stem}.{safe_ext}",
    )


@router.delete("/{r_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_resume(
    r_id: int,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    resume = _owned_resume(db, current["user"].id, r_id)
    root = settings.artifacts_path.resolve()
    user_root = (root / "resumes" / str(current["user"].id)).resolve()
    if resume.file_path:
        candidate = (root / resume.file_path).resolve()
        if user_root in candidate.parents and candidate.is_file():
            candidate.unlink(missing_ok=True)
    resume.soft_delete()
    db.commit()
    return None


@router.get("/{r_id}/versions", response_model=List[schemas.ResumeVersionRead])
def list_resume_versions(
    r_id: int,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    _owned_resume(db, current["user"].id, r_id)
    return (
        db.query(models.ResumeVersion)
        .filter(
            models.ResumeVersion.resume_id == r_id,
            models.ResumeVersion.is_deleted != True,  # noqa: E712
        )
        .order_by(models.ResumeVersion.created_at.desc(), models.ResumeVersion.id.desc())
        .all()
    )


@router.post("/{r_id}/optimize", response_model=schemas.ResumeOptimizeOut)
async def optimize_for_job(
    r_id: int,
    payload: schemas.ResumeOptimizeIn,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    """Generate an ATS-tailored resume version with the configured AI model."""
    resume = _owned_resume(db, current["user"].id, r_id)
    master_sections = payload.master_sections or {}
    if not master_sections:
        sections = (
            db.query(models.ResumeSection)
            .filter(models.ResumeSection.resume_id == resume.id)
            .order_by(models.ResumeSection.order_index)
            .all()
        )
        master_sections = {}
        for section in sections:
            try:
                master_sections[section.section_type] = json.loads(section.content)
            except (TypeError, json.JSONDecodeError):
                master_sections[section.section_type] = section.content
        if not master_sections:
            raise HTTPException(
                status_code=409,
                detail="Resume has no parsed sections; upload or edit the resume first",
            )

    if payload.job_id is not None and services.job.get_by_id(db, payload.job_id) is None:
        raise HTTPException(status_code=404, detail="Job not found")

    try:
        result = await services.ai.optimize_resume(
            master_sections=master_sections,
            job_title=payload.job_title,
            job_description=payload.job_description,
            company_summary=payload.company_summary,
            profile=payload.profile or {},
            user_id=current["user"].id,
        )
    except Exception as exc:  # pragma: no cover - defensive
        logger.warning("AI resume optimisation failed (%s)", type(exc).__name__)
        raise HTTPException(
            status_code=502, detail="AI optimisation failed (downstream service error)"
        ) from None

    services.resume_generate_version(
        db,
        resume_id=r_id,
        version_name="ai-optimized",
        content=result.revision_notes,
        content_json=json.dumps(result.optimized_sections),
        generated_from_job_id=payload.job_id,
        keyword_coverage=None,
    )
    db.commit()
    return result


@router.post("/{r_id}/generate-version", response_model=schemas.ResumeVersionRead)
def generate_version(
    r_id: int,
    payload: schemas.ResumeVersionCreate,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    _owned_resume(db, current["user"].id, r_id)
    if payload.generated_from_job_id is not None and services.job.get_by_id(db, payload.generated_from_job_id) is None:
        raise HTTPException(status_code=404, detail="Job not found")
    version = services.resume_generate_version(
        db, resume_id=r_id, **payload.model_dump()
    )
    db.commit()
    db.refresh(version)
    return version
