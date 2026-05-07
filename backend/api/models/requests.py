from typing import Optional, List, Dict
from pydantic import BaseModel, Field
from backend.models.models import SkinType

class AnalyzeTextRequest(BaseModel):
    ingredients_text: str = Field(..., description="Raw text of the cosmetic ingredients")
    product_type_id: int = Field(..., description="ID of the product type from catalog")
    skin_type: Optional[SkinType] = Field(None, description="Skin/hair type for personalization")
    is_pregnant: Optional[bool] = Field(False, description="Apply strict pregnancy safety filters")
    strict_mode: Optional[bool] = Field(False, description="Apply stricter safety thresholds")
    sensitivity: Optional[str] = Field("low", description="low / medium / high sensitivity")
    concerns: List[str] = Field(default_factory=list, description="User concerns like acne, dryness, redness")
    allergies: List[str] = []

class CompareRoutineRequest(BaseModel):
    analysis_ids: List[int] = Field(..., description="List of generic analysis IDs to compare")
    skin_type: Optional[SkinType] = Field(None, description="Skin/hair type for personalization")
    is_pregnant: Optional[bool] = Field(False, description="Apply strict pregnancy filters")
    strict_mode: Optional[bool] = Field(False, description="Apply stricter conflict penalties")
    sensitivity: Optional[str] = Field("low", description="low / medium / high sensitivity")
    concerns: List[str] = Field(default_factory=list, description="User concerns like acne, dryness, redness")

# AI/ML Feedback Model
class AnalysisFeedbackRequest(BaseModel):
    analysis_id: str
    is_accurate: bool
    rating: int # 1 to 5
    incorrect_ingredients: Optional[List[str]] = None
    user_comment: Optional[str] = None

class ShelfAnalyzeRequest(BaseModel):
    analysis_ids: List[int] = Field(..., description="List of analyses for full shelf audit")
    skin_type: Optional[SkinType] = Field(None, description="Skin/hair type for personalization")
    is_pregnant: Optional[bool] = Field(False, description="Apply pregnancy safety flags")
    strict_mode: Optional[bool] = Field(False, description="Apply stricter safety/conflict penalties")
    sensitivity: Optional[str] = Field("low", description="low / medium / high sensitivity")
    concerns: List[str] = Field(default_factory=list, description="User concerns like acne, dryness, redness")

class ProgressEntryCreateRequest(BaseModel):
    client_id: str = Field(..., min_length=3, max_length=128, description="Anonymous client/device identifier")
    analysis_id: Optional[int] = Field(None, description="Optional linked analysis ID")
    mood_score: int = Field(..., ge=1, le=5, description="Daily skin satisfaction score from 1 to 5")
    symptom_level: int = Field(..., ge=0, le=10, description="Severity of symptoms 0 to 10")
    note: Optional[str] = Field("", max_length=1000, description="Optional daily note")
