import logging
from typing import Dict, Any, List, Tuple
from backend.autodiscovery.models import AggregatedIngredientData
from backend.models.models import RegulatoryStatus, EvidenceLevel

logger = logging.getLogger(__name__)

class QualityValidator:
    """
    Validates the aggregated ingredient data before inserting it into the database.
    Ensures minimum requirements and flags logical contradictions.
    """
    
    @staticmethod
    def validate(data: AggregatedIngredientData) -> Tuple[bool, List[str], List[str], List[str]]:
        """
        Returns: (is_valid, errors, warnings, missing_fields)
        - is_valid: True if there are no blocking errors
        - errors: List of blocking issues (cannot save to DB)
        - warnings: List of non-blocking logical concerns
        - missing_fields: List of expected attributes that are None
        """
        errors = []
        warnings = []
        missing_fields = []
        
        # 1. Blocking Errors
        if not data.inci_name:
            errors.append("Missing INCI name (inci_name).")
            
        if not data.ingredient_type:
            errors.append("Missing Ingredient Type (ingredient_type).")
            
        if not data.functions or len(data.functions) == 0:
            errors.append("Ingredient must have at least one function.")
            
        if data.safety_score is not None and (data.safety_score < 0 or data.safety_score > 10):
            errors.append(f"Safety score out of bounds (0-10): {data.safety_score}")
            
        if data.comedogenicity is not None and (data.comedogenicity < 0 or data.comedogenicity > 5):
            errors.append(f"Comedogenicity out of bounds (0-5): {data.comedogenicity}")

        if data.irritancy_score is not None and (data.irritancy_score < 0 or data.irritancy_score > 5):
            errors.append(f"Irritancy score out of bounds (0-5): {data.irritancy_score}")

        min_conc = data.min_effective_concentration
        max_conc = data.max_safe_concentration
        if min_conc is not None and max_conc is not None:
            if min_conc > max_conc:
                errors.append(f"Min concentration ({min_conc}%) is strictly greater than Max clean concentration ({max_conc}%).")
                
        # 2. Logical Warnings (Contradictions)
        if data.safety_score is not None and data.safety_score >= 8.0:
            if data.eu_status == RegulatoryStatus.prohibited:
                warnings.append("Contradiction: LLM assigned high safety (>=8), but EU status is Prohibited.")

        if getattr(data, "evidence_level", None) == EvidenceLevel.strong.value:
            # Check source metadata
            pubmed_sources = data.data_sources.get("evidence_level", [])
            if "pubmed" not in pubmed_sources:
                warnings.append("Contradiction: LLM assigned 'strong' evidence, but we have no PubMed backing.")
                
        # 3. Missing Fields Check
        expected_fields = [
            "description", "safety_score", "comedogenicity", "eu_status", 
            "is_water_soluble", "min_effective_concentration"
        ]
        
        for field in expected_fields:
            if getattr(data, field, None) is None:
                missing_fields.append(field)
                
        is_valid = len(errors) == 0
        return is_valid, errors, warnings, missing_fields
