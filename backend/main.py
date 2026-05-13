import logging
import os
import sys
from contextlib import asynccontextmanager
from secrets import compare_digest

import uvicorn
from fastapi import Depends, FastAPI, HTTPException, Request, Security
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBasic, HTTPBasicCredentials

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

logger = logging.getLogger(__name__)

import redis.asyncio as redis
from prometheus_fastapi_instrumentator import Instrumentator
from sqlalchemy import select, text
from fastapi_cache import FastAPICache
from fastapi_cache.backends.redis import RedisBackend

from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor, ConsoleSpanExporter
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.sqlalchemy import SQLAlchemyInstrumentor
from backend.core.db import engine

# Tracing: optional console export (disabled in tests — ConsoleSpanExporter + closed stdout causes errors).
provider = TracerProvider()
if os.getenv("DISABLE_OTEL_TRACING", "").lower() not in ("1", "true", "yes"):
    processor = BatchSpanProcessor(ConsoleSpanExporter())
    provider.add_span_processor(processor)
trace.set_tracer_provider(provider)

from backend.api.middleware import (
    CSRFMiddleware,
    ExceptionHandlerMiddleware,
    LoggingMiddleware,
    RateLimitMiddleware,
    RequestIDMiddleware,
    SecurityHeadersMiddleware,
)
from backend.api.routes import analyze, catalog
from backend.core.config import settings

security = HTTPBasic()


async def get_current_prometheus_credentials(
    credentials: HTTPBasicCredentials = Security(security),
):
    # SEC FIX: Protect /metrics endpoint with basic auth.
    # Block access entirely if credentials are not configured — no weak defaults.
    configured_username = settings.PROMETHEUS_USERNAME
    configured_password = settings.PROMETHEUS_PASSWORD

    if not configured_username or not configured_password:
        raise HTTPException(
            status_code=503,
            detail="Metrics endpoint is disabled: PROMETHEUS_USERNAME/PROMETHEUS_PASSWORD are not configured",
            headers={"WWW-Authenticate": "Basic"},
        )

    if not (
        compare_digest(credentials.username, configured_username)
        and compare_digest(credentials.password, configured_password)
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Basic"},
        )
    return credentials


