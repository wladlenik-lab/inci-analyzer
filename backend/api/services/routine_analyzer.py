from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from backend.models.models import Routine, RoutineProduct, CosmeticProduct, IngredientInteraction, InteractionType, Ingredient
import json

class RoutineAnalyzer:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def analyze(self, routine: Routine) -> dict:
        result = {
            "routine_id": routine.id,
            "routine_name": routine.name,
            "products": [],
            "duplicates": [],
            "conflicts": [],
            "synergies": [],
            "warnings": [],
            "recommendations": []
        }
        
        # Load products in order
        products = routine.products
        
        if not products:
            result["warnings"].append("Рутина пуста. Добавьте продукты для анализа.")
            return result
            
        all_ingredients = {}  # INCI name -> List of product names
        product_details = []
        
        for rp in products:
            product = rp.product
            product_details.append({
                "id": product.id,
                "name": product.name,
                "brand": product.brand,
                "step": rp.step_order
            })
            
            # Parse INCI if available
            if product.analysis_id:
                # We should ideally fetch the analysis data, but for simplicity we assume inci_text or parsed data is available
                # If inci_text is available, we'll do a simple split. In a real scenario, we'd use INCINormalizer
                pass
                
            if product.inci_text:
                ingredients = [i.strip().lower() for i in product.inci_text.split(',')]
                for ing in ingredients:
                    if ing not in all_ingredients:
                        all_ingredients[ing] = []
                    all_ingredients[ing].append(product.name)
                    
        result["products"] = product_details
        
        # 1. Check Duplicates
        for ing, p_list in all_ingredients.items():
            if len(p_list) > 1:
                # Filter out common safe ingredients like water, glycerin, etc.
                if ing not in ['aqua', 'water', 'glycerin', 'butylene glycol']:
                    result["duplicates"].append({
                        "ingredient": ing,
                        "products": p_list,
                        "message": f"Ингредиент '{ing}' найден в {len(p_list)} продуктах. Убедитесь, что это не приведет к раздражению."
                    })
                    
        # 2. Check Conflicts and Synergies
        # This requires querying IngredientInteraction. For simplicity, we'll simulate basic rules if DB is empty
        # Get all ingredient names
        ing_names = list(all_ingredients.keys())
        
        # Find DB ingredients matching the names
        if ing_names:
            stmt = select(Ingredient).where(Ingredient.inci_name.in_(ing_names))
            db_ings_result = await self.db.execute(stmt)
            db_ings = db_ings_result.scalars().all()
            
            ing_id_map = {ing.inci_name.lower(): ing.id for ing in db_ings}
            db_ing_ids = list(ing_id_map.values())
            
            if db_ing_ids:
                # Query interactions
                stmt_interactions = select(IngredientInteraction).where(
                    IngredientInteraction.ingredient_a_id.in_(db_ing_ids),
                    IngredientInteraction.ingredient_b_id.in_(db_ing_ids)
                )
                interactions_result = await self.db.execute(stmt_interactions)
                interactions = interactions_result.scalars().all()
                
                for interaction in interactions:
                    ing_a_name = next((k for k, v in ing_id_map.items() if v == interaction.ingredient_a_id), "Unknown")
                    ing_b_name = next((k for k, v in ing_id_map.items() if v == interaction.ingredient_b_id), "Unknown")
                    
                    p_a = all_ingredients.get(ing_a_name, ["Unknown Product"])[0]
                    p_b = all_ingredients.get(ing_b_name, ["Unknown Product"])[0]
                    
                    if p_a != p_b: # Only report interactions between different products
                        item = {
                            "ingredient_a": ing_a_name,
                            "ingredient_b": ing_b_name,
                            "product_a": p_a,
                            "product_b": p_b,
                            "description": interaction.description,
                            "severity": interaction.severity
                        }
                        
                        if interaction.interaction_type == InteractionType.conflict:
                            result["conflicts"].append(item)
                        elif interaction.interaction_type == InteractionType.synergy:
                            result["synergies"].append(item)
                            
        # Add some hardcoded basic rules if no interactions found in DB
        if not result["conflicts"] and not result["synergies"]:
            has_retinol = any('retinol' in ing for ing in ing_names)
            has_aha = any('glycolic acid' in ing or 'lactic acid' in ing for ing in ing_names)
            has_bha = any('salicylic acid' in ing for ing in ing_names)
            has_niacinamide = any('niacinamide' in ing for ing in ing_names)
            has_vit_c = any('ascorbic acid' in ing for ing in ing_names)
            
            if has_retinol and (has_aha or has_bha):
                result["conflicts"].append({
                    "description": "Использование ретинола вместе с кислотами (AHA/BHA) может вызвать сильное раздражение кожи.",
                    "severity": "strong"
                })
                
            if has_niacinamide and has_retinol:
                result["synergies"].append({
                    "description": "Ниацинамид успокаивает кожу и уменьшает раздражение от ретинола. Отличная комбинация!",
                    "severity": "strong"
                })
                
        # 3. Recommendations
        # Basic logic based on routine type
        if routine.routine_type == "morning" and not any("sunscreen" in p.name.lower() or "spf" in p.name.lower() for p in products):
            result["warnings"].append("В утренней рутине отсутствует солнцезащитное средство (SPF).")
            
        if routine.routine_type == "evening" and not any("cleanser" in p.name.lower() or "очищение" in p.name.lower() for p in products):
            result["warnings"].append("В вечерней рутине отсутствует этап очищения кожи.")
            
        return result