import json
import logging
from typing import Dict, Any
from backend.core.config import settings
from backend.core.ollama_client import ollama_client

logger = logging.getLogger(__name__)

# Use Ollama for LLM research (unlimited, local, free)

class LLMResearcher:
    """
    Takes the structured data from PubChem, PubMed, and CosIng,
    and asks the LLM to fill in the missing qualitative gaps.
    """
    
    async def fill_gaps(self, raw_name: str, pubchem_data: dict, pubmed_data: dict, cosing_data: dict) -> Dict[str, Any]:
        result = {}
        # Ollama always available locally, no need to check for API keys

        context = f"""
        Information gathered so far for cosmetic ingredient '{raw_name}':
        PubChem Data: {json.dumps(pubchem_data, ensure_ascii=False)}
        PubMed Research: {json.dumps(pubmed_data, ensure_ascii=False)}
        CosIng/EU Data: {json.dumps(cosing_data, ensure_ascii=False)}
        """

        prompt = f"""
        You are an expert cosmetic chemist and toxicologist. Based on the provided context for '{raw_name}' and your internal knowledge,
        provide a detailed JSON profile. DO NOT invent information if you are unsure.

        {context}

        Respond ONLY with a valid JSON object matching the keys below. For benefit levels, use exact enum values: 'high', 'medium', 'low', 'neutral', 'avoid'.
        For ingredient_type, choose ONE: 'active', 'emollient', 'humectant', 'preservative', 'surfactant', 'emulsifier', 'fragrance', 'colorant', 'filler', 'uv_filter', 'antioxidant', 'problematic'.

        JSON Structure:
        {{
            "inci_name": "Official INCI string (or best guess if raw)",
            "ingredient_type": "string",
            "safety_score": float (0-10, 10 is safest),
            "comedogenicity": int (0-5, 0 is won't clog),
            "irritancy_score": float (0-5, 0 is no irritation),
            "min_effective_concentration": float (best guess % or null),
            "max_safe_concentration": float (best guess % or null),
            "is_water_soluble": boolean,
            "skin_benefits": {{
                "oily": "level",
                "dry": "level",
                "sensitive": "level",
                "combination": "level",
                "normal": "level"
            }},
            "functions": ["function1", "function2"],
            "synergies": ["ingredient_name1", "ingredient_name2"],
            "conflicts": ["ingredient_name1", "ingredient_name2"],
            "description": "3-4 sentences in Russian explaining what it is and what it does."
        }}
        """

        try:
            # Using Ollama (local model, unlimited, free)
            res = await ollama_client.generate(prompt, response_format="json")
            content = res.get("content", "")
            result = json.loads(content)
        except Exception as e:
            logger.error(f"LLM Researcher error for {raw_name}: {e}")

        return result
