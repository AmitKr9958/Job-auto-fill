"""Certifications."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class Certification(Base):
    """Certifications (AWS, Microsoft, PMP, etc.) for resume enrichment."""

    __tablename__ = "certifications"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    issuer = Column(String(255), nullable=True)
    issue_date = Column(Date, nullable=True)
    expiry_date = Column(Date, nullable=True)
    credential_url = Column(String(1024), nullable=True)
    description = Column(Text, nullable=True)
    created_at = None
    updated_at = None

    user = relationship("User", back_populates="certifications")

    __table_args__ = (
        UniqueConstraint(user_id, name, issuer),
    )

    def __repr__(self) -> str:
        return f"<Certification id={self.id} user_id={self.user_id} name={self.name} issuer={self.issuer}>"
