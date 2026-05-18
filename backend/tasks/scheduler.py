"""
Celery scheduler for periodic pgvector embedding-indexing tasks.
"""

import asyncio
import logging

from celery import Celery

from backend.core.config import settings

logger = logging.getLogger(__name__)


# Build Redis URL with auth if needed
def _build_redis_url() -> str:
    redis_url = settings.REDIS_URL
    if settings.REDIS_PASSWORD:
        if "://" in redis_url and "@" not in redis_url:
            redis_url = redis_url.replace("://", f":{settings.REDIS_PASSWORD}@", 1)
    return redis_url


REDIS_URL = _build_redis_url()

app = Celery(
    "inci_analyzer",
    broker=REDIS_URL,
    backend=REDIS_URL,
)

app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
)


@app.on_after_configure.connect
def setup_periodic_tasks(sender, **kwargs):
    """Setup periodic indexing tasks"""
    # Full re-indexing every 6 hours
    sender.add_periodic_task(21600.0, full_index.s(), name="full-index-every-6h")
    # Incremental indexing every hour
    sender.add_periodic_task(
        3600.0, incremental_index.s(), name="incremental-index-every-1h"
    )
    logger.info("Periodic indexing tasks scheduled")


@app.task(name="tasks.full_index", bind=True, max_retries=3)
def full_index(self):
    """Full pgvector re-indexing task"""
    try:
        asyncio.run(run_full_index())
    except Exception as exc:
        logger.error(f"Full index failed: {exc}")
        raise self.retry(exc=exc, countdown=300)  # Retry after 5 minutes


@app.task(name="tasks.incremental_index", bind=True, max_retries=3)
def incremental_index(self):
    """Incremental pgvector indexing task (only new/updated ingredients)"""
    try:
        asyncio.run(run_incremental_index())
    except Exception as exc:
        logger.error(f"Incremental index failed: {exc}")
        raise self.retry(exc=exc, countdown=60)  # Retry after 1 minute


async def run_full_index():
    from backend.vector_db.index_ingredients import index_ingredients

    logger.info("Starting full pgvector index...")
    await index_ingredients(mode="full")
    logger.info("Full pgvector index complete.")


async def run_incremental_index():
    from backend.vector_db.index_ingredients import index_ingredients

    logger.info("Starting incremental pgvector index...")
    await index_ingredients(mode="incremental")
    logger.info("Incremental pgvector index complete.")
