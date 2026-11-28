"""Job sources registry (discovery platforms)."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class JobSource(Base):
    """Supported discovery platform + its connectivity status."""

    __tablename__ = "job_sources"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(128), unique=True, nullable=False, index=True)
    platform = Column(String(128), nullable=False)  # same enum as Job.source
    api_enabled = Column(Boolean, nullable=False, default=False)
    url_base = Column(String(1024), nullable=True)
    auth_required = Column(Boolean, nullable=False, default=False)
    notes = Column(Text, nullable=True)
    created_at = None
    updated_at = None

    def __repr__(self) -> str:
        return f"<JobSource id={self.id} name={self.name} platform={self.platform}>"
