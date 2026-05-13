import pytest
from backend.parser.models import ParsedIngredient, ConcentrationTier, IdentificationMethod
from backend.scoring.safety_scorer import SafetyScorer
from backend.scoring.efficacy_scorer import EfficacyScorer
from backend.scoring.quality_scorer import QualityScorer
from backend.models.models import Ingredient, RegulatoryStatus, ProductCategory

def mock_parsed_ingredient(id, name, tier, ewg=None, is_id=True, type_str="filler"):
    return ParsedIngredient(
        position=1,
        raw_text=name,
        ingredient_id=id,
        ingredient_type=type_str,
        concentration_tier=tier,
        is_identified=is_id,
        ewg_score=ewg,
        identification_method=IdentificationMethod.exact_inci
    )

def test_safety_scorer():
    db_ing_prohibited = Ingredient(id=1, eu_status=RegulatoryStatus.prohibited)
    db_ing_safe = Ingredient(id=2, safety_score=9.5, eu_status=RegulatoryStatus.allowed)
    
    ing_map = {1: db_ing_prohibited, 2: db_ing_safe}
    
    ingredients = [
        mock_parsed_ingredient(1, "Bad Ing", ConcentrationTier.high), # -5 penalty expected
        mock_parsed_ingredient(2, "Good Ing", ConcentrationTier.high),
        mock_parsed_ingredient(3, "EWG Bad", ConcentrationTier.medium, ewg=8) # EWG penalty expected
    ]
    
    score, flags, concerns = SafetyScorer.calculate(ingredients, ing_map)
    assert score < 5.0 # Due to prohibited
    assert "Bad Ing" in concerns
    assert len(flags) >= 2 # Prohibited + EWG

def test_efficacy_scorer():
    ingredients = [
        mock_parsed_ingredient(None, "Niacinamide", ConcentrationTier.high, type_str="active"),
        mock_parsed_ingredient(None, "Water", ConcentrationTier.high, type_str="filler"),
        mock_parsed_ingredient(None, "Peptide complex", ConcentrationTier.medium, type_str="active")
    ]
    
    score, actives, highlights = EfficacyScorer.calculate(
        ingredients, ProductCategory.face_care.value, product_type_id=3
    )

    assert score >= 4.0  # Current scorer baseline with these inputs
    assert "Niacinamide" in actives
    assert "Peptide complex" in actives

def test_quality_scorer():
    ingredients = [
        mock_parsed_ingredient(None, "Aqua", ConcentrationTier.high, type_str="filler"),
        mock_parsed_ingredient(None, "Parfum", ConcentrationTier.high, type_str="fragrance"),
        mock_parsed_ingredient(None, "Unknown1", ConcentrationTier.medium, is_id=False),
        mock_parsed_ingredient(None, "Unknown2", ConcentrationTier.low, is_id=False),
        mock_parsed_ingredient(None, "NoActive", ConcentrationTier.low, type_str="filler"),
    ]
    
    score, obs = QualityScorer.calculate(ingredients, {})
    assert score < 10.0
    
    # Check if fragrance penalty applied
    assert any("Fragrance is positioned very high" in o for o in obs)
    assert any("unidentified" in o.lower() for o in obs)
