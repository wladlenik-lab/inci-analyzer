import asyncio
import logging
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Dict, Any
import redis.asyncio as redis
from datetime import datetime

from backend.core.config import settings
from backend.core.db import AsyncSessionLocal
from backend.autodiscovery.researchers.multi_source_researcher import MultiSourceResearcher
from backend.autodiscovery.aggregator import DataAggregator
from backend.autodiscovery.validator import QualityValidator
from backend.autodiscovery.confidence_evaluator import ConfidenceEvaluator
from backend.autodiscovery.database_writer import DatabaseWriter

# Make VectorIndexUpdater optional (requires chroma-hnswlib)
try:
    from backend.autodiscovery.vector_index_updater import VectorIndexUpdater
    VECTOR_INDEX_AVAILABLE = True
except ImportError:
    VectorIndexUpdater = None
    VECTOR_INDEX_AVAILABLE = False
    logger.warning("VectorIndexUpdater not available (chroma-hnswlib missing)")

from backend.autodiscovery.interaction_mapper import InteractionMapper
from backend.autodiscovery.review_queue import ReviewQueue
from backend.autodiscovery.models import ReviewQueueItem

logger = logging.getLogger(__name__)

class IngredientDiscoveryOrchestrator:
    """
    Main orchestrator for the ingredient auto-discovery pipeline.
    """
    
    def __init__(self):
        self.redis_client = redis.from_url(settings.REDIS_URL, decode_responses=True)
        self.researcher = MultiSourceResearcher()
        self.vector_updater = VectorIndexUpdater() if VECTOR_INDEX_AVAILABLE else None
        self.interaction_mapper = InteractionMapper()
        self.review_queue = ReviewQueue()
        
    async def discover_async(self, raw_name: str):
        """
        Entrypoint for INCIParser. Spawns the pipeline as a background task.
        """
        # 1. Deduplication Check (is it already running?)
        lock_key = f"discovery_lock:{raw_name.lower().strip()}"
        is_locked = await self.redis_client.setnx(lock_key, "1")
        if not is_locked:
            logger.info(f"[Discovery] Ingredient '{raw_name}' is already being processed. Skipping.")
            return
            
        # Set a 5-minute timeout on the lock just to be safe
        await self.redis_client.expire(lock_key, 300)
        
        # Fire and forget
        asyncio.create_task(self._run_pipeline(raw_name, lock_key))

    async def _run_pipeline(self, raw_name: str, lock_key: str):
        try:
            logger.info(f"[Discovery] Triggered pipeline for: {raw_name}")
            
            # Using a custom session for the background task
            async with AsyncSessionLocal() as session:
                
                # 1. Research
                research_res = await self.researcher.research(raw_name, session)
                
                # 2. Aggregate
                aggregated_data = DataAggregator.aggregate(raw_name, research_res)
                
                # 3. Validate
                is_valid, errors, warnings, missing = QualityValidator.validate(aggregated_data)
                
                # 4. Confidence Evaluation
                confidence = ConfidenceEvaluator.evaluate(aggregated_data, len(missing), warnings)
                
                if not is_valid or confidence < 0.5:
                    logger.warning(f"[Discovery] {raw_name} failed strict validation or low confidence. Routing to Review Queue.")
                    
                    # Dump into Redis Queue
                    item = ReviewQueueItem(
                        raw_text=raw_name,
                        aggregated_data=aggregated_data.model_dump(),
                        issues=errors + warnings,
                        confidence_score=confidence,
                        timestamp=datetime.utcnow().isoformat()
                    )
                    await self.review_queue.push(item)
                    return
                    
                # 5. DB Write (Transactions, Aliases, Logs)
                success, ing_id = await DatabaseWriter.write(session, raw_name, aggregated_data, confidence)
                
                if success and ing_id > 0:
                    # 6. Interaction Mapping
                    synergies = research_res.get("llm", {}).get("synergies", [])
                    conflicts = research_res.get("llm", {}).get("conflicts", [])
                    await self.interaction_mapper.process_interactions(session, ing_id, aggregated_data.inci_name or raw_name, synergies, conflicts)
                    
                    # 7. Vector DB Index Update
                    await self.vector_updater.update(session, ing_id)

        except Exception as e:
            logger.error(f"[Discovery] Fatal Error during pipeline for '{raw_name}': {e}")
        finally:
            # Release lock
            await self.redis_client.delete(lock_key)
            logger.info(f"[Discovery] Pipeline finished for: {raw_name}")
