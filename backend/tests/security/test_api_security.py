import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_health_has_security_headers(client: AsyncClient):
    # Use HTTPS so SecurityHeadersMiddleware attaches HSTS (it is omitted for plain HTTP).
    response = await client.get("https://test/health")
    assert response.status_code == 200
    assert response.headers.get("x-content-type-options") == "nosniff"
    assert response.headers.get("x-frame-options") == "DENY"
    assert "max-age" in (response.headers.get("strict-transport-security") or "")


@pytest.mark.asyncio
async def test_spirit_handles_script_like_input(client: AsyncClient):
    payload = {
        "question": "<script>alert(1)</script> Что такое ретинол?",
        "skin_type": "normal",
        "language": "ru",
        "client_id": "sec_script_input"
    }
    response = await client.post("/api/v1/analyze/spirit", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "answer" in data
    assert len(data["answer"]) > 0


@pytest.mark.asyncio
async def test_spirit_rate_limit(client: AsyncClient):
    payload = {
        "question": "Тест на лимит запросов",
        "skin_type": "normal",
        "language": "ru",
        "client_id": "sec_rate_limit"
    }
    statuses = []
    for _ in range(12):
        response = await client.post("/api/v1/analyze/spirit", json=payload)
        statuses.append(response.status_code)
    assert 429 in statuses
