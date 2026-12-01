"""Analytics schemas for the KPI dashboard."""

from __future__ import annotations

from datetime import date
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class DashboardStatsRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    jobsFound: int
    jobsMatching: int
    highMatch: int
    applicationsSubmitted: int
    applicationsInProgress: int
    applicationsReviewRequired: int
    applicationsFailed: int
    applicationsWithdrawn: int
    applicationsRejected: int
    interviewsScheduled: int
    interviewsCompleted: int
    offers: int
    rejections: int
    avgMatchScore: float
    conversionRate: float
    interviewConversionRate: float
    recentActivity: list = Field(default_factory=list)
    from_date: Optional[str] = None
    to_date: Optional[str] = None


class TrendTrendRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    week: Optional[str] = None
    month: Optional[str] = None
    date: Optional[str] = None
    count: int


class StatusDistributionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    status: str
    count: int


class MatchScoreDistributionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    range: str
    count: int


class CompanyDistributionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    company: str
    count: int
