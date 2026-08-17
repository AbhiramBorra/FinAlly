"""Deterministic finite-state engine for FinAlly's financial roadmap."""

from __future__ import annotations

from collections.abc import Awaitable, Callable, Collection
from datetime import datetime, timezone

from backend.roadmap.schemas import (
    EmploymentStatus,
    OverallCompletionState,
    RoadmapResponse,
    RoadmapStep,
    StepStatus,
    UserProfile,
    VisaType,
)

RemittanceHook = Callable[[UserProfile], Awaitable[str | None]]


async def comparison_route_hook(profile: UserProfile) -> str:
    """Return the existing async Wise comparison entry point.

    Country-to-currency resolution remains the client's responsibility because
    the current profile stores a country, not a guaranteed ISO-4217 code.
    """

    del profile
    return "/api/v1/remittance/comparison"


class FinancialRoadmapEngine:
    """Evaluate profile facts into validated, explainable milestone states."""

    def __init__(
        self,
        remittance_hook: RemittanceHook | None = comparison_route_hook,
    ) -> None:
        self._remittance_hook = remittance_hook

    @staticmethod
    def _step(
        *,
        step_id: str,
        title: str,
        description: str,
        action_required: str,
        status: StepStatus,
        sequence: int,
        tags: list[str],
        blocked_by: list[str] | None = None,
        action_href: str | None = None,
    ) -> RoadmapStep:
        return RoadmapStep(
            step_id=step_id,
            title=title,
            description=description,
            action_required=action_required,
            status=status,
            tags=tags,
            blocked_by=blocked_by or [],
            action_href=action_href,
            sequence=sequence,
        )

    @staticmethod
    def _ssn_route_is_clear(profile: UserProfile) -> bool:
        if profile.visa_type in {
            VisaType.H1B,
            VisaType.L1,
            VisaType.PERMANENT_RESIDENT,
        }:
            return True
        return (
            profile.visa_type is VisaType.F1
            and profile.employment_status is EmploymentStatus.EMPLOYED
        )

    def _identification_step(
        self,
        profile: UserProfile,
        completed: Collection[str],
    ) -> tuple[RoadmapStep, bool]:
        if profile.has_ssn is True:
            return (
                self._step(
                    step_id="SSN_APPLICATION",
                    title="Legal identification established",
                    description=(
                        "Your profile records an SSN, so the identification "
                        "foundation for later banking and credit steps is "
                        "complete."
                    ),
                    action_required=(
                        "Keep the number private and update only trusted "
                        "institutions when genuinely required."
                    ),
                    status=StepStatus.COMPLETED,
                    sequence=1,
                    tags=["identification", "ssn", "privacy"],
                ),
                True,
            )

        if profile.has_itin is True:
            return (
                self._step(
                    step_id="ITIN_APPLICATION",
                    title="Tax identification established",
                    description=(
                        "Your profile records an ITIN. It may support tax and "
                        "financial onboarding where an institution accepts it."
                    ),
                    action_required=(
                        "Confirm each institution's current identification "
                        "requirements before applying."
                    ),
                    status=StepStatus.COMPLETED,
                    sequence=1,
                    tags=["identification", "itin", "institution_rules_vary"],
                ),
                True,
            )

        if self._ssn_route_is_clear(profile):
            step_id = "SSN_APPLICATION"
            completed_status = step_id in completed
            return (
                self._step(
                    step_id=step_id,
                    title="Establish your Social Security record",
                    description=(
                        "Your visa and employment information indicates an "
                        "SSN path may apply. SSA makes the final eligibility "
                        "decision."
                    ),
                    action_required=(
                        "Review SSA's current evidence requirements, apply "
                        "through the official process, and record completion "
                        "when received."
                    ),
                    status=(
                        StepStatus.COMPLETED
                        if completed_status
                        else StepStatus.IN_PROGRESS
                    ),
                    sequence=1,
                    tags=["identification", "ssn", "verify_with_ssa"],
                ),
                completed_status,
            )

        if profile.visa_type is VisaType.F1:
            step_id = "ITIN_APPLICATION"
            completed_status = step_id in completed
            return (
                self._step(
                    step_id=step_id,
                    title="Determine whether an ITIN applies",
                    description=(
                        "Your current profile does not show the employment "
                        "context normally used for an F-1 SSN route. An ITIN "
                        "applies only when there is a federal tax purpose and "
                        "SSN ineligibility."
                    ),
                    action_required=(
                        "Check current IRS and SSA rules before applying; do "
                        "not treat an ITIN as work authorization."
                    ),
                    status=(
                        StepStatus.COMPLETED
                        if completed_status
                        else StepStatus.IN_PROGRESS
                    ),
                    sequence=1,
                    tags=["identification", "itin", "verify_with_irs"],
                ),
                completed_status,
            )

        step_id = "IDENTIFICATION_PATH_REVIEW"
        completed_status = step_id in completed
        return (
            self._step(
                step_id=step_id,
                title="Confirm your identification path",
                description=(
                    "The saved visa and employment details are not enough to "
                    "choose an SSN or ITIN path safely."
                ),
                action_required=(
                    "Add your visa category and employment context, then "
                    "verify "
                    "the appropriate path with SSA or IRS guidance."
                ),
                status=(
                    StepStatus.COMPLETED
                    if completed_status
                    else StepStatus.IN_PROGRESS
                ),
                sequence=1,
                tags=["identification", "profile_incomplete", "needs_review"],
            ),
            completed_status,
        )

    def _banking_step(
        self,
        profile: UserProfile,
        completed: Collection[str],
        identification_ready: bool,
    ) -> tuple[RoadmapStep, bool]:
        step_id = "OPEN_US_BANK_ACCOUNT"
        bank_ready = (
            profile.has_us_bank_account is True or step_id in completed
        )
        if bank_ready:
            status = StepStatus.COMPLETED
            blocked_by: list[str] = []
        elif identification_ready or profile.has_foreign_docs is True:
            status = (
                StepStatus.IN_PROGRESS
                if profile.has_us_bank_account is False
                else StepStatus.PENDING
            )
            blocked_by = []
        else:
            status = StepStatus.BLOCKED
            blocked_by = ["SSN_APPLICATION_OR_ACCEPTED_ID"]

        return (
            self._step(
                step_id=step_id,
                title="Open an insured U.S. bank account",
                description=(
                    "A low-fee checking account creates a safer base for "
                    "income, "
                    "bill payments, savings, and lower-cost transfers."
                ),
                action_required=(
                    "Compare zero-fee banks and credit unions. Confirm FDIC "
                    "or NCUA insurance and ask which passport, ITIN, SSN, or "
                    "foreign "
                    "identification documents they currently accept."
                ),
                status=status,
                sequence=2,
                tags=[
                    "banking",
                    "checking",
                    "fdic_or_ncua",
                    "institution_rules_vary",
                ],
                blocked_by=blocked_by,
            ),
            bank_ready,
        )

    def _stability_step(
        self,
        profile: UserProfile,
        completed: Collection[str],
        bank_ready: bool,
    ) -> RoadmapStep:
        step_id = "BUILD_EMERGENCY_FUND"
        income = profile.monthly_income
        savings = profile.current_savings
        target_is_known = income is not None and income > 0
        minimum_target = income * 3 if target_is_known else None
        maximum_target = income * 6 if target_is_known else None

        if step_id in completed or (
            minimum_target is not None
            and savings is not None
            and savings >= minimum_target
        ):
            status = StepStatus.COMPLETED
            blocked_by: list[str] = []
        elif not bank_ready:
            status = StepStatus.BLOCKED
            blocked_by = ["OPEN_US_BANK_ACCOUNT"]
        elif savings is not None and savings > 0:
            status = StepStatus.IN_PROGRESS
            blocked_by = []
        else:
            status = StepStatus.PENDING
            blocked_by = []

        if minimum_target is None or maximum_target is None:
            target_copy = (
                "Add reliable monthly income before using a numeric emergency "
                "fund target."
            )
            tags = ["stability", "budget", "profile_incomplete"]
        else:
            target_copy = (
                f"A baseline three-to-six-month target is "
                f"${minimum_target:,.0f}–${maximum_target:,.0f}, based on the "
                "monthly income in your profile."
            )
            tags = ["stability", "budget", "emergency_fund", "hysa"]

        return self._step(
            step_id=step_id,
            title="Build financial stability",
            description=(
                f"{target_copy} This is a planning baseline, not a "
                "requirement; "
                "adjust it to essential expenses and income reliability."
            ),
            action_required=(
                "Start with a 50/30/20 budgeting worksheet, then automate a "
                "realistic savings amount into an FDIC- or NCUA-insured "
                "savings "
                "account. Compare APY, fees, minimums, and withdrawal access."
            ),
            status=status,
            sequence=3,
            tags=tags,
            blocked_by=blocked_by,
        )

    def _credit_step(
        self,
        profile: UserProfile,
        completed: Collection[str],
        identification_ready: bool,
        bank_ready: bool,
    ) -> RoadmapStep:
        step_id = "ESTABLISH_CREDIT_FILE"
        credit_ready = (
            profile.has_us_credit_file is True or step_id in completed
        )
        blocked_by: list[str] = []
        if credit_ready:
            status = StepStatus.COMPLETED
        else:
            if not identification_ready:
                blocked_by.append("LEGAL_IDENTIFICATION")
            if not bank_ready:
                blocked_by.append("OPEN_US_BANK_ACCOUNT")
            if blocked_by:
                status = StepStatus.BLOCKED
            else:
                status = (
                    StepStatus.IN_PROGRESS
                    if profile.has_us_credit_file is False
                    else StepStatus.PENDING
                )

        return self._step(
            step_id=step_id,
            title="Build a U.S. credit file carefully",
            description=(
                "Beginner products can establish reporting history, but fees, "
                "APR, deposits, and bureau reporting differ by provider."
            ),
            action_required=(
                "Compare a secured card or credit-builder loan that reports "
                "to "
                "the major bureaus. Pay the full statement balance by the due "
                "date and avoid carrying interest just to build credit."
            ),
            status=status,
            sequence=4,
            tags=["credit", "secured_card", "credit_builder", "pay_in_full"],
            blocked_by=blocked_by,
        )

    async def _remittance_step(
        self,
        profile: UserProfile,
        completed: Collection[str],
    ) -> RoadmapStep:
        action_href: str | None = None
        if self._remittance_hook is not None:
            try:
                action_href = await self._remittance_hook(profile)
            except Exception:
                action_href = None

        country = profile.target_remittance_country
        destination = f" to {country}" if country else ""
        tags = ["remittance", "fees", "exchange_rate", "recipient_payout"]
        if country is None:
            tags.append("profile_incomplete")

        return self._step(
            step_id="OPTIMIZE_REMITTANCE",
            title="Optimize money sent home",
            description=(
                f"Compare transfers{destination} using what the recipient "
                "receives, not the advertised fee alone."
            ),
            action_required=(
                "Fetch current comparisons and review the transfer fee, "
                "exchange-rate markup, final payout, delivery estimate, and "
                "payout method before sending."
            ),
            status=(
                StepStatus.COMPLETED
                if "OPTIMIZE_REMITTANCE" in completed
                else StepStatus.IN_PROGRESS
            ),
            sequence=5,
            tags=tags,
            action_href=action_href,
        )

    @staticmethod
    def _profile_gaps(profile: UserProfile) -> list[str]:
        gaps: list[str] = []
        if profile.visa_type is None:
            gaps.append("visa_type")
        if profile.has_ssn is None:
            gaps.append("has_ssn")
        if profile.has_itin is None:
            gaps.append("has_itin")
        if profile.has_foreign_docs is None:
            gaps.append("has_foreign_docs")
        if profile.monthly_income is None:
            gaps.append("monthly_income")
        if profile.current_savings is None:
            gaps.append("current_savings")
        if profile.has_us_bank_account is None:
            gaps.append("has_us_bank_account")
        if profile.has_us_credit_file is None:
            gaps.append("has_us_credit_file")
        if profile.sends_remittance is None:
            gaps.append("sends_remittance")
        if (
            profile.sends_remittance is True
            and not profile.target_remittance_country
        ):
            gaps.append("target_remittance_country")
        return gaps

    async def evaluate(
        self,
        profile: UserProfile,
        completed_step_ids: Collection[str] = (),
        state_revision: int = 1,
    ) -> RoadmapResponse:
        """Evaluate the entire FSM without mutating profile or stored state."""

        completed = frozenset(completed_step_ids)
        identification, identification_ready = self._identification_step(
            profile,
            completed,
        )
        banking, bank_ready = self._banking_step(
            profile,
            completed,
            identification_ready,
        )
        milestones = [
            identification,
            banking,
            self._stability_step(profile, completed, bank_ready),
            self._credit_step(
                profile,
                completed,
                identification_ready,
                bank_ready,
            ),
        ]
        if profile.sends_remittance is True:
            milestones.append(await self._remittance_step(profile, completed))

        unlocked = [
            step
            for step in milestones
            if step.status in {StepStatus.IN_PROGRESS, StepStatus.PENDING}
        ]
        active = unlocked[0] if unlocked else next(
            (
                step
                for step in milestones
                if step.status is StepStatus.BLOCKED
            ),
            None,
        )
        next_unlocked = [
            step
            for step in unlocked
            if active is None or step.step_id != active.step_id
        ][:3]

        completed_count = sum(
            step.status is StepStatus.COMPLETED for step in milestones
        )
        total = len(milestones)
        percentage = round((completed_count / total) * 100) if total else 100
        return RoadmapResponse(
            user_id=profile.user_id,
            active_milestone=active,
            next_unlocked_milestones=next_unlocked,
            milestones=milestones,
            overall_completion=OverallCompletionState(
                completed_steps=completed_count,
                total_steps=total,
                completion_percentage=percentage,
                is_complete=completed_count == total,
            ),
            profile_gaps=self._profile_gaps(profile),
            state_revision=state_revision,
            evaluated_at=datetime.now(timezone.utc),
        )

    @staticmethod
    def profile_after_completion(
        profile: UserProfile,
        step_id: str,
    ) -> UserProfile:
        """Apply fact changes implied by an explicit completion command."""

        updates: dict[str, bool] = {}
        if step_id == "SSN_APPLICATION":
            updates["has_ssn"] = True
        elif step_id == "ITIN_APPLICATION":
            updates["has_itin"] = True
        elif step_id == "OPEN_US_BANK_ACCOUNT":
            updates["has_us_bank_account"] = True
        elif step_id == "ESTABLISH_CREDIT_FILE":
            updates["has_us_credit_file"] = True
        return profile.model_copy(update=updates)
