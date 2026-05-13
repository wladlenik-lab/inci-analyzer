import pytest
from httpx import AsyncClient

from backend.api.routes import analyze
from backend.core import config as core_config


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
    patched = core_config.settings.model_copy(
        update={
            "GROQ_API_KEYS": "gsk_testkeyfortestsxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
        }
    )
    monkeypatch.setattr(core_config, "settings", patched)
    monkeypatch.setattr(analyze, "settings", patched)
    monkeypatch.setattr(analyze, "AsyncGroq", _BrokenClient)
    monkeypatch.setattr(analyze.groq_manager, "get_current_key", lambda: "gsk_fake")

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
