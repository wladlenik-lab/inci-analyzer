import logging
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.exc import IntegrityError
import re
from typing import Tuple

from backend.autodiscovery.models import AggregatedIngredientData
from backend.autodiscovery.alias_generator import AliasGenerator
from backend.models.models import (
    Ingredient, IngredientFunction, IngredientSkinBenefit, 
    SkinType, BenefitLevel, EnrichmentLog, EnrichmentStatus
)

logger = logging.getLogger(__name__)

class DatabaseWriter:
    """
    Handles robust, transactional database writing for automatically discovered ingredients.
    Includes duplicate checks, alias saving, function saving, and log recording.
    """
    
    @staticmethod
    def _create_slug(name: str) -> str:
        return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')
        
    @staticmethod
    async def write(session: AsyncSession, raw_name: str, data: AggregatedIngredientData, confidence: float) -> Tuple[bool, int]:
        """
        Returns (success, ingredient_id). On error or duplicate, success=False.
        """
        inci_name = data.inci_name or raw_name
        slug = DatabaseWriter._create_slug(inci_name)
        
        try:
            # 1. Duplicate check by Slug/INCI
            existing_stmt = select(Ingredient).where(
                (Ingredient.slug == slug) | (Ingredient.inci_name == inci_name)
            )
            res = await session.execute(existing_stmt)
            if res.scalars().first():
                logger.warning(f"[DBWriter] Ingredient {inci_name} already exists. Skipping.")
                return False, -1
                
            # 2. Status determination
            is_verified = False
            needs_review = (confidence < 0.8)
            enrich_status = EnrichmentStatus.completed
            
            # 3. Create Ingredient record
            ingredient = Ingredient(
                inci_name=inci_name,
                slug=slug,
                ingredient_type=data.ingredient_type,
                safety_score=data.safety_score,
                comedogenicity=data.comedogenicity,
                irritancy_score=data.irritancy_score,
                evidence_level=data.evidence_level,
                min_effective_concentration=data.min_effective_concentration,
                max_safe_concentration=data.max_safe_concentration,
                is_water_soluble=data.is_water_soluble,
                eu_status=data.eu_status,
                ewg_score=data.ewg_score,
                pubchem_cid=data.pubchem_cid,
                description=data.description,
                is_verified=is_verified,
                confidence_score=confidence,
                enrichment_status=enrich_status,
                data_sources=data.data_sources
            )
            session.add(ingredient)
            await session.flush() # Get ingredient.id
            
            ing_id = ingredient.id
            
            # 4. Generate and save Aliases
            all_aliases = await AliasGenerator.generate_and_categorize(inci_name, raw_name, data.aliases)
            # To avoid duplicates in insertion
            seen_aliases = set()
            from backend.models.models import IngredientAlias
            for alias_name, a_type, lang in all_aliases:
                al_clean = alias_name.lower().strip()
                if al_clean not in seen_aliases and al_clean:
                    seen_aliases.add(al_clean)
                    session.add(IngredientAlias(
                        ingredient_id=ing_id,
                        alias=alias_name.strip(),
                        alias_type=a_type,
                        language=lang
                    ))
            
            # 5. Functions
            if data.functions:
                for func in set(data.functions):
                    session.add(IngredientFunction(
                        ingredient_id=ing_id,
                        function_name=func.strip()
                    ))
                    
            # 6. Skin Benefits
            if data.skin_benefits:
                for stype_str, blevel_str in data.skin_benefits.items():
                    try:
                        stype_enum = SkinType(stype_str)
                        blevel_enum = BenefitLevel(blevel_str)
                        session.add(IngredientSkinBenefit(
                            ingredient_id=ing_id,
                            skin_type=stype_enum,
                            benefit_level=blevel_enum
                        ))
                    except ValueError:
                        pass # Ignore LLM malformed types

            # 7. Add Enrichment Log
            log = EnrichmentLog(
                ingredient_id=ing_id,
                status=enrich_status,
                sources_used=list(set([src for srcs in data.data_sources.values() for src in srcs])),
                confidence_score=confidence,
                details={"raw_name": raw_name, "missing_fields": []}
            )
            session.add(log)
            
            # Commit Transaction
            await session.commit()
            logger.info(f"[DBWriter] Successfully wrote {inci_name} (ID: {ing_id})")
            return True, ing_id
            
        except IntegrityError as e:
            await session.rollback()
            logger.error(f"[DBWriter] Integrity Error for {inci_name} (likely race condition duplicate): {e}")
            return False, -1
        except Exception as e:
            await session.rollback()
            logger.error(f"[DBWriter] Database write failed for {inci_name}: {e}")
            return False, -1
