"""Company career page registry."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base, SoftDeleteMixin


class CompanyCareerPage(Base, SoftDeleteMixin):
    """Cached career page data for a company."""

    __tablename__ = "company_career_pages"

    id = Column(Integer, primary_key=True, autoincrement=True)
    company_id = Column(Integer, ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True, unique=True)
    career_page_url = Column(String(1024), nullable=False, unique=True)
    source = Column(String(128), nullable=False)  # naukri | linkedin | indeed | career_portal | ats
    last_scraped = Column(DateTime, server_default=func.now(), nullable=True)
    active_job_count = Column(Integer, nullable=False, default=0)
    notes = Column(Text, nullable=True)
    created_at = None
    updated_at = None

    company = relationship("Company", back_populates="career_pages")

    def __repr__(self) -> str:
        return f"<CompanyCareerPage id={self.id} company_id={self.company_id} url={self.career_page_url}>"
