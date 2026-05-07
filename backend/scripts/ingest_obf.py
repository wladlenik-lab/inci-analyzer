import asyncio
import json
import logging
import re
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')))

from rapidfuzz import fuzz, process
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from backend.core.db import AsyncSessionLocal
from backend.models.models import Ingredient, IngredientAlias, AliasType

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

OBF_FILE_PATH = os.path.join(os.path.dirname(__file__), '../data/raw/obf/openbeautyfacts.jsonl')
BATCH_SIZE = 1000

def extract_ingredients(ingredients_text: str) -> list[str]:
    if not ingredients_text:
        return []
    # Simplified splitting. True parser would account for nested parentheses.
    parts = re.split(r',|/| - ', ingredients_text)
    cleaned = []
    for part in parts:
        part = part.strip().strip('.')
        # Remove percentage if present
        part = re.sub(r'\d+(\.\d+)?\s*%', '', part).strip()
        if len(part) > 3:
            cleaned.append(part)
    return cleaned

async def ingest_obf():
    logger.info("Starting Open Beauty Facts ingestion...")
    if not os.path.exists(OBF_FILE_PATH):
        logger.error(f"OBF file not found at {OBF_FILE_PATH}. Skipping.")
        return

    async with AsyncSessionLocal() as session:
        # Load ingredients into memory for fast fuzzy matching
        result = await session.execute(select(Ingredient.id, Ingredient.inci_name))
        db_ingredients = {row[1].upper(): row[0] for row in result.all()}
        
        # Pre-load known aliases to avoid duplicates
        result_aliases = await session.execute(select(IngredientAlias.alias))
        known_aliases = {row[0].upper() for row in result_aliases.all()}

    if not db_ingredients:
        logger.error("No ingredients in DB to match against. Please run CosIng ingestion first.")
        return

    inci_names_list = list(db_ingredients.keys())
    
    aliases_to_add = []
    processed_lines = 0

    async with AsyncSessionLocal() as session:
        with open(OBF_FILE_PATH, 'r', encoding='utf-8') as f:
            for line in f:
                try:
                    product = json.loads(line)
                    ingredients_text = product.get('ingredients_text', '')
                    raw_parts = extract_ingredients(ingredients_text)
                    
                    for raw_name in raw_parts:
                        raw_upper = raw_name.upper()
                        
                        # Exact match: it's not a new alias, it's just the INCI
                        if raw_upper in db_ingredients:
                            continue
                        
                        # Already learned as alias
                        if raw_upper in known_aliases:
                            continue
                        
                        # Fuzzy match
                        match = process.extractOne(raw_upper, inci_names_list, scorer=fuzz.WRatio)
                        if match and match[1] >= 90:  # 90% confidence threshold
                            matched_inci = match[0]
                            ingredient_id = db_ingredients[matched_inci]
                            
                            aliases_to_add.append(
                                IngredientAlias(
                                    ingredient_id=ingredient_id,
                                    alias=raw_name,
                                    language="unknown",
                                    alias_type=AliasType.common_name
                                )
                            )
                            known_aliases.add(raw_upper)
                            
                except json.JSONDecodeError:
                    continue

                processed_lines += 1
                
                # Batch processing
                if len(aliases_to_add) >= BATCH_SIZE:
                    session.add_all(aliases_to_add)
                    await session.commit()
                    logger.info(f"Inserted {len(aliases_to_add)} aliases. Processed {processed_lines} lines.")
                    aliases_to_add = []

        if aliases_to_add:
            session.add_all(aliases_to_add)
            await session.commit()
            logger.info(f"Inserted {len(aliases_to_add)} aliases.")

    logger.info("Open Beauty Facts Ingestion Complete.")

if __name__ == "__main__":
    asyncio.run(ingest_obf())
