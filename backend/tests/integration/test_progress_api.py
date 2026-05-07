import pytest
from httpx import AsyncClient
from backend.main import app

@pytest.mark.asyncio
async def test_create_progress_entry(client: AsyncClient):
    payload = {
        "client_id": "test_client_123",
        "mood_score": 4,
        "symptom_level": 2,
        "note": "Feeling good today"
    }
    response = await client.post("/api/v1/progress/", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["client_id"] == "test_client_123"
    assert data["mood_score"] == 4
    assert data["symptom_level"] == 2
    assert data["note"] == "Feeling good today"
    assert "id" in data
    assert "created_at" in data

@pytest.mark.asyncio
async def test_create_progress_entry_invalid_input(client: AsyncClient):
    payload = {
        "client_id": "ab", # too short
        "mood_score": 6, # > 5
        "symptom_level": -1 # < 0
    }
    response = await client.post("/api/v1/progress/", json=payload)
    assert response.status_code == 422 # Pydantic validation error

@pytest.mark.asyncio
async def test_get_progress_entries(client: AsyncClient):
    client_id = "test_client_123"
    response = await client.get(f"/api/v1/progress/{client_id}")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)

@pytest.mark.asyncio
async def test_get_progress_entries_invalid_client_id(client: AsyncClient):
    response = await client.get("/api/v1/progress/ab")
    assert response.status_code == 422 # Validation error for path param

@pytest.mark.asyncio
async def test_delete_progress_entries(client: AsyncClient):
    client_id = "test_client_123"
    response = await client.delete(f"/api/v1/progress/{client_id}")
    assert response.status_code == 200
    data = response.json()
    assert "deleted" in data

@pytest.mark.asyncio
async def test_delete_progress_entries_invalid_client_id(client: AsyncClient):
    response = await client.delete("/api/v1/progress/ab")
    assert response.status_code == 422
