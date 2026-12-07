"""User authentication & authorisation."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base, SoftDeleteMixin
from ..base import TimestampMixin


class User(Base, SoftDeleteMixin):
    """Application users (resume owners, admins, subscribers)."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    email = Column(String(320), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), nullable=False, default="user")  # user | admin | superadmin
    is_active = Column(Boolean, nullable=False, default=True)
    is_email_verified = Column(Boolean, nullable=False, default=False)
    email_verified_at = Column(DateTime(timezone=True), nullable=True)
    login_at = Column(DateTime(timezone=True), nullable=True)
    login_count = Column(Integer, nullable=False, default=0)
    token_version = Column(Integer, nullable=False, default=1, server_default="1")

    profiles = relationship("UserProfile", back_populates="user", cascade="all, delete-orphan")
    preferences = relationship("CandidatePreferences", back_populates="user", uselist=False, cascade="all, delete-orphan")
    work_experience = relationship("WorkExperience", back_populates="user", cascade="all, delete-orphan")
    education = relationship("Education", back_populates="user", cascade="all, delete-orphan")
    skills = relationship("Skill", back_populates="user", cascade="all, delete-orphan")
    certifications = relationship("Certification", back_populates="user", cascade="all, delete-orphan")
    resumes = relationship("Resume", back_populates="user", cascade="all, delete-orphan")
    cover_letters = relationship("CoverLetter", back_populates="user", cascade="all, delete-orphan")
    saved_jobs = relationship("SavedJob", back_populates="user", cascade="all, delete-orphan")
    _applications = relationship("Application", back_populates="user", cascade="all, delete-orphan")
    interview_records = relationship("InterviewRecord", back_populates="user", cascade="all, delete-orphan")
    user_tasks = relationship("AutomationTask", back_populates="user", foreign_keys="[AutomationTask.user_id]", cascade="all, delete-orphan")
    subscriptions = relationship("Subscription", back_populates="user", cascade="all, delete-orphan")
    integrations = relationship("UserIntegration", back_populates="user", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")
    ai_usage = relationship("AIUsageLog", back_populates="user", cascade="all, delete-orphan")
    match_scores = relationship("JobMatchScore", back_populates="user", cascade="all, delete-orphan")
    search_history = relationship("JobSearchHistory", back_populates="user", cascade="all, delete-orphan")
    notification_preferences = relationship("NotificationPreference", back_populates="user", cascade="all, delete-orphan")
    scheduled_jobs = relationship("ScheduledJob", back_populates="user", cascade="all, delete-orphan")

    def change_password(self, plain: str) -> None:
        from ...core.security import hash_password

        self.password_hash = hash_password(plain)
        self.token_version = (getattr(self, "token_version", 1) or 1) + 1

    def activate(self) -> None:
        self.is_active = True

    def deactivate(self) -> None:
        self.is_active = False
        self.soft_delete()

    def __repr__(self) -> str:
        return f"<User id={self.id} email={self.email} role={self.role}>"
