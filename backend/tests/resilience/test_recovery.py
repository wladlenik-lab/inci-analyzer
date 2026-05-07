import pytest
from httpx import AsyncClient
from backend.api.routes import analyze


class _BrokenCompletions:
    async def create(self, *args, **kwargs):
        raise RuntimeError("simulated upstream failure")


class _BrokenChat:
    completions = _BrokenCompletions()


class _BrokenClient:
    chat = _BrokenChat()

    def __init__(self, *args, **kwargs):
        pass


@pytest.mark.asyncio
async def test_spirit_fallback_on_model_failure(client: AsyncClient, monkeypatch):
    monkeypatch.setattr(analyze.settings, "GROQ_API_KEYS_STR", "gsk_live_test")
    monkeypatch.setattr(analyze, "AsyncOpenAI", _BrokenClient)
    monkeypatch.setattr(analyze.groq_manager, "get_current_key", lambda: "fake_key")

    response = await client.post(
        "/api/v1/analyze/spirit",
        json={
            "question": "Объясни действие ретинола",
            "skin_type": "dry",
            "language": "ru",
            "client_id": "recovery_case_1",
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert data["source"] == "fallback"
    assert len(data["answer"]) > 0
