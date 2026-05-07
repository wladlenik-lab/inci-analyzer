"""
Seed database with minimal ingredients for app functionality.
Run this before starting the app for the first time.
"""
import asyncio
import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')))

from sqlalchemy.ext.asyncio import AsyncSession
from backend.core.db import AsyncSessionLocal
from backend.models.models import (
    Ingredient, IngredientFunction, IngredientType, 
    RegulatoryStatus, EvidenceLevel, ProductType, ProductCategory
)

BASIC_INGREDIENTS = [
    # Поверхностно-активные (очищение)
    {"inci": "SODIUM LAURYL SULFATE", "type": IngredientType.surfactant, "functions": ["cleansing", "surfactant"], "safety": 6, "comedo": 5},
    {"inci": "SODIUM LAURETH SULFATE", "type": IngredientType.surfactant, "functions": ["cleansing", "surfactant"], "safety": 7, "comedo": 3},
    {"inci": "COCO-GLUCOSIDE", "type": IngredientType.surfactant, "functions": ["cleansing", "surfactant"], "safety": 9, "comedo": 0},
    
    # Увлажняющие
    {"inci": "GLYCERIN", "type": IngredientType.humectant, "functions": ["humectant", "moisturising"], "safety": 10, "comedo": 0},
    {"inci": "HYALURONIC ACID", "type": IngredientType.humectant, "functions": ["humectant", "skin conditioning"], "safety": 10, "comedo": 0},
    {"inci": "SODIUM HYALURONATE", "type": IngredientType.humectant, "functions": ["humectant", "skin conditioning"], "safety": 10, "comedo": 0},
    {"inci": "UREA", "type": IngredientType.humectant, "functions": ["humectant", "skin conditioning"], "safety": 9, "comedo": 0},
    
    # Эмоленты
    {"inci": "SHEA BUTTER", "type": IngredientType.emollient, "functions": ["emollient", "skin conditioning"], "safety": 9, "comedo": 0},
    {"inci": "BUTYROSPERMUM PARKII BUTTER", "type": IngredientType.emollient, "functions": ["emollient"], "safety": 9, "comedo": 0},
    {"inci": "COCOS NUCIFERA OIL", "type": IngredientType.emollient, "functions": ["emollient"], "safety": 8, "comedo": 4},
    {"inci": "COCONUT OIL", "type": IngredientType.emollient, "functions": ["emollient"], "safety": 8, "comedo": 4},
    {"inci": "DIMETHICONE", "type": IngredientType.emollient, "functions": ["emollient", "skin conditioning"], "safety": 9, "comedo": 1},
    {"inci": "CYCLOMETHICONE", "type": IngredientType.emollient, "functions": ["emollient", "skin conditioning"], "safety": 9, "comedo": 0},
    {"inci": "MINERAL OIL", "type": IngredientType.emollient, "functions": ["emollient"], "safety": 8, "comedo": 0},
    {"inci": "PARAFFINUM LIQUIDUM", "type": IngredientType.emollient, "functions": ["emollient"], "safety": 8, "comedo": 0},
    
    # Консерванты
    {"inci": "PHENOXYETHANOL", "type": IngredientType.preservative, "functions": ["preservative"], "safety": 7, "comedo": 0},
    {"inci": "ETHYLHEXYLGLYCERIN", "type": IngredientType.preservative, "functions": ["preservative", "skin conditioning"], "safety": 8, "comedo": 0},
    {"inci": "SODIUM BENZOATE", "type": IngredientType.preservative, "functions": ["preservative"], "safety": 8, "comedo": 0},
    {"inci": "POTASSIUM SORBATE", "type": IngredientType.preservative, "functions": ["preservative"], "safety": 8, "comedo": 0},
    
    # Антиоксиданты
    {"inci": "TOCOPHEROL", "type": IngredientType.antioxidant, "functions": ["antioxidant"], "safety": 10, "comedo": 0},
    {"inci": "VITAMIN E", "type": IngredientType.antioxidant, "functions": ["antioxidant"], "safety": 10, "comedo": 0},
    {"inci": "ASCORBIC ACID", "type": IngredientType.antioxidant, "functions": ["antioxidant"], "safety": 10, "comedo": 0},
    {"inci": "VITAMIN C", "type": IngredientType.antioxidant, "functions": ["antioxidant"], "safety": 10, "comedo": 0},
    
    # Эксфолианты/кислоты
    {"inci": "SALICYLIC ACID", "type": IngredientType.active, "functions": ["exfoliant", "keratolytic"], "safety": 8, "comedo": 0},
    {"inci": "GLYCOLIC ACID", "type": IngredientType.active, "functions": ["exfoliant"], "safety": 8, "comedo": 0},
    {"inci": "LACTIC ACID", "type": IngredientType.active, "functions": ["exfoliant", "ph adjusting"], "safety": 9, "comedo": 0},
    
    # Ретиноиды
    {"inci": "RETINOL", "type": IngredientType.active, "functions": ["skin conditioning"], "safety": 7, "comedo": 2},
    {"inci": "RETINYL PALMITATE", "type": IngredientType.active, "functions": ["skin conditioning"], "safety": 8, "comedo": 2},
    
    # Пептиды
    {"inci": "COPPER TRIPEPTIDE-1", "type": IngredientType.active, "functions": ["skin conditioning"], "safety": 9, "comedo": 0},
    {"inci": "PALMITOYL TRIPEPTIDE-1", "type": IngredientType.active, "functions": ["skin conditioning"], "safety": 9, "comedo": 0},
    
    # Прочие активы
    {"inci": "NIACINAMIDE", "type": IngredientType.active, "functions": ["skin conditioning"], "safety": 10, "comedo": 0},
    {"inci": "PANTHENOL", "type": IngredientType.active, "functions": ["skin conditioning", "moisturising"], "safety": 10, "comedo": 0},
    {"inci": "ALLANTOIN", "type": IngredientType.active, "functions": ["skin conditioning", "soothing"], "safety": 10, "comedo": 0},
    {"inci": "BISABOLOL", "type": IngredientType.active, "functions": ["skin conditioning", "soothing"], "safety": 10, "comedo": 0},
    {"inci": "CENTELLA ASIATICA EXTRACT", "type": IngredientType.active, "functions": ["skin conditioning"], "safety": 9, "comedo": 0},
    {"inci": "CICA", "type": IngredientType.active, "functions": ["skin conditioning"], "safety": 9, "comedo": 0},
    {"inci": "GREEN TEA EXTRACT", "type": IngredientType.antioxidant, "functions": ["antioxidant", "skin conditioning"], "safety": 10, "comedo": 0},
    {"inci": "CAMELLIA SINENSIS LEAF EXTRACT", "type": IngredientType.antioxidant, "functions": ["antioxidant"], "safety": 10, "comedo": 0},
    {"inci": "ALOE BARBADENSIS LEAF JUICE", "type": IngredientType.active, "functions": ["skin conditioning", "soothing"], "safety": 10, "comedo": 0},
    {"inci": "ALOE VERA", "type": IngredientType.active, "functions": ["skin conditioning"], "safety": 10, "comedo": 0},
    
    # Эмульгаторы
    {"inci": "CETEARYL ALCOHOL", "type": IngredientType.emulsifier, "functions": ["emulsifying", "emollient"], "safety": 9, "comedo": 2},
    {"inci": "CETYL ALCOHOL", "type": IngredientType.emulsifier, "functions": ["emulsifying", "emollient"], "safety": 9, "comedo": 2},
    {"inci": "STEARYL ALCOHOL", "type": IngredientType.emulsifier, "functions": ["emulsifying", "emollient"], "safety": 9, "comedo": 2},
    
    # Загустители/стабилизаторы
    {"inci": "CARBOMER", "type": IngredientType.filler, "functions": ["viscosity controlling"], "safety": 9, "comedo": 0},
    {"inci": "XANTHAN GUM", "type": IngredientType.filler, "functions": ["viscosity controlling"], "safety": 10, "comedo": 0},
    {"inci": "CELLULOSE GUM", "type": IngredientType.filler, "functions": ["viscosity controlling"], "safety": 10, "comedo": 0},
    
    # SPF
    {"inci": "ZINC OXIDE", "type": IngredientType.uv_filter, "functions": ["uv filter"], "safety": 10, "comedo": 0},
    {"inci": "TITANIUM DIOXIDE", "type": IngredientType.uv_filter, "functions": ["uv filter"], "safety": 9, "comedo": 0},
    {"inci": "AVOBENZONE", "type": IngredientType.uv_filter, "functions": ["uv filter"], "safety": 8, "comedo": 0},
    {"inci": "OCTOCRYLENE", "type": IngredientType.uv_filter, "functions": ["uv filter"], "safety": 8, "comedo": 0},
    
    # Проблемные ингредиенты
    {"inci": "ISOPROPYL PALMITATE", "type": IngredientType.emollient, "functions": ["emollient"], "safety": 5, "comedo": 4},
    {"inci": "ISOPROPYL MYRISTATE", "type": IngredientType.emollient, "functions": ["emollient"], "safety": 5, "comedo": 5},
    {"inci": "LANOLIN", "type": IngredientType.emollient, "functions": ["emollient"], "safety": 6, "comedo": 2},
]

