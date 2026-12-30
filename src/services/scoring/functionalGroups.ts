/**
 * Deterministic functional group detectors for INCI formulas.
 *
 * Fixes known CosIng taxonomy pitfalls (e.g. Beeswax, Cera Alba, Lanolin,
 * Bentonite, Acrylates/C10-30 Alkyl Acrylate Crosspolymer misclassified as
 * `category='surfactant'`) and provides shared structural detectors used by
 * category-fit gating and specialized analyzers.
 */

import type { Ingredient } from '../../types';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { normalizeIngredientName } from '../../data/ingestRegistry';
import { findUvFilter } from '../../data/uvRegistry';
import { detectUvFilterProfile } from '../uvAnalysis';
import { isRetinoid } from '../retinoids';
import { extractConcentration, parseDeclaredConcentration } from '../../utils/inciParser';

// ═══════════════════════════════════════════════════════════════
//  HELPERS
// ═══════════════════════════════════════════════════════════════

function cleanName(name: string): string {
  return normalizeIngredientName(name);
}

function lookupDb(
  ing: Ingredient,
  dbMap?: Map<string, IngredientDBEntry>,
): IngredientDBEntry | undefined {
  if (!dbMap) return undefined;
  return dbMap.get(cleanName(ing.name)) ?? dbMap.get(ing.name.toLowerCase().trim());
}

function matchesAnyPattern(name: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((re) => re.test(name));
}

function isWaterName(norm: string): boolean {
  return (
    norm === 'aqua' ||
    norm === 'water' ||
    norm === 'mineral water' ||
    norm === 'thermal water' ||
    norm === 'sea water' ||
    norm === 'glacier water' ||
    norm === 'spring water' ||
    norm.endsWith(' flower water') ||
    norm.endsWith(' leaf water') ||
    norm.endsWith(' bark water') ||
    norm.endsWith(' fruit water')
  );
}

