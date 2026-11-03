/**
 * Build compact COSING JSON for frontend
 * Input: data/cosing-2026-full.json (36,518 ingredients)
 * Output: src/data/cosing.json (compact, ~8 MB)
 *         src/data/cosing-index.json (name → index mapping)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

interface CosingRaw {
  inciName: string;
  casNumber: string;
  ecNumber: string;
  chemicalName: string;
  chemicalDescription: string;
  functions: string[];
  restriction: string;
  annexNo: string;
  maxConcentration: string;
  productTypes: string[];
  classificationInfo: string;
  itemType: string;
  substanceId: string;
}

interface CompactIngredient {
  n: string;           // INCI name
  cas: string;         // CAS number
  fn: string[];        // COSING functions (raw)
  cat: string;         // mapped category (18 categories)
  rat: string;         // rating: good | warning | bad
  ann: string;         // annex entry (II/III/IV/V/VI) or ""
  mc: string;          // max concentration % (if restricted)
  alg: boolean;        // is fragrance allergen
  edc: boolean;        // is endocrine disruptor
  cmd: number;         // comedogenic 0-5
  psa: boolean;        // pregnancy safe
  dsc: string;         // description (only for tier 1-2)
}

// ─────────────────────────────────────────────────────────────────────────────
// Category Mapping (79 COSING → 18)
// ─────────────────────────────────────────────────────────────────────────────

const CATEGORY_RULES: Array<{ patterns: string[]; category: string }> = [
  { patterns: ['HUMECTANT'], category: 'humectant' },
  { patterns: ['ANTIOXIDANT'], category: 'antioxidant' },
  { patterns: ['UV ABSORBER', 'UV FILTER'], category: 'uv_filter' },
  { patterns: ['PRESERVATIVE', 'ANTIMICROBIAL'], category: 'preservative' },
  { patterns: ['COLORANT', 'HAIR DYEING'], category: 'colorant' },
  { patterns: ['PERFUMING', 'FRAGRANCE'], category: 'fragrance' },
  { patterns: ['SURFACTANT - CLEANSING', 'FOAM BOOSTING', 'CLEANSING'], category: 'surfactant' },
  { patterns: ['SURFACTANT - EMULSIFYING', 'EMULSION STABILISING', 'EMULSIFYING'], category: 'emulsifier' },
  { patterns: ['SKIN CONDITIONING - EMOLLIENT', 'EMOLLIENT'], category: 'emollient' },
  { patterns: ['SKIN PROTECTING', 'SOOTHING', 'ANTI-INFLAMMATORY'], category: 'soothing' },
  { patterns: ['ABSORBENT', 'VISCOSITY CONTROLLING', 'THICKENING', 'OPACIFYING'], category: 'additive' },
  { patterns: ['ANTISTATIC', 'HAIR CONDITIONING'], category: 'hair_conditioner' },
  { patterns: ['FILM FORMING', 'HAIR FIXING'], category: 'film_former' },
  { patterns: ['SOLVENT'], category: 'solvent' },
  { patterns: ['CHELATING', 'BUFFERING'], category: 'chelating' },
  { patterns: ['REDUCING', 'OXIDIZING'], category: 'reducing' },
  { patterns: ['DENATURANT'], category: 'denaturant' },
  { patterns: ['ABRASIVE'], category: 'abrasive' },
];

// Peptide keywords
const PEPTIDE_KEYWORDS = ['PEPTIDE', 'OLIGOPEPTIDE', 'POLYPEPTIDE', 'TRIPEPTIDE', 'TETRAPEPTIDE', 'PENTAPEPTIDE', 'HEXAPEPTIDE', 'HEPTAPEPTIDE', 'OCTAPEPTIDE', 'NONAPEPTIDE', 'DECAPEPTIDE'];

// Silicone keywords
const SILICONE_KEYWORDS = ['SILOXANE', 'SILICONE', 'DIMETHICONE', 'CYCLOMETHICONE', 'AMODIMETHICONE', 'PHENYL TRIMETHICONE'];

// Active keywords (for ingredients with specific biological activity)
const ACTIVE_KEYWORDS = ['ANTI-AGING', 'SKIN REPAIR', 'BRIGHTENING', 'ANTI-ACNE', 'CELL RENEWAL', 'COLLAGEN', 'ELASTIN', 'RETINOL', 'NIACINAMIDE', 'VITAMIN'];

function mapCategory(functions: string[], inciName: string): string {
  const fnUpper = functions.map(f => f.toUpperCase());
  const nameUpper = inciName.toUpperCase();

  // Check peptide first
  if (PEPTIDE_KEYWORDS.some(k => nameUpper.includes(k) || fnUpper.some(f => f.includes(k)))) {
    return 'peptide';
  }

  // Check silicone
  if (SILICONE_KEYWORDS.some(k => nameUpper.includes(k) || fnUpper.some(f => f.includes(k)))) {
    return 'silicone';
  }

  // Check active
  if (ACTIVE_KEYWORDS.some(k => nameUpper.includes(k) || fnUpper.some(f => f.includes(k)))) {
    return 'active';
  }

  // Check category rules
  for (const { patterns, category } of CATEGORY_RULES) {
    if (patterns.some(p => fnUpper.some(f => f.includes(p)))) {
      return category;
    }
  }

  // Default
  return 'other';
}

// ─────────────────────────────────────────────────────────────────────────────
// Rating Rules
// ─────────────────────────────────────────────────────────────────────────────

// Harsh surfactants
const HARSH_SURFACTANTS = [
  'SODIUM LAURYL SULFATE', 'SODIUM LAURETH SULFATE',
  'AMMONIUM LAURYL SULFATE', 'AMMONIUM LAURETH SULFATE',
  'TRIETHANOLAMINE LAURYL SULFATE'
];

// Known endocrine disruptors
const ENDOCRINE_DISRUPTORS = [
  'BUTYLPARABEN', 'PROPYLPARABEN', 'METHYLPARABEN', 'ETHYLPARABEN',
  'BENZOPHENONE-3', 'OXYBENZONE', 'OCTINOXATE', 'OCTOCRYLENE',
  'TRICLOSAN', 'BPA', 'BISPHENOL A', 'PHTHALATE', 'DEHP', 'DBP'
];

// Fragrance allergens (EU list)
const ALLERGEN_FRAGRANCES = [
  'LIMONENE', 'LINALOOL', 'CITRAL', 'GERANIOL', 'CITRONELLOL',
  'EUGENOL', 'ISOEUGENOL', 'COUMARIN', 'FARNESOL', 'BENZYL SALICYLATE',
  'BENZYL CINNAMATE', 'BENZYL BENZOATE', 'BENZYL ALCOHOL', 'CINNAMAL',
  'CINNAMYL ALCOHOL', 'ANISE ALCOHOL', 'AMYL CINNAMAL', 'AMYL CINNAMYL ALCOHOL',
  'HEXYL CINNAMAL', 'HYDROXYCITRONELLAL', 'HYDROXYISOHEXYL 3-CYCLOHEXENE CARBOXALDEHYDE',
  'METHYL 2-OCTYNOATE', 'OAK MOSS EXTRACT', 'TREE MOSS EXTRACT',
  'ALPHA-ISOMETHYL IONONE', 'BUTYLPHENYL METHYLPROPIONAL', 'EVERNIA PRUNASTRI',
  'EVERNIA FURFURACEA'
];

function calculateRating(ingredient: CosingRaw): string {
  const nameUpper = ingredient.inciName.toUpperCase();
  const annexNo = ingredient.annexNo || '';
  const functions = ingredient.functions.map(f => f.toUpperCase());

  // BAD
  if (annexNo.startsWith('II')) return 'bad';  // Prohibited
  if (ENDOCRINE_DISRUPTORS.some(e => nameUpper.includes(e))) return 'bad';
  if (nameUpper.includes('MERCURY') || nameUpper.includes('HYDROQUINONE')) return 'bad';

  // WARNING
  if (annexNo.startsWith('III')) return 'warning';  // Restricted
  if (ALLERGEN_FRAGRANCES.some(a => nameUpper.includes(a))) return 'warning';
  if (HARSH_SURFACTANTS.some(s => nameUpper.includes(s))) return 'warning';
  if (functions.some(f => f.includes('PERFUMING') || f.includes('FRAGRANCE'))) {
    // Only flag as warning if PERFUMING/FRAGRANCE is the PRIMARY function
    // (not a secondary function listed alongside humectant, emollient, etc.)
    const primaryFunctions = ['HUMECTANT', 'EMOLLIENT', 'SKIN CONDITIONING', 'ANTIOXIDANT',
      'SURFACTANT', 'PRESERVATIVE', 'EMULSIFYING', 'SOLVENT', 'HAIR CONDITIONING',
      'FILM FORMING', 'UV ABSORBER', 'UV FILTER', 'ANTIMICROBIAL'];
    const hasPrimaryNonFragrance = functions.some(f => 
      primaryFunctions.some(pf => f.toUpperCase().includes(pf)));
    if (!hasPrimaryNonFragrance && !nameUpper.includes('NATURAL') && !nameUpper.includes('ESSENTIAL OIL')) {
      return 'warning';
    }
  }

  // GOOD
  return 'good';
}

// ─────────────────────────────────────────────────────────────────────────────
// Safety Flags
// ─────────────────────────────────────────────────────────────────────────────

function isAllergen(inciName: string): boolean {
  const nameUpper = inciName.toUpperCase();
  return ALLERGEN_FRAGRANCES.some(a => nameUpper.includes(a));
}

function isEndocrineDisruptor(inciName: string): boolean {
  const nameUpper = inciName.toUpperCase();
  return ENDOCRINE_DISRUPTORS.some(e => nameUpper.includes(e));
}

function isPregnancySafe(inciName: string, functions: string[]): boolean {
  const nameUpper = inciName.toUpperCase();
  // Retinoids are NOT pregnancy safe
  if (nameUpper.includes('RETINOL') || nameUpper.includes('RETINAL') || 
      nameUpper.includes('TRETINOIN') || nameUpper.includes('ADAPALENE') ||
      nameUpper.includes('TAZAROTENE') || nameUpper.includes('RETINYL')) {
    return false;
  }
  // High-dose salicylic acid
  if (nameUpper.includes('SALICYLIC ACID') || nameUpper.includes('SALICYLATE')) {
    return false;
  }
  // Hydroquinone
  if (nameUpper.includes('HYDROQUINONE')) {
    return false;
  }
  return true;
}

function getComedogenic(inciName: string): number {
  const nameUpper = inciName.toUpperCase();
  // High comedogenic (4-5)
  if (nameUpper.includes('COCOA BUTTER') || nameUpper.includes('COCONUT OIL') ||
      nameUpper.includes('WHEAT GERM OIL') || nameUpper.includes('ISOPROPYL MYRISTATE') ||
      nameUpper.includes('ISOPROPYL PALMITATE')) {
    return 5;
  }
  // Medium comedogenic (2-3)
  if (nameUpper.includes('LANOLIN') || nameUpper.includes('SOYBEAN OIL') ||
      nameUpper.includes('OLIVE OIL') || nameUpper.includes('ALMOND OIL')) {
    return 3;
  }
  // Low comedogenic (0-1)
  return 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Build
// ─────────────────────────────────────────────────────────────────────────────

function buildCosingJson() {
  const inputPath = path.join(__dirname, '..', 'data', 'cosing-2026-full.json');
  const outputDir = path.join(__dirname, '..', 'src', 'data');
  const outputPath = path.join(outputDir, 'cosing.json');
  const indexPath = path.join(outputDir, 'cosing-index.json');

  console.log('Reading COSING 2026 data...');
  const raw = fs.readFileSync(inputPath, 'utf-8');
  const ingredients: CosingRaw[] = JSON.parse(raw);
  console.log(`Loaded ${ingredients.length} ingredients`);

  const compact: CompactIngredient[] = [];
  const index: Record<string, number> = {};

  console.log('Building compact JSON...');

  for (let i = 0; i < ingredients.length; i++) {
    const ing = ingredients[i];
    const inciName = ing.inciName || '';
    
    if (!inciName) continue;

    const category = mapCategory(ing.functions, inciName);
    const rating = calculateRating(ing);

    const entry: CompactIngredient = {
      n: inciName,
      cas: ing.casNumber || '',
      fn: ing.functions || [],
      cat: category,
      rat: rating,
      ann: ing.annexNo || '',
      mc: ing.maxConcentration || '',
      alg: isAllergen(inciName),
      edc: isEndocrineDisruptor(inciName),
      cmd: getComedogenic(inciName),
      psa: isPregnancySafe(inciName, ing.functions),
      dsc: ing.chemicalDescription || '',
    };

    compact.push(entry);
    const idx = compact.length - 1;

    // Build index
    const normalized = inciName.toLowerCase().replace(/\s+/g, ' ').trim();
    index[normalized] = idx;

    // Add CAS as alias
    if (ing.casNumber && ing.casNumber !== '-') {
      index[ing.casNumber.toLowerCase()] = idx;
    }

    // Add common aliases
    const aliases = getAliases(inciName);
    for (const alias of aliases) {
      index[alias.toLowerCase()] = idx;
    }
  }

  // Sort compact array and update index
  compact.sort((a, b) => a.n.localeCompare(b.n));
  
  // Collect all primary INCI names first (to prevent alias overwrites)
  const primaryNames = new Set<string>();
  for (const c of compact) {
    primaryNames.add(c.n.toLowerCase().replace(/\s+/g, ' ').trim());
  }

  // Build index — never overwrite a primary INCI name with an alias
  const sortedIndex: Record<string, number> = {};
  for (let i = 0; i < compact.length; i++) {
    const normalized = compact[i].n.toLowerCase().replace(/\s+/g, ' ').trim();
    sortedIndex[normalized] = i; // primary name always wins
    
    // Add CAS (only if not a primary name)
    if (compact[i].cas && compact[i].cas !== '-') {
      const casLower = compact[i].cas.toLowerCase();
      if (!primaryNames.has(casLower) && sortedIndex[casLower] === undefined) {
        sortedIndex[casLower] = i;
      }
    }
    
    // Add aliases (only if not a primary name)
    const aliases = getAliases(compact[i].n);
    for (const alias of aliases) {
      const aliasLower = alias.toLowerCase();
      if (!primaryNames.has(aliasLower) && sortedIndex[aliasLower] === undefined) {
        sortedIndex[aliasLower] = i;
      }
    }
  }

  console.log(`Built ${compact.length} compact entries`);
  console.log(`Built ${Object.keys(sortedIndex).length} index entries`);

  // Save
  fs.writeFileSync(outputPath, JSON.stringify(compact));
  fs.writeFileSync(indexPath, JSON.stringify(sortedIndex));

  const outputSize = fs.statSync(outputPath).size;
  const indexSize = fs.statSync(indexPath).size;

  console.log(`\nOutput files:`);
  console.log(`  ${outputPath}: ${(outputSize / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  ${indexPath}: ${(indexSize / 1024 / 1024).toFixed(2)} MB`);

  // Stats
  const stats = {
    total: compact.length,
    byCategory: {} as Record<string, number>,
    byRating: {} as Record<string, number>,
    withAnnex: compact.filter(c => c.ann).length,
    allergens: compact.filter(c => c.alg).length,
    endocrine: compact.filter(c => c.edc).length,
  };

  for (const c of compact) {
    stats.byCategory[c.cat] = (stats.byCategory[c.cat] || 0) + 1;
    stats.byRating[c.rat] = (stats.byRating[c.rat] || 0) + 1;
  }

  console.log('\n=== STATS ===');
  console.log(`Total: ${stats.total}`);
  console.log(`With Annex: ${stats.withAnnex}`);
  console.log(`Allergens: ${stats.allergens}`);
  console.log(`Endocrine disruptors: ${stats.endocrine}`);
  
  console.log('\n=== BY CATEGORY ===');
  for (const [cat, count] of Object.entries(stats.byCategory).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${cat}: ${count}`);
  }

  console.log('\n=== BY RATING ===');
  for (const [rat, count] of Object.entries(stats.byRating).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${rat}: ${count}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Aliases
// ─────────────────────────────────────────────────────────────────────────────

function getAliases(inciName: string): string[] {
  const aliases: string[] = [];
  const nameUpper = inciName.toUpperCase();

  // Common aliases
  const ALIAS_MAP: Record<string, string[]> = {
    'AQUA': ['WATER', 'H2O'],
    'WATER': ['AQUA', 'H2O'],
    'NIACINAMIDE': ['VITAMIN B3', 'NICOTINAMIDE'],
    'ASCORBIC ACID': ['VITAMIN C', 'L-ASCORBIC ACID'],
    'TOCOPHEROL': ['VITAMIN E'],
    'RETINOL': ['VITAMIN A'],
    'PANTHENOL': ['PROVITAMIN B5', 'VITAMIN B5'],
    'HYALURONIC ACID': ['SODIUM HYALURONATE'],
    'SODIUM HYALURONATE': ['HYALURONIC ACID'],
    'GLYCERIN': ['GLYCEROL', 'GLYCERINE'],
    'SALICYLIC ACID': ['BHA', 'BETA HYDROXY ACID'],
    'GLYCOLIC ACID': ['AHA'],
    'LACTIC ACID': ['AHA'],
    'ZINC OXIDE': ['ZNO'],
    'TITANIUM DIOXIDE': ['TIO2'],
  };

  if (ALIAS_MAP[nameUpper]) {
    aliases.push(...ALIAS_MAP[nameUpper]);
  }

  return aliases;
}

// Run
buildCosingJson();
