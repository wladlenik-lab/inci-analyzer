from typing import List, Tuple, Dict
from backend.parser.models import ParsedIngredient
from backend.models.models import Ingredient, RegulatoryStatus
from backend.scoring.models import TIER_WEIGHTS

class SafetyScorer:
    PREGNANCY_FLAGS = [
        "retinol", "retinoic acid", "retinyl", "tretinoin", "adapalene", "isotretinoin", "bakuchiol",
        "salicylic acid", "salix alba", "bha",
        "hydroquinone", "arbutin",
        "formaldehyde", "dmdm hydantoin", "diazolidinyl urea", "imidazolidinyl urea", "quaternium-15",
        "phthalate", "diethyl phthalate", "oxybenzone", "benzophenone", "octinoxate"
    ]

    @staticmethod
    def is_pregnancy_flagged(raw_text: str, inci_name: str = "") -> bool:
        raw_lower = (raw_text or "").lower()
        inci_lower = (inci_name or "").lower()
        return any(flag in raw_lower or flag in inci_lower for flag in SafetyScorer.PREGNANCY_FLAGS)

    @staticmethod
    def calculate(
        ingredients: List[ParsedIngredient],
        ing_db_map: Dict[int, Ingredient],
        is_pregnant: bool = False,
        strict_mode: bool = False
    ) -> Tuple[float, List[str], List[str]]:
        """
        Calculates safety score based on regulatory status, EWG score, and general safety score,
        weighted by concentration tier.
        Starts at 10.0, subtracts penalties. Cannot drop below 0.
        """
        score = 10.0
        flags = []
        concerns = []
        
        strict_penalty_multiplier = 1.25 if strict_mode else 1.0

        for ping in ingredients:
            weight = TIER_WEIGHTS.get(ping.concentration_tier.value, 0.05)
            db_ing = ing_db_map.get(ping.ingredient_id) if ping.ingredient_id else None
            
            penalty = 0.0
            
            # EU Status check
            if db_ing and db_ing.eu_status == RegulatoryStatus.prohibited:
                penalty += 5.0
                flags.append(f"{ping.raw_text} is prohibited in the EU.")
                if ping.raw_text not in concerns:
                    concerns.append(ping.raw_text)
            elif db_ing and db_ing.eu_status == RegulatoryStatus.restricted:
                penalty += 1.0 * weight
                flags.append(f"{ping.raw_text} is restricted in the EU (check concentration).")

            # General Safety Score (0-10, 10 is best)
            if db_ing and db_ing.safety_score is not None and db_ing.safety_score < 7.0:
                # E.g. score of 4 means (10-4) = 6 * 0.3 * weight
                penalty += (10.0 - db_ing.safety_score) * 0.3 * weight

            # EWG Score (1-10, 10 is worst); strict mode lowers tolerance threshold.
            ewg_threshold = 6 if strict_mode else 7
            if ping.ewg_score and ping.ewg_score >= ewg_threshold:
                penalty += (ping.ewg_score - 5) * 0.4 * weight
                flags.append(f"{ping.raw_text} has high EWG hazard score ({ping.ewg_score}).")
                if ping.raw_text not in concerns:
                    concerns.append(ping.raw_text)

            # Strict mode penalizes unidentified ingredients in meaningful concentration.
            if strict_mode and not ping.is_identified and ping.concentration_tier.value in ("high", "medium_high", "medium"):
                penalty += 0.8 * weight
                flags.append(f"Strict mode: {ping.raw_text} is unidentified in a meaningful concentration.")
                if ping.raw_text not in concerns:
                    concerns.append(ping.raw_text)
                    
            # Check Pregnancy Flags
            if is_pregnant:
                inci_name = db_ing.inci_name if db_ing else ping.inci_name or ""
                is_flagged = SafetyScorer.is_pregnancy_flagged(ping.raw_text, inci_name)
                if is_flagged:
                    penalty += 10.0  # Instant critical failure
                    msg = f"КРИТИЧНО ПРИ БЕРЕМЕННОСТИ: {ping.raw_text} противопоказан."
                    flags.append(msg)
                    if msg not in concerns:
                        # Prepend to make it highly visible
                        concerns.insert(0, msg)

            # Apply final penalty for this ingredient
            if penalty > 0:
                score -= penalty * strict_penalty_multiplier
                if penalty >= 2.0 and not is_pregnant and ping.raw_text not in concerns:
                    concerns.append(ping.raw_text)
                    
        final_score = max(0.0, min(10.0, score))
        if is_pregnant and any("БЕРЕМЕННОСТИ" in c for c in concerns):
            final_score = 0.0 # Force 0 if critical pregnancy flag hit
            
        return round(final_score, 1), flags, concerns
