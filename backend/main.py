"""FastAPI entrypoint for FinAlly's roadmap and remittance services."""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Annotated, AsyncIterator

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response

from backend.wise_comparison import (
    ComparisonResponse,
    WiseComparisonClient,
    WiseComparisonError,
)
from backend.roadmap.engine import FinancialRoadmapEngine
from backend.roadmap.schemas import (
    CompleteStepRequest,
    RoadmapResponse,
    StepStatus,
    UserProfile,
)
from backend.roadmap.store import (
    RoadmapStateNotFoundError,
    RoadmapStateStore,
    SQLiteRoadmapStateStore,
)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Keep one pooled HTTP client for the service lifetime."""

    async with httpx.AsyncClient() as client:
        app.state.wise_client = WiseComparisonClient(client)
        roadmap_store = SQLiteRoadmapStateStore()
        await roadmap_store.initialize()
        app.state.roadmap_store = roadmap_store
        app.state.roadmap_engine = FinancialRoadmapEngine()
        yield


app = FastAPI(
    title="FinAlly Financial Intelligence API",
    version="1.1.0",
    lifespan=lifespan,
)


def get_wise_client(request: Request) -> WiseComparisonClient:
    """Return the pooled Wise client created during application startup."""

    return request.app.state.wise_client


def get_roadmap_store(request: Request) -> RoadmapStateStore:
    """Return the persistent roadmap repository created at startup."""

    return request.app.state.roadmap_store


def get_roadmap_engine(request: Request) -> FinancialRoadmapEngine:
    """Return the stateless FSM engine created at startup."""

    return request.app.state.roadmap_engine


CurrencyCode = Annotated[
    str,
    Query(
        min_length=3,
        max_length=3,
        pattern=r"^[A-Za-z]{3}$",
        description="ISO 4217 currency code.",
    ),
]


@app.get("/health")
async def health() -> dict[str, str]:
    """Lightweight readiness endpoint."""

    return {"status": "ok"}


@app.get("/")
async def service_index() -> dict[str, str]:
    """Explain what runs on port 8001 instead of returning a confusing 404."""

    return {
        "service": "FinAlly Financial Intelligence API",
        "status": "ok",
        "frontend": "http://localhost:3000",
        "documentation": "/docs",
        "health": "/health",
        "comparison": "/api/v1/remittance/comparison",
        "roadmap_evaluate": "/api/v1/roadmap/evaluate",
        "roadmap_complete": "/api/v1/roadmap/complete-step",
    }


@app.get("/favicon.ico", include_in_schema=False, status_code=204)
async def favicon() -> Response:
    """Avoid a noisy 404 when the API root is opened in a browser."""

    return Response(status_code=204)


@app.get(
    "/api/v1/remittance/comparison",
    response_model=ComparisonResponse,
)
async def compare_remittance(
    source_currency: CurrencyCode,
    target_currency: CurrencyCode,
    send_amount: Annotated[
        float,
        Query(gt=0, le=1_000_000),
    ] = 1_000,
    wise_client: WiseComparisonClient = Depends(get_wise_client),
) -> ComparisonResponse:
    """Return current provider estimates for a source/target currency pair."""

    source = source_currency.upper()
    target = target_currency.upper()
    if source == target:
        raise HTTPException(
            status_code=422,
            detail="Source and target currencies must be different.",
        )

    try:
        return await wise_client.compare(source, target, send_amount)
    except WiseComparisonError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail="The comparison could not be completed.",
        ) from exc


@app.post(
    "/api/v1/roadmap/evaluate",
    response_model=RoadmapResponse,
)
async def evaluate_roadmap(
    profile: UserProfile,
    store: RoadmapStateStore = Depends(get_roadmap_store),
    engine: FinancialRoadmapEngine = Depends(get_roadmap_engine),
) -> RoadmapResponse:
    """Persist current facts and return the prioritized FSM roadmap."""

    state = await store.save_profile(profile)
    return await engine.evaluate(
        state.profile,
        state.completed_step_ids,
        state.revision,
    )


@app.post(
    "/api/v1/roadmap/complete-step",
    response_model=RoadmapResponse,
)
async def complete_roadmap_step(
    command: CompleteStepRequest,
    store: RoadmapStateStore = Depends(get_roadmap_store),
    engine: FinancialRoadmapEngine = Depends(get_roadmap_engine),
) -> RoadmapResponse:
    """Validate one transition, persist it, and re-evaluate dependents."""

    current = await store.get(command.user_id)
    if current is None:
        raise HTTPException(
            status_code=404,
            detail="Evaluate this user's roadmap before completing a step.",
        )

    roadmap = await engine.evaluate(
        current.profile,
        current.completed_step_ids,
        current.revision,
    )
    step = next(
        (
            item
            for item in roadmap.milestones
            if item.step_id == command.step_id
        ),
        None,
    )
    if step is None:
        raise HTTPException(
            status_code=404,
            detail="That milestone is not part of the user's current roadmap.",
        )
    if step.status is StepStatus.BLOCKED:
        blockers = ", ".join(step.blocked_by) or "prerequisite milestones"
        raise HTTPException(
            status_code=409,
            detail=f"Complete the required prerequisite(s) first: {blockers}.",
        )
    if step.status is StepStatus.COMPLETED:
        return roadmap

    updated_profile = engine.profile_after_completion(
        current.profile,
        command.step_id,
    )
    try:
        updated = await store.complete_step(
            command.user_id,
            command.step_id,
            updated_profile,
        )
    except RoadmapStateNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail="Evaluate this user's roadmap before completing a step.",
        ) from exc

    return await engine.evaluate(
        updated.profile,
        updated.completed_step_ids,
        updated.revision,
    )
