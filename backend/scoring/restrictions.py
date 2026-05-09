"""Restrictions block — user-context warnings surfaced outside of the numeric score.

Pregnancy flags and personal allergies describe constraints that are specific to
the user, not properties of the formula itself.  Mixing them into the
``final_score`` produces misleading verdicts (e.g. an otherwise excellent serum
collapsing to 0.0 only because the user is pregnant).  Instead we expose them
as a separate ``RestrictionsBlock`` that the UI can render alongside the score.
"""

from __future__ import annotations

from typing import Dict, List, Optional

from pydantic import BaseModel, Field

from backend.models.models import Ingredient
from backend.parser.models import ParsedIngredient
# Removed to avoid circular import


class RestrictionItem(BaseModel):
    """An ingredient that triggers a user-context restriction."""

    category: str  # "pregnancy" | "allergy"
    severity: str  # "critical" | "warning"
    ingredient_raw: str
    inci_name: Optional[str] = None
    message: str


class RestrictionsBlock(BaseModel):
    """Personal context restrictions surfaced separately from the score."""

    pregnancy: List[RestrictionItem] = Field(default_factory=list)
    allergies: List[RestrictionItem] = Field(default_factory=list)
    has_critical: bool = False


class RestrictionsScorer:
    """Detect ingredients that match the user's pregnancy / allergy context."""

    @staticmethod
    def detect(
        ingredients: List[ParsedIngredient],
        ing_db_map: Dict[int, Ingredient],
        is_pregnant: bool = False,
        allergies: Optional[List[str]] = None,
    ) -> RestrictionsBlock:
        from backend.scoring.safety_scorer import SafetyScorer
        block = RestrictionsBlock()
        normalized_allergies = [
            a.lower().strip() for a in (allergies or []) if a and a.strip()
        ]

        # Dedupe per (ingredient, allergen).  Pregnancy uses (raw, inci) since
        # the same ingredient can appear in different normalisation forms.
        seen_pregnancy: set[tuple[str, str]] = set()
        seen_allergy: set[tuple[str, str]] = set()

        for ping in ingredients:
            db_ing = (
                ing_db_map.get(ping.ingredient_id) if ping.ingredient_id else None
            )
            inci_name = (db_ing.inci_name if db_ing else (ping.inci_name or "")) or ""
            raw_text = ping.raw_text or ""
            raw_lower = raw_text.lower()
            inci_lower = inci_name.lower()

            if is_pregnant and SafetyScorer.is_pregnancy_flagged(raw_text, inci_name):
                preg_key = (raw_lower, inci_lower)
                if preg_key not in seen_pregnancy:
                    seen_pregnancy.add(preg_key)
                    block.pregnancy.append(
                        RestrictionItem(
                            category="pregnancy",
                            severity="critical",
                            ingredient_raw=raw_text,
                            inci_name=inci_name or None,
                            message=(
                                f"При беременности рекомендуется избегать: {raw_text}."
                            ),
                        )
                    )

            if normalized_allergies and (raw_lower or inci_lower):
                for allergen in normalized_allergies:
                    if not allergen:
                        continue
                    if allergen in raw_lower or (
                        inci_lower and allergen in inci_lower
                    ):
                        allergy_key = (raw_lower, allergen)
                        if allergy_key in seen_allergy:
                            continue
                        seen_allergy.add(allergy_key)
                        block.allergies.append(
                            RestrictionItem(
                                category="allergy",
                                severity="critical",
                                ingredient_raw=raw_text,
                                inci_name=inci_name or None,
                                message=(
                                    "В составе обнаружен аллерген из вашего "
                                    f"профиля: {raw_text}."
                                ),
                            )
                        )
                        # One allergen hit per ingredient is enough — avoid
                        # flooding the block with overlapping entries (e.g.
                        # "fragrance" + "parfum" both matching).
                        break

        block.has_critical = bool(block.pregnancy or block.allergies)
        return block
