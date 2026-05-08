from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field

from backend.scoring.restrictions import RestrictionsBlock


class ScoringResult(BaseModel):
    # ── Core scores ──────────────────────────────────────────────────────────
    final_score: float
    safety_score: float
    efficacy_score: float
    quality_score: float
    synergy_modifier: float
    personalization_score: Optional[float] = None
    product_fit_score: Optional[float] = None

    # ── Ingredient flags ─────────────────────────────────────────────────────
    safety_flags: List[str]
    key_actives_found: List[str]
    quality_observations: List[str]
    synergies_found: List[str]
    conflicts_found: List[str]
    top_positive_ingredients: List[str]
    top_concerns: List[str]
    product_fit_observations: List[str] = Field(default_factory=list)
    comedogenicity_warnings: List[str] = Field(default_factory=list)

    # ── Marketing dose detection ──────────────────────────────────────────────
    # Ingredients whose concentration_tier == "trace" (positioned 31+, or explicit <0.1%)
    # These are cosmetically insignificant but often used on the label for marketing claims.
    marketing_ingredients: List[str] = Field(
        default_factory=list,
        description="Ingredient names present only in trace / label-only amounts",
    )
    marketing_dose_count: int = Field(
        default=0,
        description="How many ingredients are in marketing (trace) doses",
    )

    # ── Structured report (new micro-report format) ───────────────────────────
    # Set by AnalysisReportGenerator; None until LLM call completes.
    structured_report: Optional[Dict[str, Any]] = Field(
        default=None,
        description="New structured micro-report: flash_verdict, findings, skin_match, conclusion",
    )

    # ── Personal-context restrictions ─────────────────────────────────────────
    # Pregnancy / allergy hits are *user-specific* constraints, not properties
    # of the formula.  They are surfaced separately so the numeric score keeps
    # describing the product, while the UI can prominently render the
    # restrictions for the user that triggered them.
    restrictions: Optional[RestrictionsBlock] = Field(
        default=None,
        description="User-context restrictions (pregnancy, allergies). Excluded from final_score.",
    )


# ── Concentration tier → scoring weight ──────────────────────────────────────
TIER_WEIGHTS: Dict[str, float] = {
    "high": 1.00,  # Top-5, clearly dominant ingredient
    "medium_high": 0.70,  # Positions 6-10, still meaningful
    "medium": 0.40,  # Positions 11-20, present but secondary
    "low": 0.20,  # Positions 21-30, supportive role
    "trace": 0.02,  # 31+ — effectively label decoration
}
