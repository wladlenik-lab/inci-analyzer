"""Unit tests for :class:`backend.parser.concentration_extractor.ConcentrationExtractor`."""

from __future__ import annotations

import math

import pytest

from backend.parser.concentration_extractor import ConcentrationExtractor


@pytest.mark.parametrize(
    "raw, expected_name, expected_value, expected_unit",
    [
        # Plain percent
        ("Niacinamide 10%", "Niacinamide", 10.0, "%"),
        ("Vitamin C 10%", "Vitamin C", 10.0, "%"),
        # Whitespace before %
        ("Niacinamide 5 %", "Niacinamide", 5.0, "%"),
        # Decimal with dot / comma (EU/RU convention)
        ("Glycerin 0.5%", "Glycerin", 0.5, "%"),
        ("Glycerin 0,5%", "Glycerin", 0.5, "%"),
        ("Glycerin 5,0%", "Glycerin", 5.0, "%"),
        # Leading-decimal short form
        ("Glycerin .5%", "Glycerin", 0.5, "%"),
        # Parenthesised
        ("Niacinamide (10%)", "Niacinamide", 10.0, "%"),
        ("Niacinamide ( 10 % )", "Niacinamide", 10.0, "%"),
        # Colon / dash separators
        ("Niacinamide: 5%", "Niacinamide", 5.0, "%"),
        ("Niacinamide - 5%", "Niacinamide", 5.0, "%"),
        ("Niacinamide — 5%", "Niacinamide", 5.0, "%"),
        ("Niacinamide – 5%", "Niacinamide", 5.0, "%"),
    ],
)
def test_extract_percent_formats(raw, expected_name, expected_value, expected_unit):
    name, value, unit = ConcentrationExtractor.extract(raw)
    assert name == expected_name
    assert value is not None
    assert math.isclose(value, expected_value, rel_tol=0, abs_tol=1e-9)
    assert unit == expected_unit


@pytest.mark.parametrize(
    "raw, expected_name, expected_pct",
    [
        # 10000 ppm == 1 %
        ("Aqua (10000 ppm)", "Aqua", 1.0),
        ("Aqua 10000 ppm", "Aqua", 1.0),
        # Thousands-separator preserved as 30,000 → 30000 ppm == 3 %
        ("Glycerin 30,000 ppm", "Glycerin", 3.0),
        ("Glycerin (30,000 ppm)", "Glycerin", 3.0),
    ],
)
def test_extract_ppm_formats(raw, expected_name, expected_pct):
    name, value, unit = ConcentrationExtractor.extract(raw)
    assert name == expected_name
    assert value is not None
    assert math.isclose(value, expected_pct, rel_tol=0, abs_tol=1e-9)
    assert unit == "ppm"


def test_extract_no_concentration():
    name, value, unit = ConcentrationExtractor.extract("Niacinamide")
    assert name == "Niacinamide"
    assert value is None
    assert unit is None


def test_extract_empty_string():
    name, value, unit = ConcentrationExtractor.extract("")
    assert name == ""
    assert value is None
    assert unit is None


def test_extract_strips_whitespace():
    name, value, unit = ConcentrationExtractor.extract("  Niacinamide 10%  ")
    assert name == "Niacinamide"
    assert math.isclose(value or -1.0, 10.0)
    assert unit == "%"


def test_comma_decimal_does_not_explode():
    """Regression: ``5,0%`` was previously parsed as 50 % (comma stripped)."""
    _, value, _ = ConcentrationExtractor.extract("Niacinamide 5,0%")
    assert value == 5.0


def test_calculate_tier_boundaries():
    assert ConcentrationExtractor.calculate_tier(None) == "trace"
    assert ConcentrationExtractor.calculate_tier(0.05) == "trace"
    assert ConcentrationExtractor.calculate_tier(0.1) == "low"
    assert ConcentrationExtractor.calculate_tier(0.99) == "low"
    assert ConcentrationExtractor.calculate_tier(1.0) == "medium"
    assert ConcentrationExtractor.calculate_tier(4.99) == "medium"
    assert ConcentrationExtractor.calculate_tier(5.0) == "medium_high"
    assert ConcentrationExtractor.calculate_tier(9.99) == "medium_high"
    assert ConcentrationExtractor.calculate_tier(10.0) == "high"
    assert ConcentrationExtractor.calculate_tier(50.0) == "high"
