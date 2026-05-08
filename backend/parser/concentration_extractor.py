"""Extract concentration values (percent / ppm) from raw INCI ingredient text.

Supported input shapes (case-insensitive, leading/trailing whitespace ignored):

* ``Niacinamide 10%``                    →  ("Niacinamide", 10.0, "%")
* ``Niacinamide 10 %``                   →  ("Niacinamide", 10.0, "%")
* ``Niacinamide (10%)``                  →  ("Niacinamide", 10.0, "%")
* ``Niacinamide: 5%``                    →  ("Niacinamide", 5.0,  "%")
* ``Niacinamide — 5%``                   →  ("Niacinamide", 5.0,  "%")
* ``Glycerin 0.5%`` / ``Glycerin .5%``   →  ("Glycerin",   0.5,  "%")
* ``Glycerin 0,5%`` / ``Glycerin 5,0%``  →  ("Glycerin",   0.5/5.0, "%")
* ``Aqua (100000 ppm)`` / ``30,000 ppm`` →  ppm converted to % (1% = 10000 ppm)

In percent contexts a comma is treated as a *decimal* separator
(``5,0% → 5.0%``), matching the EU/Russian convention.  In ppm contexts a
comma is treated as a *thousands* separator (``30,000 ppm → 30000 ppm``),
matching the US convention.  This split fixes a long-standing bug where
``5,0%`` was parsed as 50 %.
"""

from __future__ import annotations

import re
from typing import Optional, Tuple


# Number with explicit decimal (``,`` or ``.``).  Accepts ``5``, ``5.0``,
# ``5,0``, ``.5`` and ``0.5``.  Used for percent matches.
_NUM_PCT = r"\d*[.,]?\d+"

# Integer with optional thousands separators (``,``).  Accepts ``5``,
# ``30000``, ``30,000``.  Decimals are intentionally rejected for ppm —
# nobody writes ``0.5 ppm`` for cosmetic ingredients in practice and
# allowing it would re-introduce the comma-vs-dot ambiguity.
_NUM_PPM = r"\d{1,3}(?:,\d{3})+|\d+"

# Optional separators allowed between the ingredient name and the
# concentration token: whitespace / colon / dash variants.
_SEP = r"(?:\s+|\s*[:\-—–]\s*)"


class ConcentrationExtractor:
    """Extract concentration tokens from a single ingredient string."""

    # Order matters: parenthesised forms must be tried first because the
    # closing ``)`` would otherwise be left dangling on the name side of a
    # bare-number match.
    _PATTERNS = [
        # "Ingredient (10%)" / "Ingredient ( 10 % )"
        re.compile(
            rf"^(?P<name>.+?)\s*\(\s*(?P<value>{_NUM_PCT})\s*%\s*\)\s*$",
            re.IGNORECASE,
        ),
        # "Ingredient (30000 ppm)" / "Ingredient (30,000 ppm)"
        re.compile(
            rf"^(?P<name>.+?)\s*\(\s*(?P<value>{_NUM_PPM})\s*ppm\s*\)\s*$",
            re.IGNORECASE,
        ),
        # "Ingredient 10%" / "Ingredient: 10%" / "Ingredient — 10%"
        re.compile(
            rf"^(?P<name>.+?){_SEP}(?P<value>{_NUM_PCT})\s*%\s*$",
            re.IGNORECASE,
        ),
        # "Ingredient 30000 ppm" / "Ingredient: 30,000 ppm"
        re.compile(
            rf"^(?P<name>.+?){_SEP}(?P<value>{_NUM_PPM})\s*ppm\s*$",
            re.IGNORECASE,
        ),
    ]

    @staticmethod
    def _parse_pct_value(raw: str) -> float:
        """Parse a percent token, treating ``,`` as a decimal separator."""
        return float(raw.replace(",", "."))

    @staticmethod
    def _parse_ppm_value(raw: str) -> float:
        """Parse a ppm token, treating ``,`` as a thousands separator."""
        return float(raw.replace(",", ""))

    @staticmethod
    def extract(
        ingredient_text: str,
    ) -> Tuple[str, Optional[float], Optional[str]]:
        """Return ``(clean_name, concentration_pct, unit)``.

        ``concentration_pct`` is always expressed in percent — ppm values
        are converted via ``value / 10_000``.  ``unit`` reports the
        original token (``"%"`` or ``"ppm"``) so callers can distinguish
        between an explicit percent and a derived-from-ppm value.  If no
        concentration is detected we return the original text untouched
        with ``(None, None)``.
        """
        if not ingredient_text:
            return "", None, None

        original = ingredient_text.strip()
        if not original:
            return "", None, None

        for pattern in ConcentrationExtractor._PATTERNS:
            match = pattern.match(original)
            if not match:
                continue

            name = match.group("name").strip(" \t-:—–")
            raw_value = match.group("value")

            is_ppm = "ppm" in original.lower()
            try:
                value = (
                    ConcentrationExtractor._parse_ppm_value(raw_value)
                    if is_ppm
                    else ConcentrationExtractor._parse_pct_value(raw_value)
                )
            except ValueError:
                # Malformed number — treat as no-match instead of crashing.
                return original, None, None

            if is_ppm:
                return name, value / 10_000.0, "ppm"
            return name, value, "%"

        return original, None, None

    @staticmethod
    def calculate_tier(concentration: Optional[float]) -> str:
        """Bucket a percent concentration into a tier label.

        Tiers:
            high        ≥ 10 %
            medium_high 5 % – 9.99 %
            medium      1 % – 4.99 %
            low         0.1 % – 0.99 %
            trace       < 0.1 % or unknown
        """
        if concentration is None:
            return "trace"
        if concentration >= 10.0:
            return "high"
        if concentration >= 5.0:
            return "medium_high"
        if concentration >= 1.0:
            return "medium"
        if concentration >= 0.1:
            return "low"
        return "trace"
