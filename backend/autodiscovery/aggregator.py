import logging
from typing import Dict, Any, List
from backend.autodiscovery.models import AggregatedIngredientData
from backend.models.models import IngredientType, RegulatoryStatus

logger = logging.getLogger(__name__)

class DataAggregator:
    """
    Merges results from PubChem, PubMed, CosIng, and LLM into a single
    AggregatedIngredientData structure. Resolves conflicts by trusting official
    sources over LLM guesses.
    """
    
    @staticmethod
    def aggregate(raw_name: str, research_results: Dict[str, Any]) -> AggregatedIngredientData:
        pubchem = research_results.get("pubchem", {})
        pubmed = research_results.get("pubmed", {})
        cosing = research_results.get("cosing", {})
        llm = research_results.get("llm", {})
        
        data = AggregatedIngredientData()
        
        # Helper to track data provenance
        def set_val(field: str, value: Any, source: str):
            if value is not None and value != "" and value != []:
                setattr(data, field, value)
                if field not in data.data_sources:
                    data.data_sources[field] = []
                if source not in data.data_sources[field]:
                    data.data_sources[field].append(source)
        
        # INCI Name: Priority CosIng > LLM > Raw
        inci_name = cosing.get("matched_inci_name") or llm.get("inci_name") or raw_name
        set_val("inci_name", inci_name, "cosing" if cosing.get("matched_inci_name") else "llm")
        
        # Ingredient Type: Priority CosIng > LLM
        cosing_type = cosing.get("ingredient_type")
        llm_type = llm.get("ingredient_type")
        if cosing_type:
            try:
                set_val("ingredient_type", IngredientType(cosing_type), "cosing")
            except ValueError:
                pass
        if not getattr(data, "ingredient_type", None) and llm_type:
            try:
                set_val("ingredient_type", IngredientType(llm_type), "llm")
            except ValueError:
                pass
                
        # CosIng specifically gives EU status
        if cosing.get("eu_status"):
            try:
                set_val("eu_status", RegulatoryStatus(cosing.get("eu_status")), "cosing")
            except ValueError:
                pass
                
        # PubChem Data
        if pubchem.get("pubchem_cid"):
            set_val("pubchem_cid", pubchem.get("pubchem_cid"), "pubchem")
            
        aliases = set()
        aliases.add(raw_name)
        if pubchem.get("synonyms"):
            for syn in pubchem.get("synonyms", []):
                aliases.add(syn)
        if pubchem.get("iupac_name"):
            aliases.add(pubchem.get("iupac_name"))
        set_val("aliases", list(aliases), "pubchem")
        
        # PubMed Data
        ev_level = pubmed.get("evidence_level")
        if ev_level and ev_level != "none":
            set_val("evidence_level", ev_level, "pubmed")
            
        # LLM Data (The rest of the qualitative metadata)
        if "safety_score" in llm:
            set_val("safety_score", llm.get("safety_score"), "llm")
        if "comedogenicity" in llm:
            set_val("comedogenicity", llm.get("comedogenicity"), "llm")
        if "irritancy_score" in llm:
            set_val("irritancy_score", llm.get("irritancy_score"), "llm")
        if "min_effective_concentration" in llm:
            set_val("min_effective_concentration", llm.get("min_effective_concentration"), "llm")
        if "max_safe_concentration" in llm:
            set_val("max_safe_concentration", llm.get("max_safe_concentration"), "llm")
        if "is_water_soluble" in llm:
            set_val("is_water_soluble", llm.get("is_water_soluble"), "llm")
        if "description" in llm:
            # Overwrite LLM description with PubMed summary if PubMed summary exists and is strong
            if pubmed.get("summary"):
                desc = pubmed.get("summary") + "\n\nДетали: " + llm.get("description", "")
                set_val("description", desc.strip(), "pubmed+llm")
            else:
                set_val("description", llm.get("description"), "llm")
        
        if llm.get("functions"):
            set_val("functions", llm.get("functions"), "llm")
            
        if llm.get("skin_benefits") and isinstance(llm.get("skin_benefits"), dict):
            set_val("skin_benefits", llm.get("skin_benefits"), "llm")
            
        return data
