import logging
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from backend.core.ollama_client import ollama_manager
from backend.core.groq_manager import groq_manager
from backend.core.config import settings
import json

logger = logging.getLogger(__name__)
router = APIRouter()

class CosmeticBagItemReq(BaseModel):
    id: str
    name: str
    productType: str
    timeOfDay: str
    ingredients: List[dict]

class RoutineAnalyzeReq(BaseModel):
    products: List[CosmeticBagItemReq]
    routineType: str

class PersonalizedAdviceReq(BaseModel):
    products: List[CosmeticBagItemReq]
    skinType: Optional[str] = None
    concerns: Optional[List[str]] = None

class ProductRecommendationsReq(BaseModel):
    currentProducts: List[CosmeticBagItemReq]
    goal: str
    budget: Optional[str] = None

async def _call_llm_json(system_prompt: str, user_prompt: str) -> dict:
    """Calls Ollama or Groq to get a JSON response."""
    # Try Ollama first
    if await ollama_manager.is_available():
        try:
            answer = await ollama_manager.generate(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                temperature=0.2,
                max_tokens=1500
            )
            # extract JSON
            import re
            match = re.search(r'\{[\s\S]*\}|\[[\s\S]*\]', answer)
            if match:
                return json.loads(match.group(0))
        except Exception as e:
            logger.warning(f"Ollama JSON generation failed: {e}, falling back to Groq")

    # Fallback to Groq
    if settings.groq_api_keys_list:
        from groq import AsyncGroq
        api_key = groq_manager.get_current_key()
        if api_key:
            client = AsyncGroq(api_key=api_key)
            try:
                completion = await client.chat.completions.create(
                    model=settings.GROQ_MODEL,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt}
                    ],
                    temperature=0.2,
                    max_tokens=1500,
                    response_format={"type": "json_object"}
                )
                groq_manager.record_request()
                return json.loads(completion.choices[0].message.content or "{}")
            except Exception as e:
                logger.error(f"Groq JSON generation failed: {e}")
                
    raise HTTPException(status_code=503, detail="AI service unavailable")

@router.post("/routine")
async def analyze_routine(req: RoutineAnalyzeReq):
    routine_name = "Утренняя" if req.routineType == "am" else "Вечерняя"
    context = f"{routine_name} рутина:\n\n"
    
    has_spf = False
    has_actives = False
    
    for idx, p in enumerate(req.products):
        context += f"{idx + 1}. {p.name} ({p.productType})\n"
        
        # Check for SPF
        if "spf" in p.name.lower() or "sunscreen" in p.productType.lower() or "солнцезащит" in p.name.lower():
            has_spf = True
            
        if p.ingredients:
            ing_names = [i.get('name', '').lower() for i in p.ingredients[:10]]
            context += f"   Ключевые ингредиенты: {', '.join([i.get('name', '') for i in p.ingredients[:5]])}\n"
            
            # Check for actives
            for ing in ing_names:
                if any(active in ing for active in ["retinol", "retin", "acid", "кислота", "vitamin c", "ascorbic"]):
                    has_actives = True
            
    system_prompt = "Ты эксперт-дерматолог по косметическим составам. Отвечай только в формате JSON."
    
    # HYBRID RULE-BASED INJECTIONS
    hybrid_rules = ""
    if req.routineType == "am" and has_actives and not has_spf:
        hybrid_rules += "\nВНИМАНИЕ: В утренней рутине есть активные компоненты (кислоты/ретинол/витамин С), но НЕТ солнцезащитного крема (SPF). ТЫ ОБЯЗАН добавить 'sunscreen' в 'missingSteps' с важностью 'critical' и объяснить риск пигментации/ожогов."

    user_prompt = f"""
Анализируй косметическую рутину и предоставь детальные рекомендации в формате JSON.
Контекст рутин:
{context}
{hybrid_rules}

Верни JSON:
{{
  "overallScore": 85,
  "strengths": ["строка"],
  "concerns": ["строка"],
  "recommendations": [
    {{
      "id": "1",
      "type": "conflict",
      "severity": "warning",
      "title": "строка",
      "description": "строка",
      "products": ["строка"],
      "recommendation": "строка",
      "action": {{
        "type": "reorder",
        "productId": "id",
        "productType": "serum",
        "newTiming": "am",
        "newPosition": 1
      }}
    }}
  ],
  "optimalOrder": ["названия продуктов"],
  "missingSteps": [
    {{
      "step": "cleanser",
      "importance": "critical",
      "reason": "строка"
    }}
  ],
  "conflicts": [],
  "synergies": []
}}
"""
    return await _call_llm_json(system_prompt, user_prompt)

@router.post("/personalization")
async def get_personalized_advice(req: PersonalizedAdviceReq):
    context = "Продукты:\n"
    for p in req.products:
        context += f"- {p.name} ({p.productType})\n"
    if req.skinType:
        context += f"Тип кожи: {req.skinType}\n"
    if req.concerns:
        context += f"Проблемы: {', '.join(req.concerns)}\n"

    system_prompt = "Ты эксперт по косметическим составам. Отвечай только в формате JSON."
    user_prompt = f"""
Предоставь персонализированные рекомендации в формате JSON.
Контекст:
{context}

Верни JSON:
{{
  "skinType": "строка",
  "concerns": ["строка"],
  "goals": ["строка"],
  "routineOptimizations": [
    {{
      "timing": "Утро",
      "frequency": "Ежедневно",
      "products": ["строка"]
    }}
  ],
  "lifestyleTips": ["строка"],
  "seasonalAdjustments": [
    {{
      "season": "Зима",
      "changes": ["строка"]
    }}
  ]
}}
"""
    return await _call_llm_json(system_prompt, user_prompt)

@router.post("/recommendations")
async def get_product_recommendations(req: ProductRecommendationsReq):
    context = f"Продукты: {', '.join([p.name for p in req.currentProducts])}\n"
    context += f"Цель: {req.goal}\n"
    if req.budget:
        context += f"Бюджет: {req.budget}\n"

    system_prompt = "Ты эксперт по косметическим составам. Отвечай только в формате JSON (массив объектов)."
    user_prompt = f"""
Рекомендуй продукты для дополнения рутины.
{context}

Верни JSON массив:
[
  {{
    "productType": "serum",
    "reason": "почему нужен",
    "keyIngredients": ["ингредиент1"],
    "alternatives": ["альтернатива1"]
  }}
]
"""
    return await _call_llm_json(system_prompt, user_prompt)
