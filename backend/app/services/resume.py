"""Resume + cover-letter + company services."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import desc
from sqlalchemy.orm import Session

from .. import models, schemas
from ..config import settings


def resume_list_by_user(db: Session, user_id: int, is_master: Optional[bool] = None) -> List[models.Resume]:
    q = db.query(models.Resume).filter(models.Resume.user_id == user_id, models.Resume.is_deleted != True)  # noqa: E712
    if is_master is not None:
        q = q.filter(models.Resume.is_master == is_master)
    return q.order_by(models.Resume.is_master.desc(), models.Resume.created_at.desc()).all()


def resume_create(db: Session, user_id: int, obj_in: schemas.ResumeCreate) -> models.Resume:
    r = models.Resume(user_id=user_id, **obj_in.model_dump())
    db.add(r)
    db.flush()
    return r


def resume_generate_version(db: Session, **kwargs) -> models.ResumeVersion:
    obj = models.ResumeVersion(resume_id=kwargs.pop("resume_id"), **kwargs)
    db.add(obj)
    return obj


def cover_letter_get_by_user_and_job(db: Session, user_id: int, job_id: int) -> Optional[models.CoverLetter]:
    return (
        db.query(models.CoverLetter)
        .filter(models.CoverLetter.user_id == user_id, models.CoverLetter.job_id == job_id)
        .first()
    )


def cover_letter_upsert(db: Session, user_id: int, job_id: int, obj_in: schemas.CoverLetterCreate) -> models.CoverLetter:
    cl = cover_letter_get_by_user_and_job(db, user_id, job_id)
    if cl is None:
        cl = models.CoverLetter(user_id=user_id, job_id=job_id)
        db.add(cl)
    for field, value in obj_in.model_dump(exclude_none=True).items():
        setattr(cl, field, value)
    return cl


def company_list(db: Session, page: int = 1, page_size: int = 50) -> Tuple[List[models.Company], int]:
    q = db.query(models.Company).filter(models.Company.is_deleted != True)  # noqa: E712
    total = q.count()
    return q.offset((page - 1) * page_size).limit(page_size).all(), total


def company_get_by_name(db: Session, name: str) -> Optional[models.Company]:
    return db.query(models.Company).filter(models.Company.name == name, models.Company.is_deleted != True).first()  # noqa: E712


def company_upsert(db: Session, name: str, obj_in: schemas.CompanyUpdate) -> models.Company:
    c = company_get_by_name(db, name)
    if c is None:
        c = models.Company(name=name)
        db.add(c)
    for field, value in obj_in.model_dump(exclude_none=True).items():
        setattr(c, field, value)
    return c


# ---------------------------------------------------------------------------
# Resume parsing (PDF / DOCX / TXT)
# ---------------------------------------------------------------------------
def parse_resume(file_path: str, file_type: str) -> dict:
    """Parse a resume file and return structured dict.

    Supports: pdf, docx, txt.
    Returns dict with keys: full_name, email, phone, headline,
    summary, skills, experience, education, certifications.
    """
    file_path = Path(file_path)
    if not file_path.exists():
        raise ValueError(f"Resume file not found: {file_path}")

    ext = file_type if file_type else file_path.suffix.lower().lstrip('.')
    text = ""
    if ext == 'pdf':
        try:
            import pdfplumber
            with pdfplumber.open(file_path) as pdf:
                text = "\n".join((page.extract_text() or "") for page in pdf.pages)
        except Exception:
            from pypdf import PdfReader
            reader = PdfReader(str(file_path))
            text = "\n".join(page.extract_text() or "" for page in reader.pages)
    elif ext == 'docx':
        import docx
        doc = docx.Document(str(file_path))
        text = "\n".join(p.text for p in doc.paragraphs)
    elif ext == 'txt':
        text = file_path.read_text(encoding='utf-8', errors='ignore')
    else:
        raise ValueError(f"Unsupported resume file type: {ext}")

    return _extract_sections(text)


def _extract_sections(text: str) -> dict:
    """Heuristic extraction of resume sections from raw text."""
    import re
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    sections = {
        "full_name": "",
        "email": "",
        "phone": "",
        "headline": "",
        "summary": "",
        "skills": [],
        "experience": [],
        "education": [],
        "certifications": [],
    }

    i = 0
    while i < len(lines):
        line = lines[i].lower()

        if not sections["full_name"] and not sections["email"] and not sections["phone"]:
            if len(lines[i]) < 80 and not lines[i].startswith(('#','-','*','|','http','www')):
                sections["full_name"] = lines[i]
        elif (
            # Typical resume header: name on line 1, job title on line 2.
            # Without this, an unlabelled title line was silently dropped.
            sections["full_name"] == lines[i - 1]
            and not sections["headline"]
            and not sections["email"]
            and not sections["phone"]
            and len(lines[i]) < 120
            and "@" not in line
            and not re.search(r'\d{3}[\s-]\d{3}[\s-]\d{4}', line)
            and not re.fullmatch(r'[\d\s\-+().]{7,20}', line)
        ):
            sections["headline"] = lines[i]

        if not sections["email"] and "@" in line:
            import re
            m = re.search(r'[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}', line)
            if m:
                sections["email"] = m.group(0)

        if not sections["phone"] and ("+" in line or re.search(r'\d{3}[\s-]\d{3}[\s-]\d{4}', line)):
            import re
            m = re.search(r'[+]?[\d\s\-().]{7,20}', line)
            if m and len(m.group(0)) >= 7:
                sections["phone"] = m.group(0)

        if not sections["summary"] and i + 1 < len(lines):
                    next_line = lines[i + 1].lower()
                    if line in {"objective", "profile", "headline"}:
                        sections["headline"] = lines[i + 1]
                        i += 1
                    elif line in {"summary:", "objective:", "profile:", "summary", "professional summary", "professional summary:"}:
                        summary_parts = [lines[i + 1]]
                        i += 1
                        while i + 1 < len(lines) and not lines[i + 1].lower() in {"experience", "education", "skills", "certifications", "projects"}:
                            summary_parts.append(lines[i + 1])
                            i += 1
                        sections["summary"] = " ".join(summary_parts)

        if line in {"experience", "work experience", "professional experience", "jobs", "employment"}:
            exp_parts = []
            i += 1
            while i < len(lines) and not lines[i].lower() in {"education", "certifications", "skills", "projects", "summary", "objective", "profile"}:
                if lines[i]:
                    exp_parts.append(lines[i])
                i += 1
            if exp_parts:
                sections["experience"].append(" ".join(exp_parts))
            continue

        if line in {"education", "education and qualifications", "qualifications", "academic", "degree"}:
            edu_parts = []
            i += 1
            while i < len(lines) and not lines[i].lower() in {"certifications", "skills", "projects", "experience", "summary", "objective", "profile"}:
                if lines[i]:
                    edu_parts.append(lines[i])
                i += 1
            if edu_parts:
                sections["education"].append(" ".join(edu_parts))
            continue

        if line in {"skills", "technical skills", "core skills", "proficient in", "key skills"}:
            skill_parts = []
            i += 1
            while i < len(lines) and not lines[i].lower() in {"experience", "education", "certifications", "projects", "summary", "objective", "profile"}:
                if lines[i]:
                    skill_parts.append(lines[i])
                i += 1
            if skill_parts:
                sections["skills"] = sections["skills"] + [s.strip() for s in " ".join(skill_parts).split(",")]
            continue

        if line in {"certifications", "certificates", "credential", "licenses"}:
            cert_parts = []
            i += 1
            while i < len(lines) and not lines[i].lower() in {"skills", "projects", "experience", "education", "summary", "objective", "profile"}:
                if lines[i]:
                    cert_parts.append(lines[i])
                i += 1
            if cert_parts:
                sections["certifications"].append(" ".join(cert_parts))
            continue

        i += 1

    sections["skills"] = sections["skills"][:50]
    return sections


def compose_master_profile(user_id: int) -> dict:
    """Compose the master profile from structured tables.

    Combines: user_profiles, work_experience, education, skills, certifications.
    Returns a dict with keys: full_name, headline, location, skills, experience, education, certifications.
    """
    db = Session.object_session()
    if db is None:
        from ..db import session as db_session
        db = next(db_session.get_db())()

    profile = db.query(models.UserProfile).filter(
        models.UserProfile.user_id == user_id,
        models.UserProfile.is_deleted != True,
    ).first()

    work = db.query(models.WorkExperience).filter(
        models.WorkExperience.user_id == user_id,
        models.WorkExperience.is_deleted != True,
    ).order_by(desc(models.WorkExperience.start_date)).all()

    education = db.query(models.Education).filter(
        models.Education.user_id == user_id,
        models.Education.is_deleted != True,
    ).order_by(desc(models.Education.end_date)).all()

    skills = db.query(models.Skill).filter(
        models.Skill.user_id == user_id,
        models.Skill.is_deleted != True,
    ).order_by(models.Skill.name).all()

    certifications = db.query(models.Certification).filter(
        models.Certification.user_id == user_id,
        models.Certification.is_deleted != True,
    ).order_by(models.Certification.name).all()

    return {
        "full_name": profile.full_name if profile else None,
        "headline": profile.headline if profile else None,
        "location": profile.location if profile else None,
        "skills": [s.name for s in skills],
        "experience": [f"{w.company} - {w.designation} ({w.start_date or ''}~{w.end_date or 'present'})" for w in work],
        "education": [f"{e.school} - {e.degree} ({e.field_of_study or ''})" for e in education],
        "certifications": [f"{c.name} ({c.issuer or ''})" for c in certifications],
    }

