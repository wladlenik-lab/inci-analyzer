from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

from backend.models.models import IngredientType, EvidenceLevel, RegulatoryStatus, SkinType, BenefitLevel

class AggregatedIngredientData(BaseModel):
    inci_name: Optional[str] = None
    ingredient_type: Optional[IngredientType] = None
    description: Optional[str] = None
    safety_score: Optional[float] = None
    comedogenicity: Optional[int] = None
    irritancy_score: Optional[float] = None
    min_effective_concentration: Optional[float] = None
    max_safe_concentration: Optional[float] = None
    is_water_soluble: Optional[bool] = None
    eu_status: Optional[RegulatoryStatus] = None
    ewg_score: Optional[int] = None
    pubchem_cid: Optional[int] = None
    evidence_level: Optional[EvidenceLevel] = None
    
    aliases: List[str] = Field(default_factory=list)
    functions: List[str] = Field(default_factory=list)
    skin_benefits: Dict[str, str] = Field(default_factory=dict) # SkinType.value -> BenefitLevel.value
    
    # Store source provenance for transparency
    data_sources: Dict[str, List[str]] = Field(default_factory=dict) # generic field mapped to list of sources

class ReviewQueueItem(BaseModel):
    raw_text: str
    aggregated_data: Dict[str, Any]
    issues: List[str]
    confidence_score: float
    timestamp: str
