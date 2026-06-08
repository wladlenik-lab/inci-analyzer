/**
 * Phase 3: Prepare tier-1 ingredients for bulk import into Supabase.
 *
 * Reads ingredients-enriched.json, filters, enriches, and outputs a clean
 * tier-1 JSON ready for bulk-import-ingredients.ts.
 *
 * Usage:
 *   npx tsx scripts/prepare-tier1-import.ts
 *   -> writes scripts/output/tier1_prepared.json
 */

import fs from 'fs';
import path from 'path';

// ═══════════════════════════════════════════════════════════════
//  CONFIGURATION
// ═══════════════════════════════════════════════════════════════

const INPUT_FILE = path.resolve('data/ingredients-enriched.json');
const OUTPUT_FILE = path.resolve('scripts/output/tier1_prepared.json');
const LOG_FILE = path.resolve('scripts/output/tier1_prep_log.txt');

// Target counts per category (total ~450 new tier-1 entries)
const TARGET_COUNTS: Record<string, number> = {
  active: 120,        // Face actives: acids, retinoids, vitamins, peptides
  antioxidant: 60,    // Antioxidants: vitamins, botanical extracts
  soothing: 50,       // Soothing agents
  uv_filter: 40,      // All UV filters (limited supply)
  peptide: 50,        // All peptides (limited supply)
  humectant: 40,      // Key humectants
  emollient: 40,      // Key emollients (oils, butters)
  botanical: 30,      // Hair-relevant botanicals: rosemary, saw palmetto, etc.
  surfactant: 30,     // Hair-relevant surfactants
  silicone: 20,       // Common silicones
  preservative: 15,   // Safe preservatives
  emulsifier: 10,     // Key emulsifiers
  fragrance: 0,       // Skip (already well-covered)
  solvent: 0,         // Skip (too generic)
  other: 0,           // Skip (too generic)
  pigment: 0,         // Skip (not skincare-relevant)
  barrier: 0,         // Mapped to active
  protein: 0,         // Mapped to active
  vitamin: 0,         // Mapped to active
  enzyme: 0,          // Mapped to active
};

// Category mapping: enriched.json -> DB enum
const CATEGORY_MAP: Record<string, string> = {
  active: 'active',
  antioxidant: 'antioxidant',
  soothing: 'soothing',
  uv_filter: 'uv_filter',
  peptide: 'peptide',
  humectant: 'humectant',
  emollient: 'emollient',
  botanical: 'botanical',
  surfactant: 'surfactant',
  silicone: 'silicone',
  preservative: 'preservative',
  emulsifier: 'emulsifier',
  fragrance: 'fragrance',
  solvent: 'other',
  other: 'other',
  pigment: 'other',
  barrier: 'active',
  protein: 'active',
  vitamin: 'active',
  enzyme: 'active',
};

// Hair-relevant keywords for inferring hair_functions
const HAIR_KEYWORDS: Record<string, string[]> = {
  growth_stimulation: ['caffeine', 'castor', 'rosemary', 'biotin', 'peptide', 'aminexil', 'redensyl', 'procapil', 'capixyl', 'arginine', 'pyridoxine'],
  strengthening: ['keratin', 'collagen', 'silk', 'wheat protein', 'soy protein', 'amino acid', 'cysteine', 'bond'],
  moisturizing: ['panthenol', 'glycerin', 'hyaluronic', 'aloe', 'honey', 'betaine'],
  cleansing: ['surfactant', 'sulfate', 'glucoside', 'betaine', 'shampoo'],
  conditioning: ['quaternium', 'behentrimonium', 'cetrimonium', 'conditioning', 'detangling'],
  soothing: ['aloe', 'panthenol', 'bisabolol', 'chamomile', 'oat', 'scalp'],
  antioxidant: ['tocopherol', 'green tea', 'rosemary', 'resveratrol'],
  UV_protection: ['uv', 'spf', 'sunscreen'],
};

