"""
Paula's Choice Ingredient Dictionary Adapter
https://www.paulaschoice.com/

Provides expert ingredient analysis and ratings from a trusted cosmetic brand.
"""

import logging
import re
import urllib.parse
from typing import Any, Dict, List, Optional

from bs4 import BeautifulSoup

from .base_adapter import BaseDataAdapter

logger = logging.getLogger(__name__)

_BASE_URL = "https://www.paulaschoice.com"
_DICT_URL = f"{_BASE_URL}/ingredient-dictionary"

# Mapping from Paula's Choice rating labels to their canonical lowercase form
_RATING_ALIASES: Dict[str, str] = {
    "best": "best",
    "good": "good",
    "average": "average",
    "poor": "poor",
    "caution": "poor",  # sometimes used
    "neutral": "average",
}


class PaulasChoiceAdapter(BaseDataAdapter):
    """
    Adapter for Paula's Choice Ingredient Dictionary.

    Paula's Choice uses ratings:
    - Best    → safety_score 9.0
    - Good    → safety_score 7.0
    - Average → safety_score 5.0
    - Poor    → safety_score 3.0

    Scraping strategy:
    1. GET ``/ingredient-dictionary?ingredient=<name>``
    2. If no rating found, try ``/ingredient-dictionary?search=<name>`` and
       follow the first result link.
    3. Parse the page with BeautifulSoup using multiple CSS selectors.
    """

    @property
    def source_name(self) -> str:
        return "paulas_choice"

    @property
    def base_url(self) -> str:
        return _BASE_URL

    def _get_headers(self) -> Dict[str, str]:
        headers = super()._get_headers()
        headers["Referer"] = "https://www.paulaschoice.com/ingredient-dictionary"
        return headers

    # ------------------------------------------------------------------
    # Public search API
    # ------------------------------------------------------------------

    async def search_ingredient(self, inci_name: str) -> Optional[Dict[str, Any]]:
        """Search Paula's Choice ingredient dictionary.

        1. Try the direct ``?ingredient=<name>`` URL.
        2. If nothing useful is parsed, try ``?search=<name>`` and follow the
           first result link.
        """
        try:
            # --- Attempt 1: direct ingredient parameter --------------------
            await self._rate_limit()
            params = {"ingredient": inci_name}
            html = await self.fetch_html(_DICT_URL, params=params)

            if html:
                raw = self._parse_ingredient_page(html, inci_name, "")
                if raw and raw.get("rating"):
                    logger.debug(
                        "[paulas_choice] Scraped direct page for '%s'", inci_name
                    )
                    return self.normalize_data(raw)

            # --- Attempt 2: search then follow first result ----------------
            await self._rate_limit()
            encoded = urllib.parse.quote(inci_name)
            search_url = f"{_DICT_URL}?search={encoded}"
            search_html = await self.fetch_html(search_url)

            if search_html:
                # The search page may itself contain the ingredient data
                raw = self._parse_ingredient_page(search_html, inci_name, search_url)
                if raw and raw.get("rating"):
                    logger.debug(
                        "[paulas_choice] Found data on search page for '%s'", inci_name
                    )
                    return self.normalize_data(raw)

                # Or there may be links to individual ingredient pages
                result_url = self._extract_first_result_url(search_html, inci_name)
                if result_url:
                    await self._rate_limit()
                    page_html = await self.fetch_html(result_url)
                    if page_html:
                        raw = self._parse_ingredient_page(
                            page_html, inci_name, result_url
                        )
                        if raw:
                            logger.debug(
                                "[paulas_choice] Scraped via search for '%s'", inci_name
                            )
                            return self.normalize_data(raw)

            logger.warning("[paulas_choice] Could not find data for '%s'", inci_name)
            return None

        except Exception as exc:
            logger.error(
                "[paulas_choice] Unexpected error for '%s': %s", inci_name, exc
            )
            return None

    # ------------------------------------------------------------------
    # Search result link extraction
    # ------------------------------------------------------------------

    def _extract_first_result_url(self, html: str, inci_name: str) -> Optional[str]:
        """Find the first relevant ingredient link in a search-results page."""
        soup = BeautifulSoup(html, "html.parser")

        # Paula's Choice typically lists results as <a> links containing
        # "ingredient-dictionary" in the href
        candidates = soup.find_all("a", href=re.compile(r"ingredient-dictionary", re.I))

        inci_lower = inci_name.lower()
        for link in candidates:
            text = link.get_text(strip=True).lower()
            href = link.get("href", "")
            if not href:
                continue
            if inci_lower in text or text in inci_lower:
                return href if href.startswith("http") else f"{_BASE_URL}{href}"

        # Return the first candidate even if the name doesn't match
        for link in candidates:
            href = link.get("href", "")
            if href:
                return href if href.startswith("http") else f"{_BASE_URL}{href}"

        return None

    # ------------------------------------------------------------------
    # Ingredient page parser
    # ------------------------------------------------------------------

    def _parse_ingredient_page(
        self, html: str, inci_name: str, page_url: str
    ) -> Optional[Dict[str, Any]]:
        """Parse a Paula's Choice ingredient page with multiple strategies."""
        soup = BeautifulSoup(html, "html.parser")

        # ---- Rating ----------------------------------------------------------
        rating = self._extract_rating(soup)

        # ---- Description / main body text ------------------------------------
        description = self._extract_description(soup)

        # ---- Category --------------------------------------------------------
        category = self._extract_category(soup)

        # ---- "What it does" --------------------------------------------------
        what_it_does = self._extract_what_it_does(soup)

        # ---- Key benefits (bullet points) ------------------------------------
        key_benefits = self._extract_key_benefits(soup)

        # ---- "Why we like it" text -------------------------------------------
        why_we_like = self._extract_why_we_like(soup)

        # ---- Name confirmed from page ----------------------------------------
        confirmed_name = inci_name
        h1 = soup.find("h1")
        if h1:
            t = h1.get_text(strip=True)
            if t:
                confirmed_name = t

        if not rating and not description:
            return None

        return {
            "inci_name": confirmed_name,
            "rating": rating,
            "description": description,
            "category": category,
            "what_it_does": what_it_does,
            "key_benefits": key_benefits,
            "why_we_like_it": why_we_like,
            "references": [],
            "url": page_url,
        }

    # ---- Sub-parsers --------------------------------------------------------

    def _extract_rating(self, soup: BeautifulSoup) -> Optional[str]:
        """Extract Paula's Choice rating (Best / Good / Average / Poor)."""

        # Strategy A: look for an element with a class containing the rating
        rating_class_re = re.compile(r"rating|score|badge|label|status", re.IGNORECASE)
        for el in soup.find_all(attrs={"class": rating_class_re}):
            text = el.get_text(strip=True).lower()
            for alias, canonical in _RATING_ALIASES.items():
                if alias in text and len(text) < 30:
                    return canonical

        # Strategy B: scan ALL text for lines that are just the rating word
        for el in soup.find_all(["span", "div", "p", "strong", "b"]):
            text = el.get_text(strip=True).lower()
            if text in _RATING_ALIASES and len(text) <= 10:
                return _RATING_ALIASES[text]

        # Strategy C: data attributes
        for el in soup.find_all(attrs={"data-rating": True}):
            raw = el["data-rating"].lower()
            if raw in _RATING_ALIASES:
                return _RATING_ALIASES[raw]

        # Strategy D: regex scan of full text
        full_text = soup.get_text(" ")
        m = re.search(
            r"\b(best|good|average|poor|caution)\b",
            full_text,
            re.IGNORECASE,
        )
        if m:
            return _RATING_ALIASES.get(m.group(1).lower())

        return None

    @staticmethod
    def _extract_description(soup: BeautifulSoup) -> str:
        """Extract the main ingredient description text."""
        # Try dedicated description / body containers first
        selectors = [
            "[class*='ingredient-description']",
            "[class*='ingredient-detail']",
            "[class*='ingredient-body']",
            "[class*='ingredient-text']",
            "[class*='description']",
            "[class*='body-text']",
            "[class*='content']",
            "article",
            "main",
        ]
        for sel in selectors:
            el = soup.select_one(sel)
            if el:
                text = el.get_text(" ", strip=True)
                if len(text) > 40:
                    return text[:2000]  # cap for storage

        # Fallback: the longest <p> on the page
        paragraphs = [(len(p.get_text()), p) for p in soup.find_all("p")]
        if paragraphs:
            paragraphs.sort(reverse=True)
            return paragraphs[0][1].get_text(" ", strip=True)[:2000]

        return ""

    @staticmethod
    def _extract_category(soup: BeautifulSoup) -> str:
        """Extract the ingredient category / type."""
        selectors = [
            "[class*='category']",
            "[class*='ingredient-type']",
            "[class*='tag']",
        ]
        for sel in selectors:
            el = soup.select_one(sel)
            if el:
                text = el.get_text(strip=True)
                if text and len(text) < 80:
                    return text

        # Look for a label/value pair with "category" or "type"
        full_text = soup.get_text(" ")
        m = re.search(
            r"(?:category|type|ingredient type)\s*[:\-]\s*([^\n.]{1,60})",
            full_text,
            re.IGNORECASE,
        )
        if m:
            return m.group(1).strip()

        return ""

    @staticmethod
    def _extract_what_it_does(soup: BeautifulSoup) -> str:
        """Extract the 'What it does' functional summary."""
        for heading in soup.find_all(["h2", "h3", "h4", "strong"]):
            if "what it does" in heading.get_text(strip=True).lower():
                sibling = heading.find_next_sibling(["p", "div", "ul"])
                if sibling:
                    return sibling.get_text(" ", strip=True)

        selectors = [
            "[class*='what-it-does']",
            "[class*='whatitdoes']",
            "[id*='whatitdoes']",
        ]
        for sel in selectors:
            el = soup.select_one(sel)
            if el:
                return el.get_text(" ", strip=True)

        return ""

    @staticmethod
    def _extract_key_benefits(soup: BeautifulSoup) -> List[str]:
        """Extract bullet-point key benefits."""
        # Look for a section headed "Key Benefits" / "Benefits"
        for heading in soup.find_all(["h2", "h3", "h4", "strong"]):
            if re.search(r"key\s+benefit|benefit", heading.get_text(strip=True), re.I):
                ul = heading.find_next_sibling(["ul", "ol"])
                if ul:
                    return [li.get_text(strip=True) for li in ul.find_all("li")]

        # Fallback: any <ul> inside a container with "benefit" in its class
        for container in soup.find_all(attrs={"class": re.compile(r"benefit", re.I)}):
            items = container.find_all("li")
            if items:
                return [li.get_text(strip=True) for li in items]

        return []

    @staticmethod
    def _extract_why_we_like(soup: BeautifulSoup) -> str:
        """Extract the 'Why we like it' / editorial note."""
        for heading in soup.find_all(["h2", "h3", "h4", "strong"]):
            if re.search(r"why\s+we\s+like", heading.get_text(strip=True), re.I):
                sibling = heading.find_next_sibling(["p", "div"])
                if sibling:
                    return sibling.get_text(" ", strip=True)

        el = soup.select_one("[class*='why-we-like'], [id*='whywelike']")
        if el:
            return el.get_text(" ", strip=True)

        return ""

    # ------------------------------------------------------------------
    # Data normalisation
    # ------------------------------------------------------------------

    def normalize_data(self, raw_data: Dict[str, Any]) -> Dict[str, Any]:
        """Normalise Paula's Choice raw dict to the standard internal format."""
        if not raw_data:
            return {}

        rating = (raw_data.get("rating") or "").lower()
        rating_scores: Dict[str, float] = {
            "best": 9.0,
            "good": 7.0,
            "average": 5.0,
            "poor": 3.0,
        }
        safety_score: Optional[float] = rating_scores.get(rating)

        description = raw_data.get("description", "")
        what_it_does = raw_data.get("what_it_does", "")

        return {
            "source": self.source_name,
            "inci_name": raw_data.get("inci_name"),
            "rating": rating or None,
            "safety_score": safety_score,
            "category": raw_data.get("category", ""),
            "description": description,
            "what_it_does": what_it_does,
            "key_benefits": raw_data.get("key_benefits", []),
            "why_we_like_it": raw_data.get("why_we_like_it", ""),
            "references": raw_data.get("references", []),
            "url": raw_data.get("url", ""),
            # Derived functions list from description text
            "functions": self._extract_functions(description or what_it_does),
        }

    def _extract_functions(self, description: str) -> List[str]:
        """Extract ingredient functions from description text."""
        function_keywords: Dict[str, str] = {
            "moisturizer": "humectant",
            "moisturising": "humectant",
            "moisturizing": "humectant",
            "hydrating": "humectant",
            "hydration": "humectant",
            "emollient": "emollient",
            "soothing": "soothing",
            "calming": "soothing",
            "antioxidant": "antioxidant",
            "preservative": "preservative",
            "cleansing": "surfactant",
            "surfactant": "surfactant",
            "exfoliant": "exfoliant",
            "exfoliating": "exfoliant",
            "fragrance": "fragrance",
            "sunscreen": "uv_filter",
            "uv filter": "uv_filter",
            "brightening": "brightening",
            "firming": "firming",
            "conditioning": "conditioning",
            "anti-aging": "anti_aging",
            "anti-wrinkle": "anti_aging",
        }

        found: List[str] = []
        desc_lower = description.lower()

        for keyword, function in function_keywords.items():
            if keyword in desc_lower and function not in found:
                found.append(function)

        return found
