"""
INCIDecoder Adapter
https://incidecoder.com

INCIDecoder provides detailed ingredient information including:
- What it is
- What it does
- INCI function
- Comedogenicity rating
"""

import logging
import re
import urllib.parse
from typing import Any, Dict, List, Optional

from bs4 import BeautifulSoup

from .base_adapter import BaseDataAdapter

logger = logging.getLogger(__name__)

_BASE_URL = "https://incidecoder.com"
_INGREDIENT_URL = f"{_BASE_URL}/ingredients"
_SEARCH_URL = f"{_BASE_URL}/search"


def _slugify(name: str) -> str:
    """Convert an INCI name to an INCIDecoder URL slug.

    Examples:
        "Niacinamide"         → "niacinamide"
        "Sodium Hyaluronate"  → "sodium-hyaluronate"
        "C12-15 Alkyl Benzoate" → "c12-15-alkyl-benzoate"
    """
    slug = name.lower().strip()
    # Replace any non-alphanumeric character run with a single hyphen
    slug = re.sub(r"[^a-z0-9]+", "-", slug)
    slug = slug.strip("-")
    return slug


class INCIDecoderAdapter(BaseDataAdapter):
    """
    Adapter for INCIDecoder ingredient database.

    Scraping strategy:
    1. Build a slug from the INCI name and fetch
       ``https://incidecoder.com/ingredients/<slug>``
    2. If the page returns 404 or is empty, fall back to the search endpoint:
       ``https://incidecoder.com/search?query=<inci_name>``
       and follow the first result link.
    3. Parse the ingredient page with BeautifulSoup.
    """

    @property
    def source_name(self) -> str:
        return "incidecoder"

    @property
    def base_url(self) -> str:
        return _BASE_URL

    def _get_headers(self) -> Dict[str, str]:
        headers = super()._get_headers()
        headers["Accept"] = (
            "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
        )
        headers["Accept-Language"] = "en-US,en;q=0.5"
        headers["Referer"] = "https://incidecoder.com/"
        return headers

    # ------------------------------------------------------------------
    # Public search API
    # ------------------------------------------------------------------

    async def search_ingredient(self, inci_name: str) -> Optional[Dict[str, Any]]:
        """Search INCIDecoder for an ingredient.

        1. Try the direct ingredient-page URL derived from the slug.
        2. If that fails (404 / no useful content), search and follow first result.
        """
        try:
            # --- Direct page -----------------------------------------------
            await self._rate_limit()
            slug = _slugify(inci_name)
            direct_url = f"{_INGREDIENT_URL}/{slug}"
            html = await self.fetch_html(direct_url)

            if html and self._page_has_ingredient_data(html):
                raw = self._parse_ingredient_page(html, inci_name, direct_url)
                if raw:
                    logger.debug(
                        "[incidecoder] Scraped direct page for '%s'", inci_name
                    )
                    return self.normalize_data(raw)

            # --- Search fallback -------------------------------------------
            await self._rate_limit()
            encoded = urllib.parse.quote(inci_name)
            search_url = f"{_SEARCH_URL}?query={encoded}"
            search_html = await self.fetch_html(search_url)

            if not search_html:
                logger.warning("[incidecoder] No HTML from search for '%s'", inci_name)
                return None

            ingredient_url = self._extract_first_result_url(search_html, inci_name)
            if not ingredient_url:
                logger.warning("[incidecoder] No results found for '%s'", inci_name)
                return None

            # Fetch the resolved ingredient page
            await self._rate_limit()
            page_html = await self.fetch_html(ingredient_url)
            if not page_html:
                return None

            raw = self._parse_ingredient_page(page_html, inci_name, ingredient_url)
            if raw:
                logger.debug(
                    "[incidecoder] Scraped via search for '%s' → %s",
                    inci_name,
                    ingredient_url,
                )
                return self.normalize_data(raw)

            logger.warning(
                "[incidecoder] Could not parse ingredient page for '%s'", inci_name
            )
            return None

        except Exception as exc:
            logger.error("[incidecoder] Unexpected error for '%s': %s", inci_name, exc)
            return None

    # ------------------------------------------------------------------
    # Search result extraction
    # ------------------------------------------------------------------

    def _extract_first_result_url(self, html: str, inci_name: str) -> Optional[str]:
        """Extract the first matching ingredient URL from an INCIDecoder search page."""
        soup = BeautifulSoup(html, "html.parser")

        # INCIDecoder search results typically have links like:
        #   <a class="dc-title" href="/ingredients/niacinamide">Niacinamide</a>
        # or results wrapped in list items
        candidate_links: List[Any] = []

        # Highest-priority: links with class containing "title" pointing to /ingredients/
        for a in soup.find_all("a", href=re.compile(r"^/ingredients/", re.I)):
            candidate_links.append(a)

        if not candidate_links:
            # Broader fallback: any link to /ingredients/
            candidate_links = soup.find_all(
                "a", href=re.compile(r"/ingredients/", re.I)
            )

        inci_lower = inci_name.lower()
        best_url: Optional[str] = None
        best_dist = float("inf")

        for link in candidate_links:
            link_text = link.get_text(strip=True).lower()
            href = link.get("href", "")
            if not href:
                continue

            dist = abs(len(link_text) - len(inci_lower))
            if inci_lower in link_text or link_text in inci_lower:
                dist = 0.0  # exact / substring match wins immediately

            if dist < best_dist:
                best_dist = dist
                best_url = href if href.startswith("http") else f"{_BASE_URL}{href}"
            if dist == 0.0:
                break  # can't do better

        return best_url

    # ------------------------------------------------------------------
    # Ingredient page parser
    # ------------------------------------------------------------------

    @staticmethod
    def _page_has_ingredient_data(html: str) -> bool:
        """Quick check: does this HTML look like a real ingredient page?"""
        soup = BeautifulSoup(html, "html.parser")
        # INCIDecoder ingredient pages always have an <h1> with the name
        # and at least one of the known content containers.
        has_h1 = bool(soup.find("h1"))
        has_content = bool(
            soup.find(id=re.compile(r"whatitdoes|inci-name|ingredient", re.I))
            or soup.find(
                attrs={"class": re.compile(r"ingredient|inci|whatitdoes", re.I)}
            )
        )
        return has_h1 and has_content

    def _parse_ingredient_page(
        self, html: str, inci_name: str, page_url: str
    ) -> Optional[Dict[str, Any]]:
        """Parse an INCIDecoder ingredient detail page.

        Extracts:
        - ``inci_name``       – confirmed from the page heading
        - ``what_it_does``    – the "What it does" / description text
        - ``inci_functions``  – list of function tags
        - ``what_it_is``      – category / origin description
        - ``comedogenicity``  – integer 0-5 (or None)
        - ``irritancy``       – integer 0-5 (or None)
        - ``url``             – the page URL
        """
        soup = BeautifulSoup(html, "html.parser")

        # ---- INCI name -------------------------------------------------------
        parsed_name = inci_name  # fallback to what was searched
        h1 = soup.find("h1")
        if h1:
            parsed_name = h1.get_text(strip=True) or inci_name

        # ---- "What it does" description ------------------------------------
        what_it_does = self._extract_what_it_does(soup)

        # ---- "What it is" (type/origin) ------------------------------------
        what_it_is = self._extract_what_it_is(soup)

        # ---- INCI functions ------------------------------------------------
        inci_functions = self._extract_inci_functions(soup)

        # ---- Comedogenicity & irritancy rating -----------------------------
        comedogenicity = self._extract_rating(soup, "comedogenicit")
        irritancy = self._extract_rating(soup, "irritanc")

        return {
            "inci_name": parsed_name,
            "what_it_does": what_it_does,
            "what_it_is": what_it_is,
            "inci_functions": inci_functions,
            "comedogenicity": comedogenicity,
            "irritancy": irritancy,
            "url": page_url,
        }

    # ---- Sub-parsers -------------------------------------------------------

    @staticmethod
    def _extract_what_it_does(soup: BeautifulSoup) -> str:
        """Extract the ingredient description / 'what it does' text."""
        # INCIDecoder commonly uses id="whatitdoes" or a section with that label
        selectors = [
            "#whatitdoes",
            "[id*='whatitdoes']",
            "[class*='whatitdoes']",
            "[class*='ingredient-description']",
            "[class*='description']",
        ]
        for sel in selectors:
            el = soup.select_one(sel)
            if el:
                text = el.get_text(" ", strip=True)
                if len(text) > 20:
                    return text

        # Fallback: a <p> tag that comes after an h2/h3 mentioning "what it does"
        for heading in soup.find_all(["h2", "h3", "h4"]):
            if "what it does" in heading.get_text(strip=True).lower():
                sibling = heading.find_next_sibling(["p", "div"])
                if sibling:
                    return sibling.get_text(" ", strip=True)

        return ""

    @staticmethod
    def _extract_what_it_is(soup: BeautifulSoup) -> str:
        """Extract the 'what it is' / origin / category text."""
        selectors = [
            "#whatitis",
            "[id*='whatitis']",
            "[class*='whatitis']",
            "[class*='ingredient-type']",
        ]
        for sel in selectors:
            el = soup.select_one(sel)
            if el:
                text = el.get_text(" ", strip=True)
                if text:
                    return text

        for heading in soup.find_all(["h2", "h3", "h4"]):
            if "what it is" in heading.get_text(strip=True).lower():
                sibling = heading.find_next_sibling(["p", "div", "span"])
                if sibling:
                    return sibling.get_text(" ", strip=True)

        return ""

    @staticmethod
    def _extract_inci_functions(soup: BeautifulSoup) -> List[str]:
        """Extract INCI function tags listed on the page."""
        functions: List[str] = []

        # INCIDecoder lists functions as badge-like spans/links
        # inside a container with a class like "functions" or "inci-function"
        func_containers = soup.select(
            "[class*='function'], [class*='tag'], [id*='function']"
        )
        for container in func_containers:
            for item in container.find_all(["span", "a", "li"]):
                text = item.get_text(strip=True)
                if text and len(text) < 60 and text not in functions:
                    functions.append(text)
            if functions:
                break  # stop after the first real functions container

        # Fallback: look for a label "INCI functions:" followed by a list
        if not functions:
            full_text = soup.get_text(" ")
            m = re.search(
                r"INCI\s+function[s]?\s*[:\-]\s*([^\n]{1,200})",
                full_text,
                re.IGNORECASE,
            )
            if m:
                raw = m.group(1)
                functions = [f.strip() for f in re.split(r"[,;|/]", raw) if f.strip()]

        return functions[:10]  # sanity cap

    @staticmethod
    def _extract_rating(soup: BeautifulSoup, keyword: str) -> Optional[int]:
        """Extract a numeric rating (0-5) for a given keyword (e.g. 'comedogenic')."""
        # INCIDecoder sometimes shows ratings as: "Comedogenicity: 2/5"
        full_text = soup.get_text(" ")
        pattern = rf"{keyword}\w*\s*[:\-]?\s*(\d)\s*(?:/\s*5)?"
        m = re.search(pattern, full_text, re.IGNORECASE)
        if m:
            val = int(m.group(1))
            if 0 <= val <= 5:
                return val

        # Also check data attributes and aria-labels
        candidates = soup.find_all(attrs={"class": re.compile(keyword, re.I)})
        for el in candidates:
            # Look for a digit inside or in a data attribute
            for attr in ("data-value", "data-rating", "aria-label"):
                raw = el.get(attr, "")
                m2 = re.search(r"\b([0-5])\b", str(raw))
                if m2:
                    return int(m2.group(1))
            text = el.get_text(strip=True)
            m3 = re.search(r"\b([0-5])\b", text)
            if m3:
                return int(m3.group(1))

        return None

    # ------------------------------------------------------------------
    # Data normalisation
    # ------------------------------------------------------------------

    def normalize_data(self, raw_data: Dict[str, Any]) -> Dict[str, Any]:
        """Normalise INCIDecoder raw dict to the standard internal format."""
        if not raw_data:
            return {}

        # INCIDecoder comedogenicity is 0-5; convert to 0-10
        comedogenicity = raw_data.get("comedogenicity")
        comedogenicity_score = (
            (comedogenicity * 2) if comedogenicity is not None else None
        )

        return {
            "source": self.source_name,
            "inci_name": raw_data.get("inci_name"),
            "description": raw_data.get("what_it_does", ""),
            "functions": raw_data.get("inci_functions", []),
            "comedogenicity": comedogenicity,
            "comedogenicity_score": comedogenicity_score,
            "irritancy": raw_data.get("irritancy"),
            "ingredient_type": self._map_ingredient_type(
                raw_data.get("what_it_is", "")
            ),
            "url": raw_data.get("url"),
        }

    def _map_ingredient_type(self, what_it_is: str) -> Optional[str]:
        """Map INCIDecoder 'what it is' text to a normalised ingredient type."""
        type_mapping = {
            "surfactant": "surfactant",
            "cleansing": "surfactant",
            "emollient": "emollient",
            "moisturizer": "humectant",
            "humectant": "humectant",
            "preservative": "preservative",
            "antioxidant": "antioxidant",
            "fragrance": "fragrance",
            "colorant": "colorant",
            "sunscreen": "uv_filter",
        }

        what_lower = what_it_is.lower()
        for key, value in type_mapping.items():
            if key in what_lower:
                return value
        return None

    # ------------------------------------------------------------------
    # Legacy helper (kept for backward compatibility)
    # ------------------------------------------------------------------

    async def parse_ingredient_page(self, html_content: str) -> Dict[str, Any]:
        """Parse INCIDecoder ingredient page HTML (public legacy API)."""
        raw = self._parse_ingredient_page(html_content, "", "")
        return raw if raw else {}
