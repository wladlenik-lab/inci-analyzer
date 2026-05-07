import logging
import json
from typing import List
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import or_
import redis.asyncio as redis
from backend.core.config import settings
from backend.models.models import Ingredient, IngredientInteraction, InteractionType, Severity
from rapidfuzz import process, fuzz

logger = logging.getLogger(__name__)

class InteractionMapper:
    def __init__(self):
        self.redis_client = redis.from_url(settings.REDIS_URL, decode_responses=True)
    
    async def process_interactions(self, session: AsyncSession, new_ingredient_id: int, new_inci_name: str, synergies: List[str], conflicts: List[str]):
        """
        Maps known synergies/conflicts to existing DB ingredients.
        If target ingredient doesn't exist yet, saves it as deferred in Redis.
        """
        logger.info(f"Mapping interactions for {new_inci_name}")
        
        # 1. Fetch all existing INCI names for mapping
        stmt = select(Ingredient.id, Ingredient.inci_name)
        res = await session.execute(stmt)
        existing_ingredients = {row.inci_name.lower(): row.id for row in res.all()}
        inci_list = list(existing_ingredients.keys())
        
        if not inci_list:
            return

        await self._map_and_store(session, new_ingredient_id, new_inci_name, synergies, InteractionType.synergy, existing_ingredients, inci_list)
        await self._map_and_store(session, new_ingredient_id, new_inci_name, conflicts, InteractionType.conflict, existing_ingredients, inci_list)
        
        # 2. Check Redis for deferred interactions waiting for THIS new ingredient
        deferred_key = f"deferred_interaction:{new_inci_name.lower().strip()}"
        deferred_matches = await self.redis_client.smembers(deferred_key)
        
        if deferred_matches:
            logger.info(f"Resolving {len(deferred_matches)} deferred interactions for {new_inci_name}")
            for def_data_str in deferred_matches:
                try:
                    def_data = json.loads(def_data_str)
                    target_id = def_data["source_id"]
                    i_type = InteractionType(def_data["interaction_type"])
                    
                    # Create the interaction in DB
                    interaction = IngredientInteraction(
                        ingredient_a_id=target_id,
                        ingredient_b_id=new_ingredient_id,
                        interaction_type=i_type,
                        severity=Severity.moderate, # Default assumption for auto-mapped
                        source="Auto-resolved deferred interaction"
                    )
                    session.add(interaction)
                except Exception as e:
                    logger.error(f"Failed to resolve deferred interaction: {e}")
            
            # Clean up the key after processing
            await self.redis_client.delete(deferred_key)
            await session.commit()
            
    async def _map_and_store(self, session: AsyncSession, source_id: int, source_name: str, targets: List[str], i_type: InteractionType, existing_map: dict, inci_list: list):
        for target in targets:
            if not target:
                continue
                
            # Fuzzy match target against DB
            match = process.extractOne(target.lower(), inci_list, scorer=fuzz.token_sort_ratio)
            
            if match and match[1] > 90:
                # We found a match in DB
                target_inci = match[0]
                target_id = existing_map[target_inci]
                
                # Check if interaction already exists to avoid Unique Constraint violation
                check_stmt = select(IngredientInteraction).where(
                    or_(
                        (IngredientInteraction.ingredient_a_id == source_id) & (IngredientInteraction.ingredient_b_id == target_id),
                        (IngredientInteraction.ingredient_a_id == target_id) & (IngredientInteraction.ingredient_b_id == source_id)
                    )
                )
                existing = await session.execute(check_stmt)
                if not existing.scalars().first():
                    # Insert
                    interaction = IngredientInteraction(
                        ingredient_a_id=source_id,
                        ingredient_b_id=target_id,
                        interaction_type=i_type,
                        severity=Severity.moderate,
                        source="LLM Auto-Discovery"
                    )
                    session.add(interaction)
            else:
                # Target not in DB, push to Redis deferred queue
                # Convert to slug-like string for Redis key
                clean_target = target.lower().strip()
                redis_key = f"deferred_interaction:{clean_target}"
                payload = json.dumps({
                    "source_id": source_id,
                    "interaction_type": i_type.value
                })
                await self.redis_client.sadd(redis_key, payload)
                # Keep it for a month
                await self.redis_client.expire(redis_key, 60*60*24*30)
