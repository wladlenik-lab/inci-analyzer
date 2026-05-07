import enum
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
from backend.models.models import IngredientType

class IdentificationMethod(str, enum.Enum):
    exact_inci = "exact_inci"
    alias = "alias"
    fuzzy = "fuzzy"
    semantic = "semantic"
    llm = "llm"
    unidentified = "unidentified"

class ConcentrationTier(str, enum.Enum):
    high = "high"
    medium_high = "medium_high"
    medium = "medium"
    low = "low"
    trace = "trace"

class ParsedIngredient(BaseModel):
    position: int
    raw_text: str
    inci_name: Optional[str] = None
    ingredient_id: Optional[int] = None
    ingredient_type: Optional[IngredientType] = None
    safety_score: Optional[float] = None
    ewg_score: Optional[int] = None
    functions: List[str] = Field(default_factory=list)
    concentration_tier: ConcentrationTier
    concentration: Optional[float] = None  # Concentration in percentage (e.g., 1.5 for 1.5%)
    concentration_unit: Optional[str] = None  # Unit: %, ppm, etc.
    is_identified: bool
    identification_method: IdentificationMethod
    skin_benefits: Dict[str, str] = Field(default_factory=dict)
    # External data source fields
    data_sources: List[str] = Field(default_factory=list)  # Sources of external data
    external_confidence: Optional[float] = None  # Confidence score from external sources
    comedogenicity: Optional[int] = None  # 0-5 scale from external sources
