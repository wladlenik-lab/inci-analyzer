"""
Data Sources Module for INCI Analyzer

Provides adapters for fetching ingredient data from external sources:
- EWG Skin Deep (ewg.org)
- INCIDecoder (incidecoder.com)
- CosIng (ec.europa.eu/cosing)
- PubMed for scientific data
- Paula's Choice Ingredient Dictionary

All data is cached in ChromaDB with fallback to local database.
"""

from .base_adapter import BaseDataAdapter
from .ewg_adapter import EWGAdapter
from .incidecoder_adapter import INCIDecoderAdapter
from .cosing_adapter import CosIngAdapter
from .pubmed_adapter import PubMedAdapter
from .paulas_choice_adapter import PaulasChoiceAdapter
from .data_source_manager import DataSourceManager, get_ingredient_data

__all__ = [
    "BaseDataAdapter",
    "EWGAdapter",
    "INCIDecoderAdapter",
    "CosIngAdapter",
    "PubMedAdapter",
    "PaulasChoiceAdapter",
    "DataSourceManager",
    "get_ingredient_data",
]
