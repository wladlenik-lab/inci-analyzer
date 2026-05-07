"""
EWG Skin Deep Database Adapter
https://www.ewg.org/skindeep/

EWG provides safety scores (1-10) for cosmetic ingredients.
"""

import json
import logging
import re
import urllib.parse
from typing import Any, Dict, List, Optional

from bs4 import BeautifulSoup

from .base_adapter import BaseDataAdapter

logger = logging.getLogger(__name__)

_SEARCH_URL = "https://www.ewg.org/skindeep/search/"
# EWG sometimes exposes a REST search endpoint used by their React frontend
_API_SEARCH_URL = "https://www.ewg.org/skindeep/api/v2/ingredient/search/"


class EWGAdapter(BaseDataAdapter):
    """
    Adapter for EWG Skin Deep database.

    EWG scores:
    1-2: Low hazard (green)
    3-6: Moderate hazard (yellow)
    7-10: High hazard (red)

    EWG's website is React-based, so the scraper tries three strategies:
    1. Parse the ``__NEXT_DATA__`` / embedded JSON blobs in ``<script>`` tags
    2. Parse static HTML ingredient cards in the search-results page
    3. Fetch the ingredient detail page once a URL is found
    """

    @property
    def source_name(self) -> str:
        return "ewg"

    @property
    def base_url(self) -> str:
        return "https://www.ewg.org/skindeep"

    def _get_headers(self) -> Dict[str, str]:
        headers = super()._get_headers()
        headers["Referer"] = "https://www.ewg.org/skindeep/"
        return headers

    # ------------------------------------------------------------------
    # Public search API
    # ------------------------------------------------------------------

    async def search_ingredient(self, inci_name: str) -> Optional[Dict[str, Any]]:
        """Search EWG Skin Deep for an ingredient.

        Attempt order:
        1. JSON REST API (lightweight, preferred when available)
        2. HTML search results page + embedded Next.js JSON
        3. Static HTML card parsing
        """
        try:
            # --- Attempt 1: JSON REST endpoint ---------------------------------
            result = await self._search_via_api(inci_name)
            if result:
                return result

            # --- Attempt 2 & 3: HTML search page ------------------------------
            await self._rate_limit()
            encoded = urllib.parse.quote(inci_name)
            search_url = f"{_SEARCH_URL}?search={encoded}"
            html = await self.fetch_html(search_url)
            if not html:
                logger.warning("[ewg] No HTML returned for '%s'", inci_name)
                return None

            # Try embedded JSON first (faster and more reliable)
            raw = self._parse_next_data(html, inci_name)
            if raw:
                logger.debug(
                    "[ewg] Extracted data via __NEXT_DATA__ for '%s'", inci_name
                )
                return self.normalize_data(raw)

            # Fall back to HTML card parsing
            raw = self._parse_search_html(html, inci_name)
            if raw:
                logger.debug(
                    "[ewg] Extracted data via HTML parsing for '%s'", inci_name
                )
                return self.normalize_data(raw)

            logger.warning("[ewg] Could not extract data for '%s'", inci_name)
            return None

        except Exception as exc:
            logger.error("[ewg] Unexpected error for '%s': %s", inci_name, exc)
            return None

    # ------------------------------------------------------------------
    # Strategy 1 — JSON REST API
    # ------------------------------------------------------------------

    async def _search_via_api(self, inci_name: str) -> Optional[Dict[str, Any]]:
        """Try EWG's internal REST API for ingredient search."""
        try:
            await self._rate_limit()
            session = await self._get_session()
            params = {"query": inci_name, "limit": "5"}
            api_headers = self._get_headers()
            api_headers["Accept"] = "application/json"
            api_headers["X-Requested-With"] = "XMLHttpRequest"

            async with session.get(
                _API_SEARCH_URL, params=params, headers=api_headers
            ) as resp:
                if resp.status != 200:
                    return None
                content_type = resp.headers.get("Content-Type", "")
                if "json" not in content_type:
                    return None
                data = await resp.json(content_type=None)
        except Exception:
            return None

        # Normalise whatever shape the API returns
        return self._normalise_api_response(data, inci_name)

    def _normalise_api_response(
        self, data: Any, inci_name: str
    ) -> Optional[Dict[str, Any]]:
        """Parse EWG REST response (list or dict) into our raw format."""
        if not data:
            return None

        # Unwrap common envelope shapes
        if isinstance(data, dict):
            data = (
                data.get("results")
                or data.get("ingredients")
                or data.get("data")
                or data.get("items")
                or []
            )

        if not isinstance(data, list) or not data:
            return None

        # Find the best match (closest name)
        best = self._find_best_match(data, inci_name)
        if not best:
            return None

        score = self._coerce_score(
            best.get("score") or best.get("ewg_score") or best.get("hazard_score")
        )
        concerns = best.get("concerns") or best.get("hazards") or []
        if isinstance(concerns, str):
            concerns = [c.strip() for c in concerns.split(",") if c.strip()]

        return {
            "inci_name": best.get("name") or best.get("inci_name") or inci_name,
            "score": score,
            "concerns": concerns,
            "category": best.get("category", ""),
            "about": best.get("description", best.get("about", "")),
            "functions": best.get("functions", []),
            "data_availability": best.get(
                "data_quality", best.get("data_availability", "")
            ),
            "url": best.get("url", ""),
        }

    # ------------------------------------------------------------------
    # Strategy 2 — Next.js __NEXT_DATA__ embedded JSON
    # ------------------------------------------------------------------

    def _parse_next_data(self, html: str, inci_name: str) -> Optional[Dict[str, Any]]:
        """Extract ingredient data from the Next.js ``__NEXT_DATA__`` blob."""
        soup = BeautifulSoup(html, "html.parser")

        # Also look for any <script type="application/json"> blobs
        script_tags = soup.find_all("script")
        for script in script_tags:
            src = script.get("src", "")
            if src:
                continue  # external script, skip
            content = script.string or ""
            if not content:
                continue

            # __NEXT_DATA__ is the most reliable
            if "__NEXT_DATA__" in content or "pageProps" in content:
                try:
                    # Strip the variable assignment if present
                    json_text = re.sub(
                        r"^\s*window\.__NEXT_DATA__\s*=\s*", "", content.strip()
                    )
                    blob = json.loads(json_text)
                    return self._extract_from_next_blob(blob, inci_name)
                except (json.JSONDecodeError, ValueError):
                    pass

            # Plain JSON arrays/objects that might contain ingredient lists
            if inci_name.lower() in content.lower() and content.strip().startswith(
                ("{", "[")
            ):
                try:
                    blob = json.loads(content.strip())
                    result = self._extract_from_json_blob(blob, inci_name)
                    if result:
                        return result
                except (json.JSONDecodeError, ValueError):
                    pass

        return None

    def _extract_from_next_blob(
        self, blob: Any, inci_name: str
    ) -> Optional[Dict[str, Any]]:
        """Recursively search a Next.js data blob for ingredient data."""
        if not isinstance(blob, dict):
            return None

        # Walk common Next.js structures
        page_props = blob.get("props", {}).get("pageProps", {})

        # Try known shapes first
        for key in (
            "searchResults",
            "results",
            "ingredients",
            "ingredient",
            "items",
            "data",
        ):
            candidate = page_props.get(key)
            if candidate:
                result = self._extract_from_json_blob(candidate, inci_name)
                if result:
                    return result

        # Deep search as a last resort
        return self._extract_from_json_blob(page_props, inci_name)

    def _extract_from_json_blob(
        self, blob: Any, inci_name: str
    ) -> Optional[Dict[str, Any]]:
        """Recursively walk a JSON structure to find ingredient data."""
        if isinstance(blob, list):
            best = self._find_best_match(blob, inci_name)
            if best:
                return self._normalise_api_response([best], inci_name)
            for item in blob:
                result = self._extract_from_json_blob(item, inci_name)
                if result:
                    return result

        elif isinstance(blob, dict):
            # Quick hit — does this object itself look like an ingredient record?
            name = (
                blob.get("name")
                or blob.get("inci_name")
                or blob.get("ingredient_name")
                or ""
            )
            if name and inci_name.lower() in name.lower():
                return self._normalise_api_response([blob], inci_name)

            # Recurse into sub-structures (limited depth to avoid over-scanning)
            for v in blob.values():
                if isinstance(v, (dict, list)):
                    result = self._extract_from_json_blob(v, inci_name)
                    if result:
                        return result

        return None

    # ------------------------------------------------------------------
    # Strategy 3 — Static HTML card parsing
    # ------------------------------------------------------------------

    def _parse_search_html(self, html: str, inci_name: str) -> Optional[Dict[str, Any]]:
        """Parse EWG search-results HTML for ingredient cards."""
        soup = BeautifulSoup(html, "html.parser")

        # EWG uses class names like "ingredient-item", "search-result", etc.
        card_selectors = [
            # CSS class patterns for ingredient cards
            lambda s: s.find_all(
                attrs={
                    "class": re.compile(r"ingredient|product|result|item|card", re.I)
                }
            ),
            # Fallback: any <li> or <article> within a results container
            lambda s: s.select(
                "ul.results li, ol.results li, .search-results li, "
                "article, .ingredient-card"
            ),
        ]

        candidates = []
        for selector in card_selectors:
            found = selector(soup)
            if found:
                candidates.extend(found)
            if len(candidates) >= 20:
                break

        best_card = None
        best_score_distance = float("inf")

        for card in candidates:
            text = card.get_text(" ", strip=True)
            if inci_name.lower() not in text.lower():
                continue

            name_dist = self._name_similarity(self._extract_card_name(card), inci_name)
            if name_dist < best_score_distance:
                best_score_distance = name_dist
                best_card = card

        if not best_card:
            return None

        return self._extract_card_data(best_card, inci_name)

    def _extract_card_name(self, card: Any) -> str:
        """Try to pull the ingredient name out of a result card element."""
        for selector in (
            "[class*='name']",
            "[class*='title']",
            "h1",
            "h2",
            "h3",
            "h4",
            "strong",
        ):
            el = card.select_one(selector)
            if el:
                return el.get_text(strip=True)
        return card.get_text(strip=True)[:60]

    def _extract_card_data(self, card: Any, inci_name: str) -> Dict[str, Any]:
        """Extract score, concerns, and name from a BeautifulSoup card element."""
        card_text = card.get_text(" ", strip=True)

        # --- Score extraction -----------------------------------------------
        score: Optional[int] = None

        # Look for elements with score-related class names
        score_el = card.select_one(
            "[class*='score'], [class*='hazard'], [class*='rating'], "
            "[class*='circle'], [aria-label*='score'], [data-score]"
        )
        if score_el:
            score = self._coerce_score(
                score_el.get("data-score")
                or score_el.get("aria-label")
                or score_el.get_text(strip=True)
            )

        # Fallback: regex scan for "Score: N" or standalone digit 1-10
        if score is None:
            m = re.search(r"(?:score|hazard)[:\s]*(\d{1,2})", card_text, re.I)
            if m:
                score = self._coerce_score(m.group(1))
        if score is None:
            # Lone digit near the top of the card
            m = re.search(r"\b([1-9]|10)\b", card_text[:100])
            if m:
                score = self._coerce_score(m.group(1))

        # --- Concerns extraction --------------------------------------------
        concerns: List[str] = []
        concern_el = card.select_one(
            "[class*='concern'], [class*='hazard-list'], [class*='tag']"
        )
        if concern_el:
            concerns = [
                c.get_text(strip=True)
                for c in concern_el.find_all(["li", "span", "a"])
                if c.get_text(strip=True)
            ]

        # --- Category extraction --------------------------------------------
        category = ""
        cat_el = card.select_one("[class*='category'], [class*='type']")
        if cat_el:
            category = cat_el.get_text(strip=True)

        # --- URL extraction -------------------------------------------------
        url = ""
        link = card.find("a", href=re.compile(r"/skindeep/ingredient/", re.I))
        if link:
            href = link.get("href", "")
            url = href if href.startswith("http") else f"https://www.ewg.org{href}"

        return {
            "inci_name": inci_name,
            "score": score,
            "concerns": concerns,
            "category": category,
            "about": "",
            "functions": [],
            "data_availability": "",
            "url": url,
        }

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _find_best_match(items: List[Any], inci_name: str) -> Optional[Dict[str, Any]]:
        """Return the dict from *items* whose name most closely matches
        *inci_name*.  Falls back to the first item if nothing matches well."""
        if not items:
            return None

        inci_lower = inci_name.lower()
        scored = []
        for item in items:
            if not isinstance(item, dict):
                continue
            name = (
                item.get("name")
                or item.get("inci_name")
                or item.get("ingredient_name")
                or ""
            ).lower()
            if inci_lower in name or name in inci_lower:
                dist = abs(len(name) - len(inci_lower))
                scored.append((dist, item))

        if scored:
            scored.sort(key=lambda x: x[0])
            return scored[0][1]

        # No name match — return first dict element
        for item in items:
            if isinstance(item, dict):
                return item
        return None

    @staticmethod
    def _name_similarity(a: str, b: str) -> float:
        """Simple character-distance heuristic (lower = closer)."""
        a, b = a.lower().strip(), b.lower().strip()
        if a == b:
            return 0.0
        if b in a or a in b:
            return abs(len(a) - len(b))
        return float(len(a) + len(b))

    @staticmethod
    def _coerce_score(raw: Any) -> Optional[int]:
        """Convert a raw score value (str, int, float) to an integer 1-10."""
        if raw is None:
            return None
        if isinstance(raw, (int, float)):
            val = int(raw)
            return val if 1 <= val <= 10 else None
        m = re.search(r"\b(\d{1,2})\b", str(raw))
        if m:
            val = int(m.group(1))
            return val if 1 <= val <= 10 else None
        return None

    # ------------------------------------------------------------------
    # Data normalisation
    # ------------------------------------------------------------------

    def normalize_data(self, raw_data: Dict[str, Any]) -> Dict[str, Any]:
        """Normalise EWG raw dict to the standard internal format."""
        if not raw_data:
            return {}

        ewg_score = raw_data.get("score")

        # Convert EWG 1-10 scale to our 0-10 safety scale
        # EWG 1  = safest  →  safety 10
        # EWG 10 = riskiest → safety 0
        if ewg_score is not None:
            if ewg_score <= 2:
                safety_score = 8.0 + (2 - ewg_score)  # 8.0 – 10.0
            elif ewg_score <= 6:
                safety_score = 4.0 + (6 - ewg_score)  # 4.0 – 7.0
            else:
                safety_score = max(0.0, 3.0 - (ewg_score - 7))  # 0.0 – 3.0
        else:
            safety_score = None

        concerns = raw_data.get("concerns", [])
        if isinstance(concerns, str):
            concerns = [c.strip() for c in concerns.split(",") if c.strip()]

        return {
            "source": self.source_name,
            "inci_name": raw_data.get("inci_name"),
            "ewg_score": ewg_score,
            "safety_score": safety_score,
            "ewg_category": raw_data.get("category", ""),
            "ewg_concerns": concerns,
            "data_quality": raw_data.get("data_availability", ""),
            "description": raw_data.get("about", ""),
            "functions": raw_data.get("functions", []),
            "url": raw_data.get("url", ""),
        }

    # ------------------------------------------------------------------
    # Kept for backward compatibility
    # ------------------------------------------------------------------

    def parse_ewg_score_from_page(self, html_content: str) -> Optional[int]:
        """Parse EWG score from a full ingredient-page HTML string."""
        soup = BeautifulSoup(html_content, "html.parser")
        score_el = soup.select_one("[class*='score'], [class*='hazard'], [data-score]")
        if score_el:
            return self._coerce_score(
                score_el.get("data-score") or score_el.get_text(strip=True)
            )
        return None
