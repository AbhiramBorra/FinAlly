"""Contract tests for roadmap rules, transitions, and FastAPI endpoints."""

from __future__ import annotations

import httpx
import pytest

from backend.main import (
    app,
    get_roadmap_engine,
    get_roadmap_store,
)
from backend.roadmap.engine import FinancialRoadmapEngine
from backend.roadmap.schemas import StepStatus, UserProfile
from backend.roadmap.store import (
    InMemoryRoadmapStateStore,
    SQLiteRoadmapStateStore,
)


def _profile(**updates: object) -> UserProfile:
    values: dict[str, object] = {
        "user_id": "roadmap-user",
        "visa_type": "H-1B",
        "employment_status": "employed",
        "has_ssn": False,
        "has_itin": False,
        "has_foreign_docs": False,
        "monthly_income": 5_000.0,
        "current_savings": 2_000.0,
        "has_us_bank_account": False,
        "has_us_credit_file": False,
        "sends_remittance": False,
        "target_remittance_country": None,
    }
    values.update(updates)
    return UserProfile.model_validate(values)


def _by_id(response: object, step_id: str):
    milestones = getattr(response, "milestones")
    return next(step for step in milestones if step.step_id == step_id)


@pytest.mark.asyncio
async def test_h1b_profile_starts_with_ssn_and_blocks_dependents() -> None:
    response = await FinancialRoadmapEngine().evaluate(_profile())

    assert response.active_milestone is not None
    assert response.active_milestone.step_id == "SSN_APPLICATION"
    banking = _by_id(response, "OPEN_US_BANK_ACCOUNT")
    assert banking.status is StepStatus.BLOCKED
    credit = _by_id(response, "ESTABLISH_CREDIT_FILE")
    assert credit.status is StepStatus.BLOCKED
    assert credit.blocked_by == [
        "LEGAL_IDENTIFICATION",
        "OPEN_US_BANK_ACCOUNT",
    ]


@pytest.mark.asyncio
async def test_f1_student_routes_to_cautious_itin_review() -> None:
    response = await FinancialRoadmapEngine().evaluate(
        _profile(visa_type="F-1", employment_status="student")
    )

    assert response.active_milestone is not None
    assert response.active_milestone.step_id == "ITIN_APPLICATION"
    assert "federal tax purpose" in response.active_milestone.description
    assert "verify_with_irs" in response.active_milestone.tags


@pytest.mark.asyncio
async def test_partial_profile_falls_back_without_guessing() -> None:
    response = await FinancialRoadmapEngine().evaluate(
        UserProfile(user_id="partial-user")
    )

    assert response.active_milestone is not None
    assert response.active_milestone.step_id == "IDENTIFICATION_PATH_REVIEW"
    assert "visa_type" in response.profile_gaps
    assert "monthly_income" in response.profile_gaps
    banking = _by_id(response, "OPEN_US_BANK_ACCOUNT")
    assert banking.status is StepStatus.BLOCKED


@pytest.mark.asyncio
async def test_emergency_target_and_remittance_hook_are_exposed() -> None:
    hook_calls: list[str] = []

    async def hook(profile: UserProfile) -> str:
        hook_calls.append(profile.user_id)
        return "/comparison/custom"

    response = await FinancialRoadmapEngine(hook).evaluate(
        _profile(
            has_ssn=True,
            has_us_bank_account=True,
            sends_remittance=True,
            target_remittance_country="India",
        )
    )

    stability = _by_id(response, "BUILD_EMERGENCY_FUND")
    assert "$15,000–$30,000" in stability.description
    remittance = _by_id(response, "OPTIMIZE_REMITTANCE")
    assert remittance.action_href == "/comparison/custom"
    assert hook_calls == ["roadmap-user"]
    assert response.overall_completion.total_steps == 5


@pytest.mark.asyncio
async def test_remittance_hook_failure_does_not_break_roadmap() -> None:
    async def failing_hook(_: UserProfile) -> str:
        raise RuntimeError("temporary integration failure")

    response = await FinancialRoadmapEngine(failing_hook).evaluate(
        _profile(
            has_ssn=True,
            has_us_bank_account=True,
            sends_remittance=True,
        )
    )

    assert _by_id(response, "OPTIMIZE_REMITTANCE").action_href is None


@pytest.mark.asyncio
async def test_sqlite_store_persists_profile_and_transitions(tmp_path) -> None:
    database = tmp_path / "roadmap.db"
    first_store = SQLiteRoadmapStateStore(str(database))
    await first_store.initialize()
    saved = await first_store.save_profile(_profile())
    updated_profile = FinancialRoadmapEngine.profile_after_completion(
        saved.profile,
        "SSN_APPLICATION",
    )
    await first_store.complete_step(
        saved.profile.user_id,
        "SSN_APPLICATION",
        updated_profile,
    )

    second_store = SQLiteRoadmapStateStore(str(database))
    await second_store.initialize()
    restored = await second_store.get(saved.profile.user_id)

    assert restored is not None
    assert restored.profile.has_ssn is True
    assert restored.completed_step_ids == {"SSN_APPLICATION"}
    assert restored.revision == 2


@pytest.mark.asyncio
async def test_routes_validate_blockers_and_unlock_credit() -> None:
    store = InMemoryRoadmapStateStore()
    engine = FinancialRoadmapEngine()
    app.dependency_overrides[get_roadmap_store] = lambda: store
    app.dependency_overrides[get_roadmap_engine] = lambda: engine
    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://finally.test",
        ) as client:
            evaluated = await client.post(
                "/api/v1/roadmap/evaluate",
                json=_profile().model_dump(mode="json"),
            )
            assert evaluated.status_code == 200
            assert evaluated.json()["state_revision"] == 1

            blocked = await client.post(
                "/api/v1/roadmap/complete-step",
                json={
                    "user_id": "roadmap-user",
                    "step_id": "ESTABLISH_CREDIT_FILE",
                },
            )
            assert blocked.status_code == 409

            identification = await client.post(
                "/api/v1/roadmap/complete-step",
                json={
                    "user_id": "roadmap-user",
                    "step_id": "SSN_APPLICATION",
                },
            )
            assert identification.status_code == 200
            assert identification.json()["active_milestone"]["step_id"] == (
                "OPEN_US_BANK_ACCOUNT"
            )

            banking = await client.post(
                "/api/v1/roadmap/complete-step",
                json={
                    "user_id": "roadmap-user",
                    "step_id": "OPEN_US_BANK_ACCOUNT",
                },
            )
            assert banking.status_code == 200
            credit = next(
                step
                for step in banking.json()["milestones"]
                if step["step_id"] == "ESTABLISH_CREDIT_FILE"
            )
            assert credit["status"] == "in_progress"
            assert credit["blocked_by"] == []
            assert banking.json()["state_revision"] == 3
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_route_rejects_non_strict_and_unknown_fields() -> None:
    store = InMemoryRoadmapStateStore()
    app.dependency_overrides[get_roadmap_store] = lambda: store
    app.dependency_overrides[get_roadmap_engine] = (
        lambda: FinancialRoadmapEngine()
    )
    transport = httpx.ASGITransport(app=app)
    payload = _profile().model_dump(mode="json")
    payload["has_ssn"] = "false"
    payload["unexpected"] = True
    try:
        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://finally.test",
        ) as client:
            response = await client.post(
                "/api/v1/roadmap/evaluate",
                json=payload,
            )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 422