function dedupe(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of names) {
    const key = cleanName(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

// ═══════════════════════════════════════════════════════════════
//  1. CLEANSING SYSTEM
// ═══════════════════════════════════════════════════════════════

/**
 * Ingredients that are NEVER cleansing surfactants even if CosIng tags them as
 * `category: 'surfactant'` (emulsifiers, waxes, clays, thickeners, fatty alcohols).
 */
const NON_CLEANSING_SURFACTANT_EXCLUSIONS: readonly RegExp[] = [
  // Waxes
  /\bbeeswax\b/i,
  /\bcera alba\b/i,
  /\bcera bellina\b/i,
  /\blanolin\b/i,
  /\bcarnauba\b/i,
  /\bcopernicia cerifera\b/i,
  /\bcandelilla\b/i,
  /\beuphorbia cerifera\b/i,
  /\bmicrocrystalline wax\b/i,
  /\bcera microcristallina\b/i,
  /\bozokerite\b/i,
  /\bceresin\b/i,
  /\bsynthetic wax\b/i,
  // Clays & silicates (not surfactants)
  /\bbentonite\b/i,
  /\bkaolin\b/i,
  /\billite\b/i,
  /\bmontmorillonite\b/i,
  /\bhectorite\b/i,
  /\bmagnesium aluminum silicate\b/i,
  /\bdiatomaceous earth\b/i,
  // Polymeric thickeners
  /\bacrylates\/[^,]*crosspolymer\b/i,
  /\bacrylates copolymer\b/i,
  /\bcarbomer\b/i,
  /\bxanthan gum\b/i,
  /\bsclerotium gum\b/i,
  /\bcellulose gum\b/i,
  /\bhydroxyethylcellulose\b/i,
  /\bhydroxypropyl methylcellulose\b/i,
  /\bpolyacrylate\b/i,
  /\bgellan gum\b/i,
  // Fatty alcohols
  /\bcetearyl alcohol\b/i,
  /\bcetyl alcohol\b/i,
  /\bstearyl alcohol\b/i,
  /\bbehenyl alcohol\b/i,
  /\barachidyl alcohol\b/i,
  /\bmyristyl alcohol\b/i,
  // O/W cream emulsifiers & cationic conditioners
  /\bglyceryl stearate\b/i,
  /\bcetearyl olivate\b/i,
  /\bsorbitan olivate\b/i,
  /\bsorbitan stearate\b/i,
  /\bsorbitan oleate\b/i,
  /\bsorbitan isostearate\b/i,
  /\bsorbitan tristearate\b/i,
  /\bpeg-100 stearate\b/i,
  /\bceteareth-\d+\b/i,
  /\bsteareth-\d+\b/i,
  /\bmethyl glucose sesquistearate\b/i,
  /\bpotassium cetyl phosphate\b/i,
  /\bsodium stearoyl glutamate\b/i,
  /\bsodium stearoyl lactylate\b/i,
  /\barachidyl glucoside\b/i,
  /\bcetearyl glucoside\b/i,
  /\bsucrose stearate\b/i,
  /\bhydrogenated lecithin\b/i,
  /\blecithin\b/i,
  /\bbehentrimonium\b/i,
  /\bcetrimonium chloride\b/i,
  /\bsteartrimonium\b/i,
  /\bstearamidopropyl dimethylamine\b/i,
  /\bpolyquaternium-\d+\b/i,
  /\bguar hydroxypropyltrimonium\b/i,
  // Non-cleansing fragrance solubilizers
  /\bpeg-40 hydrogenated castor oil\b/i,
  /\bpeg-60 hydrogenated castor oil\b/i,
  /\bppg-26-buteth-26\b/i,
  /\bisoceteth-\d+\b/i,
  /\btrideceth-\d+\b/i,
  /\boleth-\d+\b/i,
];

const HARSH_SULFATE_PATTERNS: readonly RegExp[] = [
  /\bsodium lauryl sulfate\b/i,
  /\bsodium laureth sulfate\b/i,
  /\bammonium lauryl sulfate\b/i,
  /\bammonium laureth sulfate\b/i,
  /\bsodium c14-1[68] olefin sulfonate\b/i,
  /\btea-lauryl sulfate\b/i,
  /\bsodium myreth sulfate\b/i,
  /\bsodium trideceth sulfate\b/i,
  /\bsodium coceth sulfate\b/i,
  /\bsodium coco[- ]sulfate\b/i,
  /\bmagnesium laureth sulfate\b/i,
  /\bsodium dodecylbenzenesulfonate\b/i,
  /^sls$/i,
  /^sles$/i,
];

const STRONG_ANIONIC_FOAMING_PATTERNS: readonly RegExp[] = [
  /\bsodium cocoyl isethionate\b/i,
  /\bsodium lauroyl methyl isethionate\b/i,
  /\bsodium cocoyl methyl isethionate\b/i,
  /\bsodium methyl cocoyl taurate\b/i,
  /\bsodium methyl oleoyl taurate\b/i,
  /\bsodium lauroyl sarcosinate\b/i,
  /\bsodium cocoyl sarcosinate\b/i,
  /\bsodium myristoyl sarcosinate\b/i,
  /\bdisodium laureth sulfosuccinate\b/i,
  /\bsodium lauryl sulfoacetate\b/i,
  /\bpotassium cocoyl glycinate\b/i,
  /\bsodium cocoyl glycinate\b/i,
];

const MILD_SYNDET_PATTERNS: readonly RegExp[] = [
  ...STRONG_ANIONIC_FOAMING_PATTERNS,
  /\bsodium cocoyl glutamate\b/i,
  /\bdisodium cocoyl glutamate\b/i,
  /\bsodium lauroyl glutamate\b/i,
  /\bpotassium cocoyl glutamate\b/i,
  /\btea-cocoyl glutamate\b/i,
  /\bsodium cocoyl alaninate\b/i,
  /\bsodium lauroyl aspartate\b/i,
  /\bsodium lauroyl lactylate\b/i,
  /\bsodium lauroyl oat amino acids\b/i,
  /\bsodium cocoyl apple amino acids\b/i,
  /\bsodium cocoyl rice amino acids\b/i,
  /\bsodium cocoyl hydrolyzed\b/i,
  /\bsodium cocoyl\s+(?:amino acids|\()/i,
  /\bpotassium cocoyl\s+amino acids\b/i,
  /\bsodium peg-7 olive oil carboxylate\b/i,
  /\bcoco[- ]glucoside\b/i,
  /\bdecyl glucoside\b/i,
  /\blauryl glucoside\b/i,
  /\bcaprylyl\/capryl glucoside\b/i,
  /\bcapryl\/caprylyl glucoside\b/i,
  /\bsodium lauryl glucose carboxylate\b/i,
  /\bcocamidopropyl betaine\b/i,
  /\bcoco-?betaine\b/i,
  /\blauryl betaine\b/i,
  /\bcetyl betaine\b/i,
  /\bbabassuamidopropyl betaine\b/i,
  /\bcocamidopropyl hydroxysultaine\b/i,
  /\blauryl hydroxysultaine\b/i,
  /\bdisodium cocoamphodiacetate\b/i,
  /\bsodium cocoamphoacetate\b/i,
  /\bsodium lauroamphoacetate\b/i,
  /\bdisodium lauroamphodiacetate\b/i,
  /\bsodium olivamphoacetate\b/i,
  /\bsodium olivamidopropyl betaine\b/i,
  /\bcocamide (?:mea|dea|mipa)\b/i,
  /\bppg-2 hydroxyethyl cocamide\b/i,
  /\blauramide dea\b/i,
  /\bsapindus mukorossi\b/i,
  /\bquillaja saponaria\b/i,
];

const ALKALINE_SOAP_PATTERNS: readonly RegExp[] = [
  /\bsodium cocoate\b/i,
  /\bpotassium cocoate\b/i,
  /\bsodium palmate\b/i,
  /\bsodium palm kernelate\b/i,
  /\bsodium olivate\b/i,
  /\bpotassium olivate\b/i,
  /\bsodium tallowate\b/i,
  /\bsodium laurate\b/i,
  /\bpotassium laurate\b/i,
  /\bsodium myristate\b/i,
  /\bpotassium myristate\b/i,
  /\bsodium palmitate\b/i,
  /\bpotassium palmitate\b/i,
  /\bsodium stearate\b/i,
  /\bpotassium stearate\b/i,
  /\bsodium castorate\b/i,
  /\bpotassium castorate\b/i,
  /\bsodium shea butterate\b/i,
  /\bsodium sunflowerseedate\b/i,
];

const DEDICATED_MICELLAR_OR_OIL_CLEANSER_PATTERNS: readonly RegExp[] = [
  /\bpoloxamer\s*\d+\b/i,
  /\bpeg-6 caprylic\/capric glycerides\b/i,
  /\bpeg-(?:7|30|40|80) glyceryl cocoate\b/i,
  /\bpeg-(?:8|10|12|20|25|30) glyceryl (?:tri)?(?:iso)?(?:stearate|oleate)\b/i,
  /\bpeg-(?:6|8|10|12) (?:di)?isostearate\b/i,
  /\bpeg-10 oleate\b/i,
  /\bsorbeth-(?:20|30|40|60)\s+(?:tetraoleate|tetraisostearate)\b/i,
  /\bolive oil peg-7 esters\b/i,
  /\bsucrose cocoate\b/i,
  /\bpolyglyceryl-4 oleate\b/i,
  /\bpolyglyceryl-10 dioleate\b/i,
  /\bpolyglyceryl-2 sesquioleate\b/i,
];

const CONTEXTUAL_POLYSORBATE_PATTERNS: readonly RegExp[] = [
  /\bpolysorbate\s*(?:20|60|80|85)\b/i,
  /\bpeg-4 (?:di)?laurate\b/i,
];

const CONTEXTUAL_MICELLAR_OR_GEL_TO_MILK_PATTERNS: readonly RegExp[] = [
  /\bpolyglyceryl-10 laurate\b/i,
  /\bpolyglyceryl-4 caprate\b/i,
  /\bpolyglyceryl-6 caprylate\b/i,
  /\bpolyglyceryl-2 caprate\b/i,
  /\bsucrose (?:laurate|dilaurate|trilaurate)\b/i,
];

const CLEANSING_ENZYME_PATTERNS: readonly RegExp[] = [
  /\bpapain\b/i,
  /\bbromelain\b/i,
  /\bsubtilisin\b/i,
  /\bprotease\b/i,
  /\bactinidin\b/i,
  /\bficin\b/i,
  /\blipase\b/i,
];

const CLEANSING_CLAY_PATTERNS: readonly RegExp[] = [
  /\bmoroccan lava clay\b/i,
  /\bghassoul\b/i,
  /\bcharcoal powder\b/i,
  /\bactivated charcoal\b/i,
];

export interface CleansingSystemResult {
  mildSyndets: string[];
  harshSulfates: string[];
  alkalineSoaps: string[];
  micellarOrOilEmulsifiers: string[];
  cleansingClaysOrEnzymes: string[];
  hasCleansingSurfactants: boolean;
  hasCleansingSystem: boolean;
  hasHarshSulfatesInTop5: boolean;
  isHarshWashOffDominant: boolean;
}

export function detectCleansingSystem(
  ingredients: Ingredient[],
  _dbMap?: Map<string, IngredientDBEntry>,
): CleansingSystemResult {
  const mildSyndets: string[] = [];
  const harshSulfates: string[] = [];
  const alkalineSoaps: string[] = [];
  const micellarOrOilEmulsifiers: string[] = [];
  const cleansingClaysOrEnzymes: string[] = [];

  const norms = ingredients.map((ing) => cleanName(ing.name));
  const top3HasWater = norms.slice(0, 3).some(isWaterName);
  const lipids = detectLipidOilSystem(ingredients);
  const isAnhydrousOilContext = !top3HasWater && lipids.isOilBasedTop5;

  // Detect cream/emulsion markers to distinguish a cream with trace Polysorbate 20
  // from a clean aqueous micellar water.
  const hasCreamStructure = norms.some((n) =>
    /\bcetearyl alcohol\b|\bcetyl alcohol\b|\bglyceryl stearate\b|\bcetearyl olivate\b|\bbutyrospermum parkii\b|\bbeeswax\b|\bcera alba\b|\bceramide\b/i.test(
      n,
    ),
  );

  // Detect saponified Asian foam cleansers: fatty acid (myristic/lauric/stearic) in top 6 + KOH/NaOH
  const hasSaponifiableFattyAcidTop6 = norms
    .slice(0, 6)
    .some((n) => /\b(?:myristic acid|lauric acid)\b/i.test(n));
  const hasAlkaliHydroxide = norms.some((n) =>
    /\b(?:potassium hydroxide|sodium hydroxide)\b/i.test(n),
  );
  let hasHarshSulfatesInTop5 = false;
  let isHarshWashOffDominant = false;

  ingredients.forEach((ing, index) => {
    const norm = norms[index];
    if (!norm) return;

    // 1. Check cleansing enzymes / charcoal / ghassoul separately (never as surfactants)
    if (matchesAnyPattern(norm, CLEANSING_ENZYME_PATTERNS)) {
      cleansingClaysOrEnzymes.push(ing.name);
      return;
    }
    if (matchesAnyPattern(norm, CLEANSING_CLAY_PATTERNS)) {
      cleansingClaysOrEnzymes.push(ing.name);
      return;
    }

    // 2. Explicit exclusion of non-cleansing waxes, clays, thickeners, and O/W cream emulsifiers
    if (matchesAnyPattern(norm, NON_CLEANSING_SURFACTANT_EXCLUSIONS)) {
      return;
    }

    // 3. Harsh sulfates
    if (matchesAnyPattern(norm, HARSH_SULFATE_PATTERNS)) {
      harshSulfates.push(ing.name);
      if (index < 5) {
        hasHarshSulfatesInTop5 = true;
        isHarshWashOffDominant = true;
      }
      return;
    }

    // 4. Mild syndets (and strong anionic foaming syndets in top 5)
    if (matchesAnyPattern(norm, MILD_SYNDET_PATTERNS)) {
      mildSyndets.push(ing.name);
      if (index < 5 && matchesAnyPattern(norm, STRONG_ANIONIC_FOAMING_PATTERNS)) {
        isHarshWashOffDominant = true;
      }
      return;
    }

    // 5. Alkaline soaps
    if (matchesAnyPattern(norm, ALKALINE_SOAP_PATTERNS)) {
      alkalineSoaps.push(ing.name);
      if (index < 5) {
        isHarshWashOffDominant = true;
      }
      return;
    }

    // 6. Dedicated micellar / hydrophilic cleansing-oil emulsifiers
    if (matchesAnyPattern(norm, DEDICATED_MICELLAR_OR_OIL_CLEANSER_PATTERNS)) {
      micellarOrOilEmulsifiers.push(ing.name);
      return;
    }

    // 7. Contextual polysorbates — ONLY in anhydrous cleansing-oil or top-3 aqueous micellar context
    if (matchesAnyPattern(norm, CONTEXTUAL_POLYSORBATE_PATTERNS)) {
      const isMicellarTop3 = top3HasWater && index < 3 && !hasCreamStructure;
      if (isAnhydrousOilContext || isMicellarTop3) {
        micellarOrOilEmulsifiers.push(ing.name);
      }
      return;
    }

    // 8. Contextual polyglyceryl / sucrose laurate — oil-to-milk, gel-to-milk, aqueous micellar (top 6),
    //    or primary surfactant in top 4 of a gentle milky cleanser (e.g. Polyglyceryl-10 Laurate at pos 3)
    if (matchesAnyPattern(norm, CONTEXTUAL_MICELLAR_OR_GEL_TO_MILK_PATTERNS)) {
      const isMicellarOrGelToMilk = top3HasWater && index < 6 && !hasCreamStructure;
      const isTopMilkySurfactant =
        top3HasWater && index < 4 && /\bpolyglyceryl-10 laurate\b/i.test(norm);
      if (isAnhydrousOilContext || isMicellarOrGelToMilk || isTopMilkySurfactant) {
        micellarOrOilEmulsifiers.push(ing.name);
      }
    }
  });

  if (hasSaponifiableFattyAcidTop6 && hasAlkaliHydroxide) {
    const soapAcid = ingredients.find(
      (_, i) => i < 6 && /\b(?:myristic acid|lauric acid)\b/i.test(norms[i]),
    );
    if (soapAcid) {
      alkalineSoaps.push(`${soapAcid.name} (saponified)`);
      isHarshWashOffDominant = true;
    }
  }

  const dedupedHarsh = dedupe(harshSulfates);
  const dedupedMild = dedupe(mildSyndets);
  const dedupedSoaps = dedupe(alkalineSoaps);
  const dedupedMicellar = dedupe(micellarOrOilEmulsifiers);
  const dedupedClaysEnz = dedupe(cleansingClaysOrEnzymes);

  const hasCleansingSurfactants =
    dedupedHarsh.length > 0 ||
    dedupedMild.length > 0 ||
    dedupedSoaps.length > 0 ||
    dedupedMicellar.length > 0;

  return {
    mildSyndets: dedupedMild,
    harshSulfates: dedupedHarsh,
    alkalineSoaps: dedupedSoaps,
    micellarOrOilEmulsifiers: dedupedMicellar,
    cleansingClaysOrEnzymes: dedupedClaysEnz,
    hasCleansingSurfactants,
    hasCleansingSystem: hasCleansingSurfactants || dedupedClaysEnz.length > 0,
    hasHarshSulfatesInTop5,
    isHarshWashOffDominant,
  };
}

// ═══════════════════════════════════════════════════════════════
//  2. UV FILTER SYSTEM
// ═══════════════════════════════════════════════════════════════

/** UV filters frequently used in trace tail positions as pigments or formula light stabilizers. */
const TRACE_PIGMENT_OR_STABILIZER_UV_IDS = new Set([
  'titanium_dioxide',
  'sulisobenzone',
  'oxybenzone',
]);

export interface DetectedUvFilterItem {
  name: string;
  canonicalName: string;
  id: string;
  position: number;
  type: 'mineral' | 'chemical';
  generation: number;
  uvb: boolean;
  uva: boolean;
  uva1: boolean;
  uva2: boolean;
  photostable: boolean;
  isTracePosition: boolean;
}

export interface UvSystemResult {
  allFilters: DetectedUvFilterItem[];
  uvbFilters: DetectedUvFilterItem[];
  uvaFilters: DetectedUvFilterItem[];
  uva1Filters: DetectedUvFilterItem[];
  uva2Filters: DetectedUvFilterItem[];
  hasBroadSpectrum: boolean;
  hasPrimaryPositionFilter: boolean;
  hasUnstableAvobenzone: boolean;
  stabilizersFound: string[];
}

export function detectUvSystem(
  ingredients: Ingredient[],
  dbMap?: Map<string, IngredientDBEntry>,
): UvSystemResult {
  const total = ingredients.length;
  const allFilters: DetectedUvFilterItem[] = [];
  const seenIds = new Set<string>();
  const stabilizersFound: string[] = [];
  let hasAvobenzone = false;

  ingredients.forEach((ing, index) => {
    const dbEntry = lookupDb(ing, dbMap);
    const detected = detectUvFilterProfile(ing.name, dbEntry);
    const reg =
      findUvFilter(ing.name) ??
      (dbEntry?.name ? findUvFilter(dbEntry.name) : undefined) ??
      dbEntry?.aliases?.map(findUvFilter).find(Boolean);

    if (reg?.stability?.stabilizesAvobenzone) {
      stabilizersFound.push(reg.canonicalName);
    }

    if (!detected) return;

    const id = reg?.id ?? cleanName(detected.name);
    if (reg?.id === 'avobenzone' || reg?.stability?.needsStabilizer) {
      hasAvobenzone = true;
    }

    if (seenIds.has(id)) return;
    seenIds.add(id);

    const isLateInLongList = total >= 10 && index / total >= 0.65;
    allFilters.push({
      name: ing.name,
      canonicalName: detected.name,
      id,
      position: index,
      type: detected.type,
      generation: detected.generation,
      uvb: detected.uvb,
      uva: detected.uva,
      uva1: detected.uva1,
      uva2: detected.uva2,
      photostable: detected.stable,
      isTracePosition: isLateInLongList,
    });
  });

  const uvbFilters = allFilters.filter((f) => f.uvb);
  const uvaFilters = allFilters.filter((f) => f.uva);
  const uva1Filters = allFilters.filter((f) => f.uva1);
  const uva2Filters = allFilters.filter((f) => f.uva2);
  const hasBroadSpectrum = uvbFilters.length > 0 && uva1Filters.length > 0;

  // Primary position check:
  // False if there are 0 filters, OR if the ONLY UV filter(s) sit past 65% of a >=10-ingredient
  // list and are either a single lone tail filter or all known pigment/stabilizer filters
  // (e.g. Titanium Dioxide colorant or Benzophenone-4 product light stabilizer).
  let hasPrimaryPositionFilter = false;
  if (allFilters.length > 0) {
    const anyAboveTraceThreshold = allFilters.some((f) => !f.isTracePosition);
    if (anyAboveTraceThreshold) {
      hasPrimaryPositionFilter = true;
    } else {
      const onlySingleLateFilter = allFilters.length === 1;
      const allTracePigmentOrStabilizer = allFilters.every((f) =>
        TRACE_PIGMENT_OR_STABILIZER_UV_IDS.has(f.id),
      );
      hasPrimaryPositionFilter = !(onlySingleLateFilter || allTracePigmentOrStabilizer);
    }
  }

  const uniqueStabilizers = dedupe(stabilizersFound);
  const hasUnstableAvobenzone = hasAvobenzone && uniqueStabilizers.length === 0;

  return {
    allFilters,
    uvbFilters,
    uvaFilters,
    uva1Filters,
    uva2Filters,
    hasBroadSpectrum,
    hasPrimaryPositionFilter,
    hasUnstableAvobenzone,
    stabilizersFound: uniqueStabilizers,
  };
}

// ═══════════════════════════════════════════════════════════════
//  3. RETINOID SYSTEM
// ═══════════════════════════════════════════════════════════════

const WEAK_RETINYL_ESTER_PATTERN = /\bretinyl\s+(?:palmitate|acetate|propionate|linoleate)\b/i;
const BAKUCHIOL_PATTERN = /\bbakuchiol\b/i;

export interface RetinoidSystemResult {
  allRetinoids: string[];
  trueRetinoids: string[];
  retinoidEsters: string[];
  gentleEstersOnly: boolean;
  hasBakuchiol: boolean;
  bakuchiolFound: string[];
}

export function detectRetinoidSystem(
  ingredients: Ingredient[],
  dbMap?: Map<string, IngredientDBEntry>,
): RetinoidSystemResult {
  const total = ingredients.length;
  const bottomThirdStart = Math.floor(total * (2 / 3));

  const trueRetinoids: string[] = [];
  const retinoidEsters: string[] = [];
  const bakuchiolFound: string[] = [];
  let allEstersInBottomThird = true;

  ingredients.forEach((ing, index) => {
    const norm = cleanName(ing.name);
    if (!norm) return;

    if (BAKUCHIOL_PATTERN.test(norm)) {
      bakuchiolFound.push(ing.name);
    }

    const dbEntry = lookupDb(ing, dbMap);
    if (!isRetinoid(ing.name, dbEntry)) return;

    if (WEAK_RETINYL_ESTER_PATTERN.test(norm)) {
      retinoidEsters.push(ing.name);
      if (total < 3 || index < bottomThirdStart) {
        allEstersInBottomThird = false;
      }
    } else {
      trueRetinoids.push(ing.name);
    }
  });

  const dedupedTrue = dedupe(trueRetinoids);
  const dedupedEsters = dedupe(retinoidEsters);
  const dedupedBakuchiol = dedupe(bakuchiolFound);
  const allRetinoids = dedupe([...dedupedTrue, ...dedupedEsters]);
  const gentleEstersOnly =
    dedupedTrue.length === 0 && dedupedEsters.length > 0 && allEstersInBottomThird;

  return {
    allRetinoids,
    trueRetinoids: dedupedTrue,
    retinoidEsters: dedupedEsters,
    gentleEstersOnly,
    hasBakuchiol: dedupedBakuchiol.length > 0,
    bakuchiolFound: dedupedBakuchiol,
  };
}

// ═══════════════════════════════════════════════════════════════
//  4. EXFOLIANT SYSTEM
// ═══════════════════════════════════════════════════════════════

const ALWAYS_AHA_PATTERNS: readonly RegExp[] = [
  /\bglycolic acid\b/i,
  /\blactic acid\b/i,
  /\bmandelic acid\b/i,
  /\bmalic acid\b/i,
  /\btartaric acid\b/i,
  /\bpyruvic acid\b/i,
  /\bphytic acid\b/i,
  /\bammonium lactate\b/i,
];

const CITRIC_ACID_PATTERN = /\bcitric acid\b/i;

const BHA_LHA_PATTERNS: readonly RegExp[] = [
  /\bsalicylic acid\b/i,
  /\bbetaine salicylate\b/i,
  /\bcapryloyl salicylic acid\b/i,
];

const PHA_PATTERNS: readonly RegExp[] = [
  /\bgluconolactone\b/i,
  /\blactobionic acid\b/i,
  /\bmaltobionic acid\b/i,
];

const EXFOLIATING_ENZYME_PATTERNS: readonly RegExp[] = [
  /\bpapain\b/i,
  /\bbromelain\b/i,
  /\bsubtilisin\b/i,
  /\bactinidin\b/i,
  /\bprotease\b/i,
  /\bficin\b/i,
  /\bbacillus ferment\b/i,
];

const ALWAYS_PHYSICAL_SCRUB_PATTERNS: readonly RegExp[] = [
  /\bpumice\b/i,
  /\bperlite\b/i,
  /\bcharcoal powder\b/i,
  /\bactivated charcoal\b/i,
  /\bwalnut shell powder\b/i,
  /\bjuglans regia\b.*(?:shell|powder)/i,
  /\bapricot seed powder\b/i,
  /\bprunus armeniaca\b.*(?:seed|powder)/i,
  /\bshell powder\b/i,
  /\bseed powder\b/i,
  /\bkernel powder\b/i,
  /\bstem powder\b/i,
  /\boryza sativa.*powder\b/i,
  /\brice powder\b/i,
  /\bvolcanic (?:ash|sand)\b/i,
  /\bquartz\b/i,
  /\bcorundum\b/i,
  /\balumina\b/i,
  /\bdiatomaceous earth\b/i,
  /\bmaris sal\b/i,
  /\bsea salt\b/i,
  /\bsucrose\b/i,
  /\bbrown sugar\b/i,
];

const TOP_POSITION_PHYSICAL_SCRUB_PATTERNS: readonly RegExp[] = [
  /\bhydrated silica\b/i,
  /\bmicrocrystalline cellulose\b/i,
  /\bcellulose\b/i,
  /\bjojoba esters\b/i,
  /\bsodium bicarbonate\b/i,
  /\bmagnesium sulfate\b/i,
];

export interface ExfoliantSystemResult {
  aha: string[];
  bha: string[];
  pha: string[];
  enzymes: string[];
  physicalScrubs: string[];
  citricAcidBufferOnly: boolean;
  hasChemicalExfoliant: boolean;
  hasPhysicalScrub: boolean;
  hasAnyExfoliant: boolean;
}

export function detectExfoliantSystem(
  ingredients: Ingredient[],
  _dbMap?: Map<string, IngredientDBEntry>,
): ExfoliantSystemResult {
  const total = ingredients.length;
  const aha: string[] = [];
  const bha: string[] = [];
  const pha: string[] = [];
  const enzymes: string[] = [];
  const physicalScrubs: string[] = [];

  let hasCitricAcid = false;
  let citricAcidActive = false;

  ingredients.forEach((ing, index) => {
    const norm = cleanName(ing.name);
    if (!norm) return;

    if (matchesAnyPattern(norm, ALWAYS_AHA_PATTERNS)) {
      aha.push(ing.name);
      return;
    }

    if (CITRIC_ACID_PATTERN.test(norm)) {
      hasCitricAcid = true;
      const declaredRaw = ing.concentration || extractConcentration(ing.name);
      const declaredPct = parseDeclaredConcentration(declaredRaw);
      const inTop40 = total > 0 && index / total < 0.4;
      if (inTop40 || (declaredPct !== null && declaredPct >= 1)) {
        citricAcidActive = true;
        aha.push(ing.name);
      }
      return;
    }

    if (matchesAnyPattern(norm, BHA_LHA_PATTERNS)) {
      bha.push(ing.name);
      return;
    }

    if (matchesAnyPattern(norm, PHA_PATTERNS)) {
      pha.push(ing.name);
      return;
    }

    if (matchesAnyPattern(norm, EXFOLIATING_ENZYME_PATTERNS)) {
      enzymes.push(ing.name);
      return;
    }

    if (matchesAnyPattern(norm, ALWAYS_PHYSICAL_SCRUB_PATTERNS)) {
      physicalScrubs.push(ing.name);
      return;
    }

    if (index < 5 && matchesAnyPattern(norm, TOP_POSITION_PHYSICAL_SCRUB_PATTERNS)) {
      physicalScrubs.push(ing.name);
      return;
    }

    // Sodium chloride is only a salt scrub when in the top 2 positions (not a shampoo thickener in the tail)
    if (index < 2 && /\bsodium chloride\b/i.test(norm)) {
      physicalScrubs.push(ing.name);
    }
  });

  const dedupedAha = dedupe(aha);
  const dedupedBha = dedupe(bha);
  const dedupedPha = dedupe(pha);
  const dedupedEnzymes = dedupe(enzymes);
  const dedupedScrubs = dedupe(physicalScrubs);

  const hasChemicalExfoliant =
    dedupedAha.length > 0 ||
    dedupedBha.length > 0 ||
    dedupedPha.length > 0 ||
    dedupedEnzymes.length > 0;
  const hasPhysicalScrub = dedupedScrubs.length > 0;
  const hasAnyExfoliant = hasChemicalExfoliant || hasPhysicalScrub;
  const citricAcidBufferOnly = hasCitricAcid && !citricAcidActive && !hasAnyExfoliant;

  return {
    aha: dedupedAha,
    bha: dedupedBha,
    pha: dedupedPha,
    enzymes: dedupedEnzymes,
    physicalScrubs: dedupedScrubs,
    citricAcidBufferOnly,
    hasChemicalExfoliant,
    hasPhysicalScrub,
    hasAnyExfoliant,
  };
}

// ═══════════════════════════════════════════════════════════════
//  5. LIPID / OIL SYSTEM
// ═══════════════════════════════════════════════════════════════

/** Aromatic essential oils that should not be counted as carrier/base oils when in trace positions. */
const ESSENTIAL_OIL_EXCLUSIONS: readonly RegExp[] = [
  /\bmelaleuca alternifolia\b/i,
  /\btea tree\b/i,
  /\blavandula\b/i,
  /\bmentha piperita\b/i,
  /\bpeppermint\b/i,
  /\beucalyptus\b/i,
  /\bcitrus (?:limon|aurantium|paradisi|sinensis|bergamia|nobilis)\b/i,
  /\brosmarinus officinalis\b/i,
  /\bpelargonium\b/i,
  /\bcymbopogon\b/i,
  /\bcananga odorata\b/i,
  /\bessential oil\b/i,
  /\bpeg-\d+.*oil\b/i,
  /\bppg-\d+.*oil\b/i,
];

const CARRIER_OIL_PATTERNS: readonly RegExp[] = [
  /\bseed oil\b/i,
  /\bfruit oil\b/i,
  /\bkernel oil\b/i,
  /\bnut oil\b/i,
  /\bgerm oil\b/i,
  /\bbran oil\b/i,
  /\bbean oil\b/i,
  /\bolea europaea\b.*\boil\b/i,
  /\bolive oil\b/i,
  /\bjojoba oil\b/i,
  /\bsimmondsia chinensis\b/i,
  /\bargania spinosa\b/i,
  /\bargan oil\b/i,
  /\brosa canina\b/i,
  /\brosehip oil\b/i,
  /\bprunus amygdalus\b.*\boil\b/i,
  /\bsweet almond oil\b/i,
  /\bcocos nucifera oil\b/i,
  /\bcoconut oil\b/i,
  /\bricinus communis\b/i,
  /\bcastor oil\b/i,
  /\bhelianthus annuus\b.*\boil\b/i,
  /\bsunflower oil\b/i,
  /\bsclerocarya birrea\b/i,
  /\bpersea gratissima\b.*\boil\b/i,
  /\bavocado oil\b/i,
  /\bmacadamia\b.*\boil\b/i,
  /\bcamellia\b.*\boil\b/i,
  /\bcannabis sativa\b.*\boil\b/i,
  /\bhippophae rhamnoides\b.*\boil\b/i,
  /\blinum usitatissimum\b.*\boil\b/i,
  /\bsesamum indicum\b.*\boil\b/i,
  /\bcalophyllum inophyllum\b/i,
  /\boenothera biennis\b/i,
  /\bborago officinalis\b/i,
  /\bvitis vinifera\b.*\boil\b/i,
  /\blimnanthes alba\b/i,
  /\bcarthamus tinctorius\b/i,
  /\bglycine soja oil\b/i,
  /\bzea mays oil\b/i,
  /\bmoringa\b.*\boil\b/i,
];

const SQUALANE_PATTERNS: readonly RegExp[] = [
  /\bsqualane\b/i,
  /\bsqualene\b/i,
  /\bhemisqualane\b/i,
  /\bc13-15 alkane\b/i,
  /\bhydrogenated polyisobutene\b/i,
  /\bhydrogenated polydecene\b/i,
  /\bisododecane\b/i,
  /\bisohexadecane\b/i,
];

const LIPID_ESTER_PATTERNS: readonly RegExp[] = [
  /\bcaprylic\/capric triglyceride\b/i,
  /\bcoco-caprylate\b/i,
  /\bdicaprylyl (?:carbonate|ether)\b/i,
  /\bc12-15 alkyl benzoate\b/i,
  /\bisopropyl (?:myristate|palmitate)\b/i,
  /\bethylhexyl (?:palmitate|stearate)\b/i,
  /\bisononyl isononanoate\b/i,
  /\boctyldodecanol\b/i,
  /\btriethylhexanoin\b/i,
  /\bcetyl ethylhexanoate\b/i,
  /\bpentaerythrityl tetraethylhexanoate\b/i,
  /\bpropylheptyl caprylate\b/i,
  /\btriheptanoin\b/i,
  /\bdiisopropyl adipate\b/i,
  /\bdibutyl adipate\b/i,
  /\bjojoba esters\b/i,
  /\bshea butter ethyl esters\b/i,
];

const OCCLUSIVE_AND_SILICONE_OIL_PATTERNS: readonly RegExp[] = [
  /\bpetrolatum\b/i,
  /\bparaffinum liquidum\b/i,
  /\bmineral oil\b/i,
  /\bbutyrospermum parkii\b/i,
  /\bshea butter\b/i,
  /\btheobroma cacao\b/i,
  /\bcocoa butter\b/i,
  /\bmangifera indica\b.*\bbutter\b/i,
  /\bseed butter\b/i,
  /\bbeeswax\b/i,
  /\bcera alba\b/i,
  /\blanolin\b/i,
  /\bdimethicone\b/i,
  /\bdimethiconol\b/i,
  /\bcyclomethicone\b/i,
  /\bcyclopentasiloxane\b/i,
  /\bcyclohexasiloxane\b/i,
  /\bphenyl trimethicone\b/i,
  /\btrisiloxane\b/i,
  /\bdisiloxane\b/i,
  /\bamodimethicone\b/i,
  /\bcaprylyl methicone\b/i,
  /\bcetearyl methicone\b/i,
  /\bmicrocrystalline wax\b/i,
  /\bozokerite\b/i,
  /\bcandelilla\b/i,
  /\bcarnauba\b/i,
];

export interface LipidOilSystemResult {
  carrierOils: string[];
  squalaneOrSqualene: string[];
  lipidEsters: string[];
  occlusives: string[];
  allLipids: string[];
  isOilBasedTop5: boolean;
  isWaterFirst: boolean;
  top5LipidCount: number;
}

export function detectLipidOilSystem(
  ingredients: Ingredient[],
  _dbMap?: Map<string, IngredientDBEntry>,
): LipidOilSystemResult {
  const carrierOils: string[] = [];
  const squalaneOrSqualene: string[] = [];
  const lipidEsters: string[] = [];
  const occlusives: string[] = [];

  const firstNorm = ingredients[0] ? cleanName(ingredients[0].name) : '';
  const isWaterFirst = isWaterName(firstNorm);

  let top5LipidCount = 0;
  let top3LipidCount = 0;

  ingredients.forEach((ing, index) => {
    const norm = cleanName(ing.name);
    if (!norm) return;

    let isLipid = false;

    if (matchesAnyPattern(norm, SQUALANE_PATTERNS)) {
      squalaneOrSqualene.push(ing.name);
      isLipid = true;
    } else if (matchesAnyPattern(norm, LIPID_ESTER_PATTERNS)) {
      lipidEsters.push(ing.name);
      isLipid = true;
    } else if (matchesAnyPattern(norm, OCCLUSIVE_AND_SILICONE_OIL_PATTERNS)) {
      occlusives.push(ing.name);
      isLipid = true;
    } else if (
      !matchesAnyPattern(norm, ESSENTIAL_OIL_EXCLUSIONS) &&
      (matchesAnyPattern(norm, CARRIER_OIL_PATTERNS) ||
        (index < 5 && /\boil\b/i.test(norm) && !/\bessential\b/i.test(norm)))
    ) {
      carrierOils.push(ing.name);
      isLipid = true;
    }

    if (isLipid && index < 5) {
      top5LipidCount++;
      if (index < 3) top3LipidCount++;
    }
  });

  const dedupedOils = dedupe(carrierOils);
  const dedupedSqualane = dedupe(squalaneOrSqualene);
  const dedupedEsters = dedupe(lipidEsters);
  const dedupedOcclusives = dedupe(occlusives);
  const allLipids = dedupe([
    ...dedupedOils,
    ...dedupedSqualane,
    ...dedupedEsters,
    ...dedupedOcclusives,
  ]);

  // Oil-based in top 5:
  // - Anhydrous (not water-first) with >=1 lipid/oil/silicone oil in top 5, OR
  // - Bi-phase oil (water-first) with >=2 lipids in top 5 and >=1 in top 3.
  const isOilBasedTop5 =
    (!isWaterFirst && top5LipidCount >= 1) ||
    (isWaterFirst && top5LipidCount >= 2 && top3LipidCount >= 1);

  return {
    carrierOils: dedupedOils,
    squalaneOrSqualene: dedupedSqualane,
    lipidEsters: dedupedEsters,
    occlusives: dedupedOcclusives,
    allLipids,
    isOilBasedTop5,
    isWaterFirst,
    top5LipidCount,
  };
}

// ═══════════════════════════════════════════════════════════════
//  6. EMOLLIENT OR BARRIER SYSTEM
// ═══════════════════════════════════════════════════════════════

const FATTY_ALCOHOL_OR_ACID_PATTERNS: readonly RegExp[] = [
  /\bcetearyl alcohol\b/i,
  /\bcetyl alcohol\b/i,
  /\bstearyl alcohol\b/i,
  /\bbehenyl alcohol\b/i,
  /\barachidyl alcohol\b/i,
  /\bmyristyl alcohol\b/i,
  /\bhexyldecanol\b/i,
  /\bstearic acid\b/i,
  /\bpalmitic acid\b/i,
  /\boleic acid\b/i,
  /\blinoleic acid\b/i,
  /\blinolenic acid\b/i,
];

const BARRIER_LIPID_PATTERNS: readonly RegExp[] = [
  /\bceramide\b/i,
  /\bcholesterol\b/i,
  /\bphytosphingosine\b/i,
  /\bsphingosine\b/i,
  /\bsphingolipids\b/i,
  /\bphytosterols?\b/i,
  /\bsterols\b/i,
  /\bhydrogenated lecithin\b/i,
  /\blecithin\b/i,
];

const CREAM_EMULSION_EMOLLIENT_PATTERNS: readonly RegExp[] = [
  /\bglyceryl stearate\b/i,
  /\bcetearyl olivate\b/i,
  /\bsorbitan olivate\b/i,
  /\bsorbitan stearate\b/i,
  /\bsorbitan oleate\b/i,
  /\bvinyl dimethicone\b/i,
  /\bdimethicone crosspolymer\b/i,
  /\bmethyl methacrylate crosspolymer\b/i,
];

const PURE_HUMECTANT_OR_SOLVENT_EXCLUSIONS: readonly RegExp[] = [
  /^aqua$/i,
  /^water$/i,
  /\bglycerin\b/i,
  /\balcohol denat\b/i,
  /\bsd alcohol\b/i,
  /\bethanol\b/i,
  /\bbutylene glycol\b/i,
  /\bpropylene glycol\b/i,
  /\bpropanediol\b/i,
  /\bpentylene glycol\b/i,
];

export interface EmollientBarrierSystemResult {
  emollients: string[];
  occlusives: string[];
  fattyAlcohols: string[];
  barrierLipids: string[];
  hasEmollientOrBarrier: boolean;
}

export function detectEmollientOrBarrierSystem(
  ingredients: Ingredient[],
  dbMap?: Map<string, IngredientDBEntry>,
): EmollientBarrierSystemResult {
  const lipids = detectLipidOilSystem(ingredients, dbMap);
  const emollients: string[] = [
    ...lipids.carrierOils,
    ...lipids.squalaneOrSqualene,
    ...lipids.lipidEsters,
  ];
  const occlusives: string[] = [...lipids.occlusives];
  const fattyAlcohols: string[] = [];
  const barrierLipids: string[] = [];

  for (const ing of ingredients) {
    const norm = cleanName(ing.name);
    if (!norm || matchesAnyPattern(norm, PURE_HUMECTANT_OR_SOLVENT_EXCLUSIONS)) continue;

    if (matchesAnyPattern(norm, FATTY_ALCOHOL_OR_ACID_PATTERNS)) {
      fattyAlcohols.push(ing.name);
      continue;
    }

    if (matchesAnyPattern(norm, BARRIER_LIPID_PATTERNS)) {
      barrierLipids.push(ing.name);
      continue;
    }

    if (matchesAnyPattern(norm, CREAM_EMULSION_EMOLLIENT_PATTERNS)) {
      emollients.push(ing.name);
      continue;
    }

    const dbEntry = lookupDb(ing, dbMap);
    if (dbEntry && (dbEntry.category === 'emollient' || dbEntry.category === 'silicone')) {
      emollients.push(ing.name);
    }
  }

  const dedupedEmollients = dedupe(emollients);
  const dedupedOcclusives = dedupe(occlusives);
  const dedupedFatty = dedupe(fattyAlcohols);
  const dedupedBarrier = dedupe(barrierLipids);

  const hasEmollientOrBarrier =
    dedupedEmollients.length > 0 ||
    dedupedOcclusives.length > 0 ||
    dedupedFatty.length > 0 ||
    dedupedBarrier.length > 0;

  return {
    emollients: dedupedEmollients,
    occlusives: dedupedOcclusives,
    fattyAlcohols: dedupedFatty,
    barrierLipids: dedupedBarrier,
    hasEmollientOrBarrier,
  };
}

// ═══════════════════════════════════════════════════════════════
//  7. HAIR CONDITIONING SYSTEM
// ═══════════════════════════════════════════════════════════════

const CATIONIC_CONDITIONER_PATTERNS: readonly RegExp[] = [
  /\bbehentrimonium\b/i,
  /\bcetrimonium\b/i,
  /\bsteartrimonium\b/i,
  /\bdicetyldimonium\b/i,
  /\bdistearyldimonium\b/i,
  /\bstearamidopropyl dimethylamine\b/i,
  /\bbrassicamidopropyl dimethylamine\b/i,
  /\bbehenamidopropyl dimethylamine\b/i,
  /\bguar hydroxypropyltrimonium\b/i,
  /\bhydroxypropyltrimonium\b/i,
  /\bpolyquaternium-\d+\b/i,
  /\bquaternium-\d+\b/i,
  /\bpalmitamidopropyltrimonium\b/i,
  /\bcocotrimonium\b/i,
];

const CONDITIONING_SILICONE_PATTERNS: readonly RegExp[] = [
  /\bdimethicone\b/i,
  /\bdimethiconol\b/i,
  /\bamodimethicone\b/i,
  /\bcyclomethicone\b/i,
  /\bcyclopentasiloxane\b/i,
  /\bcyclohexasiloxane\b/i,
  /\bphenyl trimethicone\b/i,
  /\btrimethicone\b/i,
  /\bsiloxane\b/i,
  /\bsilanetriol\b/i,
];

const HYDROLYZED_PROTEIN_PATTERNS: readonly RegExp[] = [
  /\bhydrolyzed\b.*\b(?:protein|keratin|silk|collagen|elastin|wheat|oat|rice|soy|quinoa|corn)\b/i,
  /\bkeratin\b/i,
  /\bsilk amino acids\b/i,
  /\bwheat amino acids\b/i,
  /\bkeratin amino acids\b/i,
];

const HAIR_BOND_BUILDER_PATTERNS: readonly RegExp[] = [
  /\bbis-aminopropyl diglycol dimaleate\b/i,
  /\bsh-oligopeptide-78\b/i,
];

export interface HairConditioningSystemResult {
  cationics: string[];
  fattyAlcohols: string[];
  silicones: string[];
  oilsAndButters: string[];
  proteins: string[];
  bondBuilders: string[];
  hasConditioningCore: boolean;
}

export function detectHairConditioningSystem(
  ingredients: Ingredient[],
  dbMap?: Map<string, IngredientDBEntry>,
): HairConditioningSystemResult {
  const cationics: string[] = [];
  const fattyAlcohols: string[] = [];
  const silicones: string[] = [];
  const proteins: string[] = [];
  const bondBuilders: string[] = [];

  const lipids = detectLipidOilSystem(ingredients, dbMap);
  const oilsAndButters = dedupe([
    ...lipids.carrierOils,
    ...lipids.squalaneOrSqualene,
    ...lipids.occlusives.filter((name) =>
      /\b(?:butyrospermum|shea|cocoa|theobroma|mangifera|butter|seed butter)\b/i.test(
        cleanName(name),
      ),
    ),
  ]);

  for (const ing of ingredients) {
    const norm = cleanName(ing.name);
    if (!norm) continue;

    if (matchesAnyPattern(norm, CATIONIC_CONDITIONER_PATTERNS)) {
      cationics.push(ing.name);
    }
    if (matchesAnyPattern(norm, FATTY_ALCOHOL_OR_ACID_PATTERNS)) {
      fattyAlcohols.push(ing.name);
    }
    if (matchesAnyPattern(norm, CONDITIONING_SILICONE_PATTERNS)) {
      silicones.push(ing.name);
    }
    if (matchesAnyPattern(norm, HYDROLYZED_PROTEIN_PATTERNS)) {
      proteins.push(ing.name);
    }
    if (matchesAnyPattern(norm, HAIR_BOND_BUILDER_PATTERNS)) {
      bondBuilders.push(ing.name);
    }
  }

  const dedupedCationics = dedupe(cationics);
  const dedupedFatty = dedupe(fattyAlcohols);
  const dedupedSilicones = dedupe(silicones);
  const dedupedProteins = dedupe(proteins);
  const dedupedBonds = dedupe(bondBuilders);

  const hasConditioningCore =
    dedupedCationics.length > 0 ||
    (dedupedFatty.length > 0 &&
      (dedupedSilicones.length > 0 || oilsAndButters.length > 0 || dedupedProteins.length > 0)) ||
    oilsAndButters.length >= 2 ||
    (dedupedSilicones.length > 0 && dedupedProteins.length > 0) ||
    dedupedBonds.length > 0;

  return {
    cationics: dedupedCationics,
    fattyAlcohols: dedupedFatty,
    silicones: dedupedSilicones,
    oilsAndButters,
    proteins: dedupedProteins,
    bondBuilders: dedupedBonds,
    hasConditioningCore,
  };
}

// ═══════════════════════════════════════════════════════════════
//  8. STYLING SYSTEM
// ═══════════════════════════════════════════════════════════════

const HOLD_POLYMER_PATTERNS: readonly RegExp[] = [
  /\bpvp\b/i,
  /\bvp\/va copolymer\b/i,
  /\bvp\/[a-z0-9-]+/i,
  /\bva\/(?:crotonates|butyl maleate)\b/i,
  /\bvinyl caprolactam\b/i,
  /\bpvm\/ma\b/i,
  /\boctylacrylamide\/acrylates\b/i,
  /\bacrylates copolymer\b/i,
  /\bacrylates\/(?:c1-2|hydroxyesters|t-butylacrylamide|methacrylamide)\b/i,
  /\bamp-acrylates\b/i,
  /\bpolyquaternium-\d+\b/i,
  /\bchitosan\b/i,
  /\bpullulan\b/i,
  /\bpolyurethane-\d+\b/i,
  /\bpolyimide-\d+\b/i,
  /\bmaltodextrin\/vp copolymer\b/i,
  /\bstyrene\/(?:vp|acrylates) copolymer\b/i,
  /\bpolyvinyl alcohol\b/i,
  /\baluminum starch octenylsuccinate\b/i,
  /\bsilica silylate\b/i,
  /\btapioca starch\b/i,
  /\boryza sativa starch\b/i,
];

const STYLING_WAX_CLAY_PATTERNS: readonly RegExp[] = [
  /\bbeeswax\b/i,
  /\bcera alba\b/i,
  /\bcera bellina\b/i,
  /\bkaolin\b/i,
  /\bbentonite\b/i,
  /\bcarnauba\b/i,
  /\bcopernicia cerifera\b/i,
  /\bcandelilla\b/i,
  /\beuphorbia cerifera\b/i,
  /\bmicrocrystalline wax\b/i,
  /\bcera microcristallina\b/i,
  /\bozokerite\b/i,
  /\bceresin\b/i,
  /\bpetrolatum\b/i,
  /\blanolin\b/i,
  /\bsynthetic wax\b/i,
  /\bdiatomaceous earth\b/i,
];

const TEXTURE_SALT_PATTERNS: readonly RegExp[] = [
  /\bsea salt\b/i,
  /\bmaris sal\b/i,
  /\bmagnesium sulfate\b/i,
];

const HEAT_PROTECTANT_PATTERNS: readonly RegExp[] = [
  /\bdimethicone\b/i,
  /\bdimethiconol\b/i,
  /\bamodimethicone\b/i,
  /\bcyclomethicone\b/i,
  /\bcyclopentasiloxane\b/i,
  /\bphenyl trimethicone\b/i,
  /\bsilicone quaternium-\d+\b/i,
  /\bpolysilicone-\d+\b/i,
  /\btrimethylsiloxysilicate\b/i,
  /\bpg-propyl silanetriol\b/i,
  /\bsodium laneth-40 maleate\/styrene sulfonate copolymer\b/i,
];

export interface StylingSystemResult {
  holdPolymers: string[];
  waxesAndClays: string[];
  textureSalts: string[];
  heatProtectants: string[];
  hasStylingAgents: boolean;
}

export function detectStylingSystem(
  ingredients: Ingredient[],
  _dbMap?: Map<string, IngredientDBEntry>,
): StylingSystemResult {
  const holdPolymers: string[] = [];
  const waxesAndClays: string[] = [];
  const textureSalts: string[] = [];
  const heatProtectants: string[] = [];

  ingredients.forEach((ing, index) => {
    const norm = cleanName(ing.name);
    if (!norm) return;

    if (matchesAnyPattern(norm, HOLD_POLYMER_PATTERNS)) {
      holdPolymers.push(ing.name);
    }
    if (matchesAnyPattern(norm, STYLING_WAX_CLAY_PATTERNS)) {
      waxesAndClays.push(ing.name);
    }
    if (
      matchesAnyPattern(norm, TEXTURE_SALT_PATTERNS) ||
      (index < 5 && /\bsodium chloride\b/i.test(norm))
    ) {
      textureSalts.push(ing.name);
    }
    if (matchesAnyPattern(norm, HEAT_PROTECTANT_PATTERNS)) {
      heatProtectants.push(ing.name);
    }
  });

  const dedupedPolymers = dedupe(holdPolymers);
  const dedupedWaxes = dedupe(waxesAndClays);
  const dedupedSalts = dedupe(textureSalts);
  const dedupedHeat = dedupe(heatProtectants);

  return {
    holdPolymers: dedupedPolymers,
    waxesAndClays: dedupedWaxes,
    textureSalts: dedupedSalts,
    heatProtectants: dedupedHeat,
    hasStylingAgents:
      dedupedPolymers.length > 0 ||
      dedupedWaxes.length > 0 ||
      dedupedSalts.length > 0 ||
      dedupedHeat.length > 0,
  };
}

// ═══════════════════════════════════════════════════════════════
//  9. SPOT TREATMENT ACTIVES
// ═══════════════════════════════════════════════════════════════

const PRIMARY_SPOT_ACTIVE_PATTERNS: readonly RegExp[] = [
  /\bsalicylic acid\b/i,
  /\bbetaine salicylate\b/i,
  /\bcapryloyl salicylic acid\b/i,
  /\bbenzoyl peroxide\b/i,
  /\bsulfur\b/i,
  /\bazelaic acid\b/i,
  /\bpotassium azeloyl diglycinate\b/i,
  /\bzinc pca\b/i,
  /\bzinc oxide\b/i,
  /\bzinc gluconate\b/i,
  /\bzinc sulfate\b/i,
  /\bmelaleuca alternifolia\b/i,
  /\btea tree\b/i,
  /\bniacinamide\b/i,
  /\bcalamine\b/i,
  /\bmadecassoside\b/i,
  /\basiaticoside\b/i,
  /\bcentella asiatica\b/i,
  /\bretinol\b/i,
  /\bretinal(?:dehyde)?\b/i,
  /\badapalene\b/i,
  /\bglycolic acid\b/i,
  /\blactic acid\b/i,
  /\bmandelic acid\b/i,
  /\bgluconolactone\b/i,
  /\bsuccinic acid\b/i,
  /\bpiroctone\b/i,
  /\btriclosan\b/i,
  /\bbakuchiol\b/i,
  /\bcolloidal oatmeal\b/i,
  /\bichthammol\b/i,
  /\bhydrocolloid\b/i,
  /\bcellulose gum\b/i,
  /\bsodium carboxymethyl cellulose\b/i,
];

const SUPPORT_SPOT_SOOTHER_PATTERNS: readonly RegExp[] = [
  /\bpanthenol\b/i,
  /\ballantoin\b/i,
  /\bbisabolol\b/i,
];

export interface SpotActivesResult {
  primaryBlemishActives: string[];
  supportSoothers: string[];
  hasSpotActives: boolean;
}

export function detectSpotActives(
  ingredients: Ingredient[],
  _dbMap?: Map<string, IngredientDBEntry>,
): SpotActivesResult {
  const primaryBlemishActives: string[] = [];
  const supportSoothers: string[] = [];

  for (const ing of ingredients) {
    const norm = cleanName(ing.name);
    if (!norm) continue;

    if (matchesAnyPattern(norm, PRIMARY_SPOT_ACTIVE_PATTERNS)) {
      primaryBlemishActives.push(ing.name);
    } else if (matchesAnyPattern(norm, SUPPORT_SPOT_SOOTHER_PATTERNS)) {
      supportSoothers.push(ing.name);
    }
  }

  const dedupedPrimary = dedupe(primaryBlemishActives);
  const dedupedSupport = dedupe(supportSoothers);

  // Panthenol alone is NOT a spot treatment active; it counts only when paired with a primary active.
  return {
    primaryBlemishActives: dedupedPrimary,
    supportSoothers: dedupedSupport,
    hasSpotActives: dedupedPrimary.length > 0,
  };
}

// ═══════════════════════════════════════════════════════════════
//  10. HYDRATING / SOOTHING / ACTIVES
// ═══════════════════════════════════════════════════════════════

const HUMECTANT_PATTERNS: readonly RegExp[] = [
  /\bglycerin\b/i,
  /\bbutylene glycol\b/i,
  /\bpropanediol\b/i,
  /\bpentylene glycol\b/i,
  /\bdipropylene glycol\b/i,
  /\bpropylene glycol\b/i,
  /\bsodium hyaluronate\b/i,
  /\bhyaluronic acid\b/i,
  /\bpanthenol\b/i,
  /\burea\b/i,
  /\bbetaine\b/i,
  /\btrehalose\b/i,
  /\bsodium pca\b/i,
  /\bsorbitol\b/i,
  /\bxylitol\b/i,
  /\bmannitol\b/i,
  /\brhamnose\b/i,
  /\berythritol\b/i,
  /\bbeta-glucan\b/i,
  /\bfructooligosaccharides\b/i,
  /\bpolyglutamic acid\b/i,
  /\bectoin\b/i,
  /\bsnail secretion filtrate\b/i,
  /\bhoney\b/i,
  /\bsqualane\b/i,
  /\barginine\b/i,
];

const SOOTHER_PATTERNS: readonly RegExp[] = [
  /\ballantoin\b/i,
  /\bbisabolol\b/i,
  /\bcentella asiatica\b/i,
  /\bmadecassoside\b/i,
  /\basiaticoside\b/i,
  /\baloe\b/i,
  /\bavena sativa\b/i,
  /\bcolloidal oatmeal\b/i,
  /\bchamomilla\b/i,
  /\bcalendula\b/i,
  /\bglycyrrhiz/i,
  /\bcamellia sinensis\b/i,
  /\bcucumis sativus\b/i,
  /\bhamamelis\b/i,
  /\bectoin\b/i,
  /\bbeta-glucan\b/i,
];

const GENERAL_ACTIVE_PATTERNS: readonly RegExp[] = [
  /\bniacinamide\b/i,
  /\bascorbic acid\b/i,
  /\bascorbyl\b/i,
  /\bvitamin c\b/i,
  /\btocopherol\b/i,
  /\btocopheryl\b/i,
  /\bferulic acid\b/i,
  /\bresveratrol\b/i,
  /\bubiquinone\b/i,
  /\bcoenzyme q10\b/i,
  /\bglutathione\b/i,
  /\barbutin\b/i,
  /\btranexamic acid\b/i,
  /\bkojic acid\b/i,
  /\bazelaic acid\b/i,
  /\bbakuchiol\b/i,
  /\badenosine\b/i,
  /\bcaffeine\b/i,
  /\bpyridoxine\b/i,
  /\bbiotin\b/i,
  /\baminexil\b/i,
  /\bdiaminopyrimidine oxide\b/i,
  /\bpiroctone\b/i,
  /\bpyrithione\b/i,
  /\bclimbazole\b/i,
  /\bketoconazole\b/i,
  /\bselenium sulfide\b/i,
  /\bzinc pca\b/i,
  /\bzinc gluconate\b/i,
  /\bcopper gluconate\b/i,
  /peptide/i,
  /\bceramide\b/i,
  /\bferment\b/i,
  /\bgalactomyces\b/i,
  /\bbifida\b/i,
  /\bsaccharomyces\b/i,
  /\bsalicylic acid\b/i,
  /\bglycolic acid\b/i,
  /\blactic acid\b/i,
  /\bmandelic acid\b/i,
  /\bgluconolactone\b/i,
  /\blactobionic acid\b/i,
  /\bbis-aminopropyl diglycol dimaleate\b/i,
];

const INERT_NON_BENEFIT_EXCLUSIONS: readonly RegExp[] = [
  /^aqua$/i,
  /^water$/i,
  /\bphenoxyethanol\b/i,
  /\bethylhexylglycerin\b/i,
  /\bchlorphenesin\b/i,
  /\bparfum\b/i,
  /\bfragrance\b/i,
  /\bdisodium edta\b/i,
  /\btetrasodium edta\b/i,
  /\bsodium chloride\b/i,
  /\balcohol denat\b/i,
  /\bsd alcohol\b/i,
  /\bcitric acid\b/i,
  /\bsodium hydroxide\b/i,
  /\bsodium benzoate\b/i,
  /\bpotassium sorbate\b/i,
];

export interface HydratingSoothingActivesResult {
  humectants: string[];
  soothers: string[];
  actives: string[];
  hasHydratorsOrSoothers: boolean;
  hasActives: boolean;
  hasAnyFunctionalBenefit: boolean;
}

const ZINC_BLEMISH_SALT_RE = /\bzinc\s+(?:pca|gluconate|sulfate|oxide)\b/i;

export function detectHydratingOrSoothingOrActives(
  ingredients: Ingredient[],
  dbMap?: Map<string, IngredientDBEntry>,
): HydratingSoothingActivesResult {
  const humectants: string[] = [];
  const soothers: string[] = [];
  const actives: string[] = [];

  for (const ing of ingredients) {
    const norm = cleanName(ing.name);
    if (!norm || matchesAnyPattern(norm, INERT_NON_BENEFIT_EXCLUSIONS)) continue;

    const dbEntry = lookupDb(ing, dbMap);

    if (
      !ZINC_BLEMISH_SALT_RE.test(norm) &&
      (matchesAnyPattern(norm, HUMECTANT_PATTERNS) || dbEntry?.category === 'humectant')
    ) {
      humectants.push(ing.name);
    }

    if (matchesAnyPattern(norm, SOOTHER_PATTERNS) || dbEntry?.category === 'soothing') {
      soothers.push(ing.name);
    }

    if (
      matchesAnyPattern(norm, GENERAL_ACTIVE_PATTERNS) ||
      isRetinoid(ing.name, dbEntry) ||
      dbEntry?.category === 'active' ||
      dbEntry?.category === 'antioxidant' ||
      dbEntry?.category === 'peptide'
    ) {
      actives.push(ing.name);
    }
  }

  const dedupedHumectants = dedupe(humectants);
  const dedupedSoothers = dedupe(soothers);
  const dedupedActives = dedupe(actives);

  const hasHydratorsOrSoothers = dedupedHumectants.length > 0 || dedupedSoothers.length > 0;
  const hasActives = dedupedActives.length > 0;

  return {
    humectants: dedupedHumectants,
    soothers: dedupedSoothers,
    actives: dedupedActives,
    hasHydratorsOrSoothers,
    hasActives,
    hasAnyFunctionalBenefit: hasHydratorsOrSoothers || hasActives,
  };
}
