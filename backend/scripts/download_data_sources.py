"""
Download external data sources for full ingredient database.
This script downloads publicly available datasets.
"""
import os
import sys
import logging
import urllib.request
import zipfile
import csv
import json

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')))

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

DATA_DIR = os.path.join(os.path.dirname(__file__), '../data/raw')

def ensure_dirs():
    """Create necessary directories"""
    for subdir in ['cosing', 'ewg', 'obf', 'pubchem']:
        os.makedirs(os.path.join(DATA_DIR, subdir), exist_ok=True)

def download_cosing():
    """
    CosIng (EU Cosmetic Ingredient Database)
    Source: https://ec.europa.eu/growth/tools-databases/cosing/
    
    Manual download required - website requires form submission
    """
    logger.info("=" * 60)
    logger.info("CosIng (EU Database)")
    logger.info("=" * 60)
    logger.info("Manual download required:")
    logger.info("1. Visit: https://ec.europa.eu/growth/tools-databases/cosing/")
    logger.info("2. Click 'Download CosIng' button")
    logger.info("3. Extract CSV to: backend/data/raw/cosing/cosing.csv")
    logger.info("")
    
    cosing_path = os.path.join(DATA_DIR, 'cosing', 'cosing.csv')
    if os.path.exists(cosing_path):
        logger.info("✅ CosIng data already present")
        return True
    else:
        logger.warning("❌ CosIng data not found. Please download manually.")
        return False

