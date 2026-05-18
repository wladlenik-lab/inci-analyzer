import argparse
import asyncio
import logging
from datetime import datetime
import redis.asyncio as redis
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.orm import selectinload

import sys
import os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')))

from backend.core.db import AsyncSessionLocal
from backend.core.config import settings
from backend.models.models import Ingredient
from backend.vector_db.embedding_generator import EmbeddingGenerator

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

BATCH_SIZE = 100
LAST_INDEX_KEY = "pgvector:last_index_time"

async def format_ingredient_text(ing: Ingredient) -> str:
    """Formats the ingredient record into a semantic text payload."""
    names = [ing.inci_name]
    if hasattr(ing, 'aliases') and ing.aliases:
        names.extend([alias.alias for alias in ing.aliases])
        
    functions = []
    if hasattr(ing, 'functions') and ing.functions:
        functions = [f.function_name for f in ing.functions]
        
    parts = []
    parts.append(f"INCI Name: {ing.inci_name}.")
    if len(names) > 1:
        parts.append(f"Synonyms: {', '.join(names[1:])}.")
    if functions:
        parts.append(f"Functions: {', '.join(functions)}.")
    if getattr(ing, 'description', None):
        parts.append(f"Description: {ing.description}")
        
    return " ".join(parts)

async def index_ingredients(mode: str = "full"):
    logger.info(f"Starting Vector Indexing in {mode} mode.")
    redis_client = redis.from_url(settings.REDIS_URL, decode_responses=True)
    
    last_index_str = await redis_client.get(LAST_INDEX_KEY)
    last_index_time = datetime.fromisoformat(last_index_str) if last_index_str and mode == "incremental" else None

    async with AsyncSessionLocal() as session:
        stmt = select(Ingredient).options(
            selectinload(Ingredient.aliases),
            selectinload(Ingredient.functions)
        )
        
        if mode == "incremental" and last_index_time:
            stmt = stmt.where(Ingredient.updated_at > last_index_time)
            logger.info(f"Fetching records updated after {last_index_time}")
            
        result = await session.execute(stmt)
        ingredients_to_index = result.scalars().all()
        
    total = len(ingredients_to_index)
    if total == 0:
        logger.info("No new or updated ingredients to index.")
        return

    logger.info(f"Found {total} ingredients to index.")
    
    current_time = datetime.utcnow().isoformat()
    processed = 0
    
    for i in range(0, total, BATCH_SIZE):
        batch = ingredients_to_index[i:i + BATCH_SIZE]
        
        ids = [str(ing.id) for ing in batch]
        texts = [await format_ingredient_text(ing) for ing in batch]
        metadatas = [
            {
                "ingredient_id": ing.id,
                "inci_name": ing.inci_name,
                "ingredient_type": ing.ingredient_type.value if ing.ingredient_type else "unknown",
                "safety_score": float(ing.safety_score) if ing.safety_score is not None else -1.0
            }
            for ing in batch
        ]
        
        # Request Embeddings
        try:
            embeddings = await EmbeddingGenerator.generate_embeddings(texts)
            
            # Save into pgvector
            async with AsyncSessionLocal() as write_session:
                for ing, embedding in zip(batch, embeddings):
                    stmt = select(Ingredient).where(Ingredient.id == ing.id)
                    res = await write_session.execute(stmt)
                    db_ing = res.scalar_one()
                    db_ing.embedding = embedding
                await write_session.commit()
            
            processed += len(batch)
            logger.info(f"Indexed {processed}/{total} ingredients.")
            
        except Exception as e:
            logger.error(f"Error indexing batch {i} to {i + BATCH_SIZE}: {e}")
            break

    # Update last index time on success
    await redis_client.set(LAST_INDEX_KEY, current_time)
    logger.info("Indexing Complete.")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="pgvector Ingredient Embedding Indexer")
    parser.add_argument("--mode", choices=["full", "incremental"], default="full", help="Indexing mode: full or incremental")
    args = parser.parse_args()
    
    asyncio.run(index_ingredients(mode=args.mode))
