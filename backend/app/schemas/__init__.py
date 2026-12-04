"""Re-export of every schema used across the API."""

from .base import BaseResponse, Paginated, ErrorDetail, AuditEntry
from .application import ApplicationCreate, ApplicationDocumentRead, ApplicationEventCreate, ApplicationEventRead, ApplicationRead, ApplicationUpdate
from .company import CompanyCreate, CompanyRead, CompanyUpdate
from .cover_letters import CoverLetterCreate, CoverLetterRead, CoverLetterUpdate
from .job import (
    JobBulkCreate, JobCreate, JobDeleted, JobDiscoverIn, JobDiscoverOut, JobList,
    JobMatchRead, JobRead, JobSearch, JobUpdate, MatchResult,
)
from .others import (
    AIUsageRead, AuditLogRead, AutomationTaskCreate, AutomationTaskRead,
    AutomationLogRead, InterviewRecordCreate,
    InterviewRecordRead, JobSearchHistoryCreate, JobSearchHistoryRead, NotificationPreferenceCreate,
    NotificationPreferenceRead, NotificationPreferenceUpdate, NotificationRead,
    ScreeningAnswerCreate, ScreeningAnswerRead, ScreeningQuestionRead,
    ResumeOptimizeIn, ResumeOptimizeOut, CoverLetterGenerateIn, ScreeningAnswersGenerateIn,
    SubscriptionCreate, SubscriptionRead, SubscriptionUpdate, UserIntegrationCreate,
    UserIntegrationPublic, UserIntegrationRead,
)
from .preferences import PreferencesRead, PreferencesUpdate
from .profile import UserProfileCreate, UserProfileRead, UserProfileUpdate
from .resumes import ResumeCreate, ResumeRead, ResumeUpdate, ResumeVersionCreate, ResumeVersionRead
from .skills import CertificationCreate, CertificationRead, SkillCreate, SkillRead, SkillUpdate
from .user import Token, TokenPayload, UserCreate, UserPublic, UserRead, UserUpdate
from .work_experience import EducationCreate, EducationRead, WorkExperienceCreate, WorkExperienceRead, WorkExperienceUpdate
from .analytics import DashboardStatsRead, TrendTrendRead, StatusDistributionRead, MatchScoreDistributionRead, CompanyDistributionRead
from .scheduled_jobs import ScheduledJobCreate, ScheduledJobRead

__all__ = [
    # base / errors
    "BaseResponse", "Paginated", "ErrorDetail", "AuditEntry",
    # auth & users
    "UserCreate", "UserRead", "UserUpdate", "UserPublic", "Token", "TokenPayload",
    # profile
    "UserProfileCreate", "UserProfileRead", "UserProfileUpdate",
    # preferences
    "PreferencesRead", "PreferencesUpdate",
    # jobs
    "JobCreate", "JobUpdate", "JobRead", "JobList", "JobDeleted",
    "JobDiscoverIn", "JobDiscoverOut", "JobMatchRead", "MatchResult",
    "JobBulkCreate", "JobSearch",
    # scheduled jobs
    "ScheduledJobRead", "ScheduledJobCreate",
    # applications
    "ApplicationRead", "ApplicationCreate", "ApplicationUpdate",
    "ApplicationEventRead", "ApplicationDocumentRead",
    # resumes
    "ResumeRead", "ResumeCreate", "ResumeUpdate", "ResumeVersionRead",
    # cover letters
    "CoverLetterRead", "CoverLetterCreate", "CoverLetterUpdate",
    # companies
    "CompanyRead", "CompanyCreate", "CompanyUpdate",
    # screening
    "ScreeningQuestionRead", "ScreeningAnswerCreate", "ScreeningAnswerRead",
    # interview
    "InterviewRecordCreate", "InterviewRecordRead",
    # automation
    "AutomationTaskCreate", "AutomationTaskRead", "AutomationLogRead",
    # notifications
    "NotificationRead", "NotificationPreferenceRead", "NotificationPreferenceUpdate",
    # subscriptions
    "SubscriptionRead", "SubscriptionCreate", "SubscriptionUpdate",
    # integrations
    "UserIntegrationRead", "UserIntegrationPublic", "UserIntegrationCreate",
    # skills
    "SkillCreate", "SkillRead", "SkillUpdate",
    "CertificationCreate", "CertificationRead",
    # work/education
    "WorkExperienceCreate", "WorkExperienceRead", "WorkExperienceUpdate",
    "EducationCreate", "EducationRead",
    # ai usage
    "AIUsageRead",
    # search history
    "JobSearchHistoryRead",
    # audit
    "AuditLogRead",
]
