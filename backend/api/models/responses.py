from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field

from backend.scoring.restrictions import RestrictionsBlock


class ProductTypeResponse(BaseModel):
    id: int
    name: str
    category: str
    is_rinse_off: bool


class ScoreBreakdownItem(BaseModel):
    id: str
    title: str
    score: float
    impact: str
    summary: str


class AlternativeBlueprint(BaseModel):
    title: str
    why: str
    traits: List[str]


class AnalysisResponse(BaseModel):
    # ── Identity ──────────────────────────────────────────────────────────────
    analysis_id: int
    final_score: float
    score_label: str  # Отлично / Хорошо / Удовлетворительно / Плохо

    # ── Ingredient counts ─────────────────────────────────────────────────────
    parsed_ingredients_count: int
    identified_count: int

    # ── Sub-scores ────────────────────────────────────────────────────────────
    safety_score: float
    efficacy_score: float
    quality_score: float
    product_fit_score: Optional[float] = None

    # ── Highlights ────────────────────────────────────────────────────────────
    top_positive_ingredients: List[str]
    top_concerns: List[str]
    synergies: List[str]
    conflicts: List[str]

    # ── Marketing dose transparency ───────────────────────────────────────────
    marketing_ingredients: List[str] = Field(
        default_factory=list,
        description="Ingredients present only in trace/label-marketing amounts",
    )
    marketing_dose_count: int = Field(
        default=0,
        description="Number of ingredients in trace (marketing) doses",
    )

    # ── User-context restrictions (pregnancy, allergies) ──────────────────────
    # Surfaced separately from the score: these describe constraints specific
    # to the requesting user, not properties of the formula itself.  ``None``
    # for legacy analyses persisted before the restrictions block was added.
    restrictions: Optional[RestrictionsBlock] = Field(
        default=None,
        description="User-context restrictions surfaced separately from the score",
    )

    # ── New structured micro-report ───────────────────────────────────────────
    # flash_verdict  : 1-2 sentence summary
    # findings       : list of {icon, name, note} per key ingredient
    # skin_match     : list of {type, verdict, reason}
    # conclusion     : 1-2 sentence actionable verdict
    structured_report: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Structured micro-report replacing free-form LLM text",
    )

    # ── Legacy report fields (kept for backward-compat with frontend) ─────────
    report_summary: str = ""
    report_pros: List[str] = Field(default_factory=list)
    report_cons: List[str] = Field(default_factory=list)
    report_skin_verdict: Optional[str] = None
    report_recommendations: str = ""

    # ── Product-fit observations ──────────────────────────────────────────────
    product_fit_observations: List[str] = Field(default_factory=list)

    # ── Advanced breakdown ────────────────────────────────────────────────────
    score_breakdown: List[ScoreBreakdownItem] = Field(default_factory=list)
    next_steps: List[str] = Field(default_factory=list)
    alternative_blueprints: List[AlternativeBlueprint] = Field(default_factory=list)

    # ── Raw data ──────────────────────────────────────────────────────────────
    parsed_ingredients: List[dict] = Field(default_factory=list)
    extracted_text: Optional[str] = None
    processing_time_ms: int


class RoutineComparisonResponse(BaseModel):
    overall_compatibility: float  # 0 to 10
    compatibility_label: str
    conflicts: List[str]
    synergies: List[str]
    ai_conclusion: str
    action_plan: List[str] = Field(default_factory=list)
    restrictions: Optional[RestrictionsBlock] = Field(
        default=None,
        description="User-context restrictions surfaced separately from the score",
    )


class ShelfAnalysisResponse(BaseModel):
    shelf_score: float
    summary: str
    conflicts: List[str]
    synergies: List[str]
    duplicate_actives: List[str] = Field(default_factory=list)
    missing_steps: List[str] = Field(default_factory=list)
    recommendations: List[str] = Field(default_factory=list)
    restrictions: Optional[RestrictionsBlock] = Field(
        default=None,
        description="User-context restrictions surfaced separately from the score",
    )


class ProgressEntryResponse(BaseModel):
    id: int
    client_id: str
    analysis_id: Optional[int]
    mood_score: int
    symptom_level: int
    note: str
    created_at: str


class FrontRecognitionResponse(BaseModel):
    brand: str
    product_name: str
    product_type_clue: str
    ingredients_text: str
