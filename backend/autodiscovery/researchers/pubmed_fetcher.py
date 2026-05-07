import logging
import httpx
import json
import asyncio
from typing import Dict, Any
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type
from backend.core.config import settings
from backend.core.ollama_client import ollama_client

logger = logging.getLogger(__name__)

# Use Ollama for LLM summarization (unlimited, local, free)

class PubMedFetcher:
    SEARCH_URL = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi"
    FETCH_URL = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi"
    
    # Rate limiting: max 2 concurrent requests (conservative for PubMed: 3/sec without key, 10/sec with key)
    _semaphore = asyncio.Semaphore(2)
    
    @staticmethod
    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=3, max=15),
        retry=retry_if_exception_type((httpx.HTTPStatusError, httpx.NetworkError, httpx.TimeoutException)),
        before_sleep=lambda retry_state: logger.warning(f"PubMed retry {retry_state.attempt_number}/3 after error")
    )
    async def _make_request(client: httpx.AsyncClient, url: str, params: dict = None) -> httpx.Response:
        """Make request with retry logic and rate limiting"""
        async with PubMedFetcher._semaphore:
            response = await client.get(url, params=params)
            
            # Handle rate limiting (429) specifically
            if response.status_code == 429:
                logger.warning(f"PubMed rate limit hit (429), waiting 10s before retry...")
                await asyncio.sleep(10)  # PubMed requires longer wait
                response.raise_for_status()
            
            # Handle 503 (service unavailable) - often means rate limit
            if response.status_code == 503:
                logger.warning(f"PubMed service busy (503), waiting 5s before retry...")
                await asyncio.sleep(5)
                response.raise_for_status()
            
            response.raise_for_status()
            return response
    
    async def fetch(self, ingredient_name: str) -> Dict[str, Any]:
        """
        Fetches abstracts from PubMed and summarizes findings via LLM.
        Calculates Evidence Level based on articles found.
        Includes rate limiting (max 2 concurrent) and retry logic.
        """
        result = {
            "evidence_level": "none",
            "clinical_studies_count": 0,
            "summary": None
        }
        
        # Check cache first
        if not hasattr(self, '_cache'):
            self._cache = {}
        cache_key = ingredient_name.lower()
        if cache_key in self._cache:
            logger.debug(f"PubMed cache hit for {ingredient_name}")
            return self._cache[cache_key]
        
        term = f"{ingredient_name}[Title/Abstract] AND (skin[Title/Abstract] OR cosmetic[Title/Abstract] OR dermatology[Title/Abstract])"
        
        async with httpx.AsyncClient(timeout=15.0) as client:
            try:
                # 1. Search for top 5 articles with retry
                search_params = {
                    "db": "pubmed",
                    "term": term,
                    "retmode": "json",
                    "retmax": 5
                }
                try:
                    search_res = await self._make_request(client, self.SEARCH_URL, search_params)
                except httpx.HTTPStatusError as e:
                    if e.response.status_code == 429:
                        logger.warning(f"PubMed rate limit for {ingredient_name}, giving up")
                        return result
                    raise
                    
                data = search_res.json()
                id_list = data.get("esearchresult", {}).get("idlist", [])
                total_hits = int(data.get("esearchresult", {}).get("count", 0))
                
                result["clinical_studies_count"] = total_hits
                
                if total_hits == 0:
                    return result
                
                # Determine basic evidence level
                if total_hits > 20:
                    result["evidence_level"] = "strong"
                elif total_hits > 5:
                    result["evidence_level"] = "moderate"
                else:
                    result["evidence_level"] = "weak"
                    
                # 2. Fetch Abstracts with retry
                fetch_params = {
                    "db": "pubmed",
                    "id": ",".join(id_list),
                    "retmode": "text",
                    "rettype": "abstract"
                }
                try:
                    fetch_res = await self._make_request(client, self.FETCH_URL, fetch_params)
                    abstracts = fetch_res.text
                except Exception as e:
                    logger.warning(f"PubMed abstracts fetch failed for {ingredient_name}: {e}")
                    abstracts = None
                
                if abstracts and abstracts.strip():
                    # 3. Summarize via Ollama (local LLM, unlimited)
                    prompt = (
                        f"Please summarize the following PubMed abstracts regarding the ingredient '{ingredient_name}' "
                        f"in skincare/cosmetics. Focus on safety, efficacy, and key findings. Keep it to 3-4 sentences in Russian.\n\n"
                        f"Abstracts:\n{abstracts[:3000]}"
                    )

                    try:
                        llm_res = await ollama_client.generate(prompt)
                        result["summary"] = llm_res.get("content", "").strip()
                    except Exception as e:
                        logger.error(f"Ollama summarization failed: {e}")

            except Exception as e:
                logger.error(f"PubMed API error for {ingredient_name}: {e}")
                # Don't cache errors
                return result
            
            # Cache successful results
            self._cache[cache_key] = result
            
        return result
