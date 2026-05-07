import pytest
import asyncio
from httpx import AsyncClient

@pytest.fixture(scope="session")
def event_loop():
    """Override the default event loop to make it session-scoped."""
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()

@pytest.mark.asyncio
async def test_health_endpoint(client: AsyncClient):
    """Test that the health check endpoint responds correctly."""
    response = await client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["project"] is not None
