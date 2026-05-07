import asyncio
import csv
import logging
import re
import os
import sys

# Ensure backend package can be imported
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')))

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from backend.core.db import AsyncSessionLocal
from backend.models.models import Ingredient, IngredientFunction, IngredientType, RegulatoryStatus

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

COSING_FILE_PATH = os.path.join(os.path.dirname(__file__), '../data/raw/cosing/cosing.csv')

def slugify(text: str) -> str:
    text = str(text).lower()
    text = re.sub(r'[\W_]+', '-', text)
    return text.strip('-')

def map_functions_to_type(functions_str: str) -> IngredientType:
    func_upper = functions_str.upper()
    if 'SURFACTANT' in func_upper or 'CLEANSING' in func_upper:
        return IngredientType.surfactant
    if 'PRESERVATIVE' in func_upper or 'ANTIMICROBIAL' in func_upper:
        return IngredientType.preservative
    if 'EMOLLIENT' in func_upper or 'SKIN CONDITIONING' in func_upper:
        return IngredientType.emollient
    if 'HUMECTANT' in func_upper or 'MOISTURISING' in func_upper:
        return IngredientType.humectant
    if 'EMULSIFYING' in func_upper or 'EMULSION STABILISING' in func_upper:
        return IngredientType.emulsifier
    if 'PERFUMING' in func_upper or 'FRAGRANCE' in func_upper:
        return IngredientType.fragrance
    if 'COLORANT' in func_upper or 'HAIR DYEING' in func_upper:
        return IngredientType.colorant
    if 'UV' in func_upper or 'SUNSCREEN' in func_upper:
        return IngredientType.uv_filter
    if 'ANTIOXIDANT' in func_upper:
        return IngredientType.antioxidant
    
    # Default fallback
    return IngredientType.active

def map_restriction_to_status(restriction_str: str) -> RegulatoryStatus:
    res_upper = str(restriction_str).upper()
    if not res_upper or res_upper == 'NAN':
        return RegulatoryStatus.allowed
    if 'PROHIBITED' in res_upper or 'ANNEX II' in res_upper:
        return RegulatoryStatus.prohibited
    if 'RESTRICTION' in res_upper or 'ANNEX III' in res_upper or 'ANNEX V' in res_upper or 'ANNEX VI' in res_upper:
        return RegulatoryStatus.restricted
    return RegulatoryStatus.allowed

async def ingest_cosing():
    logger.info("Starting CosIng ingestion...")
    if not os.path.exists(COSING_FILE_PATH):
        logger.error(f"CosIng file not found at {COSING_FILE_PATH}. Skipping.")
        return

    added_count = 0
    skipped_count = 0
    conflicts_count = 0

    async with AsyncSessionLocal() as session:
        # Fetch existing INCIs to prevent duplicates faster
        result = await session.execute(select(Ingredient.inci_name))
        existing_incis = {row[0].upper() for row in result.all()}

        with open(COSING_FILE_PATH, mode='r', encoding='utf-8-sig') as f:
            reader = csv.DictReader(f)
            
            # Identify columns (fallbacks in case headers differ slightly)
            fieldnames = [fn.strip().lower() for fn in reader.fieldnames or []]
            inci_col = next((fn for fn in fieldnames if 'inci' in fn), None)
            func_col = next((fn for fn in fieldnames if 'function' in fn), None)
            restr_col = next((fn for fn in fieldnames if 'restriction' in fn or 'annex' in fn), None)

            if not inci_col:
                logger.error("Could not find INCI column in CSV headers. Skipping.")
                return

            for row in reader:
                # Need to lookup values using the original casing from reader.fieldnames via iterating
                row_lower = {k.strip().lower(): v for k, v in row.items() if k}
                inci_name = row_lower.get(inci_col, "").strip()
                functions = row_lower.get(func_col, "") if func_col else ""
                restriction = row_lower.get(restr_col, "") if restr_col else ""

                if not inci_name:
                    skipped_count += 1
                    continue

                if inci_name.upper() in existing_incis:
                    conflicts_count += 1
                    continue

                ingredient_type = map_functions_to_type(functions)
                eu_status = map_restriction_to_status(restriction)
                slug = slugify(inci_name)

                # Ensure slug uniqueness in batch
                # In real scenario, handle potential slug clashes. We trust INCI uniqueness for now.

                new_ingredient = Ingredient(
                    inci_name=inci_name.upper(),
                    slug=slug,
                    ingredient_type=ingredient_type,
                    eu_status=eu_status,
                    data_sources={"cosing": True}
                )

                session.add(new_ingredient)
                
                # We need to flush to get the ID to add functions
                try:
                    await session.flush()
                    
                    if functions:
                        func_list = [f.strip() for f in functions.split(',')]
                        for func in func_list:
                            if func:
                                func_obj = IngredientFunction(
                                    ingredient_id=new_ingredient.id,
                                    function_name=func.capitalize()
                                )
                                session.add(func_obj)
                    
                    existing_incis.add(inci_name.upper())
                    added_count += 1
                except Exception as e:
                    await session.rollback()
                    logger.warning(f"Conflict or error importing {inci_name}: {str(e)}")
                    conflicts_count += 1
                    continue

        await session.commit()

    logger.info(f"CosIng Ingestion Complete. Added: {added_count}, Skipped: {skipped_count}, Conflicts: {conflicts_count}")

if __name__ == "__main__":
    asyncio.run(ingest_cosing())
