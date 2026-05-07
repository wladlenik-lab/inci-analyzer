import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_e2e_spirit_dialog_flow(client: AsyncClient):
    health = await client.get("/health")
    assert health.status_code == 200

    first = await client.post(
        "/api/v1/analyze/spirit",
        json={
            "question": "Что такое ниацинамид?",
            "skin_type": "sensitive",
            "language": "ru",
            "client_id": "e2e_user_1",
        },
    )
    assert first.status_code == 200
    first_data = first.json()
    assert len(first_data.get("answer", "")) > 10

    second = await client.post(
        "/api/v1/analyze/spirit",
        json={
            "question": "С чем его лучше сочетать для чувствительной кожи?",
            "skin_type": "sensitive",
            "language": "ru",
            "client_id": "e2e_user_1",
            "history": [{"role": "assistant", "content": first_data["answer"]}],
        },
    )
    assert second.status_code == 200
    second_data = second.json()
    assert len(second_data.get("answer", "")) > 10
