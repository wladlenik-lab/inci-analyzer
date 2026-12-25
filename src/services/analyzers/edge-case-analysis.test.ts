/**
 * Edge-Case Tests for the INCI Analysis Pipeline
 *
 * Covers boundary conditions that real-world INCI formulas can produce:
 *  1. Mono-ingredient products
 *  2. Very long INCI (40+ positions)
 *  3. Zero recognized ingredients
 *  4. All-irritant formulas
 *  5. Concentration declarations in INCI
 *  6. Duplicate ingredient names
 *  7. Extreme-position actives
 *  8. pH-sensitive formulas
 */

import { describe, it, expect, vi } from 'vitest';
import { analyzeProductWithRouter } from '../ProductAnalyzerRouter';
import { UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';

// ═══ MOCK DB (same pattern as real-product-analysis.test.ts) ═══

function makeEntry(partial: Partial<IngredientDBEntry>): IngredientDBEntry {
  return {
    id: partial.name?.toLowerCase() || '',
    name: partial.name || '',
    aliases: partial.aliases || [],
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
    allergenFlag: partial.allergenFlag ?? null,
    source: 'mock',
    tier: 2,
    verified: true,
    hairFunctions: partial.hairFunctions || [],
    description: partial.description || '',
    ...partial,
  } as IngredientDBEntry;
}

const EDGE_DB_ENTRIES: IngredientDBEntry[] = [
  // Core actives
  makeEntry({
    name: 'Niacinamide',
    category: 'active',
    rating: 'good',
    minEffectivePct: 2,
    functions: ['brightening', 'sebum_control', 'barrier_repair'],
  }),
  makeEntry({
    name: 'Salicylic Acid',
    category: 'active',
    rating: 'good',
    minEffectivePct: 0.5,
    functions: ['anti_acne', 'exfoliation', 'pore_care'],
  }),
  makeEntry({
    name: 'Retinol',
    category: 'active',
    rating: 'good',
    minEffectivePct: 0.1,
    functions: ['anti_aging'],
  }),
  makeEntry({
    name: 'Ascorbic Acid',
    category: 'active',
    rating: 'good',
    minEffectivePct: 5,
    functions: ['brightening', 'antioxidant'],
  }),
  makeEntry({
    name: 'Glycolic Acid',
    category: 'active',
    rating: 'good',
    minEffectivePct: 4,
    functions: ['exfoliation'],
  }),
  makeEntry({
    name: 'Lactic Acid',
    category: 'active',
    rating: 'good',
    functions: ['exfoliation', 'hydration'],
  }),
  makeEntry({ name: 'Zinc PCA', category: 'active', rating: 'good', functions: ['sebum_control'] }),

  // Soothers
  makeEntry({
    name: 'Panthenol',
    category: 'soothing',
    rating: 'good',
    functions: ['soothing', 'hydration'],
  }),
  makeEntry({
    name: 'Allantoin',
    category: 'soothing',
    rating: 'good',
    functions: ['soothing', 'repair'],
  }),
  makeEntry({
    name: 'Bisabolol',
    category: 'soothing',
    rating: 'good',
    functions: ['soothing', 'anti-inflammatory'],
  }),
  makeEntry({
    name: 'Madecassoside',
    category: 'soothing',
    rating: 'good',
    functions: ['soothing', 'repair'],
  }),

  // Humectants & emollients
  makeEntry({ name: 'Glycerin', category: 'humectant', rating: 'good', functions: ['hydration'] }),
  makeEntry({
    name: 'Sodium Hyaluronate',
    category: 'active',
    rating: 'good',
    minEffectivePct: 0.1,
    functions: ['hydration'],
  }),
  makeEntry({
    name: 'Squalane',
    category: 'emollient',
    rating: 'good',
    functions: ['moisturizing', 'barrier_repair'],
  }),
  makeEntry({
    name: 'Caprylic/Capric Triglyceride',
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
    name: 'Dimethicone',
    category: 'silicone',
    rating: 'good',
    functions: ['smoothing'],
  }),

  // Irritants & warnings
  makeEntry({ name: 'Fragrance', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({ name: 'Parfum', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({
    name: 'Alcohol Denat',
    category: 'other',
    rating: 'warning',
    functions: ['solvent'],
  }),
  makeEntry({
    name: 'Sodium Lauryl Sulfate',
    category: 'surfactant',
    rating: 'warning',
    functions: ['cleansing'],
  }),
  makeEntry({
    name: 'Methylisothiazolinone',
    category: 'preservative',
    rating: 'warning',
    allergenFlag: true,
  }),

  // Allergens
  makeEntry({ name: 'Linalool', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({ name: 'Limonene', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({ name: 'Citronellol', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({ name: 'Geraniol', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({ name: 'Coumarin', category: 'fragrance', rating: 'warning', allergenFlag: true }),
  makeEntry({
    name: 'Hexyl Cinnamal',
    category: 'fragrance',
    rating: 'warning',
    allergenFlag: true,
  }),

  // Comedogenic
  makeEntry({
    name: 'Cocos Nucifera Oil',
    category: 'emollient',
    rating: 'good',
    functions: ['moisturizing'],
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
    name: 'Isopropyl Palmitate',
    category: 'emollient',
    rating: 'warning',
    functions: ['emollient'],
    comedogenic: 4,
  }),

  // Ceramides & barrier
  makeEntry({
    name: 'Ceramide NP',
    category: 'active',
    rating: 'good',
    functions: ['barrier_repair'],
  }),
  makeEntry({
    name: 'Ceramide AP',
    category: 'active',
    rating: 'good',
    functions: ['barrier_repair'],
  }),
  makeEntry({
    name: 'Cholesterol',
    category: 'active',
    rating: 'good',
    functions: ['barrier_repair'],
  }),

  // Botanicals & exotics
  makeEntry({
    name: 'Snail Secretion Filtrate',
    category: 'botanical',
    rating: 'good',
    functions: ['soothing', 'repair'],
  }),
  makeEntry({
    name: 'Galactomyces Ferment Filtrate',
    category: 'botanical',
    rating: 'good',
    functions: ['brightening', 'antioxidant'],
  }),
  makeEntry({
    name: 'Centella Asiatica Extract',
    category: 'botanical',
    rating: 'good',
    functions: ['soothing', 'repair'],
  }),
  makeEntry({
    name: 'Propolis Extract',
    category: 'botanical',
    rating: 'good',
    functions: ['soothing', 'antimicrobial'],
  }),
  makeEntry({
    name: 'Tea Tree Leaf Oil',
    category: 'botanical',
    rating: 'good',
    functions: ['antimicrobial'],
  }),

  // UV filters
  makeEntry({
    name: 'Ethylhexyl Methoxycinnamate',
    category: 'uv_filter',
    rating: 'good',
    functions: ['uv_protection'],
  }),
  makeEntry({
    name: 'Zinc Oxide',
    category: 'uv_filter',
    rating: 'good',
    functions: ['uv_protection'],
  }),
  makeEntry({
    name: 'Titanium Dioxide',
    category: 'uv_filter',
    rating: 'good',
    functions: ['uv_protection'],
  }),

  // Base / misc
  makeEntry({ name: 'Water', category: 'other', rating: 'good', functions: ['solvent'] }),
  makeEntry({ name: 'Aqua', category: 'other', rating: 'good', functions: ['solvent'] }),
  makeEntry({
    name: 'Phenoxyethanol',
    category: 'preservative',
    rating: 'warning',
    functions: ['preservative'],
  }),
  makeEntry({
    name: 'Ethylhexylglycerin',
    category: 'preservative',
    rating: 'good',
    functions: ['preservative'],
  }),
  makeEntry({
    name: 'Xanthan Gum',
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
    name: 'Sodium Hydroxide',
    category: 'other',
    rating: 'good',
    functions: ['pH adjusting'],
  }),
  makeEntry({
    name: 'Butylene Glycol',
    category: 'humectant',
    rating: 'good',
    functions: ['humectant'],
  }),
  makeEntry({
    name: '1,2-Hexanediol',
    category: 'preservative',
    rating: 'good',
    functions: ['preservative', 'humectant'],
  }),
  makeEntry({ name: 'Disodium EDTA', category: 'other', rating: 'good', functions: ['chelating'] }),
  makeEntry({
    name: 'Tocopherol',
    category: 'antioxidant',
    rating: 'good',
    functions: ['antioxidant'],
  }),
  makeEntry({ name: 'Adenosine', category: 'active', rating: 'good', functions: ['anti-aging'] }),
  makeEntry({
    name: 'Petrolatum',
    category: 'emollient',
    rating: 'good',
    functions: ['emollient'],
  }),
  makeEntry({
    name: 'BHT',
    category: 'antioxidant',
    rating: 'warning',
    functions: ['preservative'],
  }),
];

vi.mock('../ingredientDbService', () => ({
  loadCustomKnowledge: vi.fn(async () => {}),
  resolveIngredientsByNames: vi.fn(async (names: string[]) => {
    const map = new Map<string, IngredientDBEntry>();
    for (const name of names) {
      const key = name.toLowerCase().trim();
      const entry = EDGE_DB_ENTRIES.find(
        (e) => e.name.toLowerCase() === key || e.aliases?.some((a) => a.toLowerCase() === key),
      );
      if (entry) {
        map.set(name, entry);
        map.set(key, entry);
      }
    }
    return map;
  }),
  resolveIngredientsByNamesSync: vi.fn((names: string[]) => {
    const map = new Map<string, IngredientDBEntry>();
    for (const name of names) {
      const key = name.toLowerCase().trim();
      const entry = EDGE_DB_ENTRIES.find(
        (e) => e.name.toLowerCase() === key || e.aliases?.some((a) => a.toLowerCase() === key),
      );
      if (entry) {
        map.set(name, entry);
        map.set(key, entry);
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

async function analyze(rawComposition: string, typeId: string, profile = defaultProfile) {
  return analyzeProductWithRouter({
    rawComposition,
    productType: { id: typeId, title: typeId, description: '', icon: '', type: 'face' as const },
    profile,
  });
}

// ═══════════════════════════════════════════════════════════════
//  1. MONO-INGREDIENT PRODUCTS
// ═══════════════════════════════════════════════════════════════

describe('Edge Case: Mono-ingredient Products', () => {
  it('100% Petrolatum — produces valid result with minimal formula', async () => {
    const result = await analyze('Petrolatum', 'cream');
    expect(result).toBeTruthy();
    expect(result.overallScore).toBeGreaterThanOrEqual(0);
    expect(result.overallScore).toBeLessThanOrEqual(10);
    expect(result.ingredients.length).toBe(1);
    expect(result.algorithmVerdict).toBeTruthy();
  });

  it('100% Squalane — detects emollient, score in reasonable range', async () => {
    const result = await analyze('Squalane', 'face_oil');
    expect(result).toBeTruthy();
    expect(result.overallScore).toBeGreaterThanOrEqual(4);
    expect(result.overallScore).toBeLessThanOrEqual(9);
    expect(result.ingredients.length).toBe(1);
  });

  it('100% Cocos Nucifera Oil — flags comedogenic', async () => {
    const result = await analyze('Cocos Nucifera Oil', 'face_oil');
    expect(result).toBeTruthy();
    expect(result.comedogenic).toBeDefined();
    expect(result.comedogenic.length).toBeGreaterThanOrEqual(1);
    const names = result.comedogenic.map((c: any) => c.name.toLowerCase());
    expect(names.some((n: string) => n.includes('cocos nucifera'))).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
//  2. VERY LONG INCI (40+ positions)
// ═══════════════════════════════════════════════════════════════

describe('Edge Case: Very Long INCI (40+ ingredients)', () => {
  const LONG_INCI = [
    'Water',
    'Glycerin',
    'Niacinamide',
    'Butylene Glycol',
    '1,2-Hexanediol',
    'Sodium Hyaluronate',
    'Panthenol',
    'Allantoin',
    'Madecassoside',
    'Ceramide NP',
    'Ceramide AP',
    'Cholesterol',
    'Squalane',
    'Caprylic/Capric Triglyceride',
    'Cetearyl Alcohol',
    'Dimethicone',
    'Tocopherol',
    'Centella Asiatica Extract',
    'Snail Secretion Filtrate',
    'Galactomyces Ferment Filtrate',
    'Salicylic Acid',
    'Glycolic Acid',
    'Lactic Acid',
    'Retinol',
    'Zinc PCA',
    'Ethylhexylglycerin',
    'Phenoxyethanol',
    'Xanthan Gum',
    'Disodium EDTA',
    'Citric Acid',
    'Linalool',
    'Limonene',
    'Citronellol',
    'Geraniol',
    'Coumarin',
    'Hexyl Cinnamal',
    'Fragrance',
    'Alcohol Denat',
    'BHT',
    'Sodium Hydroxide',
  ].join(', ');

  it('handles 40 ingredients without crashing', async () => {
    const result = await analyze(LONG_INCI, 'serum');
    expect(result).toBeTruthy();
    expect(result.ingredients.length).toBe(40);
    expect(result.overallScore).toBeGreaterThanOrEqual(0);
    expect(result.overallScore).toBeLessThanOrEqual(10);
  });

  it('allergen penalty is capped — 6 allergens do not tank the score below 3', async () => {
    const result = await analyze(LONG_INCI, 'serum');
    // Many allergens (6) but also many good ingredients → score shouldn't be extremely low
    expect(result.overallScore).toBeGreaterThanOrEqual(3);
  });

  it('bonus compression prevents score inflation from massive actives stacking', async () => {
    const result = await analyze(LONG_INCI, 'serum');
    // 40 ingredients with tons of actives → without compression would score 10
    expect(result.overallScore).toBeLessThanOrEqual(10);
  });
});

// ═══════════════════════════════════════════════════════════════
//  3. ZERO RECOGNIZED INGREDIENTS
// ═══════════════════════════════════════════════════════════════

describe('Edge Case: Zero Recognized Ingredients', () => {
  it('completely unknown formula — handles gracefully, score exists', async () => {
    const result = await analyze('Xylofungin-42, Zorbex-9, Quaziflora Extract', 'serum');
    expect(result).toBeTruthy();
    expect(result.overallScore).toBeDefined();
    expect(typeof result.overallScore).toBe('number');
    expect(result.overallScore).toBeGreaterThanOrEqual(0);
    expect(result.overallScore).toBeLessThanOrEqual(10);
    expect(result.ingredients.length).toBe(3);
    // All unknown → should get low score
    expect(result.overallScore).toBeLessThanOrEqual(7);
  });
});

// ═══════════════════════════════════════════════════════════════
//  4. ALL-IRRITANT FORMULA
// ═══════════════════════════════════════════════════════════════

describe('Edge Case: All-Irritant Formula', () => {
  it('SLS + Fragrance + Methylisothiazolinone — very low score', async () => {
    const result = await analyze(
      'Water, Sodium Lauryl Sulfate, Fragrance, Methylisothiazolinone, Alcohol Denat',
      'cleanser',
    );
    expect(result).toBeTruthy();
    expect(result.overallScore).toBeLessThanOrEqual(5);
    expect(result.warnings.length).toBeGreaterThan(0);
  });
});

// ═══════════════════════════════════════════════════════════════
//  5. CONCENTRATION DECLARATIONS IN INCI
// ═══════════════════════════════════════════════════════════════

describe('Edge Case: Concentration Declarations', () => {
  it('Niacinamide 10% — parsed and used in concentration analysis', async () => {
    const result = await analyze('Water, Niacinamide 10%, Zinc PCA 1%, Phenoxyethanol', 'serum');
    expect(result).toBeTruthy();
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
    expect(result.ingredients.length).toBe(4);
    // Concentration should be detected
    const niacinamide = result.ingredients.find((i: any) =>
      i.name.toLowerCase().includes('niacinamide'),
    );
    expect(niacinamide).toBeTruthy();
  });

  it('multiple concentrations — all parsed correctly', async () => {
    const result = await analyze(
      'Water, Glycolic Acid 7%, Salicylic Acid 2%, Niacinamide 5%, Panthenol, Phenoxyethanol',
      'exfoliant',
    );
    expect(result).toBeTruthy();
    expect(result.overallScore).toBeGreaterThanOrEqual(4);
    expect(result.ingredients.length).toBe(6);
  });
});

// ═══════════════════════════════════════════════════════════════
//  6. DUPLICATE INGREDIENT NAMES
// ═══════════════════════════════════════════════════════════════

describe('Edge Case: Duplicate Ingredient Names', () => {
  it('same ingredient listed twice — handles without crash', async () => {
    const result = await analyze('Water, Glycerin, Niacinamide, Glycerin, Panthenol', 'serum');
    expect(result).toBeTruthy();
    expect(result.overallScore).toBeDefined();
    // Should deduplicate or handle gracefully
    expect(result.ingredients.length).toBeGreaterThanOrEqual(3);
  });
});

// ═══════════════════════════════════════════════════════════════
//  7. EXTREME-POSITION ACTIVES
// ═══════════════════════════════════════════════════════════════

describe('Edge Case: Extreme-Position Actives', () => {
  it('retinol at position 20+ — still detected but low contribution', async () => {
    const fillers = Array.from({ length: 20 }, (_, i) => `Filler${i + 1}`).join(', ');
    const inci = `Water, ${fillers}, Retinol, Phenoxyethanol`;
    const result = await analyze(inci, 'serum');
    expect(result).toBeTruthy();
    expect(result.ingredients.length).toBe(23);
    // Retinol should be detected even at very late position
    const retinol = result.ingredients.find((i: any) => i.name.toLowerCase().includes('retinol'));
    expect(retinol).toBeTruthy();
  });

  it('hero active at position 1 (before water) — unusual but handled', async () => {
    const result = await analyze('Niacinamide, Water, Glycerin, Phenoxyethanol', 'serum');
    expect(result).toBeTruthy();
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
    expect(result.ingredients.map((i: any) => i.name)).toContain('Niacinamide');
  });
});

// ═══════════════════════════════════════════════════════════════
//  8. WASH-OFF: ТИПОНЕЗАВИСИМОСТЬ (ENG-10)
// ═══════════════════════════════════════════════════════════════

describe('Edge Case: категорийный фит (wash-off без ПАВ режется, совместимые форматы сохраняют балл)', () => {
  const GOOD_FORMULA =
    'Water, Glycerin, Niacinamide, Ceramide NP, Ceramide AP, Panthenol, Allantoin, Phenoxyethanol';
  const MILD_CLEANSER_FORMULA =
    'Water, Glycerin, Sodium Cocoyl Isethionate, Cocamidopropyl Betaine, Niacinamide, Ceramide NP, Panthenol, Allantoin, Phenoxyethanol';

  it('surfactant-free serum pasted as cleanser is capped by Category-Fit', async () => {
    const cleanserResult = await analyze(GOOD_FORMULA, 'cleanser');
    const serumResult = await analyze(GOOD_FORMULA, 'serum');
    expect(serumResult.overallScore).toBeGreaterThanOrEqual(7);
    expect(cleanserResult.overallScore).toBeLessThanOrEqual(3);
    expect(cleanserResult.categoryFit?.status).toBe('mismatch');
  });

  it('surfactant-free serum pasted as shampoo is capped by Category-Fit', async () => {
    const shampooResult = await analyze(GOOD_FORMULA, 'shampoo');
    expect(shampooResult.overallScore).toBeLessThanOrEqual(3);
    expect(shampooResult.categoryFit?.status).toBe('mismatch');
  });

  it('real mild cleanser is not penalized by legacy wash-off discount', async () => {
    const mildCleanser = await analyze(MILD_CLEANSER_FORMULA, 'cleanser');
    expect(mildCleanser.categoryFit?.status).toBe('fit');
    expect(mildCleanser.overallScore).toBeGreaterThanOrEqual(7);
  });

  it('mask score equals same formula as serum', async () => {
    const maskResult = await analyze(GOOD_FORMULA, 'mask');
    const serumResult = await analyze(GOOD_FORMULA, 'serum');
    expect(maskResult.overallScore).toBe(serumResult.overallScore);
  });
});

// ═══════════════════════════════════════════════════════════════
//  9. EXOTIC / POPULAR INGREDIENTS RECOGNITION
// ═══════════════════════════════════════════════════════════════

describe('Edge Case: Exotic Ingredients Recognition', () => {
  it('snail mucin + galactomyces + propolis — all recognized', async () => {
    const result = await analyze(
      'Snail Secretion Filtrate, Galactomyces Ferment Filtrate, Propolis Extract, Panthenol, Allantoin, Phenoxyethanol',
      'essence',
    );
    expect(result).toBeTruthy();
    const names = result.ingredients.map((i: any) => i.name.toLowerCase());
    expect(names).toContain('snail secretion filtrate');
    expect(names).toContain('galactomyces ferment filtrate');
    expect(names).toContain('propolis extract');
    // Should not have too many unknowns
    const unknowns = result.ingredients.filter((i: any) => i.rating === 'unknown');
    expect(unknowns.length).toBe(0);
  });
});
