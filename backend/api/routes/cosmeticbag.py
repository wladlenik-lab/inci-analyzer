from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.routes.auth import get_current_user
from backend.api.services.cosmeticbag_service import CosmeticBagService

# FIX: Use get_db from core.db (has proper finally/session.close()) instead of local duplicate
from backend.core.db import get_db
from backend.models.models import User

router = APIRouter()

# Removed local get_db() — using from backend.core.db instead


class CosmeticProductCreate(BaseModel):
    # FIX #21: Field length limits to prevent oversized payloads stored in DB
    name: str = Field(..., min_length=1, max_length=255)
    brand: Optional[str] = Field(None, max_length=255)
    category: Optional[str] = Field(None, max_length=100)
    inci_text: Optional[str] = Field(None, max_length=10_000)  # large but bounded
    notes: Optional[str] = Field(None, max_length=2_000)
    analysis_id: Optional[int] = None


class RoutineCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    routine_type: str = Field("morning", max_length=50)
    notes: Optional[str] = Field(None, max_length=2_000)
    product_ids: List[int] = []


# --- Products ---
@router.get("/products")
async def get_products(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    service = CosmeticBagService(db)
    products = await service.get_products(current_user.id)
    return [
        {
            "id": p.id,
            "name": p.name,
            "brand": p.brand,
            "category": p.category,
            "inci_text": p.inci_text,
            "notes": p.notes,
            "created_at": p.created_at,
        }
        for p in products
    ]


@router.post("/products")
async def add_product(
    product: CosmeticProductCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = CosmeticBagService(db)
    p = await service.add_product(current_user.id, product.model_dump())
    return {
        "id": p.id,
        "name": p.name,
        "brand": p.brand,
        "category": p.category,
        "created_at": p.created_at,
    }


@router.delete("/products/{product_id}")
async def delete_product(
    product_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = CosmeticBagService(db)
    success = await service.delete_product(current_user.id, product_id)
    if not success:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"status": "ok"}


# --- Routines ---
@router.get("/routines")
async def get_routines(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    service = CosmeticBagService(db)
    routines = await service.get_routines(current_user.id)

    result = []
    for r in routines:
        products = [
            {
                "id": rp.product.id,
                "name": rp.product.name,
                "brand": rp.product.brand,
                "step_order": rp.step_order,
            }
            for rp in r.products
        ]
        result.append(
            {
                "id": r.id,
                "name": r.name,
                "routine_type": r.routine_type,
                "notes": r.notes,
                "products": products,
            }
        )
    return result


@router.post("/routines")
async def create_routine(
    routine: RoutineCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = CosmeticBagService(db)
    r = await service.create_routine(
        current_user.id,
        routine.model_dump(exclude={"product_ids"}),
        routine.product_ids,
    )
    return {"id": r.id, "name": r.name, "routine_type": r.routine_type}


@router.put("/routines/{routine_id}")
async def update_routine(
    routine_id: int,
    routine: RoutineCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = CosmeticBagService(db)
    r = await service.update_routine(
        current_user.id,
        routine_id,
        routine.model_dump(exclude={"product_ids"}),
        routine.product_ids,
    )
    if not r:
        raise HTTPException(status_code=404, detail="Routine not found")
    return {"id": r.id, "name": r.name, "routine_type": r.routine_type}


@router.delete("/routines/{routine_id}")
async def delete_routine(
    routine_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = CosmeticBagService(db)
    success = await service.delete_routine(current_user.id, routine_id)
    if not success:
        raise HTTPException(status_code=404, detail="Routine not found")
    return {"status": "ok"}


# --- Templates ---
@router.get("/templates")
async def get_templates(
    skin_type: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = CosmeticBagService(db)
    templates = await service.get_templates(skin_type)
    return [
        {
            "id": t.id,
            "name": t.name,
            "description": t.description,
            "target_skin_type": t.target_skin_type,
            "steps": t.steps,
        }
        for t in templates
    ]


# --- Analysis ---
@router.post("/analyze/{routine_id}")
async def analyze_routine(
    routine_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from backend.api.services.routine_analyzer import RoutineAnalyzer

    bag_service = CosmeticBagService(db)
    routines = await bag_service.get_routines(current_user.id)
    routine = next((r for r in routines if r.id == routine_id), None)

    if not routine:
        raise HTTPException(status_code=404, detail="Routine not found")

    analyzer = RoutineAnalyzer(db)
    analysis_result = await analyzer.analyze(routine)
    return analysis_result


# --- Frontend-compatible endpoints ---
from typing import Any, Dict


class IngredientInput(BaseModel):
    name: str
    russianName: Optional[str] = None
    englishName: Optional[str] = None
    rating: str = "unknown"
    functions: List[str] = []
    functionsEn: Optional[List[str]] = None
    concentration: str = "unknown"
    isMarketing: bool = False
    position: int = 0


class CosmeticBagItemInput(BaseModel):
    id: str
    name: str
    product_type: str
    ingredients: List[IngredientInput] = []
    time_of_day: str = "am"


class CosmeticBagAnalysisRequest(BaseModel):
    items: List[CosmeticBagItemInput]
    skin_type: Optional[str] = None
    concerns: List[str] = []
    is_pregnant: bool = False
    strict_mode: bool = False


@router.post("/parse")
async def parse_composition(
    request: Dict[str, Any],
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Parse raw INCI composition for cosmetic bag item. Requires authentication."""
    from backend.parser.inci_parser import INCIParser

    raw_composition = request.get("raw_composition", "")
    # FIX #21: Validate input size to prevent DoS
    if not raw_composition:
        return {"ingredients": [], "summary": None}
    if len(raw_composition) > 10000:
        raise HTTPException(
            status_code=400, detail="Composition text too long (max 10000 characters)"
        )

    parser = INCIParser(db)
    parsed = await parser.parse(raw_composition)

    ingredients = []
    good = warning = bad = unknown = 0

    for ping in parsed:
        rating = "unknown"
        if ping.safety_score is not None:
            if ping.safety_score >= 8:
                rating = "good"
                good += 1
            elif ping.safety_score >= 4:
                rating = "warning"
                warning += 1
            else:
                rating = "bad"
                bad += 1
        else:
            unknown += 1

        ingredients.append(
            {
                "name": ping.inci_name or ping.raw_text,
                "russianName": None,
                "englishName": ping.inci_name,
                "rating": rating,
                "functions": ping.functions or [],
                "functionsEn": None,
                "concentration": ping.concentration_tier or "unknown",
                "isMarketing": ping.concentration_tier == "trace",
                "position": ping.position,
            }
        )

    summary = {
        "good": good,
        "warning": warning,
        "bad": bad,
        "unknown": unknown,
        "total": len(parsed),
        "top_functions": list(set(f for i in ingredients for f in i["functions"]))[:5],
    }

    return {"ingredients": ingredients, "summary": summary}


@router.post("/analyze")
async def analyze_cosmetic_bag_frontend(
    request: CosmeticBagAnalysisRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Analyze cosmetic bag routine for frontend - checks conflicts, synergies, and optimization."""
    # Import analysis logic here to avoid circular imports at module level
    from backend.api.routes.cosmetic_bag import (
        CosmeticBagAnalysisRequest as AnalysisRequest,
    )
    from backend.api.routes.cosmetic_bag import (
        CosmeticBagItemInput as AnalysisItemInput,
    )
    from backend.api.routes.cosmetic_bag import analyze_cosmetic_bag as _analyze

    # Transform items to match the analysis module format
    analysis_items = [
        AnalysisItemInput(
            id=item.id,
            name=item.name,
            product_type=item.product_type,
            ingredients=[ing.model_dump() for ing in item.ingredients],
            time_of_day=item.time_of_day,
        )
        for item in request.items
    ]

    analysis_request = AnalysisRequest(
        items=analysis_items,
        skin_type=request.skin_type,
        concerns=request.concerns,
        is_pregnant=request.is_pregnant,
        strict_mode=request.strict_mode,
    )

    # Call the analysis function
    result = await _analyze(analysis_request, db)
    return result
