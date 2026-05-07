import logging
from typing import Dict, Any, List
from backend.autodiscovery.models import AggregatedIngredientData
from backend.models.models import EvidenceLevel

logger = logging.getLogger(__name__)

class ConfidenceEvaluator:
    """
    Computes a definitive confidence score (0.0 to 1.0) on the gathered ingredient data.
    Takes into account source origins, completeness, and consistency.
    """
    
    @staticmethod
    def evaluate(data: AggregatedIngredientData, num_missing_fields: int, warnings: List[str]) -> float:
        score = 0.0
        
        # 1. Source Coverage (Max 0.6)
        all_sources = set()
        for sources in data.data_sources.values():
            for s in sources:
                all_sources.add(s)
                
        if "pubchem" in all_sources:
            score += 0.20
        if "pubmed" in all_sources:
            score += 0.15
        if "cosing" in all_sources:
            score += 0.15
        if "llm" in all_sources:
            score += 0.10
            
        # 2. Data Completeness (Max 0.2)
        # Total expected standard fields: 12 (approx)
        expected_total = 12.0
        filled = max(0, expected_total - num_missing_fields)
        completeness_ratio = filled / expected_total
        score += (completeness_ratio * 0.20)
        
        # 3. Evidence Level (Max 0.1)
        evidence = getattr(data, "evidence_level", None)
        if evidence == EvidenceLevel.strong:
            score += 0.10
        elif evidence == EvidenceLevel.moderate:
            score += 0.05
        elif evidence == EvidenceLevel.weak:
            score += 0.02
        else:
            score -= 0.05 # Penalty for no evidence
            
        # 4. Consistency Penalty
        # Each warning implies a contradiction or a bad hallucination
        penalty = len(warnings) * 0.15
        score -= penalty
        
        # Bound limits
        if score < 0.0:
            score = 0.0
        elif score > 1.0:
            score = 1.0
            
        return round(score, 3)
