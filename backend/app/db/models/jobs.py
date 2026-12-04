"""Jobs registry (canonical, dedup'd)."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base, SoftDeleteMixin
from ..base import TimestampMixin


class Job(Base, SoftDeleteMixin):
    """Canonical job snapshot (deduplication keyed on canonical URL + extern_id)."""

    __tablename__ = "jobs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    extern_id = Column(String(255), nullable=True, index=True)
    company_id = Column(Integer, ForeignKey("companies.id", ondelete="SET NULL"), nullable=True, index=True)
    source = Column(String(128), nullable=False)  # naukri | linkedin | indeed | foundit | glassdoor | wellfound | instahyre | cutshort | career_portal | greenhouse | lever | workday | smartrecruiters | ashby

    title = Column(String(512), nullable=False)
    location = Column(String(512), nullable=True)
    remote_allowed = Column(Boolean, nullable=False, default=False)
    employment_type = Column(String(128), nullable=True)
    salary_range = Column(String(255), nullable=True)
    experience_min = Column(Integer, nullable=True)
    experience_max = Column(Integer, nullable=True)
    seniority = Column(String(128), nullable=True)
    job_description = Column(Text, nullable=True)
    url = Column(String(2048), unique=True, nullable=False, index=True)  # canonical URL
    career_url = Column(String(2048), nullable=True, index=True)
    posted_date = Column(Date, nullable=True)
    expires_date = Column(Date, nullable=True)
    job_status = Column(String(64), nullable=False, default="active")  # active | closed | expired

    # Ownership / search history
    source_reviewed = Column(Boolean, nullable=False, default=False)

    # Relations
    company = relationship("Company", backref="jobs")
    match_scores = relationship("JobMatchScore", back_populates="job", cascade="all, delete-orphan")
    cover_letters = relationship("CoverLetter", back_populates="job", cascade="all, delete-orphan")
    saved_jobs = relationship("SavedJob", back_populates="job", cascade="all, delete-orphan")
    applications = relationship("Application", back_populates="job", cascade="all, delete-orphan")
    screening_questions = relationship("ScreeningQuestion", back_populates="job", cascade="all, delete-orphan")
    search_history = relationship("JobSearchHistory", back_populates="job", cascade="all, delete-orphan")
    interview_records = relationship("InterviewRecord", back_populates="job", cascade="all, delete-orphan")

    __table_args__ = (
        UniqueConstraint(extern_id, source),  # extern_id + source is unique
    )

    @property
    def company_name(self) -> str | None:
        """Expose the related company name through the read schema."""
        return self.company.name if self.company is not None else None

    @property
    def is_active(self) -> bool:
        return self.job_status == "active" and not self.is_deleted

    def __repr__(self) -> str:
        return f"<Job id={self.id} company_id={self.company_id} title={self.title} source={self.source} url={self.url}>"
