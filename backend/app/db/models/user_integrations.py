"""User integrations (LinkedIn, Glassdoor, job portals) with credentials."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base, SoftDeleteMixin


class UserIntegration(Base, SoftDeleteMixin):
    """LinkedIn, job-portal or ATS integration with stored credentials."""

    __tablename__ = "user_integrations"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    platform = Column(String(128), nullable=False)  # linkedin | glassdoor | naukri | indeed
    access_token = Column(String(2048), nullable=True)
    refresh_token = Column(String(2048), nullable=True)
    expires_at = Column(Date, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    credentials_json = Column(String(40000), nullable=True)
    created_at = None
    updated_at = None

    user = relationship("User", back_populates="integrations")

    def __repr__(self) -> str:
        return f"<UserIntegration user_id={self.user_id} platform={self.platform} active={self.is_active}>"
