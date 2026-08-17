"""Persistence adapters for roadmap profiles and completed FSM transitions."""

from __future__ import annotations

import asyncio
import json
import os
import sqlite3
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Protocol

from backend.roadmap.schemas import UserProfile


class RoadmapStateNotFoundError(LookupError):
    """Raised when a completion command arrives before profile evaluation."""


@dataclass(frozen=True, slots=True)
class StoredRoadmapState:
    """Profile facts and explicit transition history for one user."""

    profile: UserProfile
    completed_step_ids: frozenset[str]
    revision: int


class RoadmapStateStore(Protocol):
    """Minimal repository contract used by the FastAPI routes."""

    async def save_profile(self, profile: UserProfile) -> StoredRoadmapState:
        """Update a profile while preserving completed transitions."""

    async def get(self, user_id: str) -> StoredRoadmapState | None:
        """Return one stored state, if it exists."""

    async def complete_step(
        self,
        user_id: str,
        step_id: str,
        profile: UserProfile,
    ) -> StoredRoadmapState:
        """Atomically persist a completed transition and adjusted profile."""


class SQLiteRoadmapStateStore:
    """SQLite repository that coexists with FinAlly's current database."""

    def __init__(self, database_path: str | None = None) -> None:
        configured = (
            database_path
            or os.getenv("ROADMAP_DATABASE_PATH")
            or os.getenv("DATABASE_PATH")
            or ".data/landing.db"
        )
        self._path = Path(configured)
        self._lock = asyncio.Lock()

    def _connect(self) -> sqlite3.Connection:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        connection = sqlite3.connect(self._path, timeout=5)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA journal_mode = WAL")
        connection.execute("PRAGMA foreign_keys = ON")
        return connection

    async def initialize(self) -> None:
        """Create the isolated FSM table during FastAPI startup."""

        async with self._lock:
            with self._connect() as connection:
                connection.execute(
                    """
                    CREATE TABLE IF NOT EXISTS roadmap_states (
                        user_id                 TEXT PRIMARY KEY,
                        profile_json            TEXT NOT NULL,
                        completed_steps_json    TEXT NOT NULL,
                        revision                INTEGER NOT NULL,
                        updated_at              TEXT NOT NULL
                    )
                    """
                )

    @staticmethod
    def _decode(row: sqlite3.Row) -> StoredRoadmapState:
        return StoredRoadmapState(
            profile=UserProfile.model_validate_json(row["profile_json"]),
            completed_step_ids=frozenset(
                json.loads(row["completed_steps_json"])
            ),
            revision=int(row["revision"]),
        )

    async def save_profile(self, profile: UserProfile) -> StoredRoadmapState:
        async with self._lock:
            with self._connect() as connection:
                row = connection.execute(
                    "SELECT * FROM roadmap_states WHERE user_id = ?",
                    (profile.user_id,),
                ).fetchone()
                completed = (
                    sorted(json.loads(row["completed_steps_json"]))
                    if row is not None
                    else []
                )
                revision = int(row["revision"]) + 1 if row else 1
                connection.execute(
                    """
                    INSERT INTO roadmap_states (
                        user_id,
                        profile_json,
                        completed_steps_json,
                        revision,
                        updated_at
                    ) VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT(user_id) DO UPDATE SET
                        profile_json = excluded.profile_json,
                        completed_steps_json = excluded.completed_steps_json,
                        revision = excluded.revision,
                        updated_at = excluded.updated_at
                    """,
                    (
                        profile.user_id,
                        profile.model_dump_json(),
                        json.dumps(completed),
                        revision,
                        datetime.now(timezone.utc).isoformat(),
                    ),
                )
                return StoredRoadmapState(
                    profile=profile,
                    completed_step_ids=frozenset(completed),
                    revision=revision,
                )

    async def get(self, user_id: str) -> StoredRoadmapState | None:
        async with self._lock:
            with self._connect() as connection:
                row = connection.execute(
                    "SELECT * FROM roadmap_states WHERE user_id = ?",
                    (user_id,),
                ).fetchone()
                return self._decode(row) if row is not None else None

    async def complete_step(
        self,
        user_id: str,
        step_id: str,
        profile: UserProfile,
    ) -> StoredRoadmapState:
        async with self._lock:
            with self._connect() as connection:
                row = connection.execute(
                    "SELECT * FROM roadmap_states WHERE user_id = ?",
                    (user_id,),
                ).fetchone()
                if row is None:
                    raise RoadmapStateNotFoundError(user_id)

                completed = set(json.loads(row["completed_steps_json"]))
                completed.add(step_id)
                revision = int(row["revision"]) + 1
                connection.execute(
                    """
                    UPDATE roadmap_states
                    SET profile_json = ?, completed_steps_json = ?,
                        revision = ?, updated_at = ?
                    WHERE user_id = ?
                    """,
                    (
                        profile.model_dump_json(),
                        json.dumps(sorted(completed)),
                        revision,
                        datetime.now(timezone.utc).isoformat(),
                        user_id,
                    ),
                )
                return StoredRoadmapState(
                    profile=profile,
                    completed_step_ids=frozenset(completed),
                    revision=revision,
                )


class InMemoryRoadmapStateStore:
    """Deterministic repository for contract tests and embedded deployments."""

    def __init__(self) -> None:
        self._states: dict[str, StoredRoadmapState] = {}
        self._lock = asyncio.Lock()

    async def save_profile(self, profile: UserProfile) -> StoredRoadmapState:
        async with self._lock:
            current = self._states.get(profile.user_id)
            state = StoredRoadmapState(
                profile=profile,
                completed_step_ids=(
                    current.completed_step_ids if current else frozenset()
                ),
                revision=current.revision + 1 if current else 1,
            )
            self._states[profile.user_id] = state
            return state

    async def get(self, user_id: str) -> StoredRoadmapState | None:
        async with self._lock:
            return self._states.get(user_id)

    async def complete_step(
        self,
        user_id: str,
        step_id: str,
        profile: UserProfile,
    ) -> StoredRoadmapState:
        async with self._lock:
            current = self._states.get(user_id)
            if current is None:
                raise RoadmapStateNotFoundError(user_id)
            state = StoredRoadmapState(
                profile=profile,
                completed_step_ids=(
                    current.completed_step_ids | {step_id}
                ),
                revision=current.revision + 1,
            )
            self._states[user_id] = state
            return state
