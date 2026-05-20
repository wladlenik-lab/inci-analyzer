import asyncio
import logging

from backend.scripts.ingest_cosing import ingest_cosing
from backend.scripts.ingest_obf import ingest_obf
from backend.scripts.ingest_ewg import ingest_ewg
# LLM module removed - enrich_with_llm no longer available
# from backend.scripts.enrich_with_llm import enrich_with_llm
from backend.scripts.generate_interactions import generate_interactions

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

async def run_pipeline():
    logger.info("=========================================")
    logger.info("STARTING PIPELINE: DATABASE INGESTION")
    logger.info("=========================================")

    # 1. Base database population from CosIng
    await ingest_cosing()
    
    # 2. Add aliases from Open Beauty Facts real world products
    await ingest_obf()
    
    # 3. Match and update EWG scores
    await ingest_ewg()

    # 4. Enrich missing analytical data via LLM - DISABLED (LLM module removed)
    # await enrich_with_llm()

    # 5. Build relations/interactions graph
    await generate_interactions()
    
    logger.info("=========================================")
    logger.info("PIPELINE COMPLETED SUCCESSFULLY")
    logger.info("=========================================")

if __name__ == "__main__":
    # Ensure env variables like DATABASE_URL are loaded
    asyncio.run(run_pipeline())
