import logging
import json
from typing import List, Tuple
from backend.models.models import AliasType
from backend.core.config import settings
from backend.core.ollama_client import ollama_client

logger = logging.getLogger(__name__)

# Use Ollama for LLM alias generation (unlimited, local, free)

class AliasGenerator:
    """
    Generates and categorizes all possible aliases for an ingredient.
    """
    
    @staticmethod
    async def generate_and_categorize(inci_name: str, raw_name: str, pubchem_aliases: List[str]) -> List[Tuple[str, AliasType, str]]:
        """
        Returns a list of tuples: (alias_name, AliasType enum, language_code)
        """
        aliases = []
        # Base aliases
        aliases.append((inci_name, AliasType.inci, "en"))
        
        # Categorize raw name - usually it's just the exact label match, treat as common_name
        if raw_name.lower() != inci_name.lower():
            aliases.append((raw_name, AliasType.common_name, "en")) # We can guess EN or let LLM decide
            
        # If we have a lot of PubChem aliases, we cap them to avoid DB bloat
        # Pubchem typically gives IUPAC and common chemistry names
        capped_pubchem = pubchem_aliases[:10]
        for pa in capped_pubchem:
            if pa.lower() not in [a[0].lower() for a in aliases]:
                aliases.append((pa, AliasType.common_name, "en"))
                
        # Use LLM to generate Russian translations and any famous trade names
        try:
            prompt = f"""
            For the cosmetic ingredient '{inci_name}', provide:
            1. Its Russian translation (common cosmetic naming).
            2. Up to 2 famous trade names (if applicable, e.g., 'Matrixyl 3000' for peptides).

            Return ONLY a JSON array of objects:
            [
                {{"name": "...", "type": "translation", "lang": "ru"}},
                {{"name": "...", "type": "trade_name", "lang": "en"}}
            ]
            """
            try:
                res = await ollama_client.generate(prompt, response_format="json")
                content = res.get("content", "")

                # we parse safely
                data = json.loads(content)
                if isinstance(data, dict):
                    # look for lists in values
                    for k, v in data.items():
                        if isinstance(v, list):
                            for item in v:
                                if "name" in item and "type" in item:
                                    a_type = AliasType.translation if item["type"] == "translation" else AliasType.trade_name
                                    lang = item.get("lang", "en")
                                    if item["name"].lower() not in [a[0].lower() for a in aliases]:
                                        aliases.append((item["name"], a_type, lang))
                            break
                elif isinstance(data, list):
                     for item in data:
                         if "name" in item and "type" in item:
                             a_type = AliasType.translation if item["type"] == "translation" else AliasType.trade_name
                             lang = item.get("lang", "en")
                             if item["name"].lower() not in [a[0].lower() for a in aliases]:
                                 aliases.append((item["name"], a_type, lang))
            except Exception as parse_e:
                logger.error(f"Failed to parse LLM alias json: {parse_e}")
        except Exception as e:
            logger.error(f"LLM Alias generation failed: {e}")
                
        return aliases
