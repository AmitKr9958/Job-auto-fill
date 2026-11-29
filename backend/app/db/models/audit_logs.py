"""Audit logs (every create / update / delete is recorded)."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from backend.app.db.base import Base


class AuditLog(Base):
    "Immutable audit trail of all data-modifying actions."

    __tablename__ = "audit_logs"
    __table_args__ = {"extend_existing": True}

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    action = Column(String(128), nullable=False)  # create | update | delete | restore
    entity_type = Column(String(128), nullable=False)  # user | job | application | resume | ...
    entity_id = Column(Integer, nullable=False, index=True)
    previous_json = Column(String(40000), nullable=True)
    new_json = Column(String(40000), nullable=True)
    ip_address = Column(String(64), nullable=True)
    user_agent = Column(String(1024), nullable=True)
    created_at = None
    updated_at = None

    def __repr__(self) -> str:
        return f"<AuditLog id={self.id} user_id={self.user_id} action={self.action} entity={self.entity_type}#{self.entity_id}>"
