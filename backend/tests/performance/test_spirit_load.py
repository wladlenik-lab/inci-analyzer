import asyncio
import time

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_spirit_concurrent_load(client: AsyncClient):
    start = time.perf_counter()

    async def send(idx: int):
        payload = {
            "question": f"Что такое ингредиент номер {idx} и как он работает?",
            "skin_type": "combination",
            "language": "ru",
            "client_id": f"load_client_{idx % 5}",
        }
        return await client.post("/api/v1/analyze/spirit", json=payload)

    requests_count = 20
    responses = await asyncio.gather(*[send(i) for i in range(requests_count)])
    elapsed = time.perf_counter() - start

    ok_count = sum(1 for r in responses if r.status_code == 200)
    limited_count = sum(1 for r in responses if r.status_code == 429)

    assert ok_count + limited_count == requests_count
    assert ok_count >= 8
    assert elapsed < 20
