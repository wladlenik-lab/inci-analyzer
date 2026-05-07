"""
PubMed/NIH Adapter for Scientific Data
https://pubmed.ncbi.nlm.nih.gov/

Provides scientific literature and clinical studies about ingredients.
Uses NCBI E-utilities API.
"""

import logging
from typing import Optional, Dict, Any, List
from .base_adapter import BaseDataAdapter

logger = logging.getLogger(__name__)


class PubMedAdapter(BaseDataAdapter):
    """
    Adapter for PubMed/NCBI scientific database.

    Uses E-utilities API (free, no API key required for basic usage).
    https://www.ncbi.nlm.nih.gov/books/NBK25501/
    """

    def __init__(self, cache_ttl_hours: int = 168):
        super().__init__(cache_ttl_hours)
        self.api_key = None  # Optional: Get from NCBI for higher rate limits

    @property
    def source_name(self) -> str:
        return "pubmed"

    @property
    def base_url(self) -> str:
        return "https://eutils.ncbi.nlm.nih.gov/entrez/eutils"

    async def search_ingredient(self, inci_name: str) -> Optional[Dict[str, Any]]:
        """
        Search PubMed for scientific articles about ingredient.

        Returns summary of research findings, not full text.
        """
        try:
            # Search for ingredient in cosmetic/skincare context
            query = f"{inci_name} cosmetic skin topical"

            params = {
                "db": "pubmed",
                "term": query,
                "retmax": 10,
                "retmode": "json",
                "sort": "relevance"
            }

            if self.api_key:
                params["api_key"] = self.api_key

            result = await self.fetch("/esearch.fcgi", params)

            if result and "esearchresult" in result:
                idlist = result["esearchresult"].get("idlist", [])
                if idlist:
                    # Fetch summaries for found articles
                    summaries = await self._fetch_summaries(idlist[:5])
                    return {
                        "search_term": inci_name,
                        "article_count": result["esearchresult"].get("count", 0),
                        "articles": summaries,
                    }

            return None

        except Exception as e:
            logger.error(f"Error searching PubMed: {e}")
            return None

    async def _fetch_summaries(self, pmids: List[str]) -> List[Dict[str, Any]]:
        """
        Fetch article summaries by PubMed IDs.
        """
        try:
            params = {
                "db": "pubmed",
                "id": ",".join(pmids),
                "retmode": "json"
            }

            if self.api_key:
                params["api_key"] = self.api_key

            result = await self.fetch("/esummary.fcgi", params)

            summaries = []
            if result and "result" in result:
                for pmid in pmids:
                    article = result["result"].get(pmid, {})
                    if article:
                        summaries.append({
                            "pmid": pmid,
                            "title": article.get("title", ""),
                            "authors": [a.get("name", "") for a in article.get("authors", [])[:3]],
                            "journal": article.get("fulljournalname", ""),
                            "year": article.get("pubdate", "")[:4],
                            "url": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
                        })

            return summaries

        except Exception as e:
            logger.error(f"Error fetching PubMed summaries: {e}")
            return []

    def normalize_data(self, raw_data: Dict) -> Dict[str, Any]:
        """
        Normalize PubMed data to standard format.
        """
        if not raw_data:
            return {}

        articles = raw_data.get("articles", [])

        # Extract key findings (would require NLP/LLM in production)
        # For now, just return article metadata
        return {
            "source": self.source_name,
            "research_available": raw_data.get("article_count", 0) > 0,
            "article_count": raw_data.get("article_count", 0),
            "evidence_level": self._calculate_evidence_level(articles),
            "key_studies": articles[:3],
            "search_url": f"https://pubmed.ncbi.nlm.nih.gov/?term={raw_data.get('search_term', '').replace(' ', '+')}",
        }

    def _calculate_evidence_level(self, articles: List[Dict]) -> str:
        """
        Rough estimate of evidence level based on article count.
        """
        count = len(articles)
        if count >= 20:
            return "strong"
        elif count >= 5:
            return "moderate"
        elif count > 0:
            return "weak"
        return "none"

    async def fetch_pubmed_central(self, pmid: str) -> Optional[str]:
        """
        Check if full text is available in PubMed Central.
        """
        try:
            params = {
                "db": "pmc",
                "linkname": "pubmed_pmc",
                "id": pmid,
                "retmode": "json"
            }

            if self.api_key:
                params["api_key"] = self.api_key

            result = await self.fetch("/elink.fcgi", params)
            # Parse result for PMC ID
            return None

        except Exception as e:
            logger.error(f"Error fetching PMC link: {e}")
            return None
