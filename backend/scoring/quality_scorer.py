from typing import List, Tuple, Dict
from backend.parser.models import ParsedIngredient
from backend.models.models import Ingredient, RegulatoryStatus
from backend.scoring.models import TIER_WEIGHTS

class QualityScorer:
    @staticmethod
    def calculate(ingredients: List[ParsedIngredient], ing_db_map: Dict[int, Ingredient]) -> Tuple[float, List[str]]:
        """
        Calculates the overall quality of the formulation design.
        Checks active/filler ratios, extreme fragrance load, lack of preservatives (if unexpected),
        and large amounts of unidentified ingredients.
        """
        score = 10.0
        observations = []
        
        total_ing = max(1, len(ingredients))
        unidentified_count = sum(1 for ping in ingredients if not ping.is_identified)
        fragrance_count = 0
        preservative_count = 0
        active_count = 0
        filler_count = 0
        
        high_tier_fragrance = False
        
        for ping in ingredients:
            if ping.ingredient_type == 'fragrance' or 'fragrance' in ping.functions or 'parfum' in ping.raw_text.lower():
                fragrance_count += 1
                if ping.concentration_tier.value in ['high', 'medium_high']:
                    high_tier_fragrance = True
            
            elif ping.ingredient_type == 'preservative':
                preservative_count += 1
                
            elif ping.ingredient_type == 'active':
                active_count += 1
                
            elif ping.ingredient_type == 'filler':
                filler_count += 1

        # 1. Unidentified ratio penalty
        unid_ratio = unidentified_count / total_ing
        if unid_ratio > 0.3:
            score -= 3.0
            observations.append("Warning: More than 30% of ingredients are unidentified.")
        elif unid_ratio > 0.1:
            score -= 1.0
            observations.append("Some ingredients could not be identified.")

        # 2. Fragrance load
        if high_tier_fragrance:
            score -= 2.0
            observations.append("Fragrance is positioned very high in the ingredient list.")
        elif fragrance_count > 3:
            score -= 1.0
            observations.append("Multiple fragrance components present. May increase irritation risk.")

        # 3. Preservatives
        if preservative_count == 0 and total_ing > 5:
            # Not penalized heavily because it might be an anhydrous formula containing only oils
            water_found = any('aqua' in p.raw_text.lower() or 'water' in p.raw_text.lower() for p in ingredients)
            if water_found:
                score -= 1.5
                observations.append("Water is present, but no standard preservatives were clearly identified. Proper storage is crucial.")
        elif preservative_count > 4:
            score -= 1.0
            observations.append("High number of individual preservatives used.")

        # 4. Actives vs Fillers
        if active_count == 0:
            score -= 2.0
            observations.append("Lacks identifiable active cosmetic ingredients. Acts primarily as a basic base.")

        final_score = max(0.0, min(10.0, score))        
        return round(final_score, 1), observations
