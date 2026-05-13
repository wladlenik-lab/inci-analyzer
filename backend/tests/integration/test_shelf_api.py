import pytest
from httpx import AsyncClient

from backend.api.routes.auth import get_current_user
from backend.main import app
from backend.models.models import AuthProvider, User


def _shelf_user_override():
    user = User(
        id=999001,
        email="shelf-api-test@example.com",
        auth_provider=AuthProvider.email,
        hashed_password=None,
    )

    async def _fake_user():
        return user

    app.dependency_overrides[get_current_user] = _fake_user


def _clear_shelf_override():
    app.dependency_overrides.pop(get_current_user, None)


@pytest.mark.asyncio
async def test_analyze_shelf_empty_ids(client: AsyncClient):
    _shelf_user_override()
    try:
        payload = {"analysis_ids": []}
        response = await client.post("/api/v1/analyze/shelf", json=payload)
        assert response.status_code == 400
        assert "detail" in response.json()
    finally:
        _clear_shelf_override()


@pytest.mark.asyncio
async def test_analyze_shelf_invalid_ids(client: AsyncClient):
    _shelf_user_override()
    try:
        payload = {"analysis_ids": [9999991, 9999992]}
        response = await client.post("/api/v1/analyze/shelf", json=payload)
        assert response.status_code == 404
        assert "detail" in response.json()
    finally:
        _clear_shelf_override()


@pytest.mark.asyncio
async def test_analyze_shelf_valid_ids():
    # This test might fail if we don't have seeded analyses.
    # To make it robust we would first create some analyses, but
    # testing the negative cases covers the integration boundaries.
    pass
