import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_spirit_basic_answer(client: AsyncClient):
    payload = {
        "question": "Что такое ниацинамид?",
        "skin_type": "sensitive",
        "language": "ru",
        "client_id": "test_spirit_basic"
    }
    response = await client.post("/api/v1/analyze/spirit", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "answer" in data
    assert isinstance(data["answer"], str)
    assert len(data["answer"]) > 10
    assert data.get("source") in ("groq", "fallback")


@pytest.mark.asyncio
async def test_spirit_caching_response(client: AsyncClient):
    payload = {
        "question": "Совместимы ли ретинол и кислоты?",
        "skin_type": "normal",
        "language": "ru",
        "client_id": "test_spirit_cache"
    }
    first = await client.post("/api/v1/analyze/spirit", json=payload)
    second = await client.post("/api/v1/analyze/spirit", json=payload)
    assert first.status_code == 200
    assert second.status_code == 200
    first_data = first.json()
    second_data = second.json()
    assert "answer" in first_data and "answer" in second_data
    assert second_data.get("cached") is True


@pytest.mark.asyncio
async def test_spirit_short_question_validation(client: AsyncClient):
    response = await client.post(
        "/api/v1/analyze/spirit",
        json={"question": "ok", "language": "ru", "client_id": "short_q"},
    )
    assert response.status_code == 400