def create_app() -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        from backend.core.db import AsyncSessionLocal, Base, engine
        from backend.models.models import ProductCategory, ProductType, ScoringWeight

        # Initialize Redis client on startup
        redis_url = settings.REDIS_URL
        if settings.REDIS_PASSWORD:
            if "://" in redis_url and "@" not in redis_url:
                redis_url = redis_url.replace("://", f":{settings.REDIS_PASSWORD}@", 1)
        redis_client = redis.from_url(redis_url, decode_responses=False)
        app.state.redis_client = redis.from_url(redis_url, decode_responses=True)
        FastAPICache.init(RedisBackend(redis_client), prefix="fastapi-cache")

        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

        # Seed default product types if they don't exist
        async with AsyncSessionLocal() as session:
            res = await session.execute(select(ProductType).limit(1))
            if not res.scalar_one_or_none():
                types = [
                    ("Cleanser", ProductCategory.face_care, True),
                    ("Toner", ProductCategory.face_care, False),
                    ("Serum", ProductCategory.face_care, False),
                    ("Moisturizer", ProductCategory.face_care, False),
                    ("Sunscreen", ProductCategory.face_care, False),
                    ("Mask", ProductCategory.face_care, True),
                    ("Exfoliant", ProductCategory.face_care, True),
                    ("Shampoo", ProductCategory.hair_care, True),
                    ("Conditioner", ProductCategory.hair_care, True),
                    ("Hair Treatment", ProductCategory.hair_care, False),
                    ("Other", ProductCategory.body_care, False),
                ]
                for idx, (name, cat, is_rinse) in enumerate(types, start=1):
                    pt = ProductType(
                        id=idx, name=name, category=cat, is_rinse_off=is_rinse
                    )
                    session.add(pt)
                await session.commit()
                logger.info("Seeded default Product Types")

        # Seed scoring weights if they don't exist
        # Each product type has its own weight profile:
        #   safety_weight   — how much safety matters for this product type
        #   efficacy_weight — how much active-ingredient potency matters
        #   quality_weight  — how much formulation quality matters
        #   synergy_weight  — multiplier for synergy/conflict modifier
        async with AsyncSessionLocal() as session:
            from backend.models.models import ScoringWeight as SW

            res = await session.execute(select(SW).limit(1))
            if not res.scalar_one_or_none():
                # Убедимся, что все product_types существуют перед созданием scoring_weights
                existing_types = await session.execute(select(ProductType))
                existing_ids = {pt.id for pt in existing_types.scalars().all()}

                # fmt: off
                #                     id  safety  efficacy  quality  synergy
                weight_configs = [
                    (1,  0.40,  0.25,  0.25,  1.0),  # Cleanser: safety+quality (rinse-off, but barrier matters)
                    (2,  0.30,  0.35,  0.25,  1.0),  # Toner: actives delivery important
                    (3,  0.25,  0.50,  0.15,  1.0),  # Serum: efficacy is king (concentrated actives)
                    (4,  0.35,  0.35,  0.20,  1.0),  # Moisturizer: balanced (hydration + safety)
                    (5,  0.55,  0.30,  0.10,  1.0),  # Sunscreen: safety above all (UV coverage breadth)
                    (6,  0.35,  0.35,  0.20,  1.0),  # Mask: balanced
                    (7,  0.35,  0.40,  0.15,  1.0),  # Exfoliant: efficacy (acid concentration matters)
                    (8,  0.40,  0.30,  0.20,  1.0),  # Shampoo: safety + scalp health
                    (9,  0.30,  0.40,  0.20,  1.0),  # Conditioner: conditioning efficacy
                    (10, 0.30,  0.45,  0.15,  1.0),  # Hair Treatment: treatment potency
                    (11, 0.35,  0.35,  0.20,  1.0),  # Other: balanced
                ]
                # fmt: on

                for pt_id, s_w, e_w, q_w, sy_w in weight_configs:
                    if (
                        pt_id in existing_ids
                    ):  # Создаем только если product_type существует
                        sw = ScoringWeight(
                            product_type_id=pt_id,
                            safety_weight=s_w,
                            efficacy_weight=e_w,
                            quality_weight=q_w,
                            synergy_weight=sy_w,
                        )
                        session.add(sw)
                    else:
                        logger.warning(
                            "ProductType with id=%s not found, skipping scoring weight",
                            pt_id,
                        )

                await session.commit()
                logger.info("Seeded ScoringWeights for existing product types")

        yield

        # Shutdown: close all resources
        # Close Redis client
        if hasattr(app.state, "redis_client") and app.state.redis_client:
            await app.state.redis_client.aclose()
        # Close DB engine
        await engine.dispose()

    app = FastAPI(
        title=settings.PROJECT_NAME,
        openapi_url=f"{settings.API_V1_STR}/openapi.json",
        lifespan=lifespan,
    )

    # Instrument FastAPI and SQLAlchemy
    FastAPIInstrumentor.instrument_app(app)
    SQLAlchemyInstrumentor().instrument(
        engine=engine.sync_engine,
    )

    # Initialize Prometheus Metrics with authentication
    Instrumentator().instrument(app).expose(
        app,
        endpoint="/metrics",
        include_in_schema=False,
        dependencies=[Depends(get_current_prometheus_credentials)],
    )

    cors_origins = [
        origin.strip() for origin in settings.CORS_ORIGINS.split(",") if origin.strip()
    ]
    allow_all_origins = "*" in cors_origins

    # CORS Middleware
    # SEC FIX: Enforce strict origins or allow all without credentials
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins if not allow_all_origins else ["*"],
        allow_credentials=not allow_all_origins,
        allow_methods=[
            "GET",
            "POST",
            "PUT",
            "DELETE",
            "OPTIONS",
        ],  # SEC FIX: explicitly define allowed methods
        allow_headers=["*"],
    )

    # Custom Middlewares
    # SEC FIX: Add middlewares in correct order
    app.add_middleware(RequestIDMiddleware)  # First to generate request ID
    app.add_middleware(SecurityHeadersMiddleware)  # Add security headers
    app.add_middleware(CSRFMiddleware)
    app.add_middleware(ExceptionHandlerMiddleware)
    app.add_middleware(LoggingMiddleware)
    app.add_middleware(RateLimitMiddleware)

    # Admin IP whitelist (only affects /admin-panel routes)
    from backend.admin.security import IPWhitelistMiddleware

    app.add_middleware(IPWhitelistMiddleware)

    # Include Routers
    app.include_router(
        analyze.router, prefix=f"{settings.API_V1_STR}/analyze", tags=["analyze"]
    )
    app.include_router(
        catalog.router, prefix=f"{settings.API_V1_STR}/catalog", tags=["catalog"]
    )
    from backend.api.routes import admin, auth, barcode, cosmeticbag, progress, users

    app.include_router(
        admin.router, prefix=f"{settings.API_V1_STR}/admin", tags=["admin"]
    )
    app.include_router(
        barcode.router, prefix=f"{settings.API_V1_STR}/barcode", tags=["barcode"]
    )
    app.include_router(
        progress.router, prefix=f"{settings.API_V1_STR}/progress", tags=["progress"]
    )
    app.include_router(auth.router, prefix=f"{settings.API_V1_STR}/auth", tags=["auth"])
    app.include_router(
        users.router, prefix=f"{settings.API_V1_STR}/users", tags=["users"]
    )
    app.include_router(
        cosmeticbag.router,
        prefix=f"{settings.API_V1_STR}/cosmeticbag",
        tags=["cosmeticbag"],
    )
    from backend.api.routes import payments, spirit

    app.include_router(
        spirit.router, prefix=f"{settings.API_V1_STR}/spirit", tags=["spirit"]
    )
    app.include_router(
        payments.router, prefix=f"{settings.API_V1_STR}/payments", tags=["payments"]
    )
    from backend.api.routes import (
        admin_panel,
        routine_ai,
    )

    app.include_router(
        admin_panel.router,
        prefix=f"{settings.API_V1_STR}/admin-panel",
        tags=["admin-panel"],
    )
    app.include_router(
        routine_ai.router,
        prefix=f"{settings.API_V1_STR}/routine-ai",
        tags=["routine-ai"],
    )

    @app.get("/health", tags=["health"])
    async def health_check():
        return {"status": "ok", "project": settings.PROJECT_NAME}

    @app.get("/health/ready", tags=["health"])
    async def readiness_check():
        """
        FIX #11: Readiness probe for orchestrators (K8s, Cloud Run, Docker).

        Returns HTTP 200 when all dependencies are healthy, 503 otherwise.
        Raw exception details are logged server-side but NEVER returned in the
        response body — they can contain connection strings, internal IPs, etc.
        """
        health_status: dict = {
            "status": "ready",
            "dependencies": {},
        }

        # Check PostgreSQL
        try:
            from backend.core.db import engine

            async with engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
            health_status["dependencies"]["postgres"] = "healthy"
        except Exception as exc:
            logger.error("Health check: PostgreSQL unhealthy — %s", exc)
            health_status["status"] = "not_ready"
            health_status["dependencies"]["postgres"] = "unhealthy"

        # Check Redis
        try:
            await app.state.redis_client.ping()
            health_status["dependencies"]["redis"] = "healthy"
        except Exception as exc:
            logger.error("Health check: Redis unhealthy — %s", exc)
            health_status["status"] = "not_ready"
            health_status["dependencies"]["redis"] = "unhealthy"

        if health_status["status"] == "not_ready":
            from fastapi import status as http_status
            from fastapi.responses import JSONResponse

            return JSONResponse(status_code=503, content=health_status)

        return health_status

    return app


app = create_app()

if __name__ == "__main__":
    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)
