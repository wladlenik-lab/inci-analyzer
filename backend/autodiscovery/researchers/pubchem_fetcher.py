import logging
import httpx
import asyncio
from typing import Dict, Any, List
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type

logger = logging.getLogger(__name__)

class PubChemFetcher:
    BASE_URL = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound"
    
    # Rate limiting: max 3 concurrent requests (safe for PubChem without API key)
    _semaphore = asyncio.Semaphore(3)
    
    @staticmethod
    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=2, max=10),
        retry=retry_if_exception_type((httpx.HTTPStatusError, httpx.NetworkError, httpx.TimeoutException)),
        before_sleep=lambda retry_state: logger.warning(f"PubChem retry {retry_state.attempt_number}/3 after error")
    )
    async def _make_request(client: httpx.AsyncClient, url: str) -> httpx.Response:
        """Make request with retry logic and rate limiting"""
        async with PubChemFetcher._semaphore:
            response = await client.get(url)
            
            # Handle rate limiting (429) specifically
            if response.status_code == 429:
                logger.warning(f"PubChem rate limit hit (429), waiting before retry...")
                await asyncio.sleep(5)  # Wait 5 seconds before retry
                response.raise_for_status()
            
            response.raise_for_status()
            return response
    
    async def fetch(self, ingredient_name: str) -> Dict[str, Any]:
        """
        Fetches chemical data from PubChem API using the ingredient name.
        Includes rate limiting (max 3 concurrent) and retry logic with exponential backoff.
        """
        result = {}
        
        # Check cache first (simple in-memory cache)
        if not hasattr(self, '_cache'):
            self._cache = {}
        cache_key = ingredient_name.lower()
        if cache_key in self._cache:
            logger.debug(f"PubChem cache hit for {ingredient_name}")
            return self._cache[cache_key]
        
        async with httpx.AsyncClient(timeout=10.0) as client:
            try:
                # 1. Get CID with retry
                name_url = f"{self.BASE_URL}/name/{ingredient_name}/cids/JSON"
                try:
                    name_res = await self._make_request(client, name_url)
                except httpx.HTTPStatusError as e:
                    if e.response.status_code == 404:
                        logger.debug(f"PubChem: CID not found for {ingredient_name}")
                        return result
                    raise
                    
                cid_data = name_res.json()
                cids = cid_data.get("IdentifierList", {}).get("CID", [])
                if not cids:
                    return result
                
                cid = cids[0]
                result["pubchem_cid"] = cid
                
                # 2. Get Properties with retry
                prop_url = f"{self.BASE_URL}/cid/{cid}/property/MolecularFormula,MolecularWeight,IUPACName,CanonicalSMILES/JSON"
                try:
                    prop_res = await self._make_request(client, prop_url)
                except Exception as e:
                    logger.warning(f"PubChem properties fetch failed for {ingredient_name}: {e}")
                    prop_res = None
                
                if prop_res and prop_res.status_code == 200:
                    props = prop_res.json().get("PropertyTable", {}).get("Properties", [])
                    if props:
                        p = props[0]
                        result["molecular_formula"] = p.get("MolecularFormula")
                        result["molecular_weight"] = p.get("MolecularWeight")
                        result["iupac_name"] = p.get("IUPACName")
                        result["smiles"] = p.get("CanonicalSMILES")
                
                # 3. Get Synonyms with retry
                syn_url = f"{self.BASE_URL}/cid/{cid}/synonyms/JSON"
                try:
                    syn_res = await self._make_request(client, syn_url)
                except Exception as e:
                    logger.warning(f"PubChem synonyms fetch failed for {ingredient_name}: {e}")
                    syn_res = None
                
                if syn_res and syn_res.status_code == 200:
                    syns_data = syn_res.json().get("InformationList", {}).get("Information", [])
                    if syns_data:
                        # Grab up to 20 top synonyms (PubChem often returns hundreds)
                        syns = syns_data[0].get("Synonym", [])
                        result["synonyms"] = syns[:20]
                        
            except Exception as e:
                logger.error(f"PubChem API error for {ingredient_name}: {e}")
                # Don't cache errors
                return result
            
            # Cache successful results
            self._cache[cache_key] = result
            
        return result
