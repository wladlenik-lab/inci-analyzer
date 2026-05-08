"""Integration tests for ``DELETE /api/v1/users/me/account``.

Covers Section 2 / PR-F (GDPR account deletion).  The endpoint is
exercised through the FastAPI test client with the auth + DB
dependencies overridden so the tests do not need a real Postgres
session.  We rely on the actual cascade declarations in the ORM models
to be correct — verifying real cascade behaviour belongs to a DB-level
test suite that is run against Postgres in CI.
"""

from __future__ import annotations

from typing import Optional
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import AsyncClient

from backend.api.routes.auth import get_current_user, get_password_hash
from backend.core.db import get_db
from backend.main import app
from backend.models.models import AuthProvider, User


def _make_user(
    *,
    user_id: int = 42,
    email: str = "alice@example.com",
    auth_provider: AuthProvider = AuthProvider.email,
    password: Optional[str] = "Sup3rSecret!",
) -> User:
    """Build a detached ``User`` instance suitable for dependency overrides."""

    user = User(
        id=user_id,
        email=email,
        auth_provider=auth_provider,
        hashed_password=get_password_hash(password) if password else None,
    )
    return user


def _override_deps(user: User) -> MagicMock:
    """Install dependency overrides for ``get_current_user`` and ``get_db``.

    Returns the mocked ``AsyncSession`` so individual tests can assert on
    ``delete``/``commit`` having (or having not) been called.
    """

    db = MagicMock()
    db.delete = AsyncMock()
    db.commit = AsyncMock()

    async def _fake_user() -> User:
        return user

    async def _fake_db():
        yield db

    app.dependency_overrides[get_current_user] = _fake_user
    app.dependency_overrides[get_db] = _fake_db
    return db


def _clear_overrides() -> None:
    app.dependency_overrides.pop(get_current_user, None)
    app.dependency_overrides.pop(get_db, None)


@pytest.mark.asyncio
async def test_delete_email_account_with_correct_password(client: AsyncClient):
    user = _make_user(password="Sup3rSecret!")
    db = _override_deps(user)
    try:
        response = await client.request(
            "DELETE",
            "/api/v1/users/me/account",
            json={"password": "Sup3rSecret!"},
        )
    finally:
        _clear_overrides()

    assert response.status_code == 204, response.text
    assert response.text == ""
    db.delete.assert_awaited_once_with(user)
    db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_delete_email_account_rejects_wrong_password(client: AsyncClient):
    user = _make_user(password="Sup3rSecret!")
    db = _override_deps(user)
    try:
        response = await client.request(
            "DELETE",
            "/api/v1/users/me/account",
            json={"password": "wrong-password"},
        )
    finally:
        _clear_overrides()

    assert response.status_code == 401
    assert response.json()["detail"] == "Incorrect password"
    db.delete.assert_not_called()
    db.commit.assert_not_called()


@pytest.mark.asyncio
async def test_delete_email_account_requires_password(client: AsyncClient):
    user = _make_user(password="Sup3rSecret!")
    db = _override_deps(user)
    try:
        response = await client.request(
            "DELETE",
            "/api/v1/users/me/account",
            json={},
        )
    finally:
        _clear_overrides()

    assert response.status_code == 400
    assert "Password is required" in response.json()["detail"]
    db.delete.assert_not_called()


@pytest.mark.asyncio
async def test_delete_oauth_account_with_email_confirmation(client: AsyncClient):
    user = _make_user(
        email="bob@example.com",
        auth_provider=AuthProvider.telegram,
        password=None,
    )
    db = _override_deps(user)
    try:
        # Case-insensitive match must work — providers may return mixed case.
        response = await client.request(
            "DELETE",
            "/api/v1/users/me/account",
            json={"email_confirmation": "BOB@example.com"},
        )
    finally:
        _clear_overrides()

    assert response.status_code == 204, response.text
    db.delete.assert_awaited_once_with(user)
    db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_delete_oauth_account_rejects_wrong_email(client: AsyncClient):
    user = _make_user(
        email="bob@example.com",
        auth_provider=AuthProvider.telegram,
        password=None,
    )
    db = _override_deps(user)
    try:
        response = await client.request(
            "DELETE",
            "/api/v1/users/me/account",
            json={"email_confirmation": "someone-else@example.com"},
        )
    finally:
        _clear_overrides()

    assert response.status_code == 400
    assert "does not match" in response.json()["detail"]
    db.delete.assert_not_called()


@pytest.mark.asyncio
async def test_delete_oauth_account_requires_email_confirmation(client: AsyncClient):
    user = _make_user(
        email="bob@example.com",
        auth_provider=AuthProvider.telegram,
        password=None,
    )
    db = _override_deps(user)
    try:
        response = await client.request(
            "DELETE",
            "/api/v1/users/me/account",
            json={},
        )
    finally:
        _clear_overrides()

    assert response.status_code == 400
    assert "email_confirmation is required" in response.json()["detail"]
    db.delete.assert_not_called()


@pytest.mark.asyncio
async def test_delete_account_requires_authentication(client: AsyncClient):
    """Without the ``get_current_user`` override the dep returns 401."""

    # No overrides — the real dependency runs and rejects an unauthenticated
    # caller before the body is even parsed.
    response = await client.request(
        "DELETE",
        "/api/v1/users/me/account",
        json={"password": "irrelevant"},
    )
    assert response.status_code == 401
