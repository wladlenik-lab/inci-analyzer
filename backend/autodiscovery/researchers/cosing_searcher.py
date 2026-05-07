import logging
from typing import Dict, Any
from rapidfuzz import process, fuzz
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from backend.models.models import Ingredient

logger = logging.getLogger(__name__)

class CosIngSearcher:
    """
    Simulates a lookup into the CosIng database dataset. 
    Since our ingestion already populated the Ingredients table with CosIng data,
    we do a fuzzy search directly on our own DB to see if the parser missed it 
    due to heavy typos or alternative naming conventions.
    """
    
    async def search(self, ingredient_name: str, session: AsyncSession) -> Dict[str, Any]:
        result = {}
        try:
            # Fetch all INCI names and Aliases to do a rapidfuzz match
            # In a true massive DB, you would use Trigram indexes (pg_trgm) via SQL
            stmt = select(Ingredient.id, Ingredient.inci_name, Ingredient.eu_status, Ingredient.ingredient_type)
            # Pre-filter: only items that actually have cosing data or are official
            db_res = await session.execute(stmt)
            ingredients = db_res.all()
            
            names = [ing.inci_name for ing in ingredients]
            
            if not names:
                return result
                
            # Perform fuzzy match
            best_match = process.extractOne(ingredient_name.lower(), [n.lower() for n in names], scorer=fuzz.token_sort_ratio)
            
            if best_match and best_match[1] > 85:
                idx = best_match[2]
                matched_ing = ingredients[idx]
                
                result["matched_inci_name"] = matched_ing.inci_name
                result["eu_status"] = matched_ing.eu_status.value if matched_ing.eu_status else None
                result["ingredient_type"] = matched_ing.ingredient_type.value if matched_ing.ingredient_type else None
                result["cosing_fuzzy_score"] = best_match[1]
                
        except Exception as e:
            logger.error(f"CosIng Searcher error for {ingredient_name}: {e}")
            
        return result
