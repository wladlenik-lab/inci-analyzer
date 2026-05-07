import asyncio
import csv
import logging
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')))

from rapidfuzz import fuzz, process
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from backend.core.db import AsyncSessionLocal
from backend.models.models import Ingredient

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

EWG_FILE_PATH = os.path.join(os.path.dirname(__file__), '../data/raw/ewg/ewg.csv')

async def ingest_ewg():
    logger.info("Starting EWG data ingestion...")
    if not os.path.exists(EWG_FILE_PATH):
        logger.error(f"EWG file not found at {EWG_FILE_PATH}. Skipping.")
        return

    updated_count = 0
    not_matched_count = 0

    async with AsyncSessionLocal() as session:
        # Load ingredients
        result = await session.execute(select(Ingredient.id, Ingredient.inci_name))
        db_ingredients = {row[1].upper(): row[0] for row in result.all()}
        inci_names_list = list(db_ingredients.keys())

        if not db_ingredients:
            logger.error("No ingredients to update. Run CosIng ingestion first.")
            return

        with open(EWG_FILE_PATH, mode='r', encoding='utf-8-sig') as f:
            reader = csv.DictReader(f)
            
            for row in reader:
                ingredient_name = row.get("ingredient_name", "").strip().upper()
                ewg_score_raw = row.get("ewg_score", "").strip()

                if not ingredient_name or not ewg_score_raw.isdigit():
                    continue
                
                ewg_score = int(ewg_score_raw)

                # Exactly match
                matched_id = None
                if ingredient_name in db_ingredients:
                    matched_id = db_ingredients[ingredient_name]
                else:
                    # Fuzzy match
                    match = process.extractOne(ingredient_name, inci_names_list, scorer=fuzz.token_sort_ratio)
                    if match and match[1] >= 85: # Threshold for EWG might need tuning
                        matched_id = db_ingredients[match[0]]

                if matched_id:
                    # Update ingredient
                    stmt = select(Ingredient).where(Ingredient.id == matched_id)
                    ing_result = await session.execute(stmt)
                    ingredient_obj = ing_result.scalar_one()
                    ingredient_obj.ewg_score = ewg_score
                    updated_count += 1
                else:
                    not_matched_count += 1
        
        await session.commit()
    
    match_percentage = (updated_count / (updated_count + not_matched_count)) * 100 if (updated_count + not_matched_count) > 0 else 0
    logger.info(f"EWG Ingestion Complete. Updated: {updated_count}, Not Matched: {not_matched_count}. Match rate: {match_percentage:.2f}%")

if __name__ == "__main__":
    asyncio.run(ingest_ewg())
