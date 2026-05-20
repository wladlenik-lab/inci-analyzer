import asyncio
import logging
import subprocess
import os
import sys

# Move to the project root
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from backend.core.db import AsyncSessionLocal, engine
from backend.models.models import ProductType, ProductCategory, ScoringWeight
from backend.scripts.run_ingestion import run_pipeline
# Vector DB removed - migrated to local analysis
# from backend.vector_db.index_ingredients import index_ingredients

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

async def seed_product_types():
    logger.info("Seeding product types and scoring weights schemas...")
    
    async with AsyncSessionLocal() as session:
        # Check if already seeded
        result = await session.execute(select(ProductType))
        if result.scalars().first():
            logger.info("Product types already exist. Skipping seed.")
            return

        # 1. Face Care (Serum/Cream etc)
        face_care = ProductType(name="Уход за лицом (Крем/Сыворотка)", category=ProductCategory.face_care, is_rinse_off=False)
        session.add(face_care)
        await session.flush()
        
        session.add(ScoringWeight(
            product_type_id=face_care.id,
            safety_weight=0.3,
            efficacy_weight=0.5, # Actives matter most here
            quality_weight=0.1,
            synergy_weight=1.0
        ))

        # 2. Daily Cleanser
        cleanser = ProductType(name="Очищение (Пенка/Гель)", category=ProductCategory.face_care, is_rinse_off=True)
        session.add(cleanser)
        await session.flush()
        
        session.add(ScoringWeight(
            product_type_id=cleanser.id,
            safety_weight=0.5, # Irritants matter most here
            efficacy_weight=0.2, # Long-term actives matter less
            quality_weight=0.3,
            synergy_weight=1.0
        ))
        
        # 3. Hair Shampoo
        shampoo = ProductType(name="Шампунь", category=ProductCategory.hair_care, is_rinse_off=True)
        session.add(shampoo)
        await session.flush()
        
        session.add(ScoringWeight(
            product_type_id=shampoo.id,
            safety_weight=0.4,
            efficacy_weight=0.2,
            quality_weight=0.4, # Sulfates/fillers balance
            synergy_weight=1.0
        ))
        
        # 4. Body Care
        body = ProductType(name="Уход за телом", category=ProductCategory.body_care, is_rinse_off=False)
        session.add(body)
        await session.flush()
        
        session.add(ScoringWeight(
            product_type_id=body.id,
            safety_weight=0.3,
            efficacy_weight=0.4,
            quality_weight=0.3,
            synergy_weight=1.0
        ))
        
        await session.commit()
        logger.info("Product types and weights seeded successfully.")

async def test_analyzer():
    logger.info("Running a test pipeline simulation...")
    # Normally we would spin up a TestClient, but since the DB might not be 
    # fully populated with LLMs right now in the setup script, we just ensure 
    # the schema and connections work.
    try:
        from backend.parser.inci_parser import INCIParser
        async with AsyncSessionLocal() as session:
            parser = INCIParser(session)
            res = await parser.parse("Aqua, Glycerin, Niacinamide")
            logger.info(f"Test parse successful. Parsed {len(res)} items.")
    except Exception as e:
        logger.error(f"Test pipeline failed: {e}")

async def main():
    logger.info("Starting System Setup...")
    
    # 1. Alembic Migrations
    logger.info("Running Alembic migrations...")
    try:
        # run Alembic from backend dir
        os.environ["PYTHONPATH"] = os.path.dirname(os.path.abspath(__file__))
        subprocess.run(["alembic", "-c", "backend/alembic.ini", "upgrade", "head"], check=True)
    except subprocess.CalledProcessError as e:
        logger.error(f"Migrations failed: {e}")
        return

    # 2. Seed basics
    await seed_product_types()
    
    # 3. Ingestion
    logger.info("Running Data Ingestion. This may take a while depending on external files...")
    # NOTE: In a true prod env with missing raw files, this handles skips gracefully 
    # via the scripts we wrote (e.g. "File not found. Skipping" logs)
    await run_pipeline()
    
    # 4. pgvector Indexing
    logger.info("Indexing items via Embeddings...")
    await index_ingredients(mode="full")
    
    # 5. Sanity Test
    await test_analyzer()
    
    logger.info("System Setup Finished Successfully!")

if __name__ == "__main__":
    asyncio.run(main())
