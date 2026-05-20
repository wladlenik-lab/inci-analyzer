import asyncio
import logging
from typing import Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession

from backend.autodiscovery.researchers.pubchem_fetcher import PubChemFetcher
from backend.autodiscovery.researchers.pubmed_fetcher import PubMedFetcher
from backend.autodiscovery.researchers.cosing_searcher import CosIngSearcher
# LLM module removed - LLMResearcher no longer available
# from backend.autodiscovery.researchers.llm_researcher import LLMResearcher

logger = logging.getLogger(__name__)

class MultiSourceResearcher:
    """
    Orchestrates parallel data fetching from multiple sources.
    """
    def __init__(self):
        self.pubchem = PubChemFetcher()
        self.pubmed = PubMedFetcher()
        self.cosing = CosIngSearcher()
        # LLM module removed - LLMResearcher disabled
        # self.llm = LLMResearcher()
        
    async def research(self, raw_name: str, session: AsyncSession) -> Dict[str, Any]:
        """
        Fires all API calls concurrently, waits for their results, 
        and then runs the LLM synthesis.
        """
        logger.info(f"[MultiSourceResearcher] Starting deep research for: {raw_name}")
        
        # 1. Parallel fetching of structured data
        tasks = [
            self.pubchem.fetch(raw_name),
            self.pubmed.fetch(raw_name),
            self.cosing.search(raw_name, session)
        ]
        
        results = await asyncio.gather(*tasks, return_exceptions=True)
        
        pubchem_data = results[0] if not isinstance(results[0], Exception) else {}
        pubmed_data = results[1] if not isinstance(results[1], Exception) else {}
        cosing_data = results[2] if not isinstance(results[2], Exception) else {}
        
        # Log any exceptions caught during parallel execution
        for idx, res in enumerate(results):
            if isinstance(res, Exception):
                source = ["PubChem", "PubMed", "CosIng"][idx]
                logger.error(f"Error fetching from {source}: {res}")

        # 2. Sequential LLM execution (needs data from above) - DISABLED
        # llm_data = await self.llm.fill_gaps(raw_name, pubchem_data, pubmed_data, cosing_data)
        llm_data = {}

        logger.info(f"[MultiSourceResearcher] Finished research for: {raw_name}")

        return {
            "pubchem": pubchem_data,
            "pubmed": pubmed_data,
            "cosing": cosing_data,
            "llm": llm_data
        }
