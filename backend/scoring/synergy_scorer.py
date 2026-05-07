import itertools
from typing import List, Tuple, Dict
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from backend.parser.models import ParsedIngredient
from backend.models.models import IngredientInteraction, InteractionType, Severity
from backend.scoring.models import TIER_WEIGHTS

class SynergyScorer:
    @staticmethod
    async def calculate(session: AsyncSession, ingredients: List[ParsedIngredient]) -> Tuple[float, List[str], List[str]]:
        """
        Calculates synergy modifiers based on database interaction rules.
        Synergies provide a positive modifier, conflicts provide a negative modifier.
        The modifier is later added to the final scoring equation.
        """
        synergy_modifier = 0.0
        synergies_found = []
        conflicts_found = []
        
        # We need mapping from DB ID to ParsedIngredient to fetch tiers
        valid_ings = [p for p in ingredients if p.ingredient_id]
        if len(valid_ings) < 2:
            return 0.0, [], []
            
        ing_id_map = {p.ingredient_id: p for p in valid_ings}
        ids = list(ing_id_map.keys())
        
        # Ask DB for all interactions where both components are in this formula
        stmt = select(IngredientInteraction).where(
            IngredientInteraction.ingredient_a_id.in_(ids),
            IngredientInteraction.ingredient_b_id.in_(ids)
        )
        
        result = await session.execute(stmt)
        interactions = result.scalars().all()
        
        # deduplicate pairs (DB should enforce a < b, but just in case)
        processed_pairs = set()
        
        severity_value = {
            Severity.strong: 1.0,
            Severity.moderate: 0.5,
            Severity.weak: 0.2
        }

        for interaction in interactions:
            pair_key = tuple(sorted([interaction.ingredient_a_id, interaction.ingredient_b_id]))
            if pair_key in processed_pairs:
                continue
            processed_pairs.add(pair_key)
            
            ing_a = ing_id_map[interaction.ingredient_a_id]
            ing_b = ing_id_map[interaction.ingredient_b_id]
            
            # Modifier scales based on the MAX concentration of the two
            weight_a = TIER_WEIGHTS.get(ing_a.concentration_tier.value, 0.05)
            weight_b = TIER_WEIGHTS.get(ing_b.concentration_tier.value, 0.05)
            max_weight = max(weight_a, weight_b)
            
            base_mod = severity_value.get(interaction.severity, 0.2)
            
            if interaction.interaction_type == InteractionType.synergy:
                mod = base_mod * 2.0 * max_weight # + up to 2.0
                synergy_modifier += mod
                synergies_found.append(f"{ing_a.raw_text} + {ing_b.raw_text}: {interaction.description}")
                
            elif interaction.interaction_type == InteractionType.conflict:
                mod = base_mod * 3.0 * max_weight # - up to 3.0
                synergy_modifier -= mod
                conflicts_found.append(f"Conflict: {ing_a.raw_text} & {ing_b.raw_text} - {interaction.description}")
        
        # Cap modifier
        synergy_modifier = max(-5.0, min(5.0, synergy_modifier))
        return round(synergy_modifier, 2), synergies_found, conflicts_found