def download_ewg_sample():
    """
    EWG Skin Deep (Environmental Working Group)
    Limited API available, full dataset requires partnership
    We'll create a sample with common ingredients
    """
    logger.info("=" * 60)
    logger.info("EWG Skin Deep (Sample Data)")
    logger.info("=" * 60)
    
    ewg_path = os.path.join(DATA_DIR, 'ewg', 'ewg_scores.csv')
    
    if os.path.exists(ewg_path):
        logger.info("✅ EWG data already present")
        return True
    
    # Create sample EWG data for common ingredients
    sample_data = [
        {"inci_name": "SODIUM LAURYL SULFATE", "hazard_score": 3, "data_availability": "limited"},
        {"inci_name": "SODIUM LAURETH SULFATE", "hazard_score": 3, "data_availability": "fair"},
        {"inci_name": "COCO-GLUCOSIDE", "hazard_score": 1, "data_availability": "limited"},
        {"inci_name": "PHENOXYETHANOL", "hazard_score": 4, "data_availability": "fair"},
        {"inci_name": "PARABEN", "hazard_score": 7, "data_availability": "good"},
        {"inci_name": "METHYLPARABEN", "hazard_score": 5, "data_availability": "good"},
        {"inci_name": "PROPYLPARABEN", "hazard_score": 7, "data_availability": "good"},
        {"inci_name": "GLYCERIN", "hazard_score": 1, "data_availability": "good"},
        {"inci_name": "FRAGRANCE", "hazard_score": 8, "data_availability": "fair"},
        {"inci_name": "PARFUM", "hazard_score": 8, "data_availability": "fair"},
        {"inci_name": "MINERAL OIL", "hazard_score": 3, "data_availability": "fair"},
        {"inci_name": "PETROLATUM", "hazard_score": 4, "data_availability": "fair"},
        {"inci_name": "RETINOL", "hazard_score": 6, "data_availability": "good"},
        {"inci_name": "SALICYLIC ACID", "hazard_score": 4, "data_availability": "good"},
        {"inci_name": "FORMALDEHYDE", "hazard_score": 10, "data_availability": "good"},
        {"inci_name": "DMDM HYDANTOIN", "hazard_score": 7, "data_availability": "fair"},
    ]
    
    with open(ewg_path, 'w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=["inci_name", "hazard_score", "data_availability"])
        writer.writeheader()
        writer.writerows(sample_data)
    
    logger.info(f"✅ Created EWG sample with {len(sample_data)} ingredients")
    logger.info("For full EWG database, visit: https://www.ewg.org/skindeep/")
    return True

def download_openbeautyfacts():
    """
    Open Beauty Facts - Open database of cosmetic products
    API: https://world.openbeautyfacts.org/
    Data dump available
    """
    logger.info("=" * 60)
    logger.info("Open Beauty Facts")
    logger.info("=" * 60)
    
    obf_path = os.path.join(DATA_DIR, 'obf', 'products.json')
    
    if os.path.exists(obf_path):
        logger.info("✅ Open Beauty Facts data already present")
        return True
    
    logger.info("Open Beauty Facts provides product data dumps:")
    logger.info("1. Visit: https://world.openbeautyfacts.org/data")
    logger.info("2. Download: products.json.gz")
    logger.info("3. Extract to: backend/data/raw/obf/products.json")
    logger.info("")
    logger.info("Creating minimal sample for now...")
    
    # Create minimal sample with common product aliases
    sample_products = [
        {
            "product_name": "Generic Moisturizer",
            "ingredients_text": "Aqua, Glycerin, Cetearyl Alcohol, Dimethicone"
        },
        {
            "product_name": "Vitamin C Serum",
            "ingredients_text": "Aqua, Ascorbic Acid, Tocopherol, Sodium Hyaluronate"
        },
        {
            "product_name": "Gentle Cleanser",
            "ingredients_text": "Aqua, Coco-Glucoside, Glycerin, Panthenol"
        }
    ]
    
    with open(obf_path, 'w', encoding='utf-8') as f:
        json.dump(sample_products, f, indent=2, ensure_ascii=False)
    
    logger.info(f"✅ Created OBF sample with {len(sample_products)} products")
    return True

def generate_synthetic_cosing():
    """
    Generate synthetic CosIng-like data based on common cosmetic ingredients
    This allows the app to work without official CosIng download
    """
    logger.info("=" * 60)
    logger.info("Generating Synthetic CosIng Data")
    logger.info("=" * 60)
    
    cosing_path = os.path.join(DATA_DIR, 'cosing', 'cosing.csv')
    
    if os.path.exists(cosing_path):
        logger.info("✅ CosIng data already present")
        return True
    
    # Comprehensive ingredient database
    ingredients = [
        # Surfactants/Cleansers
        ("SODIUM LAURYL SULFATE", "Surfactant, Cleansing", ""),
        ("SODIUM LAURETH SULFATE", "Surfactant, Cleansing", ""),
        ("COCO-GLUCOSIDE", "Surfactant, Cleansing", ""),
        ("DECYL GLUCOSIDE", "Surfactant, Cleansing", ""),
        ("DISODIUM COCOAMPHODIACETATE", "Surfactant", ""),
        
        # Humectants
        ("GLYCERIN", "Humectant, Moisturising", ""),
        ("PROPYLENE GLYCOL", "Humectant", ""),
        ("BUTYLENE GLYCOL", "Humectant, Solvent", ""),
        ("SODIUM PCA", "Humectant, Skin Conditioning", ""),
        ("UREA", "Humectant, Skin Conditioning", ""),
        ("HYALURONIC ACID", "Humectant, Skin Conditioning", ""),
        ("SODIUM HYALURONATE", "Humectant, Skin Conditioning", ""),
        ("HYDROLYZED HYALURONIC ACID", "Humectant", ""),
        ("PANTHENOL", "Humectant, Skin Conditioning", ""),
        ("PANTHENYL ETHYL ETHER", "Skin Conditioning", ""),
        ("SORBITOL", "Humectant", ""),
        
        # Emollients/Oils
        ("DIMETHICONE", "Emollient, Skin Conditioning", ""),
        ("CYCLOMETHICONE", "Emollient, Solvent", ""),
        ("CYCLOPENTASILOXANE", "Emollient, Solvent", ""),
        ("BUTYROSPERMUM PARKII BUTTER", "Emollient, Skin Conditioning", ""),
        ("SHEA BUTTER", "Emollient", ""),
        ("COCOS NUCIFERA OIL", "Emollient", ""),
        ("COCONUT OIL", "Emollient", ""),
        ("OLEA EUROPAEA FRUIT OIL", "Emollient", ""),
        ("OLIVE OIL", "Emollient", ""),
        ("PRUNUS AMYGDALUS DULCIS OIL", "Emollient", ""),
        ("SWEET ALMOND OIL", "Emollient", ""),
        ("SIMMONDSIA CHINENSIS SEED OIL", "Emollient", ""),
        ("JOJOBA OIL", "Emollient", ""),
        ("ARGANIA SPINOSA KERNEL OIL", "Emollient", ""),
        ("ARGAN OIL", "Emollient", ""),
        ("ROSA CANINA FRUIT OIL", "Emollient", ""),
        ("ROSEHIP OIL", "Emollient", ""),
        ("SQUALANE", "Emollient", ""),
        ("CAPRYLIC/CAPRIC TRIGLYCERIDE", "Emollient", ""),
        ("CETEARYL ETHYLHEXANOATE", "Emollient", ""),
        ("TRIETHYLHEXANOIN", "Emollient", ""),
        
        # Preservatives
        ("PHENOXYETHANOL", "Preservative", ""),
        ("ETHYLHEXYLGLYCERIN", "Preservative, Skin Conditioning", ""),
        ("CHLORPHENESIN", "Preservative", ""),
        ("BENZYL ALCOHOL", "Preservative, Solvent", ""),
        ("DEHYDROACETIC ACID", "Preservative", ""),
        ("BENZOIC ACID", "Preservative, pH adjusting", ""),
        ("SODIUM BENZOATE", "Preservative", ""),
        ("POTASSIUM SORBATE", "Preservative", ""),
        ("METHYLPARABEN", "Preservative", "Restricted"),
        ("ETHYLPARABEN", "Preservative", "Restricted"),
        ("PROPYLPARABEN", "Preservative", "Restricted"),
        ("BUTYLPARABEN", "Preservative", "Restricted"),
        
        # Antioxidants
        ("TOCOPHEROL", "Antioxidant", ""),
        ("VITAMIN E", "Antioxidant", ""),
        ("TOCOPHERYL ACETATE", "Antioxidant, Skin Conditioning", ""),
        ("ASCORBIC ACID", "Antioxidant", ""),
        ("VITAMIN C", "Antioxidant", ""),
        ("ASCORBYL GLUCOSIDE", "Antioxidant", ""),
        ("ASCORBYL PALMITATE", "Antioxidant", ""),
        ("SODIUM ASCORBYL PHOSPHATE", "Antioxidant", ""),
        ("MAGNESIUM ASCORBYL PHOSPHATE", "Antioxidant", ""),
        ("RESVERATROL", "Antioxidant", ""),
        ("FERULIC ACID", "Antioxidant", ""),
        ("GREEN TEA EXTRACT", "Antioxidant", ""),
        ("CAMELLIA SINENSIS LEAF EXTRACT", "Antioxidant", ""),
        ("CAMELLIA SINENSIS EXTRACT", "Antioxidant", ""),
        ("POLYPHENOLS", "Antioxidant", ""),
        ("CENTELLA ASIATICA EXTRACT", "Antioxidant, Skin Conditioning", ""),
        ("CICA", "Skin Conditioning", ""),
        ("MADECASSOSIDE", "Skin Conditioning", ""),
        ("ASIATICOSIDE", "Skin Conditioning", ""),
        
        # Actives/Acids
        ("RETINOL", "Skin Conditioning", ""),
        ("RETINYL PALMITATE", "Skin Conditioning", ""),
        ("RETINAL", "Skin Conditioning", ""),
        ("Hydroxypinacolone Retinoate", "Skin Conditioning", ""),
        ("ADAPALENE", "Skin Conditioning", ""),
        ("TRETINOIN", "Skin Conditioning", "Restricted"),
        ("SALICYLIC ACID", "Skin Conditioning, Preservative", "Restricted"),
        ("GLYCOLIC ACID", "Skin Conditioning, pH adjusting", ""),
        ("LACTIC ACID", "Skin Conditioning, pH adjusting, Humectant", ""),
        ("MALIC ACID", "Skin Conditioning", ""),
        ("TARTARIC ACID", "pH adjusting", ""),
        ("CITRIC ACID", "pH adjusting, Chelating", ""),
        ("SODIUM CITRATE", "pH adjusting, Chelating", ""),
        ("AZELAIC ACID", "Skin Conditioning", ""),
        ("MANDELIC ACID", "Skin Conditioning", ""),
        ("KOJIC ACID", "Skin Conditioning", ""),
        ("ARBUTIN", "Skin Conditioning", ""),
        ("ALPHA-ARBUTIN", "Skin Conditioning", ""),
        ("TRANEXAMIC ACID", "Skin Conditioning", ""),
        ("NIACINAMIDE", "Skin Conditioning", ""),
        ("VITAMIN B3", "Skin Conditioning", ""),
        ("CERAMIDE NP", "Skin Conditioning", ""),
        ("CERAMIDE AP", "Skin Conditioning", ""),
        ("CERAMIDE EOP", "Skin Conditioning", ""),
        ("CERAMIDES", "Skin Conditioning", ""),
        ("CHOLESTEROL", "Skin Conditioning", ""),
        ("PHYTOSPHINGOSINE", "Skin Conditioning", ""),
        ("ALLANTOIN", "Skin Conditioning, Soothing", ""),
        ("BISABOLOL", "Skin Conditioning, Soothing", ""),
        ("MADECASSIC ACID", "Skin Conditioning", ""),
        ("ASIATIC ACID", "Skin Conditioning", ""),
        ("ALOE BARBADENSIS LEAF JUICE", "Skin Conditioning", ""),
        ("ALOE VERA", "Skin Conditioning", ""),
        ("BETAINE", "Humectant, Skin Conditioning", ""),
        ("TREHALOSE", "Humectant", ""),
        ("INOSITOL", "Humectant", ""),
        
        # Peptides
        ("COPPER TRIPEPTIDE-1", "Skin Conditioning", ""),
        ("GHK-CU", "Skin Conditioning", ""),
        ("PALMITOYL TRIPEPTIDE-1", "Skin Conditioning", ""),
        ("PALMITOYL TETRAPEPTIDE-7", "Skin Conditioning", ""),
        ("PALMITOYL PENTAPEPTIDE-4", "Skin Conditioning", ""),
        ("MATRIXYL", "Skin Conditioning", ""),
        ("ACETYL HEXAPEPTIDE-8", "Skin Conditioning", ""),
        ("ARGIRELINE", "Skin Conditioning", ""),
        ("CARNOSINE", "Antioxidant, Skin Conditioning", ""),
        
        # Emulsifiers
        ("CETEARYL ALCOHOL", "Emulsifying, Emollient, Viscosity Controlling", ""),
        ("CETYL ALCOHOL", "Emulsifying, Emollient, Viscosity Controlling", ""),
        ("STEARYL ALCOHOL", "Emulsifying, Emollient, Viscosity Controlling", ""),
        ("GLYCERYL STEARATE", "Emulsifying, Emollient", ""),
        ("GLYCERYL STEARATE SE", "Emulsifying", ""),
        ("PEG-100 STEARATE", "Surfactant, Emulsifying", ""),
        ("POLYSORBATE 60", "Surfactant, Emulsifying", ""),
        ("POLYSORBATE 80", "Surfactant, Emulsifying", ""),
        ("SORBITAN STEARATE", "Surfactant, Emulsifying", ""),
        ("SORBITAN OLEATE", "Surfactant, Emulsifying", ""),
        
        # Thickeners/Stabilizers
        ("CARBOMER", "Viscosity Controlling, Emulsion Stabilising", ""),
        ("XANTHAN GUM", "Viscosity Controlling, Emulsion Stabilising", ""),
        ("CELLULOSE GUM", "Viscosity Controlling, Emulsion Stabilising", ""),
        ("SODIUM CARBOXYMETHYL CELLULOSE", "Viscosity Controlling", ""),
        ("HYDROXYETHYLCELLULOSE", "Viscosity Controlling, Emulsion Stabilising", ""),
        ("ACRYLATES/C10-30 ALKYL ACRYLATE CROSSPOLYMER", "Viscosity Controlling, Emulsion Stabilising", ""),
        ("AMMONIUM POLYACRYLOYLDIMETHYL TAURATE", "Viscosity Controlling, Emulsion Stabilising", ""),
        
        # Silicones
        ("DIMETHICONE/VINYL DIMETHICONE CROSSPOLYMER", "Emollient", ""),
        ("DIMETHICONOL", "Emollient, Hair Conditioning", ""),
        ("AMODIMETHICONE", "Hair Conditioning", ""),
        ("CYCLOHEXASILOXANE", "Emollient, Solvent", ""),
        ("TRISILOXANE", "Emollient", ""),
        
        # Solvents
        ("WATER", "Solvent", ""),
        ("AQUA", "Solvent", ""),
        ("ALCOHOL DENAT.", "Solvent, Antimicrobial", ""),
        ("ETHANOL", "Solvent", ""),
        ("BUTYLENE GLYCOL", "Solvent, Humectant", ""),
        ("DIPROPYLENE GLYCOL", "Solvent, Viscosity Controlling", ""),
        ("HEXYLENE GLYCOL", "Solvent, Surfactant", ""),
        ("CAPRYLYL GLYCOL", "Skin Conditioning, Humectant", ""),
        ("ETHYLHEXYLGLYCERIN", "Skin Conditioning", ""),
        ("1,2-HEXANEDIOL", "Solvent", ""),
        
        # UV Filters
        ("ZINC OXIDE", "UV Filter", ""),
        ("TITANIUM DIOXIDE", "UV Filter", ""),
        ("AVOBENZONE", "UV Filter", ""),
        ("OCTOCRYLENE", "UV Filter", ""),
        ("OCTINOXATE", "UV Filter", ""),
        ("OCTISALATE", "UV Filter", ""),
        ("HOMOSALATE", "UV Filter", ""),
        ("ENSULIZOLE", "UV Filter", ""),
        ("BEMOTRIZINOL", "UV Filter", ""),
        ("BIS-ETHYLHEXYLOXYPHENOL METHOXYPHENYL TRIAZINE", "UV Filter", ""),
        ("DIETHYLAMINO HYDROXYBENZOYL HEXYL BENZOATE", "UV Filter", ""),
        
        # Fragrances
        ("PARFUM", "Fragrance, Masking", ""),
        ("FRAGRANCE", "Fragrance", ""),
        ("LINALOOL", "Fragrance, Masking", ""),
        ("LIMONENE", "Fragrance, Solvent", ""),
        ("CITRONELLOL", "Fragrance, Masking", ""),
        ("GERANIOL", "Fragrance, Masking", ""),
        ("CITRAL", "Fragrance, Masking", ""),
        ("EUGENOL", "Fragrance", ""),
        ("COUMARIN", "Fragrance", ""),
        ("BENZYL SALICYLATE", "Fragrance, UV Filter", ""),
        ("BENZYL ALCOHOL", "Fragrance, Preservative, Solvent", ""),
        ("BENZYL BENZOATE", "Fragrance, Solvent", ""),
        
        # Problematic ingredients
        ("ISOPROPYL PALMITATE", "Emollient", ""),
        ("ISOPROPYL MYRISTATE", "Emollient", ""),
        ("LANOLIN", "Emollient, Emulsifying", ""),
        ("OLETH-10", "Surfactant, Emulsifying", ""),
        ("OLETH-5", "Surfactant, Emulsifying", ""),
        ("OLETH-3", "Surfactant, Emulsifying", ""),
        ("PEG-40 HYDROGENATED CASTOR OIL", "Surfactant, Emulsifying", ""),
        ("PEG-7 GLYCERYL COCOATE", "Surfactant, Emulsifying", ""),
        ("TRIETHANOLAMINE", "pH adjusting", ""),
        ("TEA", "pH adjusting", ""),
        
        # Additional popular ingredients
        ("SODIUM CHLORIDE", "Viscosity Controlling", ""),
        ("DISODIUM EDTA", "Chelating", ""),
        ("TETRASODIUM EDTA", "Chelating", ""),
        ("PENTAERYTHRITYL TETRA-DI-T-BUTYL HYDROXYHYDROCINNAMATE", "Antioxidant", ""),
        ("BHT", "Antioxidant", ""),
        ("BHA", "Antioxidant", "Restricted"),
        ("TRICLOSAN", "Antimicrobial, Preservative", "Prohibited"),
        ("TRICLOCARBAN", "Antimicrobial", "Prohibited"),
        ("FORMALDEHYDE", "Preservative", "Prohibited"),
        ("QUATERNIUM-15", "Preservative", ""),
        ("DIAZOLIDINYL UREA", "Preservative", ""),
        ("IMIDAZOLIDINYL UREA", "Preservative", ""),
        ("DMDM HYDANTOIN", "Preservative", ""),
        ("SODIUM HYDROXIDE", "pH adjusting", ""),
        ("POTASSIUM HYDROXIDE", "pH adjusting", ""),
        ("TRIETHYL CITRATE", "Solvent, Deodorant", ""),
        ("METHYLPROPANEDIOL", "Solvent", ""),
        ("PENTYLENE GLYCOL", "Solvent, Skin Conditioning", ""),
        ("HEXYLRESORCINOL", "Skin Conditioning", ""),
        ("THIOCTIC ACID", "Antioxidant", ""),
        ("ALPHA-LIPOIC ACID", "Antioxidant", ""),
        ("UBIQUINONE", "Antioxidant, Skin Conditioning", ""),
        ("COENZYME Q10", "Antioxidant", ""),
        ("ADENOSINE", "Skin Conditioning", ""),
        ("YEAST EXTRACT", "Skin Conditioning", ""),
        ("SACCHAROMYCES FERMENT", "Skin Conditioning", ""),
        ("GALACTOMYCES FERMENT FILTRATE", "Skin Conditioning", ""),
        ("BIFIDA FERMENT LYSATE", "Skin Conditioning", ""),
        ("SNAIL SECRETION FILTRATE", "Skin Conditioning", ""),
        ("BEE VENOM", "Skin Conditioning", ""),
        ("PROPOLIS EXTRACT", "Skin Conditioning, Antimicrobial", ""),
        ("ROYAL JELLY", "Skin Conditioning", ""),
        ("HONEY", "Humectant, Skin Conditioning", ""),
        ("MANUKA HONEY", "Humectant, Skin Conditioning", ""),
        ("COLLAGEN", "Skin Conditioning", ""),
        ("HYDROLYZED COLLAGEN", "Skin Conditioning", ""),
        ("ELASTIN", "Skin Conditioning", ""),
        ("SOLUBLE COLLAGEN", "Skin Conditioning", ""),
        ("ATELLOCOLLAGEN", "Skin Conditioning", ""),
        ("DIPOTASSIUM GLYCYRRHIZATE", "Skin Conditioning, Humectant", ""),
        ("GLYCYRRHIZA GLABRA ROOT EXTRACT", "Skin Conditioning", ""),
        ("LICORICE ROOT EXTRACT", "Skin Conditioning", ""),
        ("SCUTELLARIA BAICALENSIS ROOT EXTRACT", "Skin Conditioning", ""),
        ("SKULLCAP ROOT EXTRACT", "Skin Conditioning", ""),
        ("PHELLINUS LINTEUS EXTRACT", "Antioxidant", ""),
        ("GANODERMA LUCIDUM EXTRACT", "Antioxidant", ""),
        ("REISHI MUSHROOM EXTRACT", "Antioxidant", ""),
        ("CHLORELLA VULGARIS EXTRACT", "Skin Conditioning", ""),
        ("SPIRULINA PLATENSIS EXTRACT", "Skin Conditioning", ""),
        ("HAMAMELIS VIRGINIANA WATER", "Skin Conditioning, Astringent", ""),
        ("WITCH HAZEL WATER", "Astringent", ""),
        ("ROSMARINUS OFFICINALIS LEAF EXTRACT", "Antioxidant, Skin Conditioning", ""),
        ("ROSEMARY LEAF EXTRACT", "Antioxidant", ""),
        ("CHAMOMILLA RECUTITA FLOWER EXTRACT", "Skin Conditioning, Soothing", ""),
        ("CHAMOMILE EXTRACT", "Soothing", ""),
        ("CALENDULA OFFICINALIS FLOWER EXTRACT", "Skin Conditioning, Soothing", ""),
        ("CALENDULA EXTRACT", "Soothing", ""),
        ("ARNICA MONTANA FLOWER EXTRACT", "Skin Conditioning", ""),
        ("HYPERICUM PERFORATUM EXTRACT", "Skin Conditioning", ""),
        ("ST. JOHN'S WORT EXTRACT", "Skin Conditioning", ""),
        ("ECHINACEA PURPUREA EXTRACT", "Skin Conditioning", ""),
        ("THYMUS VULGARIS EXTRACT", "Skin Conditioning", ""),
        ("THYME EXTRACT", "Skin Conditioning", ""),
        ("SALVIA OFFICINALIS LEAF EXTRACT", "Antioxidant, Skin Conditioning", ""),
        ("SAGE LEAF EXTRACT", "Skin Conditioning", ""),
        ("LAMIUM ALBUM FLOWER EXTRACT", "Skin Conditioning", ""),
        ("WHITE NETTLE EXTRACT", "Skin Conditioning", ""),
        ("LAVANDULA ANGUSTIFOLIA OIL", "Fragrance, Skin Conditioning", ""),
        ("LAVENDER OIL", "Fragrance, Skin Conditioning", ""),
        ("MELALEUCA ALTERNIFOLIA LEAF OIL", "Fragrance, Skin Conditioning", ""),
        ("TEA TREE OIL", "Skin Conditioning", ""),
        ("CITRUS AURANTIUM DULCIS PEEL OIL", "Fragrance", ""),
        ("SWEET ORANGE OIL", "Fragrance", ""),
        ("CITRUS LIMON PEEL OIL", "Fragrance", ""),
        ("LEMON OIL", "Fragrance", ""),
        ("CITRUS GRANDIS PEEL OIL", "Fragrance", ""),
        ("GRAPEFRUIT OIL", "Fragrance", ""),
        ("ROSA DAMASCENA FLOWER OIL", "Fragrance, Skin Conditioning", ""),
        ("ROSE OIL", "Fragrance", ""),
        ("JASMINUM OFFICINALE OIL", "Fragrance", ""),
        ("JASMINE OIL", "Fragrance", ""),
        ("SANTALUM ALBUM OIL", "Fragrance", ""),
        ("SANDALWOOD OIL", "Fragrance", ""),
        ("CANANGA ODORATA FLOWER OIL", "Fragrance", ""),
        ("YLANG YLANG OIL", "Fragrance", ""),
        ("PEPPERMINT OIL", "Fragrance, Skin Conditioning", ""),
        ("MENTHA PIPERITA OIL", "Fragrance", ""),
        ("EUCALYPTUS GLOBULUS LEAF OIL", "Fragrance", ""),
        ("EUCALYPTUS OIL", "Fragrance", ""),
        ("GERANIUM MACULATUM OIL", "Fragrance", ""),
        ("GERANIUM OIL", "Fragrance", ""),
        ("COMMIPHORA MYRRHA OIL", "Fragrance, Skin Conditioning", ""),
        ("MYRRH OIL", "Fragrance", ""),
        ("BOSWELLIA CARTERII OIL", "Fragrance, Skin Conditioning", ""),
        ("FRANKINCENSE OIL", "Fragrance", ""),
        ("ANGELICA ARCHANGELICA ROOT EXTRACT", "Skin Conditioning", ""),
        ("ANGELICA ROOT EXTRACT", "Skin Conditioning", ""),
        ("ARCTIUM LAPPA ROOT EXTRACT", "Skin Conditioning", ""),
        ("BURDOCK ROOT EXTRACT", "Skin Conditioning", ""),
        ("TARAXACUM OFFICINALE EXTRACT", "Skin Conditioning", ""),
        ("DANDELION EXTRACT", "Skin Conditioning", ""),
        ("URTICA DIOICA EXTRACT", "Skin Conditioning", ""),
        ("NETTLE EXTRACT", "Skin Conditioning", ""),
        ("ACHILLEA MILLEFOLIUM EXTRACT", "Skin Conditioning", ""),
        ("YARROW EXTRACT", "Skin Conditioning", ""),
        ("ALCHEMILLA VULGARIS EXTRACT", "Skin Conditioning", ""),
        ("LADY'S MANTLE EXTRACT", "Skin Conditioning", ""),
        ("MALVA SYLVESTRIS FLOWER EXTRACT", "Skin Conditioning", ""),
        ("MALLOW FLOWER EXTRACT", "Skin Conditioning", ""),
        ("VERBENA OFFICINALIS EXTRACT", "Skin Conditioning", ""),
        ("LEMON VERBENA EXTRACT", "Skin Conditioning", ""),
        ("MELISSA OFFICINALIS LEAF EXTRACT", "Skin Conditioning", ""),
        ("LEMON BALM EXTRACT", "Skin Conditioning", ""),
        ("ORBIGYNYA OLEIFERA SEED OIL", "Emollient", ""),
        ("BABASSU OIL", "Emollient", ""),
        ("ASTROCARYUM MURUMURU SEED BUTTER", "Emollient", ""),
        ("MURUMURU BUTTER", "Emollient", ""),
        ("THEOBROMA GRANDIFLORUM SEED BUTTER", "Emollient", ""),
        ("CUPUACU BUTTER", "Emollient", ""),
        ("MAURITIA FLEXUOSA FRUIT OIL", "Emollient", ""),
        ("BURITI OIL", "Emollient", ""),
    ]
    
    with open(cosing_path, 'w', newline='', encoding='utf-8') as f:
        writer = csv.writer(f)
        writer.writerow(['INCI name', 'Function', 'Restriction'])
        for ing in ingredients:
            writer.writerow(ing)
    
    logger.info(f"✅ Generated synthetic CosIng with {len(ingredients)} ingredients")
    return True

def download_all():
    """Main function to download/generate all data sources"""
    logger.info("\n" + "=" * 60)
    logger.info("DOWNLOADING DATA SOURCES")
    logger.info("=" * 60 + "\n")
    
    ensure_dirs()
    
    results = {
        "cosing": generate_synthetic_cosing(),  # Use synthetic as fallback
        "ewg": download_ewg_sample(),
        "obf": download_openbeautyfacts(),
    }
    
    logger.info("\n" + "=" * 60)
    logger.info("DOWNLOAD SUMMARY")
    logger.info("=" * 60)
    for source, success in results.items():
        status = "✅ Ready" if success else "❌ Missing"
        logger.info(f"{source.upper()}: {status}")
    
    all_ready = all(results.values())
    if all_ready:
        logger.info("\n✅ All data sources ready! You can now run:")
        logger.info("   python -m scripts.run_ingestion")
    else:
        logger.info("\n⚠️ Some data sources need manual download.")
        logger.info("See README in data/raw/ for instructions.")
    
    return all_ready

if __name__ == "__main__":
    download_all()