// Skin type fit inference rules
function inferSkinTypeFit(category: string, functions: string[], name: string): { oily: number; dry: number; sensitive: number; acne: number } {
  const fit = { oily: 0, dry: 0, sensitive: 0, acne: 0 };
  const nameLower = name.toLowerCase();
  const funcsLower = functions.map(f => f.toLowerCase());

  // Oily skin helpers
  if (['active', 'soothing', 'antioxidant'].includes(category) ||
      funcsLower.some(f => f.includes('sebum') || f.includes('pore') || f.includes('mattifying') || f.includes('astringent'))) {
    fit.oily = 1;
  }
  // Dry skin helpers
  if (['emollient', 'humectant', 'moisturizer'].includes(category) ||
      funcsLower.some(f => f.includes('hydration') || f.includes('moisturizing') || f.includes('emollient') || f.includes('occlusive'))) {
    fit.dry = 1;
  }
  // Sensitive skin helpers
  if (['soothing', 'antioxidant'].includes(category) ||
      funcsLower.some(f => f.includes('soothing') || f.includes('anti_inflammatory') || f.includes('barrier') || f.includes('calming'))) {
    fit.sensitive = 1;
  }
  // Acne helpers
  if (['active', 'antioxidant'].includes(category) ||
      funcsLower.some(f => f.includes('acne') || f.includes('antimicrobial') || f.includes('exfoliant') || f.includes('pore_cleansing'))) {
    fit.acne = 1;
  }
  // Harsh surfactants hurt dry/sensitive
  if (category === 'surfactant' && funcsLower.some(f => f.includes('sulfate') || f.includes('harsh'))) {
    fit.dry = -1;
    fit.sensitive = -1;
  }
  // Fragrance hurts sensitive
  if (category === 'fragrance') {
    fit.sensitive = -1;
  }

  return fit;
}

// Infer hair_functions from name and functions
function inferHairFunctions(name: string, functions: string[], category: string): string[] {
  const hairFuncs: string[] = [];
  const nameLower = name.toLowerCase();
  const funcsLower = functions.map(f => f.toLowerCase());

  for (const [func, keywords] of Object.entries(HAIR_KEYWORDS)) {
    const matched = keywords.some(k => nameLower.includes(k) || funcsLower.some(f => f.includes(k)));
    if (matched) hairFuncs.push(func);
  }

  // Category-based inference
  if (category === 'surfactant' && !hairFuncs.includes('cleansing')) {
    if (funcsLower.some(f => f.includes('cleansing') || f.includes('foaming'))) {
      hairFuncs.push('cleansing');
    }
  }
  if (category === 'peptide' && !hairFuncs.includes('growth_stimulation')) {
    hairFuncs.push('growth_stimulation');
  }

  return [...new Set(hairFuncs)];
}

// Convert numeric rating to enum
function convertRating(rating: number | null): string | null {
  if (rating === 1) return 'good';
  if (rating === 2) return 'warning';
  if (rating === 3) return 'bad';
  return null;
}

// ═══════════════════════════════════════════════════════════════
//  MAIN PIPELINE
// ═══════════════════════════════════════════════════════════════

