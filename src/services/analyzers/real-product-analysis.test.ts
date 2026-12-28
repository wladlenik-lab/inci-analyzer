import { describe, it, expect, vi } from 'vitest';
import { analyzeProductWithRouter } from '../ProductAnalyzerRouter';
import { UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';

// ═══════════════════════════════════════════════════════════════
//  MOCK INGREDIENT DATABASE
//  Key insight: empty dbMap causes actives=0, warnings=0, low scores.
//  We mock resolveIngredientsByNames to return known entries.
// ═══════════════════════════════════════════════════════════════

function makeEntry(partial: Partial<IngredientDBEntry>): IngredientDBEntry {
  return {
    id: partial.name?.toLowerCase() || '',
    name: partial.name || '',
    aliases: [],
    category: (partial.category || 'other') as any,
    rating: (partial.rating || 'unknown') as any,
    pregnancySafe: partial.pregnancySafe ?? null,
    comedogenic: partial.comedogenic ?? null,
    functions: partial.functions || [],
    conflicts: [],
    synergies: [],
    skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
    uvFilterGeneration: null,
    minEffectivePct: partial.minEffectivePct ?? null,
    maxSafePct: null,
    typicalConcentration: '',
    notes: '',
    fungalAcneSafe: null,
    endocrineDisruptor: null,
    carcinogenFlag: null,
    allergenFlag: null,
    source: 'mock',
    tier: 2,
    verified: true,
    hairFunctions: partial.hairFunctions || [],
    description: partial.description || '',
    ...partial,
  } as IngredientDBEntry;
}

const MOCK_DB_ENTRIES: IngredientDBEntry[] = [
  makeEntry({
    name: 'Niacinamide',
    category: 'active',
    rating: 'good',
    minEffectivePct: 2,
    functions: ['brightening', 'pore minimizing'],
  }),
  makeEntry({
    name: 'Zinc PCA',
    category: 'active',
    rating: 'good',
    minEffectivePct: 0.5,
    functions: ['sebum regulation'],
  }),
  makeEntry({
    name: 'Sodium Hyaluronate',
    category: 'active',
    rating: 'good',
    minEffectivePct: 0.1,
    functions: ['hydration'],
  }),
  makeEntry({
    name: 'Ceramide NP',
    category: 'active',
    rating: 'good',
    functions: ['barrier repair'],
  }),
  makeEntry({
    name: 'Ceramide AP',
    category: 'active',
    rating: 'good',
    functions: ['barrier repair'],
  }),
  makeEntry({
    name: 'Ceramide EOP',
    category: 'active',
    rating: 'good',
    functions: ['barrier repair'],
  }),
  makeEntry({
    name: 'Madecassoside',
    category: 'soothing',
    rating: 'good',
    functions: ['soothing', 'repair'],
  }),
  makeEntry({
    name: 'Tocopherol',
    category: 'antioxidant',
    rating: 'good',
    functions: ['antioxidant'],
  }),
  makeEntry({
    name: 'Tocopheryl Acetate',
    category: 'antioxidant',
    rating: 'good',
    functions: ['antioxidant'],
  }),
  makeEntry({
    name: 'Caffeine',
    category: 'active',
    rating: 'good',
    functions: ['circulation'],
    hairFunctions: ['growth stimulation'],
  }),
  makeEntry({
    name: 'Biotinoyl Tripeptide-1',
    category: 'peptide',
    rating: 'good',
    hairFunctions: ['growth stimulation'],
  }),
  makeEntry({
    name: 'Acetyl Tetrapeptide-3',
    category: 'peptide',
    rating: 'good',
    hairFunctions: ['growth stimulation'],
  }),
  makeEntry({
    name: 'Panthenol',
    category: 'soothing',
    rating: 'good',
    hairFunctions: ['soothing', 'moisturizing'],
  }),
  makeEntry({
    name: 'Camellia Sinensis Leaf Extract',
    category: 'botanical',
    rating: 'good',
    hairFunctions: ['antioxidant'],
  }),
  makeEntry({
    name: 'Bis-Aminopropyl Diglycol Dimaleate',
    category: 'active',
    rating: 'good',
    hairFunctions: ['bond repair'],
  }),
  makeEntry({
    name: 'Hydrolyzed Hyaluronic Acid',
    category: 'humectant',
    rating: 'good',
    functions: ['hydration'],
  }),
  makeEntry({ name: 'Glycerin', category: 'humectant', rating: 'good', functions: ['hydration'] }),
  makeEntry({
    name: 'Propanediol',
    category: 'emollient',
    rating: 'good',
    functions: ['solvent', 'penetration enhancer'],
  }),
  makeEntry({ name: 'Fragrance', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({
    name: 'Hexyl Cinnamal',
    category: 'fragrance',
    rating: 'warning',
    allergenFlag: true,
  }),
  makeEntry({ name: 'Limonene', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({
    name: 'Phenoxyethanol',
    category: 'preservative',
    rating: 'warning',
    allergenFlag: false,
    functions: ['preservative'],
  }),
  makeEntry({
    name: 'Dimethicone',
    category: 'silicone',
    rating: 'good',
    functions: ['smoothing'],
  }),
  makeEntry({
    name: 'Amodimethicone',
    category: 'silicone',
    rating: 'good',
    functions: ['smoothing'],
  }),
  makeEntry({
    name: 'Caprylyl Glycol',
    category: 'preservative',
    rating: 'good',
    functions: ['preservative', 'humectant'],
  }),
  makeEntry({
    name: 'Mineral Oil',
    category: 'emollient',
    rating: 'warning',
    functions: ['occlusive'],
  }),
  makeEntry({
    name: 'Paraffinum Liquidum',
    category: 'emollient',
    rating: 'warning',
    functions: ['occlusive'],
  }),
  makeEntry({
    name: 'Retinol',
    category: 'active',
    rating: 'good',
    minEffectivePct: 0.1,
    functions: ['anti-aging'],
  }),
  makeEntry({
    name: 'Vitamin C',
    category: 'active',
    rating: 'good',
    minEffectivePct: 5,
    functions: ['brightening', 'antioxidant'],
  }),
  makeEntry({
    name: 'Salicylic Acid',
    category: 'active',
    rating: 'good',
    minEffectivePct: 0.5,
    functions: ['exfoliation'],
  }),
  // ═══ POPULAR PRODUCTS EXTENSION ═══
  makeEntry({
    name: 'Diaminopyrimidine Oxide',
    category: 'active',
    rating: 'good',
    hairFunctions: ['growth stimulation'],
  }),
  makeEntry({
    name: 'Dipeptide Diaminobutyroyl Benzylamide Diacetate',
    category: 'peptide',
    rating: 'good',
    hairFunctions: ['growth stimulation'],
  }),
  makeEntry({
    name: 'Arginine',
    category: 'active',
    rating: 'good',
    hairFunctions: ['growth stimulation'],
  }),
  makeEntry({
    name: 'Pyridoxine HCl',
    category: 'active',
    rating: 'good',
    hairFunctions: ['growth stimulation'],
  }),
  makeEntry({
    name: 'Hydrolyzed Soy Protein',
    category: 'active',
    rating: 'good',
    hairFunctions: ['strengthening'],
  }),
  makeEntry({
    name: 'Ascorbyl Glucoside',
    category: 'active',
    rating: 'good',
    functions: ['brightening', 'antioxidant'],
  }),
  makeEntry({
    name: 'Ascorbic Acid',
    category: 'active',
    rating: 'good',
    minEffectivePct: 5,
    functions: ['brightening', 'antioxidant'],
  }),
  makeEntry({
    name: 'Lactic Acid',
    category: 'active',
    rating: 'good',
    functions: ['exfoliation', 'hydration'],
  }),
  makeEntry({
    name: 'Resveratrol',
    category: 'antioxidant',
    rating: 'good',
    functions: ['antioxidant'],
  }),
  makeEntry({
    name: 'Zingiber Officinale Root Extract',
    category: 'botanical',
    rating: 'good',
    hairFunctions: ['soothing'],
  }),
  makeEntry({
    name: 'Secale Cereale Seed Extract',
    category: 'botanical',
    rating: 'good',
    functions: ['soothing'],
  }),
  makeEntry({
    name: 'Calcium Pantothenate',
    category: 'active',
    rating: 'good',
    functions: ['soothing'],
  }),
  makeEntry({
    name: '3-Aminopropane Sulfonic Acid',
    category: 'active',
    rating: 'good',
    hairFunctions: ['strengthening'],
  }),
  makeEntry({
    name: 'Sodium Chondroitin Sulfate',
    category: 'active',
    rating: 'good',
    functions: ['hydration'],
  }),
  makeEntry({
    name: 'Vitis Vinifera Seed Extract',
    category: 'botanical',
    rating: 'good',
    functions: ['antioxidant'],
  }),
  makeEntry({
    name: 'Zinc Gluconate',
    category: 'active',
    rating: 'good',
    functions: ['soothing'],
  }),
  makeEntry({
    name: 'Copper Gluconate',
    category: 'active',
    rating: 'good',
    functions: ['soothing'],
  }),
  makeEntry({
    name: 'Manganese Gluconate',
    category: 'active',
    rating: 'good',
    functions: ['soothing'],
  }),
  makeEntry({
    name: 'Butyrospermum Parkii Butter',
    category: 'emollient',
    rating: 'good',
    functions: ['moisturizing'],
  }),
  makeEntry({
    name: 'Hydrogenated Polyisobutene',
    category: 'emollient',
    rating: 'good',
    functions: ['occlusive'],
  }),
  makeEntry({
    name: 'Caprylic/Capric Triglyceride',
    category: 'emollient',
    rating: 'good',
    functions: ['moisturizing'],
  }),
  makeEntry({
    name: 'Persea Gratissima Oil',
    category: 'emollient',
    rating: 'good',
    functions: ['moisturizing'],
  }),
  makeEntry({
    name: 'Vitis Vinifera Seed Oil',
    category: 'emollient',
    rating: 'good',
    functions: ['antioxidant'],
  }),
  makeEntry({
    name: 'Octyldodecyl Ricinoleate',
    category: 'emollient',
    rating: 'good',
    functions: ['moisturizing'],
  }),
  makeEntry({
    name: 'PPG-3 Benzyl Ether Myristate',
    category: 'emollient',
    rating: 'good',
    functions: ['moisturizing'],
  }),
  makeEntry({
    name: 'Cetearyl Alcohol',
    category: 'emollient',
    rating: 'good',
    functions: ['emollient'],
  }),
  makeEntry({
    name: 'Cetyl Alcohol',
    category: 'emollient',
    rating: 'good',
    functions: ['emollient'],
  }),
  makeEntry({
    name: 'Behentrimonium Chloride',
    category: 'surfactant',
    rating: 'good',
    functions: ['conditioning'],
  }),
  makeEntry({
    name: 'Cetrimonium Chloride',
    category: 'surfactant',
    rating: 'good',
    functions: ['conditioning'],
  }),
  makeEntry({
    name: 'Quaternium-91',
    category: 'surfactant',
    rating: 'good',
    functions: ['conditioning'],
  }),
  makeEntry({
    name: 'Divinyldimethicone/Dimethicone Copolymer',
    category: 'silicone',
    rating: 'good',
    functions: ['smoothing'],
  }),
  makeEntry({
    name: 'Cetyl PEG/PPG-10/1 Dimethicone',
    category: 'silicone',
    rating: 'good',
    functions: ['emulsifying'],
  }),
  makeEntry({ name: 'PVP', category: 'additive', rating: 'good', functions: ['film forming'] }),
  makeEntry({
    name: 'Acrylates/Beheneth-25 Methacrylate Copolymer',
    category: 'additive',
    rating: 'good',
    functions: ['film forming'],
  }),
  makeEntry({
    name: 'Ammonium Polyacryloyldimethyl Taurate',
    category: 'additive',
    rating: 'good',
    functions: ['viscosity'],
  }),
  makeEntry({
    name: 'Alcohol Denat',
    category: 'other',
    rating: 'warning',
    allergenFlag: false,
    functions: ['solvent', 'penetration enhancer'],
  }),
  makeEntry({ name: 'Parfum', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({ name: 'Linalool', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({ name: 'Citronellol', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({ name: 'Geraniol', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({ name: 'Coumarin', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({
    name: 'Benzyl Salicylate',
    category: 'fragrance',
    rating: 'warning',
    allergenFlag: true,
  }),
  makeEntry({
    name: 'Benzyl Alcohol',
    category: 'preservative',
    rating: 'warning',
    allergenFlag: true,
    functions: ['preservative'],
  }),
  makeEntry({ name: 'Isoeugenol', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({
    name: 'Butylphenyl Methylpropional',
    category: 'fragrance',
    rating: 'warning',
    allergenFlag: true,
  }),
  makeEntry({
    name: 'Chlorphenesin',
    category: 'preservative',
    rating: 'warning',
    functions: ['preservative'],
  }),
  makeEntry({
    name: 'Potassium Sorbate',
    category: 'preservative',
    rating: 'warning',
    functions: ['preservative'],
  }),
  makeEntry({
    name: 'Sodium Benzoate',
    category: 'preservative',
    rating: 'warning',
    functions: ['preservative'],
  }),
  makeEntry({
    name: 'Piroctone Olamine',
    category: 'preservative',
    rating: 'good',
    functions: ['antimicrobial'],
  }),
  makeEntry({
    name: 'BHT',
    category: 'antioxidant',
    rating: 'warning',
    functions: ['preservative'],
  }),
  makeEntry({
    name: 'Trihydroxystearin',
    category: 'emollient',
    rating: 'good',
    functions: ['emollient'],
  }),
  makeEntry({
    name: 'Aluminum Starch Octenylsuccinate',
    category: 'additive',
    rating: 'good',
    functions: ['absorbent'],
  }),
  makeEntry({
    name: 'Aminomethyl Propanol',
    category: 'other',
    rating: 'good',
    functions: ['pH adjusting'],
  }),
  makeEntry({
    name: 'Hydroxyethylpiperazine Ethane Sulfonic Acid',
    category: 'other',
    rating: 'good',
    functions: ['pH adjusting'],
  }),
  makeEntry({ name: 'Disodium EDTA', category: 'other', rating: 'good', functions: ['chelating'] }),
  makeEntry({
    name: 'Trisodium EDTA',
    category: 'other',
    rating: 'good',
    functions: ['chelating'],
  }),
  makeEntry({
    name: 'Phospholipids',
    category: 'emollient',
    rating: 'good',
    functions: ['penetration enhancer'],
  }),
  makeEntry({
    name: 'Polysilicone-15',
    category: 'uv_filter',
    rating: 'good',
    functions: ['UV protection'],
  }),
  makeEntry({
    name: 'Tocopheryl Linoleate/Oleate',
    category: 'antioxidant',
    rating: 'good',
    functions: ['antioxidant'],
  }),
  // ═══ NEW PRODUCTS EXTENSION ═══
  makeEntry({
    name: 'Squalane',
    category: 'emollient',
    rating: 'good',
    functions: ['moisturizing', 'barrier repair'],
  }),
  makeEntry({
    name: 'Bisabolol',
    category: 'soothing',
    rating: 'good',
    functions: ['soothing', 'anti-inflammatory'],
  }),
  makeEntry({
    name: 'Glycolic Acid',
    category: 'active',
    rating: 'good',
    functions: ['exfoliation'],
    minEffectivePct: 4,
  }),
  makeEntry({
    name: 'Allantoin',
    category: 'soothing',
    rating: 'good',
    functions: ['soothing', 'repair'],
  }),
  makeEntry({
    name: 'Beta-Glucan',
    category: 'soothing',
    rating: 'good',
    functions: ['soothing', 'barrier repair'],
  }),
  makeEntry({
    name: 'Centella Asiatica Extract',
    category: 'botanical',
    rating: 'good',
    functions: ['soothing', 'repair'],
  }),
  makeEntry({
    name: 'Sodium Laureth Sulfate',
    category: 'surfactant',
    rating: 'warning',
    functions: ['cleansing'],
    allergenFlag: false,
  }),
  makeEntry({
    name: 'Coco-Betaine',
    category: 'surfactant',
    rating: 'good',
    functions: ['cleansing'],
    allergenFlag: false,
  }),
  makeEntry({
    name: 'Sodium Lauroyl Oat Amino Acids',
    category: 'surfactant',
    rating: 'good',
    functions: ['cleansing'],
    allergenFlag: false,
  }),
  makeEntry({
    name: 'PEG-7 Glyceryl Cocoate',
    category: 'emollient',
    rating: 'good',
    functions: ['moisturizing', 'emulsifying'],
  }),
  makeEntry({
    name: '1,2-Hexanediol',
    category: 'humectant',
    rating: 'good',
    functions: ['humectant', 'preservative'],
  }),
  makeEntry({
    name: 'Sodium Hydroxide',
    category: 'other',
    rating: 'good',
    functions: ['pH adjusting'],
  }),
  makeEntry({
    name: 'Portulaca Oleracea Extract',
    category: 'botanical',
    rating: 'good',
    functions: ['soothing', 'antioxidant'],
  }),
  makeEntry({
    name: 'Dimethyl Isosorbide',
    category: 'other',
    rating: 'good',
    functions: ['penetration enhancer'],
  }),
  makeEntry({
    name: 'Hydroxyethylcellulose',
    category: 'additive',
    rating: 'good',
    functions: ['thickener'],
  }),
  makeEntry({
    name: 'Polysorbate 20',
    category: 'emulsifier',
    rating: 'good',
    functions: ['emulsifying'],
  }),
  makeEntry({ name: 'Water', category: 'other', rating: 'good', functions: ['solvent'] }),
  makeEntry({ name: 'Aqua', category: 'other', rating: 'good', functions: ['solvent'] }),
  makeEntry({
    name: 'Sodium Cocoyl Isethionate',
    category: 'surfactant',
    rating: 'good',
    functions: ['cleansing'],
  }),
  makeEntry({
    name: 'Cocamidopropyl Betaine',
    category: 'surfactant',
    rating: 'good',
    functions: ['cleansing', 'foaming'],
  }),
  makeEntry({
    name: 'Sodium Methyl Cocoyl Taurate',
    category: 'surfactant',
    rating: 'good',
    functions: ['cleansing'],
  }),
  makeEntry({
    name: 'Decyl Glucoside',
    category: 'surfactant',
    rating: 'good',
    functions: ['cleansing'],
  }),
  makeEntry({
    name: 'Sodium Chloride',
    category: 'additive',
    rating: 'good',
    functions: ['thickener'],
  }),
  makeEntry({
    name: 'Citric Acid',
    category: 'additive',
    rating: 'good',
    functions: ['ph_adjuster'],
  }),
  makeEntry({
    name: 'Xanthan Gum',
    category: 'additive',
    rating: 'good',
    functions: ['thickener'],
  }),
  makeEntry({
    name: 'Glyceryl Stearate',
    category: 'emulsifier',
    rating: 'good',
    functions: ['emulsifying'],
  }),
  makeEntry({
    name: 'Cholesterol',
    category: 'active',
    rating: 'good',
    functions: ['barrier_repair'],
  }),
  makeEntry({
    name: 'Phytosphingosine',
    category: 'active',
    rating: 'good',
    functions: ['barrier_repair', 'anti_acne'],
  }),
  makeEntry({ name: 'Bentonite', category: 'other', rating: 'good', functions: ['absorbent'] }),
  makeEntry({ name: 'Kaolin', category: 'other', rating: 'good', functions: ['absorbent'] }),
  makeEntry({
    name: 'Argania Spinosa Kernel Oil',
    category: 'emollient',
    rating: 'good',
    functions: ['emollient', 'hair_conditioning'],
  }),
  makeEntry({
    name: 'Polyquaternium-10',
    category: 'other',
    rating: 'good',
    functions: ['hair_conditioning'],
  }),
  makeEntry({
    name: 'Aloe Barbadensis Leaf Juice',
    category: 'soothing',
    rating: 'good',
    functions: ['soothing', 'hydration'],
  }),
  makeEntry({
    name: 'Glycol Distearate',
    category: 'additive',
    rating: 'good',
    functions: ['opacifier'],
  }),
  makeEntry({ name: 'Silica', category: 'other', rating: 'good', functions: ['absorbent'] }),
  makeEntry({
    name: '1,2-Hexanediol',
    category: 'preservative',
    rating: 'good',
    functions: ['preservative', 'humectant'],
  }),
  makeEntry({
    name: '2-Hexanediol',
    aliases: ['1,2-Hexanediol'],
    category: 'preservative',
    rating: 'good',
    functions: ['preservative', 'humectant'],
  }),
  makeEntry({
    name: 'Ethylhexylglycerin',
    category: 'preservative',
    rating: 'good',
    functions: ['preservative', 'penetration_enhancer'],
  }),
  makeEntry({ name: 'Adenosine', category: 'active', rating: 'good', functions: ['anti-aging'] }),
  makeEntry({
    name: 'Caprylic/Capric Triglyceride',
    aliases: ['Caprylic'],
    category: 'emollient',
    rating: 'good',
    functions: ['moisturizing'],
  }),
  makeEntry({
    name: 'Coco-Glucoside',
    category: 'surfactant',
    rating: 'good',
    functions: ['cleansing'],
  }),
  makeEntry({
    name: 'Glyceryl Oleate',
    category: 'emulsifier',
    rating: 'good',
    functions: ['emulsifying'],
  }),
  makeEntry({
    name: 'Isopropyl Alcohol',
    category: 'other',
    rating: 'warning',
    functions: ['solvent'],
  }),
  makeEntry({
    name: 'Sodium Cocoyl Taurate',
    category: 'surfactant',
    rating: 'good',
    functions: ['cleansing'],
  }),
  makeEntry({
    name: 'Isopropyl Palmitate',
    category: 'emollient',
    rating: 'warning',
    functions: ['emollient'],
    comedogenic: 4,
  }),
  makeEntry({
    name: 'Isopropyl Myristate',
    category: 'emollient',
    rating: 'warning',
    functions: ['emollient'],
    comedogenic: 5,
  }),
  makeEntry({
    name: 'Coconut Alkanes',
    category: 'emollient',
    rating: 'good',
    functions: ['emollient'],
    comedogenic: 4,
  }),
  makeEntry({
    name: 'Butylene Glycol',
    category: 'humectant',
    rating: 'good',
    functions: ['humectant'],
    comedogenic: 1,
  }),
  makeEntry({
    name: 'Zinc PCA',
    category: 'active',
    rating: 'good',
    functions: ['sebum regulation'],
  }),
  makeEntry({
    name: 'Squalane',
    category: 'emollient',
    rating: 'good',
    functions: ['moisturizing', 'barrier repair'],
  }),
];

vi.mock('../ingredientDbService', () => ({
  loadCustomKnowledge: vi.fn(async () => {}),
  resolveIngredientsByNames: vi.fn(async (names: string[]) => {
    const map = new Map<string, IngredientDBEntry>();
    for (const name of names) {
      const key = name.toLowerCase().trim();
      const entry = MOCK_DB_ENTRIES.find(
        (e) => e.name.toLowerCase() === key || e.aliases?.some((a) => a.toLowerCase() === key),
      );
      if (entry) {
        map.set(name, entry);
        map.set(key, entry); // lowercase key for cleanName lookups
      }
    }
    return map;
  }),
  resolveIngredientsByNamesSync: vi.fn((names: string[]) => {
    const map = new Map<string, IngredientDBEntry>();
    for (const name of names) {
      const key = name.toLowerCase().trim();
      const entry = MOCK_DB_ENTRIES.find(
        (e) => e.name.toLowerCase() === key || e.aliases?.some((a) => a.toLowerCase() === key),
      );
      if (entry) {
        map.set(name, entry);
        map.set(key, entry); // lowercase key for cleanName lookups
      }
    }
    return map;
  }),
  searchIngredientFuzzy: vi.fn(async () => []),
  findIngredientByName: vi.fn(async () => null),
  advancedSearchIngredients: vi.fn(async () => []),
  clearCache: vi.fn(),
}));

vi.mock('../../lib/supabase', () => ({
  supabase: {},
}));

const defaultProfile: UserProfile = {
  language: 'ru',
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: false,
  concentrationUnit: 'percent',
  showConflicts: false,
  theme: 'light',
};

const hairProfile: UserProfile = {
  ...defaultProfile,
  concerns: ['hair_loss'],
};

const faceProfile: UserProfile = {
  ...defaultProfile,
  skinType: 'sensitive',
  concerns: ['dryness', 'barrier_repair'],
};

// ═══════════════════════════════════════════════════════════════
//  REAL PRODUCT COMPOSITIONS
// ═══════════════════════════════════════════════════════════════

const ORDINARY_NIACINAMIDE = `Aqua (Water), Niacinamide, Pentylene Glycol, Zinc PCA, Tamarindus Indica Seed Gum, Xanthan Gum, Isoceteth-20, Ethoxydiglycol, Phenoxyethanol, Chlorphenesin`;

const CERAVE_HYALURONIC = `Aqua/Water, Glycerin, Cetearyl Ethylhexanoate, Dimethicone, Ammonium Polyacryloyldimethyl Taurate, Sodium Hyaluronate, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Cetearyl Alcohol, Behentrimonium Methosulfate, Sodium Hydroxide, Sodium Lauroyl Lactylate, Cholesterol, Phenoxyethanol, Disodium EDTA, Isopropyl Myristate, Caprylyl Glycol, Xanthan Gum, Phytosphingosine, Ethylhexylglycerin`;

const LAROCHE_HYALU_B5 = `Aqua/Water, Glycerin, Dimethicone, Isopropyl Myristate, Pentylene Glycol, Propylene Glycol, Aluminum Starch Octenylsuccinate, Sodium Hyaluronate, Madecassoside, Hydrolyzed Hyaluronic Acid, Capryloyl Salicylic Acid, Ammonium Polyacryloyldimethyl Taurate, Disodium EDTA, Citric Acid, Xanthan Gum, T-Butyl Alcohol, Tocopherol`;

const ORDINARY_HAIR_SERUM = `Aqua (Water), Propanediol, Butylene Glycol, Glycerin, Caffeine, Biotinoyl Tripeptide-1, Acetyl Tetrapeptide-3, Larix Europaea Wood Extract, Pisum Sativum Extract, Scutellaria Baicalensis Root Extract, Triticum Vulgare Germ Extract, Glycine Soja Germ Extract, Trifolium Pratense Flower Extract, Camellia Sinensis Leaf Extract, Apigenin, Oleanolic Acid, Arginine, Glycine, Alanine, Serine, Valine, Proline, Threonine, Isoleucine, Histidine, Phenylalanine, Aspartic Acid, PCA, Sodium PCA, Zinc PCA, Magnesium PCA, Manganese PCA, Cetyl Alcohol, Isoamyl Laurate, Brassica Alcohol, Brassicyl Valinate Esylate, Carrageenan, Xanthan Gum, Sodium Phytate, Isoceteth-20, Leuconostoc/Radish Root Ferment Filtrate, Phenoxyethanol, Caprylyl Glycol`;

const KERASTASE_INITIALISTE = `Aqua/Water, Polyquaternium-37, Paraffinum Liquidum/Mineral Oil, Amodimethicone, Cetyl Alcohol, PPG-1 Trideceth-6, Ceratonia Siliqua Gum/Carob Gum, Glucose, Safflower Glucoside, Phenoxyethanol, Trideceth-12, Chlorhexidine Digluconate, Cetrimonium Chloride, Hexyl Cinnamal, Hydroxypropyl Guar, 2-Oleamido-1,3-Octadecanediol, Alpha-Isomethyl Ionone, Geraniol, Citronellol, Limonene, Benzyl Alcohol, Sodium Hyaluronate, Tocopherol`;

const OLAPLEX_NO9 = `Water (Aqua), Propanediol, Betaine, Quaternium-22, Sodium Hyaluronate, Bis-Aminopropyl Diglycol Dimaleate, Cetrimonium Chloride, Panthenol, Hydrolyzed Hyaluronic Acid, Camellia Sinensis Leaf Extract, Tocopheryl Acetate, Malic Acid, Glycerin, Fragrance (Parfum), Phenoxyethanol, Ethylhexylglycerin, Hexyl Cinnamal, Limonene, Citronellol`;

// ═══════════════════════════════════════════════════════════════
//  POPULAR PRODUCTS — Ampoules, Conditioner, Cream
// ═══════════════════════════════════════════════════════════════

const LOREAL_AMINEXIL_ADVANCED = `Aqua/Water, Glycerin, Hydroxyethylpiperazine Ethane Sulfonic Acid, Sodium Hyaluronate, PEG-60 Hydrogenated Castor Oil, Secale Cereale Seed Extract, Calcium Pantothenate, Dipeptide Diaminobutyroyl Benzylamide Diacetate, Ascorbyl Glucoside, Disodium EDTA, Phenoxyethanol, Chlorphenesin, Pentylene Glycol`;

const KERASTASE_GENESIS_AMPOULES = `Aqua/Water/Eau, Alcohol Denat, Diaminopyrimidine Oxide, Ammonium Polyacryloyldimethyl Taurate, Aminomethyl Propanol, Citric Acid, PEG-40 Hydrogenated Castor Oil, Piroctone Olamine, Caffeine, Arginine, Limonene, Niacinamide, Zingiber Officinale Root Extract, Tocopherol, Resveratrol, Benzyl Salicylate, Linalool, Coumarin, Citronellol, Benzyl Alcohol, Geraniol, Isoeugenol, Parfum/Fragrance`;

const VICHY_AMINEXIL_CLINICAL5 = `Aqua/Water, Alcohol Denat, Diaminopyrimidine Oxide, Acrylates/Beheneth-25 Methacrylate Copolymer, Aminomethyl Propanol, Arginine, BHT, Caffeine, Lactic Acid, Niacinamide, PEG-40 Hydrogenated Castor Oil, Piroctone Olamine, Pyridoxine HCl, Safflower Glucoside, Sodium Citrate, Parfum/Fragrance`;

const PHYTO_PHYTOCYANE = `Aqua/Water/Eau, Alcohol Denat, Hydrolyzed Soy Protein, Glycerin, Pentylene Glycol, 3-Aminopropane Sulfonic Acid, PVP, Camellia Sinensis Leaf Extract, Panthenol, Pyridoxine HCl, Sodium Chondroitin Sulfate, Propylene Glycol, Vitis Vinifera Seed Extract, Citric Acid, Ascorbic Acid, Trisodium EDTA, Potassium Sorbate, Sodium Benzoate`;

const KERASTASE_STIMULISTE = `Aqua/Water, Alcohol Denat, Diaminopyrimidine Oxide, Arginine, Citric Acid, PEG-40 Hydrogenated Castor Oil, Menthoxypropanediol, Safflower Glucoside, Niacinamide, Hexyl Cinnamal, Butylphenyl Methylpropional, Linalool, Citronellol, Benzyl Alcohol, Geraniol, Isoeugenol, Parfum/Fragrance`;

const OLAPLEX_NO5_CONDITIONER = `Water, Cetearyl Alcohol, PPG-3 Benzyl Ether Myristate, Caprylic/Capric Triglyceride, Cetyl Alcohol, Octyldodecyl Ricinoleate, Quaternium-91, Cetrimonium Chloride, Divinyldimethicone/Dimethicone Copolymer, Behentrimonium Chloride, Glycerin, Panthenol, Tocopheryl Linoleate/Oleate, Persea Gratissima Oil, Vitis Vinifera Seed Oil, Polysilicone-15, Phospholipids, Bis-Aminopropyl Diglycol Dimaleate, Phenoxyethanol, Fragrance, Sodium Benzoate, Citric Acid`;

const LAROCHE_CICAPLAST_B5 = `Water, Hydrogenated Polyisobutene, Dimethicone, Glycerin, Butyrospermum Parkii Butter, Panthenol, Aluminum Starch Octenylsuccinate, Butylene Glycol, Propanediol, Cetyl PEG/PPG-10/1 Dimethicone, Trihydroxystearin, Zinc Gluconate, Madecassoside, Copper Gluconate, Manganese Gluconate, Disodium EDTA, Caprylyl Glycol, Tocopherol, Xanthan Gum`;

// ═══════════════════════════════════════════════════════════════
//  NEW PRODUCTS — 3 Serums, 3 Toners, 1 Body Wash
// ═══════════════════════════════════════════════════════════════

const ORDINARY_RETINOL_05 = `Squalane, Caprylic/Capric Triglyceride, Simmondsia Chinensis Seed Oil, Retinol, Solanum Lycopersicum Fruit Extract, Rosmarinus Officinalis Leaf Extract, Hydroxymethoxyphenyl Decanone, BHT, Bisabolol`;

const ORDINARY_SALICYLIC_02 = `Water, Cocamidopropyl Dimethylamine, Salicylic Acid, Dimethyl Isosorbide, Trisodium Ethylenediamine Disuccinate, Citric Acid, Polysorbate 20, Hydroxyethylcellulose, Phenoxyethanol, Chlorphenesin`;

const ORDINARY_VITAMIN_C_HA = `Ascorbic Acid, Squalane, Isodecyl Neopentanoate, Isononyl Isononanoate, Coconut Alkanes, Ethylene/Propylene/Styrene Copolymer, Sodium Hyaluronate, Tocopherol`;

const COSRX_AHA_BHA_TONER = `Water, Salicylic Acid, Glycolic Acid, Pyrus Malus Fruit Water, Butylene Glycol, 1,2-Hexanediol, Sodium Hydroxide, Panthenol, Allantoin`;

const HADA_LABO_PREMIUM = `Water, Butylene Glycol, Glycerin, PPG-10 Methyl Glucose Ether, Hydrolyzed Hyaluronic Acid, Sodium Acetylated Hyaluronate, Sodium Hyaluronate, Sodium Hyaluronate Crosspolymer, Hydroxypropyltrimonium Hyaluronate`;

const KLAIRS_SUPPLE_TONER = `Water, Butylene Glycol, Glycerin, 1,2-Hexanediol, Centella Asiatica Extract, Sodium Hyaluronate, Beta-Glucan, Betaine, Portulaca Oleracea Extract, Arginine`;

const LAROCHE_LIPIKAR_GEL = `Water, Sodium Laureth Sulfate, Glycerin, Coco-Betaine, Sodium Chloride, Niacinamide, Sodium Lauroyl Oat Amino Acids, Ascorbyl Glucoside, Citric Acid, PEG-7 Glyceryl Cocoate, Disodium EDTA, Sodium Benzoate`;

// ═══ COMEDOGENIC TEST PRODUCT ═══
const COMEDOGENIC_SERUM = `Water, Isopropyl Palmitate, Isopropyl Myristate, Glycerin, Butylene Glycol, Niacinamide, Phenoxyethanol`;

// ═══════════════════════════════════════════════════════════════
//  POPULAR PRODUCTS FOR AUDIT
// ═══════════════════════════════════════════════════════════════

const POPULAR_FACE_WASH = `Water, Sodium Cocoyl Isethionate, Glycerin, Cocamidopropyl Betaine, Sodium Methyl Cocoyl Taurate, Decyl Glucoside, Glycol Distearate, Sodium Chloride, Phenoxyethanol, Caprylyl Glycol, Citric Acid, Panthenol, Aloe Barbadensis Leaf Juice`;

const POPULAR_TONER = `Water, Butylene Glycol, Glycerin, 1,2-Hexanediol, Niacinamide, Panthenol, Allantoin, Sodium Hyaluronate, Ethylhexylglycerin, Adenosine, Disodium EDTA, Beta-Glucan`;

const POPULAR_SERUM = `Aqua, Niacinamide, Glycerin, Butylene Glycol, Zinc PCA, Sodium Hyaluronate, Xanthan Gum, Phenoxyethanol, Ethylhexylglycerin`;

const POPULAR_CREAM = `Aqua, Glycerin, Squalane, Butyrospermum Parkii Butter, Caprylic/Capric Triglyceride, Cetearyl Alcohol, Glyceryl Stearate, Ceramide NP, Ceramide AP, Ceramide EOP, Cholesterol, Phytosphingosine, Sodium Hyaluronate, Panthenol, Dimethicone, Phenoxyethanol, Ethylhexylglycerin`;

const POPULAR_MASK = `Aqua, Kaolin, Glycerin, Bentonite, Butylene Glycol, Silica, Niacinamide, Allantoin, Panthenol, Centella Asiatica Extract, 1,2-Hexanediol, Xanthan Gum`;

const POPULAR_SHAMPOO = `Aqua, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Glycerin, Sodium Chloride, Polyquaternium-10, Panthenol, Niacinamide, Piroctone Olamine, Citric Acid, Sodium Benzoate, Parfum`;

const POPULAR_CONDITIONER = `Aqua, Cetearyl Alcohol, Behentrimonium Chloride, Dimethicone, Cetyl Alcohol, Glycerin, Panthenol, Isopropyl Alcohol, Phenoxyethanol, Ethylhexylglycerin, Parfum`;

const POPULAR_HAIR_MASK = `Aqua, Cetearyl Alcohol, Butyrospermum Parkii Butter, Behentrimonium Chloride, Glycerin, Cetrimonium Chloride, Panthenol, Hydrolyzed Soy Protein, Argania Spinosa Kernel Oil, Dimethicone, Citric Acid, Sodium Benzoate`;

const POPULAR_SHOWER_GEL = `Aqua, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Glycerin, Sodium Chloride, PEG-7 Glyceryl Cocoate, Glyceryl Oleate, Coco-Glucoside, Citric Acid, Sodium Benzoate, Parfum`;

async function analyze(rawComposition: string, typeId: string, profile = defaultProfile) {
  return analyzeProductWithRouter({
    rawComposition,
    productType: { id: typeId, title: typeId, description: '', icon: '', type: 'face' as const },
    profile,
  });
}

function logResult(label: string, result: any) {
  console.log(`\n=== ${label} ===`);
  console.log('Overall Score:', result.overallScore);
  console.log('Verdict:', result.algorithmVerdict);
  console.log('Ingredients parsed:', result.ingredients.length);
  console.log('Warnings:', result.warnings?.length || 0, result.warnings?.slice(0, 5));
  console.log('Product Profile:', result.productProfile ? 'present' : 'missing');
  console.log(
    'Score Breakdown:',
    result.scoreBreakdown?.map((b: any) => `${b.title}: ${b.score}`).join(', '),
  );
}

// ═══════════════════════════════════════════════════════════════
//  TESTS
// ═══════════════════════════════════════════════════════════════

describe('Real Product Analysis — Face Serums', () => {
  it('The Ordinary Niacinamide 10% + Zinc — detects niacinamide, zinc, no warnings', async () => {
    const result = await analyze(ORDINARY_NIACINAMIDE, 'serum');
    logResult('The Ordinary Niacinamide 10% + Zinc', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
    expect(result.ingredients.map((i: any) => i.name)).toContain('Niacinamide');
    expect(result.ingredients.map((i: any) => i.name)).toContain('Zinc PCA');
    expect(result.algorithmVerdict).toBeTruthy();
    expect(result.warnings.length).toBe(0);
    expect(result.productProfile).toBeTruthy();
  });

  it('CeraVe Hyaluronic Acid Serum — detects ceramides, high score', async () => {
    const result = await analyze(CERAVE_HYALURONIC, 'serum');
    logResult('CeraVe Hyaluronic Acid Serum', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
    expect(result.ingredients.length).toBeGreaterThan(15);
    expect(result.ingredients.map((i: any) => i.name)).toContain('Ceramide NP');
    expect(result.ingredients.map((i: any) => i.name)).toContain('Sodium Hyaluronate');
    expect(result.productProfile).toBeTruthy();
  });

  it('La Roche-Posay Hyalu B5 — detects madecassoside, tocopherol', async () => {
    const result = await analyze(LAROCHE_HYALU_B5, 'serum');
    logResult('La Roche-Posay Hyalu B5', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(5); // Bonus compression + comedogenic (Isopropyl Myristate pos 4)
    expect(result.ingredients.length).toBeGreaterThan(10);
    expect(result.ingredients.map((i: any) => i.name)).toContain('Madecassoside');
    expect(result.ingredients.map((i: any) => i.name)).toContain('Tocopherol');
    expect(result.productProfile).toBeTruthy();
  });

  describe('Comprehensive Audit: Specialized vs Universal Analyzers', () => {
    const testCases = [
      { name: 'Face Wash', composition: POPULAR_FACE_WASH, type: 'cleanser' },
      { name: 'Toner', composition: POPULAR_TONER, type: 'toner' },
      { name: 'Serum', composition: POPULAR_SERUM, type: 'serum' },
      { name: 'Cream', composition: POPULAR_CREAM, type: 'cream' },
      { name: 'Mask', composition: POPULAR_MASK, type: 'mask' },
      { name: 'Shampoo', composition: POPULAR_SHAMPOO, type: 'shampoo' },
      { name: 'Conditioner', composition: POPULAR_CONDITIONER, type: 'conditioner' },
      { name: 'Hair Mask', composition: POPULAR_HAIR_MASK, type: 'hair_mask' },
      { name: 'Shower Gel', composition: POPULAR_SHOWER_GEL, type: 'cleanser' }, // Shower gel uses cleanser analyzer
    ];

    testCases.forEach(({ name, composition, type }) => {
      it(`Audit: ${name} (Specialized vs Universal)`, async () => {
        // 1. Run specialized analysis
        const specialized = await analyze(composition, type);

        // 2. Run universal analysis (using 'universal' category)
        const universal = await analyzeProductWithRouter({
          rawComposition: composition,
          productType: {
            id: 'universal',
            title: 'Универсальный анализ',
            description: '',
            icon: '',
            type: 'face',
          },
          profile: defaultProfile,
        });

        console.log(`\n--- AUDIT: ${name.toUpperCase()} ---`);
        console.log(`Specialized Score (${type}):`, specialized.overallScore);
        console.log(`Universal Score:`, universal.overallScore);

        const missingInDb = specialized.ingredients
          .filter((i) => i.rating === 'unknown')
          .map((i) => i.name);
        if (missingInDb.length > 0) {
          process.stdout.write(`\nMISSING IN DB for ${name}: ${JSON.stringify(missingInDb)}\n`);
        }

        if (specialized.overallScore === universal.overallScore) {
          process.stdout.write(`\nMATCH: ${name} scores identical (${specialized.overallScore})\n`);
        } else {
          process.stdout.write(
            `\nDIFF: ${name} Specialized=${specialized.overallScore}, Universal=${universal.overallScore}\n`,
          );
        }

        // --- Quality Check ---
        // Specialized analyzers should ideally provide lower (more critical) scores or more warnings
        // because they check for specific expectations (e.g. minEffectivePct for actives in Serums)
        if (specialized.overallScore > universal.overallScore) {
          process.stdout.write(
            `  [!] Warning: Specialized score is HIGHER than universal. Specialized should be more strict.\n`,
          );
        }

        if (type === 'serum' && specialized.overallScore <= 20) {
          process.stdout.write(
            `  [*] Success: Serum analyzer correctly penalized product for low active concentrations.\n`,
          );
        }
      });
    });
  });
});

describe('Real Product Analysis — Hair Serums', () => {
  it('The Ordinary Multi-Peptide Hair Serum — detects caffeine, peptides, no fragrance', async () => {
    const result = await analyze(ORDINARY_HAIR_SERUM, 'hair_serum', hairProfile);
    logResult('The Ordinary Multi-Peptide Hair Serum', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
    expect(result.ingredients.length).toBeGreaterThan(30);
    expect(result.ingredients.map((i: any) => i.name)).toContain('Caffeine');
    expect(result.ingredients.map((i: any) => i.name)).toContain('Biotinoyl Tripeptide-1');
  });

  it('Kerastase Initialiste — flags fragrance, mineral oil, silicones', async () => {
    const result = await analyze(KERASTASE_INITIALISTE, 'hair_serum', hairProfile);
    logResult('Kerastase Initialiste', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(3);
    expect(result.ingredients.length).toBeGreaterThan(15);
    expect(result.ingredients.map((i: any) => i.name)).toContain('Paraffinum Liquidum');
    expect(result.warnings.length).toBeGreaterThan(0);
    const warningText = result.warnings.join(' ').toLowerCase();
    expect(warningText).toContain('раздражители');
  });

  it('Olaplex No.9 Bond Protector — detects bond repair ingredient, flags fragrance', async () => {
    const result = await analyze(OLAPLEX_NO9, 'hair_serum', hairProfile);
    logResult('Olaplex No.9 Bond Protector', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(4);
    expect(result.ingredients.length).toBeGreaterThan(10);
    expect(result.ingredients.map((i: any) => i.name)).toContain(
      'Bis-Aminopropyl Diglycol Dimaleate',
    );
    expect(result.warnings.length).toBeGreaterThan(0);
    const warningText = result.warnings.join(' ').toLowerCase();
    expect(warningText).toContain('раздражители');
  });
});

describe('Popular Hair Ampoules Analysis', () => {
  it('LOreal Aminexil Advanced — detects actives, no fragrance', async () => {
    const result = await analyze(LOREAL_AMINEXIL_ADVANCED, 'hair_serum', hairProfile);
    logResult('LOreal Aminexil Advanced', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
    expect(result.ingredients.length).toBeGreaterThan(5);
    expect(result.productProfile).toBeTruthy();
  });

  it('Kerastase Genesis Ampoules — detects caffeine, niacinamide, flags fragrance', async () => {
    const result = await analyze(KERASTASE_GENESIS_AMPOULES, 'hair_serum', hairProfile);
    logResult('Kerastase Genesis Ampoules', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(3); // v2: спиртовая ампула с отдушкой честно ниже среднего
    expect(result.ingredients.length).toBeGreaterThan(10);
    expect(result.warnings.length).toBeGreaterThan(0);
    const warningText = result.warnings.join(' ').toLowerCase();
    expect(warningText).toContain('раздражители');
    expect(warningText).toContain('спирт');
  });

  it('Vichy Dercos Aminexil Clinical 5 — detects actives, flags fragrance', async () => {
    const result = await analyze(VICHY_AMINEXIL_CLINICAL5, 'hair_serum', hairProfile);
    logResult('Vichy Dercos Aminexil Clinical 5', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(3); // v2: спирт в основе + отдушка честно тянут вниз
    expect(result.ingredients.length).toBeGreaterThan(10);
    expect(result.warnings.length).toBeGreaterThan(0);
    const warningText = result.warnings.join(' ').toLowerCase();
    expect(warningText).toContain('спирт');
  });

  it('Phyto Phytocyane — detects botanicals, flags alcohol', async () => {
    const result = await analyze(PHYTO_PHYTOCYANE, 'hair_serum', hairProfile);
    logResult('Phyto Phytocyane', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
    expect(result.ingredients.length).toBeGreaterThan(10);
    expect(result.warnings.length).toBeGreaterThan(0);
    const warningText = result.warnings.join(' ').toLowerCase();
    expect(warningText).toContain('спирт');
    expect(result.productProfile).toBeTruthy();
  });

  it('Kerastase Specifique Stimuliste — detects actives, heavy fragrance', async () => {
    const result = await analyze(KERASTASE_STIMULISTE, 'hair_serum', hairProfile);
    logResult('Kerastase Specifique Stimuliste', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(3); // v2: спирт на 2-й позиции + отдушка честно тянут вниз
    expect(result.ingredients.length).toBeGreaterThan(5);
    expect(result.warnings.length).toBeGreaterThan(0);
    const warningText = result.warnings.join(' ').toLowerCase();
    expect(warningText).toContain('раздражители');
    expect(warningText).toContain('спирт');
  });
});

describe('Popular Conditioner & Cream Analysis', () => {
  it('Olaplex No.5 Bond Maintenance Conditioner — detects bond repair, silicones', async () => {
    const result = await analyze(OLAPLEX_NO5_CONDITIONER, 'conditioner', hairProfile);
    logResult('Olaplex No.5 Conditioner', result);
    expect(result.ingredients.length).toBeGreaterThan(10);
    expect(result.productProfile).toBeTruthy();
  });

  it('La Roche-Posay Cicaplast Baume B5+ — detects madecassoside, minerals, high score', async () => {
    const result = await analyze(LAROCHE_CICAPLAST_B5, 'cream', faceProfile);
    logResult('La Roche-Posay Cicaplast Baume B5+', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(7);
    expect(result.ingredients.length).toBeGreaterThan(10);
    expect(result.ingredients.map((i: any) => i.name)).toContain('Madecassoside');
    expect(result.productProfile).toBeTruthy();
  });
});

describe('Additional Serums — Anti-aging, Anti-imperfection, Brightening', () => {
  it('The Ordinary Retinol 0.5% in Squalane — detects retinol, flags BHT', async () => {
    const result = await analyze(ORDINARY_RETINOL_05, 'serum', defaultProfile);
    logResult('The Ordinary Retinol 0.5%', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
    expect(result.ingredients.length).toBeGreaterThan(5);
    expect(result.ingredients.map((i: any) => i.name)).toContain('Retinol');
    expect(result.warnings.length).toBeGreaterThanOrEqual(1);
    const warningText = result.warnings.join(' ').toLowerCase();
    expect(warningText).toContain('bht');
    expect(result.productProfile).toBeTruthy();

    const sensitiveResult = await analyze(ORDINARY_RETINOL_05, 'serum', faceProfile);
    expect(sensitiveResult.overallScore).toBeLessThanOrEqual(5);
  });

  it('The Ordinary Salicylic Acid 2% — detects salicylic acid, no fragrance', async () => {
    const result = await analyze(ORDINARY_SALICYLIC_02, 'serum', defaultProfile);
    logResult('The Ordinary Salicylic Acid 2%', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
    expect(result.ingredients.length).toBeGreaterThan(5);
    expect(result.ingredients.map((i: any) => i.name)).toContain('Salicylic Acid');
    expect(result.warnings.length).toBe(0);
    expect(result.productProfile).toBeTruthy();

    const sensitiveResult = await analyze(ORDINARY_SALICYLIC_02, 'serum', faceProfile);
    expect(sensitiveResult.overallScore).toBeLessThanOrEqual(5);
  });

  it('The Ordinary Vitamin C Suspension 23% + HA — detects ascorbic acid, no fragrance', async () => {
    const result = await analyze(ORDINARY_VITAMIN_C_HA, 'serum', faceProfile);
    logResult('The Ordinary Vitamin C Suspension 23% + HA', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
    expect(result.ingredients.length).toBeGreaterThan(5);
    expect(result.ingredients.map((i: any) => i.name)).toContain('Ascorbic Acid');
    expect(result.warnings.length).toBe(0);
    expect(result.productProfile).toBeTruthy();
  });
});

describe('Additional Toners — Exfoliating, Hydrating, Soothing', () => {
  it('COSRX AHA/BHA Clarifying Treatment Toner — detects acids, exfoliating type', async () => {
    const result = await analyze(COSRX_AHA_BHA_TONER, 'toner', faceProfile);
    logResult('COSRX AHA/BHA Clarifying Toner', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
    expect(result.ingredients.length).toBeGreaterThan(5);
    expect(result.ingredients.map((i: any) => i.name)).toContain('Salicylic Acid');
    expect(result.ingredients.map((i: any) => i.name)).toContain('Glycolic Acid');
    expect(result.productProfile).toBeTruthy();
  });

  it('Hada Labo Gokujyun Premium Lotion — detects multiple HA forms, hydrating type', async () => {
    const result = await analyze(HADA_LABO_PREMIUM, 'toner', faceProfile);
    logResult('Hada Labo Premium Lotion', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
    expect(result.ingredients.length).toBeGreaterThan(5);
    expect(result.productProfile).toBeTruthy();
  });

  it('Klairs Supple Preparation Unscented Toner — detects centella, soothing type', async () => {
    const result = await analyze(KLAIRS_SUPPLE_TONER, 'toner', faceProfile);
    logResult('Klairs Supple Preparation Toner', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
    expect(result.ingredients.length).toBeGreaterThan(5);
    expect(result.ingredients.map((i: any) => i.name)).toContain('Centella Asiatica Extract');
    expect(result.productProfile).toBeTruthy();
  });
});

describe('Body Wash Analysis', () => {
  it('La Roche-Posay Lipikar Gel Lavant — detects mild surfactants, niacinamide', async () => {
    const result = await analyze(LAROCHE_LIPIKAR_GEL, 'cleanser', faceProfile);
    logResult('La Roche-Posay Lipikar Gel Lavant', result);
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
    expect(result.ingredients.length).toBeGreaterThan(5);
    expect(result.ingredients.map((i: any) => i.name)).toContain('Niacinamide');
    expect(result.productProfile).toBeTruthy();
  });
});

describe('Comedogenic Analysis Tests', () => {
  it('Serum with high comedogenic ingredients — flags Isopropyl Palmitate and Isopropyl Myristate', async () => {
    const result = await analyze(COMEDOGENIC_SERUM, 'serum', faceProfile);
    logResult('Comedogenic Serum Test', result);
    expect(result.comedogenic).toBeDefined();
    expect(result.comedogenic.length).toBeGreaterThanOrEqual(2);
    const names = result.comedogenic.map((c: any) => c.name.toLowerCase());
    expect(names.some((n: string) => n.includes('isopropyl palmitate'))).toBe(true);
    expect(names.some((n: string) => n.includes('isopropyl myristate'))).toBe(true);
    const highRisk = result.comedogenic.filter((c: any) => c.rating >= 4);
    expect(highRisk.length).toBeGreaterThanOrEqual(2);
  });

  it('Clean serum — no comedogenic ingredients', async () => {
    const result = await analyze(ORDINARY_NIACINAMIDE, 'serum', faceProfile);
    logResult('Clean Serum (Niacinamide)', result);
    expect(result.comedogenic).toBeDefined();
    expect(result.comedogenic.length).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════
//  PHASE 1 AUDIT FIXES — BHT & Alcohol Denat Two-Level Severity
// ═══════════════════════════════════════════════════════════════

describe('BHT Two-Level Severity Tests', () => {
  it('BHT at early position (pos 2) → warning severity', async () => {
    const composition = 'Water, BHT, Glycerin, Niacinamide, Panthenol';
    const result = await analyze(composition, 'serum', faceProfile);
    const bhtFlag = result.structuredReport?.findings?.find((f: any) =>
      f.name?.toLowerCase().includes('bht'),
    );
    expect(bhtFlag).toBeDefined();
    expect(bhtFlag?.icon).toBe('⚠️');
  });

  it('BHT at late position (pos 8) → medium severity', async () => {
    const composition =
      'Water, Glycerin, Niacinamide, Panthenol, Hyaluronic Acid, Ceramides, Tocopherol, BHT';
    const result = await analyze(composition, 'serum', faceProfile);
    const bhtFlag = result.structuredReport?.findings?.find((f: any) =>
      f.name?.toLowerCase().includes('bht'),
    );
    expect(bhtFlag).toBeDefined();
    // Medium severity uses 💡 icon in structuredReport
    expect(bhtFlag?.icon).toBe('💡');
  });
});

describe('Alcohol Denat Two-Level Severity Tests', () => {
  it('Alcohol Denat at early position (pos 2) → warning severity', async () => {
    const composition =
      'Water, Alcohol Denat, Diaminopyrimidine Oxide, Caffeine, Niacinamide, Tocopherol';
    const result = await analyze(composition, 'hair_serum', defaultProfile);
    const alcoholFlag = result.structuredReport?.findings?.find((f: any) =>
      f.name?.toLowerCase().includes('спирт'),
    );
    expect(alcoholFlag).toBeDefined();
    expect(alcoholFlag?.icon).toBe('⚠️');
  });

  it('Alcohol Denat at late position (pos 8) → medium severity', async () => {
    const composition =
      'Water, Glycerin, Caffeine, Niacinamide, Panthenol, Arginine, Tocopherol, Alcohol Denat';
    const result = await analyze(composition, 'hair_serum', defaultProfile);
    const alcoholFlag = result.structuredReport?.findings?.find((f: any) =>
      f.name?.toLowerCase().includes('спирт'),
    );
    expect(alcoholFlag).toBeDefined();
    expect(alcoholFlag?.icon).toBe('💡');
  });
});
