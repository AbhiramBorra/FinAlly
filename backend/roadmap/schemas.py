"""Strict API contracts for the financial roadmap state machine."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator


class VisaType(str, Enum):
    """Broad immigration categories used only for roadmap routing."""

    F1 = "F-1"
    H1B = "H-1B"
    L1 = "L-1"
    PERMANENT_RESIDENT = "Permanent Resident"
    OTHER = "Other"
    UNKNOWN = "Unknown"


class EmploymentStatus(str, Enum):
    """Employment states shared with FinAlly's existing profile."""

    EMPLOYED = "employed"
    STUDENT = "student"
    UNEMPLOYED = "unemployed"
    SELF_EMPLOYED = "self_employed"
    SEEKING = "seeking"
    NOT_WORKING = "not_working"
    UNKNOWN = "unknown"


class StepStatus(str, Enum):
    """Allowed finite-state values for every roadmap milestone."""

    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    BLOCKED = "blocked"


StrictNonNegativeFloat = Annotated[float, Field(strict=True, ge=0)]


class UserProfile(BaseModel):
    """Validated financial facts used by the deterministic roadmap engine.

    Unknown facts remain ``None`` instead of being silently interpreted as
    ``False``. This lets partially completed onboarding sessions evaluate
    safely while preserving strict types and rejecting unexpected fields.
    """

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
        validate_assignment=True,
    )

    user_id: str = Field(
        min_length=4,
        max_length=64,
        pattern=r"^[A-Za-z0-9_-]+$",
    )
    visa_type: VisaType | None = None
    employment_status: EmploymentStatus = EmploymentStatus.UNKNOWN
    has_ssn: StrictBool | None = None
    has_itin: StrictBool | None = None
    has_foreign_docs: StrictBool | None = None
    monthly_income: StrictNonNegativeFloat | None = None
    current_savings: StrictNonNegativeFloat | None = None
    has_us_bank_account: StrictBool | None = None
    has_us_credit_file: StrictBool | None = None
    sends_remittance: StrictBool | None = None
    target_remittance_country: str | None = Field(
        default=None,
        min_length=2,
        max_length=80,
    )

    @field_validator("target_remittance_country")
    @classmethod
    def empty_country_is_unknown(cls, value: str | None) -> str | None:
        """Treat an empty optional country as missing, never as a value."""

        return value or None


class RoadmapStep(BaseModel):
    """One explainable and actionable milestone card."""

    model_config = ConfigDict(extra="forbid")

    step_id: str = Field(pattern=r"^[A-Z][A-Z0-9_]+$")
    title: str = Field(min_length=1, max_length=120)
    description: str = Field(min_length=1, max_length=600)
    action_required: str = Field(min_length=1, max_length=400)
    status: StepStatus
    tags: list[str] = Field(default_factory=list, max_length=12)
    blocked_by: list[str] = Field(default_factory=list, max_length=6)
    action_href: str | None = None
    sequence: int = Field(ge=1)


class OverallCompletionState(BaseModel):
    """Transparent aggregate progress, never a creditworthiness score."""

    model_config = ConfigDict(extra="forbid")

    completed_steps: int = Field(ge=0)
    total_steps: int = Field(ge=0)
    completion_percentage: int = Field(ge=0, le=100)
    is_complete: bool


class RoadmapResponse(BaseModel):
    """Stable result returned to the current and future FinAlly clients."""

    model_config = ConfigDict(extra="forbid")

    user_id: str
    active_milestone: RoadmapStep | None
    next_unlocked_milestones: list[RoadmapStep]
    milestones: list[RoadmapStep]
    overall_completion: OverallCompletionState
    profile_gaps: list[str]
    state_revision: int = Field(ge=1)
    evaluated_at: datetime


class CompleteStepRequest(BaseModel):
    """Command to complete one currently unlocked milestone."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    user_id: str = Field(
        min_length=4,
        max_length=64,
        pattern=r"^[A-Za-z0-9_-]+$",
    )
    step_id: str = Field(pattern=r"^[A-Z][A-Z0-9_]+$")
