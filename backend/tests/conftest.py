import os
import warnings
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock

import pytest
import pytest_asyncio

from dotenv import load_dotenv

# Load repo .env before importing the app so DATABASE_URL / REDIS_URL match local Docker or host services.
_REPO_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(_REPO_ROOT / ".env", override=False)

# When .env targets Docker service hostnames, pytest on the host must use loopback.

_db_url = os.environ.get("DATABASE_URL", "")
if _db_url and "@postgres:" in _db_url:
    os.environ["DATABASE_URL"] = _db_url.replace("@postgres:", "@127.0.0.1:")
_redis_url = os.environ.get("REDIS_URL", "")
if _redis_url and "@redis:" in _redis_url:
    os.environ["REDIS_URL"] = _redis_url.replace("@redis:", "@127.0.0.1:")

# Avoid OpenTelemetry console export during pytest (stdout may be closed before flush).
os.environ.setdefault("DISABLE_OTEL_TRACING", "1")

# Ignore specific warnings from test setup
warnings.filterwarnings("ignore", category=RuntimeWarning, message="coroutine 'Connection._cancel' was never awaited")

# Now import backend modules
from httpx import AsyncClient, ASGITransport
from backend.main import app

class MockRedisPipeline:
    def __init__(self, csrf_tokens, rate_counters):
        self.commands = []
        self.csrf_tokens = csrf_tokens
        self.rate_counters = rate_counters

    def setex(self, key, ttl, value):
        if key.startswith("csrf:"):
            self.csrf_tokens.add(key.replace("csrf:", "", 1))
        self.commands.append(("setex", key, ttl, value))
        return self

    def get(self, key):
        self.commands.append(("get", key))
        return self

    def incr(self, key):
        self.rate_counters[key] = self.rate_counters.get(key, 0) + 1
        self.commands.append(("incr", key))
        return self

    def expire(self, key, ttl):
        self.commands.append(("expire", key, ttl))
        return self

    async def execute(self):
        results = []
        for cmd in self.commands:
            if cmd[0] == "incr":
                results.append(self.rate_counters[cmd[1]])
            elif cmd[0] == "expire":
                results.append(True)
            elif cmd[0] == "setex":
                results.append(True)
            elif cmd[0] == "get":
                key = cmd[1]
                if key.startswith("csrf:"):
                    token = key.replace("csrf:", "", 1)
                    results.append("valid" if token in self.csrf_tokens else None)
                else:
                    results.append(None)
        return results

@pytest.fixture(autouse=True)
def mock_redis_clients():
    # Set up mock Redis for CSRF, rate limiting, and Spirit cache (GET/SETEX for arbitrary keys).
    csrf_tokens = set()
    rate_counters = {}
    kv_store: dict[str, str] = {}

    async def fake_setex(key, ttl, value):
        if key.startswith("csrf:"):
            csrf_tokens.add(key.replace("csrf:", "", 1))
        else:
            kv_store[key] = value if isinstance(value, str) else str(value)
        return True

    async def fake_get(key):
        if key.startswith("csrf:"):
            token = key.replace("csrf:", "", 1)
            return "valid" if token in csrf_tokens else None
        return kv_store.get(key)

    async def fake_incr(key):
        rate_counters[key] = rate_counters.get(key, 0) + 1
        return rate_counters[key]

    async def fake_expire(key, ttl):
        return True

    mock_redis = MagicMock()
    mock_redis.setex = AsyncMock(side_effect=fake_setex)
    mock_redis.get = AsyncMock(side_effect=fake_get)
    mock_redis.incr = AsyncMock(side_effect=fake_incr)
    mock_redis.expire = AsyncMock(side_effect=fake_expire)
    mock_redis.ping = AsyncMock(return_value=True)
    mock_redis.pipeline = MagicMock(return_value=MockRedisPipeline(csrf_tokens, rate_counters))
    mock_redis.aclose = AsyncMock()

    # Set mock Redis on app.state (simulating lifespan startup)
    app.state.redis_client = mock_redis

    yield

    # Cleanup: remove redis_client from app.state
    if hasattr(app.state, 'redis_client'):
        delattr(app.state, 'redis_client')

@pytest_asyncio.fixture
async def client():
    # Stabilize middleware behavior for test environment:
    # - keep CSRF validation deterministic
    # - avoid global app rate-limit side effects between tests

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        seed = await ac.get("/health")
        token = seed.cookies.get("csrf_token")
        if token:
            ac.cookies.set("csrf_token", token)
            ac.headers["X-CSRF-Token"] = token
        yield ac
