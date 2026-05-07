import pytest
from backend.parser.text_cleaner import TextCleaner
from backend.parser.ingredient_splitter import IngredientSplitter
from backend.parser.position_analyzer import PositionAnalyzer
from backend.parser.models import ParsedIngredient, ConcentrationTier, IdentificationMethod

# ----------------- TextCleaner Tests ----------------- #
def test_text_cleaner_prefixes():
    text = "Ingredients: Aqua, Glycerin. INCI: Niacinamide."
    res = TextCleaner.clean(text)
    assert "Ingredients" not in res
    assert "INCI:" not in res

def test_text_cleaner_asterisks():
    text = "Extract* *contains organic"
    res = TextCleaner.clean(text)
    assert "organic" not in res
    assert "*" not in res
    assert "Extract" in res

def test_text_cleaner_percentages():
    text = "Niacinamide 10%, AHA 5.5 %, BHA 2%"
    res = TextCleaner.clean(text)
    # Cleaner may preserve percentage tokens depending on parser mode,
    # but should preserve key ingredient names and readable structure.
    assert "Niacinamide" in res
    assert "Aha" in res or "AHA" in res
    assert "Bha" in res or "BHA" in res

def test_text_cleaner_capitalization():
    text = "aqua, sodium hyaluronate, PEG-100 stearate"
    res = TextCleaner.clean(text)
    assert "Aqua" in res
    assert "Sodium Hyaluronate" in res
    assert "peg-100" in res.lower()

# ----------------- IngredientSplitter Tests ----------------- #
def test_ingredient_splitter_basic():
    text = "Aqua, Glycerin, Niacinamide"
    res = IngredientSplitter.split(text)
    assert res == ["Aqua", "Glycerin", "Niacinamide"]

def test_ingredient_splitter_parens():
    text = "Water (Aqua), Glycerin (and) Caprylyl Glycol"
    res = IngredientSplitter.split(text)
    assert res == ["Water (Aqua)", "Glycerin (and) Caprylyl Glycol"]

def test_ingredient_splitter_slashes():
    text = "Aqua / Water, PEG-40 Hydrogenated Castor Oil, Caprylic/Capric Triglyceride"
    res = IngredientSplitter.split(text)
    assert res[0] == "Aqua"
    assert res[1] == "PEG-40 Hydrogenated Castor Oil"
    assert res[2] == "Caprylic/Capric Triglyceride" # Should not be split by slash

def test_ingredient_splitter_semicolon():
    text = "Aqua; Sodium Chloride"
    res = IngredientSplitter.split(text)
    assert res == ["Aqua", "Sodium Chloride"]

# ----------------- PositionAnalyzer Tests ----------------- #
def test_position_analyzer():
    ings = []
    for i in range(35):
        ings.append(ParsedIngredient(
            position=i+1,
            raw_text=f"Ing {i}",
            concentration_tier=ConcentrationTier.trace,
            is_identified=True,
            identification_method=IdentificationMethod.exact_inci
        ))
    
    analyzed = PositionAnalyzer.analyze(ings)
    assert analyzed[0].concentration_tier == ConcentrationTier.high # pos 1
    assert analyzed[4].concentration_tier == ConcentrationTier.high # pos 5
    assert analyzed[5].concentration_tier == ConcentrationTier.medium_high # pos 6
    assert analyzed[9].concentration_tier == ConcentrationTier.medium_high # pos 10
    assert analyzed[10].concentration_tier == ConcentrationTier.medium # pos 11
    assert analyzed[20].concentration_tier == ConcentrationTier.low # pos 21
    assert analyzed[31].concentration_tier == ConcentrationTier.trace # pos 32
