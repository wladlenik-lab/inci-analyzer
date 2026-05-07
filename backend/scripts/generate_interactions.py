import asyncio
import json
import logging
import os
import sys
from itertools import combinations
from pydantic import BaseModel, ValidationError
from typing import List

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')))

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import func
from backend.core.db import AsyncSessionLocal
from backend.models.models import Ingredient, IngredientInteraction, InteractionType, Severity
from backend.core.config import settings
from backend.core.ollama_client import ollama_client

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

# Use Ollama for background interaction generation (unlimited, local, free)

class InteractionItem(BaseModel):
    ingredient_a: str
    ingredient_b: str
    interaction_type: str # synergy, conflict, neutral
    severity: str # strong, moderate, weak
    description: str

class InteractionsResponse(BaseModel):
    interactions: List[InteractionItem]

RATE_LIMIT = 3
semaphore = asyncio.Semaphore(RATE_LIMIT)

async def generate_interactions_for_ingredient(session: AsyncSession, base_ingredient: str, candidate_ingredients: List[str]):
    async with semaphore:
        prompt = f"""
        Identify known cosmetic interactions (synergies or conflicts) between "{base_ingredient}" and the following ingredients:
        {", ".join(candidate_ingredients)}
        
        Only report SIGNIFICANT interactions. Omit neutral pairs.
        Provide a JSON object conforming to this schema:
        {{
            "interactions": [
                {{
                    "ingredient_a": "{base_ingredient}",
                    "ingredient_b": "<name from list>",
                    "interaction_type": "synergy" or "conflict",
                    "severity": "strong", "moderate", or "weak",
                    "description": "<short explanation IN RUSSIAN>"
                }}
            ]
        }}
        """

        try:
            # Using Ollama (local model, unlimited, free)
            result = await ollama_client.generate(prompt, response_format="json")
            content = result.get("content", "")
            parsed_data = InteractionsResponse.model_validate_json(content)

            return parsed_data.interactions
        except Exception as e:
            logger.error(f"Error fetching interactions for {base_ingredient}: {e}")
            return []

async def generate_interactions():
    logger.info("Starting Synergy/Conflict Generation with Ollama...")
    logger.info("Make sure Ollama is running locally with model: " + settings.OLLAMA_MODEL)

    async with AsyncSessionLocal() as session:
        # Fetch top 200 ingredients (for mock purpose, just pick first 200 or most known)
        stmt = select(Ingredient.inci_name, Ingredient.id).limit(200)
        result = await session.execute(stmt)
        ing_map = {row[0].upper(): row[1] for row in result.all()}
        
        if len(ing_map) < 2:
            logger.error("Not enough ingredients to find interactions.")
            return
            
        ing_names = list(ing_map.keys())
        
        # We will batch the candidates logically
        # To save tokens, we ask "how does A interact with B, C, D... up to 50"
        tasks = []
        batch_size = 50
        for i, base_ing in enumerate(ing_names):
            # Only check interactions with ingredients after it in the list to avoid duplicate queries
            candidates = ing_names[i+1:]
            for j in range(0, len(candidates), batch_size):
                cand_batch = candidates[j:j+batch_size]
                tasks.append(generate_interactions_for_ingredient(session, base_ing, cand_batch))

        interaction_results = await asyncio.gather(*tasks)
        
        new_interactions = []
        for interactions_list in interaction_results:
            if not interactions_list:
                continue
            for interaction in interactions_list:
                id_a = ing_map.get(interaction.ingredient_a.upper())
                id_b = ing_map.get(interaction.ingredient_b.upper())
                
                if id_a and id_b:
                    # Sort IDs to maintain order / uniqueness constraint
                    ida, idb = min(id_a, id_b), max(id_a, id_b)
                    
                    try:
                        int_type = InteractionType(interaction.interaction_type)
                        severity = Severity(interaction.severity)
                    except ValueError:
                        continue # invalid enum
                    
                    new_interactions.append(IngredientInteraction(
                        ingredient_a_id=ida,
                        ingredient_b_id=idb,
                        interaction_type=int_type,
                        severity=severity,
                        description=interaction.description,
                        source="LLM inference"
                    ))

        # We must ignore duplicates if any constraint is hit. 
        # For bulk_insert with ignoring conflicts we would use a specialized postgres dialect.
        # But here we do simple loop with session.merge or query check.
        # For simplicity, we just add them. Real prod requires UPSERT.
        
        for interaction in new_interactions:
            # Basic duplicate avoidance
            stmt = select(IngredientInteraction).where(
                IngredientInteraction.ingredient_a_id == interaction.ingredient_a_id,
                IngredientInteraction.ingredient_b_id == interaction.ingredient_b_id
            )
            exists = await session.execute(stmt)
            if not exists.scalar_one_or_none():
                session.add(interaction)
                
        await session.commit()

    logger.info("Synergy/Conflict Generation Complete.")

if __name__ == "__main__":
    asyncio.run(generate_interactions())
