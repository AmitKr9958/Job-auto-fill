"""Companies & career pages."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base, SoftDeleteMixin


class Company(Base, SoftDeleteMixin):
    """Recorded company profile + research data."""

    __tablename__ = "companies"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(255), unique=True, nullable=False, index=True)
    industry = Column(String(255), nullable=True)
    website = Column(String(1024), nullable=True, index=True)
    founded_year = Column(Integer, nullable=True)
    company_size = Column(String(128), nullable=True)
    description = Column(Text, nullable=True)
    hq_location = Column(String(255), nullable=True)
    tech_stack = Column(String(1024), nullable=True)
    career_page_url = Column(String(1024), nullable=True, index=True)
    created_at = None
    updated_at = None

    career_pages = relationship("CompanyCareerPage", back_populates="company", cascade="all, delete-orphan")

    def __repr__(self) -> str:
        return f"<Company id={self.id} name={self.name}>"
