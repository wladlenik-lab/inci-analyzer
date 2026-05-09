"""Integration tests for ``GET /api/v1/users/me/export``.

Covers Section 2 / PR-G (GDPR data export).  We override the auth +
``get_db`` dependencies so the test does not need a real Postgres
session — the SQL itself is exercised in a scoring/integration test
suite that runs against Postgres in CI.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, List
from unittest.mock import MagicMock

import pytest
from httpx import AsyncClient

from backend.api.routes.auth import get_current_user
from backend.core.db import get_db
from backend.main import app
from backend.models.models import (
    Analysis,
    AnalysisHistory,
    AuthProvider,
    CosmeticProduct,
    InputType,
    Routine,
    RoutineProduct,
    RoutineType,
    SkinType,
    User,
    UserProfile,
)


def _make_user(
    user_id: int = 7,
    email: str = "alice@example.com",
    auth_provider: AuthProvider = AuthProvider.email,
) -> User:
    return User(
        id=user_id,
        email=email,
        auth_provider=auth_provider,
        is_premium=False,
        created_at=datetime(2025, 1, 1, 12, 0, tzinfo=timezone.utc),
    )


def _make_profile(user_id: int) -> UserProfile:
    return UserProfile(
        id=11,
        user_id=user_id,
        first_name="Alice",
        last_name="Wonderland",
        skin_type=SkinType.combination,
        sensitivity="medium",
        concerns=["acne", "dryness"],
        allergies=["fragrance"],
        pregnancy=False,
        strict_mode=True,
        language="en",
        theme="dark",
        haptics=True,
        notifications_enabled=True,
        created_at=datetime(2025, 1, 2, 12, 0, tzinfo=timezone.utc),
        updated_at=datetime(2025, 1, 2, 12, 0, tzinfo=timezone.utc),
    )


def _make_analysis(user_id: int, analysis_id: int = 100) -> Analysis:
    return Analysis(
        id=analysis_id,
        user_id=user_id,
        input_type=InputType.text,
        raw_input="Aqua, Glycerin, Niacinamide",
        parsed_ingredients={"items": [{"name": "Aqua"}]},
        scores={"safety": 80},
        final_score=85.0,
        llm_output="Looks fine.",
        created_at=datetime(2025, 1, 3, 12, 0, tzinfo=timezone.utc),
    )


def _make_history(user_id: int, history_id: int = 200) -> AnalysisHistory:
    return AnalysisHistory(
        id=history_id,
        user_id=user_id,
        analysis_id=100,
        analysis_data={"final_score": 85.0},
        created_at=datetime(2025, 1, 4, 12, 0, tzinfo=timezone.utc),
    )


def _make_product(user_id: int, product_id: int = 300) -> CosmeticProduct:
    return CosmeticProduct(
        id=product_id,
        user_id=user_id,
        analysis_id=None,
        name="The Ordinary Niacinamide",
        brand="The Ordinary",
        category=None,
        inci_text="Aqua, Niacinamide",
        notes="evening",
        created_at=datetime(2025, 1, 5, 12, 0, tzinfo=timezone.utc),
        updated_at=datetime(2025, 1, 5, 12, 0, tzinfo=timezone.utc),
    )


def _make_routine(user_id: int, routine_id: int = 400) -> Routine:
    routine = Routine(
        id=routine_id,
        user_id=user_id,
        name="Evening",
        routine_type=RoutineType.evening,
        notes=None,
        created_at=datetime(2025, 1, 6, 12, 0, tzinfo=timezone.utc),
        updated_at=datetime(2025, 1, 6, 12, 0, tzinfo=timezone.utc),
    )
    routine.products = [
        RoutineProduct(
            id=1,
            routine_id=routine_id,
            cosmetic_product_id=300,
            step_order=2,
        ),
        RoutineProduct(
            id=2,
            routine_id=routine_id,
            cosmetic_product_id=301,
            step_order=1,
        ),
    ]
    return routine


def _make_db(
    *,
    profile: Any = None,
    analyses: List[Analysis] | None = None,
    history: List[AnalysisHistory] | None = None,
    products: List[CosmeticProduct] | None = None,
    routines: List[Routine] | None = None,
) -> MagicMock:
    """Build a stub ``AsyncSession`` that returns canned ORM rows.

    The route runs a fixed sequence of ``await db.execute(...)`` calls in
    this order: profile, analyses, history, products, routines.  We
    answer them in order using ``side_effect`` so each call gets the
    matching dataset.
    """

    db = MagicMock()

    profile_result = MagicMock()
    profile_result.scalar_one_or_none = MagicMock(return_value=profile)

    def _scalar_list(items: List[Any]) -> MagicMock:
        scalars = MagicMock()
        scalars.all = MagicMock(return_value=list(items))
        result = MagicMock()
        result.scalars = MagicMock(return_value=scalars)
        return result

    results = [
        profile_result,
        _scalar_list(analyses or []),
        _scalar_list(history or []),
        _scalar_list(products or []),
        _scalar_list(routines or []),
    ]

    async def _execute(*_args, **_kwargs):
        return results.pop(0)

    db.execute = _execute
    return db


def _override_deps(user: User, db: MagicMock) -> None:
    async def _fake_user() -> User:
        return user

    async def _fake_db():
        yield db

    app.dependency_overrides[get_current_user] = _fake_user
    app.dependency_overrides[get_db] = _fake_db


def _clear_overrides() -> None:
    app.dependency_overrides.pop(get_current_user, None)
    app.dependency_overrides.pop(get_db, None)


@pytest.mark.asyncio
async def test_export_returns_full_dump(client: AsyncClient):
    user = _make_user()
    db = _make_db(
        profile=_make_profile(user.id),
        analyses=[_make_analysis(user.id)],
        history=[_make_history(user.id)],
        products=[_make_product(user.id)],
        routines=[_make_routine(user.id)],
    )
    _override_deps(user, db)
    try:
        response = await client.get("/api/v1/users/me/export")
    finally:
        _clear_overrides()

    assert response.status_code == 200, response.text
    payload = response.json()

    assert payload["schema_version"] == "1"
    assert payload["generated_at"].endswith("Z")

    # Sensitive fields must never leak.
    assert "hashed_password" not in payload["user"]
    assert "email_verification_token" not in payload["user"]

    assert payload["user"]["email"] == user.email
    assert payload["user"]["auth_provider"] == AuthProvider.email.value

    # Profile is fully serialised, including enum + datetime.
    assert payload["profile"]["skin_type"] == SkinType.combination.value
    assert payload["profile"]["concerns"] == ["acne", "dryness"]
    assert payload["profile"]["created_at"] == "2025-01-02T12:00:00+00:00"

    # Analyses preserve JSONB blobs verbatim and serialise enum input_type.
    assert len(payload["analyses"]) == 1
    assert payload["analyses"][0]["scores"] == {"safety": 80}
    assert payload["analyses"][0]["input_type"] == InputType.text.value

    assert len(payload["analysis_history"]) == 1
    assert len(payload["cosmetic_products"]) == 1
    assert payload["cosmetic_products"][0]["brand"] == "The Ordinary"

    # Routine products are sorted by step_order ascending.
    assert len(payload["routines"]) == 1
    routine = payload["routines"][0]
    assert routine["name"] == "Evening"
    assert routine["routine_type"] == RoutineType.evening.value
    assert [p["step_order"] for p in routine["products"]] == [1, 2]
    assert routine["products"][0]["cosmetic_product_id"] == 301


@pytest.mark.asyncio
async def test_export_handles_user_with_no_data(client: AsyncClient):
    user = _make_user(user_id=99, email="empty@example.com")
    db = _make_db()  # no profile, no anything
    _override_deps(user, db)
    try:
        response = await client.get("/api/v1/users/me/export")
    finally:
        _clear_overrides()

    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["profile"] is None
    assert payload["analyses"] == []
    assert payload["analysis_history"] == []
    assert payload["cosmetic_products"] == []
    assert payload["routines"] == []


@pytest.mark.asyncio
async def test_export_sets_attachment_headers(client: AsyncClient):
    user = _make_user(user_id=42, email="dl@example.com")
    db = _make_db()
    _override_deps(user, db)
    try:
        response = await client.get("/api/v1/users/me/export")
    finally:
        _clear_overrides()

    assert response.status_code == 200
    cd = response.headers.get("content-disposition", "")
    assert "attachment" in cd
    assert "inci-export-42-" in cd
    assert response.headers.get("cache-control") == "no-store"


@pytest.mark.asyncio
async def test_export_requires_authentication(client: AsyncClient):
    """Without the ``get_current_user`` override the dependency returns 401."""

    response = await client.get("/api/v1/users/me/export")
    assert response.status_code == 401
