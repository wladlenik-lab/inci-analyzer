from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession
from backend.core.db import get_db
from backend.api.deps import get_admin
import logging

from backend.autodiscovery.review_queue import ReviewQueue
from backend.autodiscovery.models import ReviewQueueItem
from backend.autodiscovery.database_writer import DatabaseWriter
from backend.autodiscovery.aggregator import AggregatedIngredientData

# Make VectorIndexUpdater optional (requires chroma-hnswlib)
try:
    from backend.autodiscovery.vector_index_updater import VectorIndexUpdater
    VECTOR_INDEX_AVAILABLE = True
except ImportError:
    VectorIndexUpdater = None
    VECTOR_INDEX_AVAILABLE = False
    logger.warning("VectorIndexUpdater not available (chroma-hnswlib missing)")

logger = logging.getLogger(__name__)

router = APIRouter(dependencies=[Depends(get_admin)])
queue = ReviewQueue()

@router.get("/review-queue", response_model=List[ReviewQueueItem])
async def get_review_queue():
    """
    Returns full list of ingredients waiting for manual admin approval.
    """
    return await queue.get_all()

@router.post("/review-queue/{raw_text}/approve")
async def approve_item(raw_text: str, override_data: Optional[AggregatedIngredientData] = None, request: Request = None, db: AsyncSession = Depends(get_db)):
    """
    Approves an item. The admin can provide `override_data` to fix problems that lowered the confidence score.
    """
    # SEC FIX: Add audit logging
    request_id = getattr(request.state, 'request_id', 'unknown') if request else 'unknown'
    logger.info(f"[AUDIT] Admin approve action - Request ID: {request_id}, Raw text: {raw_text[:50]}...")

    items = await queue.get_all()
    target_item = next((i for i in items if i.raw_text == raw_text), None)

    if not target_item:
        logger.warning(f"[AUDIT] Admin approve failed - Item not found - Request ID: {request_id}")
        raise HTTPException(404, "Item not found in queue.")

    final_data = override_data if override_data else AggregatedIngredientData(**target_item.aggregated_data)

    success, ing_id = await DatabaseWriter.write(db, raw_text, final_data, confidence=1.0) # Admin means 1.0 confidence

    if success:
        await queue.remove_item(raw_text)
        if VECTOR_INDEX_AVAILABLE and VectorIndexUpdater:
            updater = VectorIndexUpdater()
            await updater.update(db, ing_id)
        logger.info(f"[AUDIT] Admin approve success - Request ID: {request_id}, Ingredient ID: {ing_id}")
        return {"status": "approved", "ingredient_id": ing_id}
    else:
        logger.error(f"[AUDIT] Admin approve failed - Database write error - Request ID: {request_id}")
        raise HTTPException(500, "Failed to write approved item to database.")

@router.post("/review-queue/{raw_text}/reject")
async def reject_item(raw_text: str, request: Request = None):
    """
    Throws the item out.
    """
    # SEC FIX: Add audit logging
    request_id = getattr(request.state, 'request_id', 'unknown') if request else 'unknown'
    logger.info(f"[AUDIT] Admin reject action - Request ID: {request_id}, Raw text: {raw_text[:50]}...")

    await queue.remove_item(raw_text)
    logger.info(f"[AUDIT] Admin reject success - Request ID: {request_id}")
    return {"status": "rejected"}