function main() {
  console.log('Reading enriched data...');
  const raw = fs.readFileSync(INPUT_FILE, 'utf-8');
  const entries: any[] = JSON.parse(raw);

  const logs: string[] = [];
  logs.push(`Total entries in enriched.json: ${entries.length}`);

  // Step 1: Filter valid entries
  const valid = entries.filter(e => {
    if (!e.category) return false;
    if (e.rating === null || e.rating === undefined) return false;
    // Skip product compositions (names with commas or periods = full ingredient lists)
    const name = (e.name || '').toString().toLowerCase();
    if (name.includes(',') || name.includes('.')) return false;
    if (name.length > 70) return false; // Product lists are long
    // Skip combo ingredient names (multiple ingredients in one name)
    if (name.includes(' and ')) return false;
    if (name.includes(' + ')) return false;
    if (name.includes('/')) return false; // Usually combo: "oil/butter", "alcohol/sulfate"
    if (name.includes('|')) return false; // Multiple variants
    // Skip names that look like full formulas
    if (name.includes('extract') && name.split('extract').length > 2) return false;
    if (name.includes('acid') && name.split('acid').length > 2) return false;
    if (name.includes('oil') && name.split('oil').length > 2) return false;
    // Skip junk names
    if (name.includes('ingredients') || name.includes('formula') || name.includes('composition')) return false;
    if (name.includes('ci ') || name.includes('(ci')) return false; // Colorants
    if (name.match(/^\d/)) return false; // Starts with number
    if (name.includes('®') || name.includes('™')) return false; // Trademarks
    if (name.includes('not for sale') || name.includes('made in')) return false;
    const mappedCat = CATEGORY_MAP[e.category];
    if (!mappedCat || mappedCat === 'other') {
      // Allow some 'other' if they have strong signals
      if (e.category === 'other') return false;
    }
    // Must have functions OR comedogenic OR be in priority categories
    const hasMetadata = (e.functions && e.functions.length > 0) || (e.comedogenic !== null && e.comedogenic !== undefined);
    if (!hasMetadata) return false;
    return true;
  });

  logs.push(`After basic filter (category + rating + metadata): ${valid.length}`);

  // Step 2: Map, enrich, score for tier-1 quality
  const enriched = valid.map(e => {
    const mappedCategory = CATEGORY_MAP[e.category];
    const rating = convertRating(e.rating);
    const skinFit = inferSkinTypeFit(mappedCategory, e.functions || [], e.name);
    const hairFuncs = inferHairFunctions(e.name, e.functions || [], mappedCategory);

    // Quality score: higher = better tier-1 candidate
    let qualityScore = 0;
    if (e.functions && e.functions.length > 0) qualityScore += e.functions.length;
    if (e.comedogenic !== null && e.comedogenic !== undefined) qualityScore += 2;
    if (e.typicalConcentration && e.typicalConcentration.length > 0) qualityScore += 3;
    if (e.description && e.description.length > 10) qualityScore += 1;
    if (hairFuncs.length > 0) qualityScore += 2;

    return {
      name: e.name,
      displayName: e.displayName || e.name,
      aliases: e.aliases || [],
      category: mappedCategory,
      rating,
      pregnancySafe: e.pregnancySafe ?? true,
      comedogenic: e.comedogenic ?? null,
      functions: e.functions || [],
      conflicts: e.conflicts || [],
      synergies: e.synergies || [],
      skinTypeFit: skinFit,
      minEffectivePct: null, // enriched.json doesn't have this
      maxSafePct: null,
      typicalConcentration: e.typicalConcentration || '',
      fungalAcneSafe: null,
      endocrineDisruptor: null,
      carcinogenFlag: null,
      allergenFlag: null,
      description: e.description || '',
      notes: e.notes || '',
      source: 'enriched',
      tier: 1,
      verified: false,
      hairFunctions: hairFuncs,
      qualityScore,
    };
  });

  // Step 3: Select top candidates per category up to TARGET_COUNTS
  const selected: any[] = [];
  const countsByCategory: Record<string, number> = {};

  // Sort by quality score descending
  enriched.sort((a, b) => b.qualityScore - a.qualityScore);

  for (const entry of enriched) {
    const cat = entry.category;
    const target = TARGET_COUNTS[cat] || 0;
    if (target === 0) continue;

    const current = countsByCategory[cat] || 0;
    if (current < target) {
      selected.push(entry);
      countsByCategory[cat] = current + 1;
    }
  }

  logs.push('Selected by category:');
  for (const [cat, count] of Object.entries(countsByCategory).sort((a, b) => b[1] - a[1])) {
    logs.push(`  ${cat}: ${count} (target: ${TARGET_COUNTS[cat] || 0})`);
  }
  logs.push(`Total selected for import: ${selected.length}`);

  // Step 4: Clean output (remove internal qualityScore)
  const output = selected.map(e => {
    const { qualityScore, ...rest } = e;
    return rest;
  });

  // Ensure output dir exists
  const outDir = path.dirname(OUTPUT_FILE);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2));
  fs.writeFileSync(LOG_FILE, logs.join('\n'));

  console.log(`Prepared ${output.length} tier-1 entries.`);
  console.log(`Output: ${OUTPUT_FILE}`);
  console.log(`Log: ${LOG_FILE}`);
  console.log('\nCategory breakdown:');
  for (const [cat, count] of Object.entries(countsByCategory).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${cat}: ${count}/${TARGET_COUNTS[cat] || 0}`);
  }
}

main();
