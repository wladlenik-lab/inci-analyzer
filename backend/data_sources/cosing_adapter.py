"""
CosIng Database Adapter
https://ec.europa.eu/growth/tools-databases/cosing/

CosIng is the EU's official database for cosmetic ingredients.
Provides:
- INCI names
- CAS numbers
- Chemical/IUPAC names
- Functions in cosmetics
- Restrictions/conditions of use
"""

import logging
import re
from typing import Any, Dict, List, Optional, Set

from bs4 import BeautifulSoup

from .base_adapter import BaseDataAdapter

logger = logging.getLogger(__name__)

# CosIng search URL (GET-based, with query params)
_SEARCH_URL = "https://ec.europa.eu/growth/tools-databases/cosing/search"
# Alternate endpoint used after site migrations
_SEARCH_URL_ALT = (
    "https://single-market-economy.ec.europa.eu/sectors/cosmetics/cosing_en"
)


class CosIngAdapter(BaseDataAdapter):
    """
    Adapter for EU CosIng database.

    CosIng provides official EU regulatory data on cosmetic ingredients.
    Data is scraped from the public search interface using BeautifulSoup.
    """

    @property
    def source_name(self) -> str:
        return "cosing"

    @property
    def base_url(self) -> str:
        return "https://ec.europa.eu/growth/tools-databases/cosing"

    def _get_headers(self) -> Dict[str, str]:
        headers = super()._get_headers()
        # CosIng lives on the EU Commission domain — add a Referer that
        # looks like a legitimate navigation from the main portal.
        headers["Referer"] = "https://ec.europa.eu/growth/tools-databases/cosing/"
        return headers

    # ------------------------------------------------------------------
    # Public search API
    # ------------------------------------------------------------------

    async def search_ingredient(self, inci_name: str) -> Optional[Dict[str, Any]]:
        """Search CosIng database for an ingredient by INCI name.

        Strategy:
        1. GET ``/search?keywords=<name>&searchType=ingredient``
        2. Parse result table / list with BeautifulSoup (multiple fallbacks)
        3. Return normalised dict, or ``None`` if nothing found / site blocked.
        """
        try:
            await self._rate_limit()

            params = {
                "keywords": inci_name,
                "searchType": "ingredient",
            }
            html = await self.fetch_html(_SEARCH_URL, params=params)

            if not html:
                logger.warning("[cosing] No HTML returned for '%s'", inci_name)
                return None

            raw = self._parse_search_results(html, inci_name)
            if raw:
                logger.debug("[cosing] Successfully parsed data for '%s'", inci_name)
                return self.normalize_data(raw)

            logger.warning(
                "[cosing] Could not extract data for '%s' from search page",
                inci_name,
            )
            return None

        except Exception as exc:
            logger.error("[cosing] Unexpected error for '%s': %s", inci_name, exc)
            return None

    # ------------------------------------------------------------------
    # HTML parsing (multi-strategy)
    # ------------------------------------------------------------------

    def _parse_search_results(
        self, html: str, inci_name: str
    ) -> Optional[Dict[str, Any]]:
        """Parse CosIng search-results HTML.

        Tries several CSS/attribute strategies in order:
        1. ``<table>`` rows containing the INCI name (most reliable when present)
        2. ``<div>`` / ``<li>`` elements with class names suggesting results
        3. Definition lists (``<dl>`` / ``<dt>`` / ``<dd>``)
        4. Plain text extraction around the INCI name mention

        Returns a raw dict ready for ``normalize_data()``, or ``None``.
        """
        soup = BeautifulSoup(html, "html.parser")

        # ---- Strategy 1: result table rows --------------------------------
        result = self._parse_table(soup, inci_name)
        if result:
            return result

        # ---- Strategy 2: ingredient/result divs / list items --------------
        result = self._parse_result_blocks(soup, inci_name)
        if result:
            return result

        # ---- Strategy 3: definition lists ---------------------------------
        result = self._parse_definition_list(soup, inci_name)
        if result:
            return result

        # ---- Strategy 4: loose text scan ----------------------------------
        result = self._parse_loose_text(soup, inci_name)
        if result:
            return result

        return None

    # ---- Strategy 1: tables -----------------------------------------------

    def _parse_table(
        self, soup: BeautifulSoup, inci_name: str
    ) -> Optional[Dict[str, Any]]:
        """Look for a ``<table>`` whose rows contain the ingredient."""
        tables = soup.find_all("table")
        for table in tables:
            # Find the header row to map column names → indices
            header_row = table.find("tr")
            if not header_row:
                continue

            headers = [
                th.get_text(strip=True).lower()
                for th in header_row.find_all(["th", "td"])
            ]

            # Build column index map
            col = {
                "inci": self._find_col(
                    headers, ["inci name", "inci", "ingredient name", "name"]
                ),
                "cas": self._find_col(headers, ["cas", "cas number", "cas no"]),
                "functions": self._find_col(
                    headers, ["functions", "function", "use", "cosmetic functions"]
                ),
                "restriction": self._find_col(
                    headers, ["restriction", "annex", "status", "eu status"]
                ),
                "ref": self._find_col(headers, ["ref", "ref number", "reference"]),
                "chemical": self._find_col(
                    headers, ["chemical", "iupac", "chemical name"]
                ),
            }

            # Scan data rows
            for row in table.find_all("tr")[1:]:
                cells = row.find_all(["td", "th"])
                if not cells:
                    continue

                row_text = row.get_text(" ", strip=True)

                # Match against the INCI name (case-insensitive)
                if inci_name.lower() not in row_text.lower():
                    continue

                def cell_text(idx: Optional[int]) -> str:
                    if idx is not None and idx < len(cells):
                        return cells[idx].get_text(" ", strip=True)
                    return ""

                return {
                    "inci_name": cell_text(col["inci"]) or inci_name,
                    "cas_number": cell_text(col["cas"]),
                    "chemical_iupac_name": cell_text(col["chemical"]),
                    "functions": self._split_functions(cell_text(col["functions"])),
                    "restriction_status": cell_text(col["restriction"]),
                    "restriction_details": "",
                    "ref_number": cell_text(col["ref"]),
                    "annex_number": "",
                }

        return None

    # ---- Strategy 2: result blocks ----------------------------------------

    def _parse_result_blocks(
        self, soup: BeautifulSoup, inci_name: str
    ) -> Optional[Dict[str, Any]]:
        """Look for div/li elements whose class implies they hold a result."""
        class_patterns = re.compile(
            r"result|ingredient|inci|cosing|item|entry|row",
            re.IGNORECASE,
        )

        candidates = []
        for tag in soup.find_all(["div", "li", "article", "section"]):
            classes = " ".join(tag.get("class", []))
            if class_patterns.search(classes):
                candidates.append(tag)

        for block in candidates:
            text = block.get_text(" ", strip=True)
            if inci_name.lower() not in text.lower():
                continue

            return self._extract_fields_from_text_block(block, inci_name)

        return None

    # ---- Strategy 3: definition lists -------------------------------------

    def _parse_definition_list(
        self, soup: BeautifulSoup, inci_name: str
    ) -> Optional[Dict[str, Any]]:
        """Parse ``<dl>`` / ``<dt>`` / ``<dd>`` structures."""
        for dl in soup.find_all("dl"):
            text = dl.get_text(" ", strip=True)
            if inci_name.lower() not in text.lower():
                continue

            fields: Dict[str, str] = {}
            current_key = ""
            for child in dl.children:
                if not hasattr(child, "name"):
                    continue
                if child.name == "dt":
                    current_key = child.get_text(strip=True).lower()
                elif child.name == "dd" and current_key:
                    fields[current_key] = child.get_text(" ", strip=True)

            if not fields:
                continue

            return {
                "inci_name": fields.get("inci name", fields.get("inci", inci_name)),
                "cas_number": fields.get("cas number", fields.get("cas", "")),
                "chemical_iupac_name": fields.get(
                    "chemical name", fields.get("iupac name", "")
                ),
                "functions": self._split_functions(
                    fields.get("functions", fields.get("function", ""))
                ),
                "restriction_status": fields.get(
                    "restriction", fields.get("annex", fields.get("status", ""))
                ),
                "restriction_details": fields.get("restriction details", ""),
                "ref_number": fields.get("ref number", fields.get("reference", "")),
                "annex_number": fields.get("annex", ""),
            }

        return None

    # ---- Strategy 4: loose text -------------------------------------------

    def _parse_loose_text(
        self, soup: BeautifulSoup, inci_name: str
    ) -> Optional[Dict[str, Any]]:
        """Last-resort: scan all text for the INCI name and pull nearby data."""
        full_text = soup.get_text(" ", strip=True)
        if inci_name.lower() not in full_text.lower():
            return None

        # Try to extract a CAS number pattern (digits-digits-digit)
        cas_match = re.search(r"\b(\d{2,7}-\d{2}-\d)\b", full_text)
        cas = cas_match.group(1) if cas_match else ""

        # Try to find EU-restriction keywords near the ingredient name
        idx = full_text.lower().find(inci_name.lower())
        context = full_text[max(0, idx - 200) : idx + 500]

        restriction = ""
        for keyword in (
            "prohibited",
            "restricted",
            "annex ii",
            "annex iii",
            "annex iv",
            "annex v",
            "annex vi",
            "allowed",
            "permitted",
        ):
            if keyword in context.lower():
                restriction = keyword
                break

        # Return a minimal record so callers know the ingredient exists in CosIng
        return {
            "inci_name": inci_name,
            "cas_number": cas,
            "chemical_iupac_name": "",
            "functions": [],
            "restriction_status": restriction,
            "restriction_details": "",
            "ref_number": "",
            "annex_number": "",
        }

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _find_col(headers: List[str], candidates: List[str]) -> Optional[int]:
        """Return the index of the first matching header column name."""
        for candidate in candidates:
            for i, h in enumerate(headers):
                if candidate in h:
                    return i
        return None

    @staticmethod
    def _split_functions(raw: str) -> List[str]:
        """Split a pipe-, comma-, or semicolon-separated function string."""
        if not raw:
            return []
        parts = re.split(r"[|,;/\n]+", raw)
        return [p.strip() for p in parts if p.strip()]

    def _extract_fields_from_text_block(
        self, block: Any, inci_name: str
    ) -> Dict[str, Any]:
        """Extract field values from an HTML block using label scanning."""
        text = block.get_text(" ", strip=True)

        def extract_after(label_pattern: str) -> str:
            m = re.search(
                label_pattern + r"\s*[:\-]?\s*([^\n|]+)",
                text,
                re.IGNORECASE,
            )
            return m.group(1).strip() if m else ""

        cas = extract_after(r"cas(?:\s+number)?")
        # Validate CAS format
        if cas and not re.match(r"^\d{2,7}-\d{2}-\d$", cas):
            cas = ""

        functions_raw = extract_after(r"function(?:s)?")
        restriction = extract_after(r"restriction|annex|status")
        ref = extract_after(r"ref(?:erence)?(?:\s+number)?")

        return {
            "inci_name": inci_name,
            "cas_number": cas,
            "chemical_iupac_name": extract_after(r"chemical|iupac"),
            "functions": self._split_functions(functions_raw),
            "restriction_status": restriction,
            "restriction_details": "",
            "ref_number": ref,
            "annex_number": extract_after(r"annex"),
        }

    # ------------------------------------------------------------------
    # Additional search by CAS number
    # ------------------------------------------------------------------

    async def search_by_cas(self, cas_number: str) -> Optional[Dict[str, Any]]:
        """Search CosIng by CAS number."""
        try:
            await self._rate_limit()
            params = {"keywords": cas_number, "searchType": "cas"}
            html = await self.fetch_html(_SEARCH_URL, params=params)
            if not html:
                return None
            raw = self._parse_search_results(html, cas_number)
            return self.normalize_data(raw) if raw else None
        except Exception as exc:
            logger.error("[cosing] CAS search error for '%s': %s", cas_number, exc)
            return None

    # ------------------------------------------------------------------
    # Data normalisation
    # ------------------------------------------------------------------

    def normalize_data(self, raw_data: Dict[str, Any]) -> Dict[str, Any]:
        """Normalise CosIng raw dict to the standard internal format."""
        if not raw_data:
            return {}

        restriction = raw_data.get("restriction_status", "").lower()
        if "prohibited" in restriction:
            eu_status = "prohibited"
        elif any(
            k in restriction
            for k in (
                "restricted",
                "annex ii",
                "annex iii",
                "annex iv",
                "annex v",
                "annex vi",
            )
        ):
            eu_status = "restricted"
        else:
            eu_status = "allowed"

        functions_raw = raw_data.get("functions", [])
        if isinstance(functions_raw, str):
            functions_raw = self._split_functions(functions_raw)
        mapped_functions = self._map_functions(functions_raw)

        return {
            "source": self.source_name,
            "inci_name": raw_data.get("inci_name"),
            "cas_number": raw_data.get("cas_number") or None,
            "chemical_name": raw_data.get("chemical_iupac_name") or None,
            "eu_status": eu_status,
            "restriction_details": raw_data.get("restriction_details") or None,
            "functions": mapped_functions,
            "functions_original": functions_raw,
            "annex_number": raw_data.get("annex_number") or None,
            "ref_number": raw_data.get("ref_number") or None,
        }

    def _map_functions(self, cosing_functions: List[str]) -> List[str]:
        """Map CosIng function labels to normalised function identifiers."""
        function_map = {
            "antimicrobial": "preservative",
            "antioxidant": "antioxidant",
            "antistatic": "antistatic",
            "binding": "binding",
            "bulking": "filler",
            "chelating": "chelating",
            "cleansing": "surfactant",
            "denaturant": "denaturant",
            "deodorant": "deodorant",
            "emollient": "emollient",
            "emulsifying": "emulsifier",
            "film forming": "film_forming",
            "foaming": "surfactant",
            "fragrance": "fragrance",
            "hair conditioning": "conditioning",
            "hair dyeing": "colorant",
            "humectant": "humectant",
            "keratolytic": "exfoliant",
            "masking": "masking",
            "moisturising": "emollient",
            "nail conditioning": "conditioning",
            "oral care": "oral_care",
            "oxidising": "oxidizing",
            "preservative": "preservative",
            "reducing": "reducing",
            "skin conditioning": "conditioning",
            "skin protecting": "protecting",
            "solvent": "solvent",
            "soothing": "soothing",
            "stabilising": "stabilizer",
            "surfactant": "surfactant",
            "tonic": "tonic",
            "uv absorber": "uv_filter",
            "uv filter": "uv_filter",
        }

        mapped: List[str] = []
        for func in cosing_functions:
            func_lower = func.lower().strip()
            mapped.append(function_map.get(func_lower, func_lower.replace(" ", "_")))

        # Deduplicate while preserving order
        seen: Set[str] = set()
        result: List[str] = []
        for item in mapped:
            if item not in seen:
                seen.add(item)
                result.append(item)
        return result
