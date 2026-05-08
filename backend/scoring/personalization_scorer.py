from typing import List, Tuple, Dict, Any
from backend.parser.models import ParsedIngredient
from backend.scoring.models import TIER_WEIGHTS

class PersonalizationScorer:
    # Comedogenicity scale: 0-5 (0=non-comedogenic, 5=highly comedogenic)
    COMEDO_PENALTIES = {
        0: 0.0,    # Non-comedogenic
        1: 0.0,    # Very low
        2: -0.3,   # Low
        3: -0.8,   # Moderate
        4: -1.5,   # High
        5: -2.5    # Very high
    }
    
    @staticmethod
    def calculate(
        ingredients: List[ParsedIngredient],
        skin_type: str,
        sensitivity: str = "low",
        concerns: List[str] = None,
        allergies: List[str] = None,
        ingredient_data: Dict[int, Dict[str, Any]] = None,
    ) -> Tuple[float, List[str], List[str]]:
        """
        Scores how well the formula suits a specific skin/hair type.
        Uses the pre-fetched `skin_benefits` dict in ParsedIngredient.
        Returns: (score, positives, warnings)

        Note: ``allergies`` no longer impacts the numeric score.  Personal
        allergens are user-context, not a property of the formula, and are
        surfaced via :class:`backend.scoring.restrictions.RestrictionsScorer`
        in a separate response block.  The argument is retained for backward
        compatibility with existing call sites.
        """
        score = 5.0  # Neutral starting point
        positives = []
        warnings = []
        concerns = concerns or []
        # Allergies are intentionally unused here — see docstring.
        _ = allergies
        ingredient_data = ingredient_data or {}

        value_map = {
            "high": 2.0,
            "medium": 1.0,
            "low": 0.5,
            "neutral": 0.0,
            "avoid": -3.0,
        }

        for ping in ingredients:
            raw_lower = ping.raw_text.lower()

            benefit = ping.skin_benefits.get(skin_type)
            if not benefit:
                continue
                
            weight = TIER_WEIGHTS.get(ping.concentration_tier.value, 0.05)
            val = value_map.get(benefit, 0.0)
            
            modifier = val * weight
            score += modifier
            
            if modifier >= 0.5:
                positives.append(ping.raw_text)

            raw_lower = ping.raw_text.lower()
            functions_blob = " ".join(ping.functions or []).lower()

            if sensitivity == "high" and ("fragrance" in functions_blob or "parfum" in raw_lower or "essential oil" in raw_lower):
                score -= 1.2 * weight
            elif sensitivity == "medium" and ("fragrance" in functions_blob or "parfum" in raw_lower):
                score -= 0.6 * weight

            if "acne" in concerns and any(token in raw_lower for token in ["salicylic", "niacinamide", "zinc", "azelaic"]):
                score += 0.8 * weight
            if "dryness" in concerns and any(token in raw_lower for token in ["glycerin", "ceramide", "hyaluron", "squalane", "urea"]):
                score += 0.8 * weight
            if "redness" in concerns and any(token in raw_lower for token in ["centella", "allantoin", "panthenol", "beta glucan"]):
                score += 0.8 * weight
            if "pigmentation" in concerns and any(token in raw_lower for token in ["niacinamide", "tranexamic", "ascorb", "azelaic"]):
                score += 0.8 * weight
            
            # === COMEDOGENICITY ANALYSIS ===
            # Check for oily/acne-prone skin concerns
            if "acne" in concerns or "oiliness" in concerns or skin_type == "oily":
                ing_id = ping.ingredient_id
                if ing_id and ing_id in ingredient_data:
                    comedogenicity = ingredient_data[ing_id].get("comedogenicity")
                    if comedogenicity is not None:
                        penalty = PersonalizationScorer.COMEDO_PENALTIES.get(comedogenicity, 0.0)
                        # Apply penalty scaled by concentration tier
                        comedo_modifier = penalty * weight
                        score += comedo_modifier
                        
                        # Add warning for highly comedogenic ingredients
                        if comedogenicity >= 4:
                            warnings.append(f"⚠️ {ping.raw_text}: высокая комедогенность ({comedogenicity}/5) — может забивать поры")
                        elif comedogenicity >= 3:
                            warnings.append(f"ℹ️ {ping.raw_text}: умеренная комедогенность ({comedogenicity}/5)")

        # Ensure bounds 0-10
        final_score = max(0.0, min(10.0, score))
        return round(final_score, 1), positives, warnings
