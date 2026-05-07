from backend.parser.models import ConcentrationTier, ParsedIngredient

class PositionAnalyzer:
    @staticmethod
    def analyze(ingredients: list[ParsedIngredient]) -> list[ParsedIngredient]:
        """
        Assigns concentration tiers based on the position in the INCI list.
        Only applies if concentration was not explicitly provided.
        
        Position-based tiers:
        high: 1-5
        medium_high: 6-10
        medium: 11-20
        low: 21-30
        trace: 31+
        """
        for i, ing in enumerate(ingredients):
            # Если концентрация указана явно, не перезаписываем tier
            if ing.concentration is not None:
                continue
                
            pos = i + 1
            if pos <= 5:
                ing.concentration_tier = ConcentrationTier.high
            elif 6 <= pos <= 10:
                ing.concentration_tier = ConcentrationTier.medium_high
            elif 11 <= pos <= 20:
                ing.concentration_tier = ConcentrationTier.medium
            elif 21 <= pos <= 30:
                ing.concentration_tier = ConcentrationTier.low
            else:
                ing.concentration_tier = ConcentrationTier.trace
                
        return ingredients
