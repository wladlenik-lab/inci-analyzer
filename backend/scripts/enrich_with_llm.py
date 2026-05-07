import asyncio
import json
import logging
import os
import sys
from pydantic import BaseModel, ValidationError
from typing import Optional

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')))

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from backend.core.db import AsyncSessionLocal
from backend.models.models import Ingredient, EvidenceLevel
from backend.core.config import settings
from backend.core.ollama_client import ollama_client

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

# Use Ollama for background LLM enrichment (unlimited, local, free)

class LLMIngredientEnrichment(BaseModel):
    safety_score: float
    comedogenicity: int
    irritancy_score: float
    evidence_level: str
    description: str

RATE_LIMIT = 5  # Max concurrent requests
semaphore = asyncio.Semaphore(RATE_LIMIT)

async def enrich_single_ingredient(session: AsyncSession, ingredient: Ingredient):
    async with semaphore:
        prompt = f"""
        Provide detailed cosmetic analysis for the ingredient: {ingredient.inci_name}.
        Respond exclusively in valid JSON corresponding to the following schema:
        {{
            "safety_score": float (0-10, where 10 is absolute safely),
            "comedogenicity": int (0-5, where 0 is non-comedogenic),
            "irritancy_score": float (0-5, where 0 is non-irritating),
            "evidence_level": string ("strong", "moderate", "weak", "none"),
            "description": string (short description of the ingredient and its benefits/dangers IN RUSSIAN language)
        }}
        """

        try:
            # Using Ollama (local model, unlimited, free)
            result = await ollama_client.generate(prompt, response_format="json")
            content = result.get("content", "")
            parsed_data = LLMIngredientEnrichment.model_validate_json(content)

            # Update ingredient
            ingredient.safety_score = parsed_data.safety_score
            ingredient.comedogenicity = parsed_data.comedogenicity
            ingredient.irritancy_score = parsed_data.irritancy_score
            ingredient.evidence_level = EvidenceLevel(parsed_data.evidence_level)
            ingredient.description = parsed_data.description
            ingredient.is_verified = False  # Mark for manual review

            session.add(ingredient)
            logger.info(f"Successfully enriched: {ingredient.inci_name}")
            
        except ValidationError as ve:
            logger.error(f"Validation error for {ingredient.inci_name}: {ve}")
        except Exception as e:
            logger.error(f"Error calling LLM for {ingredient.inci_name}: {e}")

async def enrich_with_llm():
    logger.info("Starting LLM Enrichment with Ollama...")
    logger.info("Make sure Ollama is running locally with model: " + settings.OLLAMA_MODEL)

    async with AsyncSessionLocal() as session:
        # Select ingredients with mostly empty fields
        # Using a simplistic approach: if safety_score is null, assume it needs enrichment.
        stmt = select(Ingredient).where(Ingredient.safety_score.is_(None)).limit(100) # Process in chunks
        result = await session.execute(stmt)
        ingredients_to_enrich = result.scalars().all()

        if not ingredients_to_enrich:
            logger.info("No ingredients need enrichment at this time.")
            return

        logger.info(f"Found {len(ingredients_to_enrich)} ingredients to enrich.")

        tasks = [enrich_single_ingredient(session, ing) for ing in ingredients_to_enrich]
        await asyncio.gather(*tasks)

        await session.commit()
    logger.info("LLM Enrichment Complete.")

if __name__ == "__main__":
    asyncio.run(enrich_with_llm())