BASIC_PRODUCT_TYPES = [
    {"name": "Cleanser", "description": "Очищающее средство для умывания"},
    {"name": "Toner", "description": "Тоник для лица"},
    {"name": "Serum", "description": "Сыворотка для лица"},
    {"name": "Moisturizer", "description": "Увлажняющий крем"},
    {"name": "Sunscreen", "description": "Солнцезащитное средство"},
    {"name": "Mask", "description": "Маска для лица"},
]

async def seed_ingredients(session: AsyncSession):
    """Seed basic ingredients"""
    added = 0
    skipped = 0
    
    for data in BASIC_INGREDIENTS:
        # Check if exists
        from sqlalchemy import select
        result = await session.execute(
            select(Ingredient).where(Ingredient.inci_name == data["inci"])
        )
        if result.scalar_one_or_none():
            skipped += 1
            continue
            
        slug = data["inci"].lower().replace(" ", "-").replace(",", "")
        
        ing = Ingredient(
            inci_name=data["inci"],
            slug=slug,
            ingredient_type=data["type"],
            safety_score=data["safety"],
            comedogenicity=data["comedo"],
            irritancy_score=0.0,
            eu_status=RegulatoryStatus.allowed,
            is_verified=True,
            data_sources={"seed": True}
        )
        session.add(ing)
        await session.flush()
        
        # Add functions
        for func in data["functions"]:
            func_obj = IngredientFunction(
                ingredient_id=ing.id,
                function_name=func.capitalize()
            )
            session.add(func_obj)
        
        added += 1
    
    await session.commit()
    print(f"✅ Ingredients: Added {added}, Skipped {skipped}")
    return added

async def seed_product_types(session: AsyncSession):
    """Seed basic product types"""
    from sqlalchemy import select
    added = 0
    
    for data in BASIC_PRODUCT_TYPES:
        # Check if exists
        result = await session.execute(
            select(ProductType).where(ProductType.name == data["name"])
        )
        if result.scalar_one_or_none():
            continue
            
        pt = ProductType(
            name=data["name"],
            category=data["category"],
            description=data["description"],
            ideal_ph_range=None,
            key_function_requirements=[]
        )
        session.add(pt)
        added += 1
    
    await session.commit()
    print(f"✅ Product Types: Added {added}")
    return added

async def seed_database():
    """Main seed function"""
    print("🌱 Seeding database with basic data...")
    
    async with AsyncSessionLocal() as session:
        try:
            ing_count = await seed_ingredients(session)
            pt_count = await seed_product_types(session)
            
            print(f"\n✅ Database seeding complete!")
            print(f"   - {ing_count} ingredients added")
            print(f"   - {pt_count} product types added")
            print("\nApp is ready to use! 🎉")
            
        except Exception as e:
            print(f"❌ Error seeding database: {e}")
            raise

if __name__ == "__main__":
    asyncio.run(seed_database())
