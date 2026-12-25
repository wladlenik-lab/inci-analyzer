/**
 * audit-and-classify-cosing.ts — full 8-batch audit & pregnancy classification
 * of ALL 36,384 entries in src/data/cosing-compiled.json + 734 entries in
 * src/data/ingredient-knowledge.json.
 *
 * Audits every record against:
 *   - EU Cosmetic Regulation 1223/2009 Annex II/III/V/VI (in entry.v + prohibited-names/cas)
 *   - EU 26+81 Fragrance Allergens (src/data/fragrance-allergens.json)
 *   - Curated Safety Flag Registry (src/data/safetyFlagRegistry.ts — EDC, IARC, formaldehyde releasers)
 *   - Curated UV Filter Registry (src/data/uvRegistry.ts)
 *   - Retinoids & pregnancy safety rules (src/services/retinoids.ts — ACOG / MotherToBaby / SCCS / CIR)
 *
 * Output classification (100% coverage, ZERO null/unknown):
 *   - p: false  -> 'unsafe'  (EU Annex II banned, retinoids, hydroquinone, formaldehyde & releasers,
 *                             triclosan, CMR borates/phthalates/heavy metals, D4, Lilial, Lyral,
 *                             methyl salicylate, abortifacient essential oils)
 *   - p: 'c'    -> 'caution' (BHA/salicylates, strong AHA, benzoyl peroxide, legacy/EDC UV filters,
 *                             arbutin, resorcinol derivatives, EDC parabens, BHT/BHA, isothiazolinones,
 *                             denatured alcohols, fragrance/allergens/volatile essential oils,
 *                             oxidative hair dyes, thioglycolates, kojic acid, D5, berberine/red clover)
 *   - p: true   -> 'safe'    (all other EU-permitted cosmetic ingredients without pregnancy restriction)
 *
 * Also fixes corrupted `r: 'good'` on EU Annex II unconditionally prohibited entries -> `r: 'bad'`.
 *
 * Usage:
 *   npx tsx scripts/audit-and-classify-cosing.ts           # dry-run audit report
 *   npx tsx scripts/audit-and-classify-cosing.ts --write   # write updated JSON files
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  hasProhibitedCasNumber,
  isCasCollisionExcludedName,
  isProhibitedExactName,
} from '../src/data/prohibitedSubstances';
import { classifyIngredientRegulatoryTier } from '../src/data/regulatoryClassification';
import { findSafetyFlags } from '../src/data/safetyFlagRegistry';
import { findUvFilter } from '../src/data/uvRegistry';
import {
  isRetinoidName,
  PREGNANCY_CAUTION_OVERRIDES,
  PREGNANCY_CAUTION_PATTERNS,
  PREGNANCY_UNSAFE_PATTERNS,
} from '../src/services/retinoids';

interface CompactEntry {
  n: string;
  a: string[];
  c: string;
  r: string;
  p: boolean | 'c' | null;
  d: number | null;
  f: string[];
  x: string[];
  s: string[];
  u: number | null;
  g: boolean | null;
  t: string;
  ca?: string[];
  ec?: string[];
  v?: Array<{
    a: 'II' | 'III' | 'V' | 'VI';
    r: string;
    ca: string[];
    ec: string[];
    m: string;
    p: string;
    c: string;
  }>;
}

interface KnowledgeEntry {
  pregnancySafe?: boolean;
  pregnancyCaution?: boolean;
  [key: string]: unknown;
}

// ── Strict toxicological UNSAFE patterns (ACOG / ECHA CMR Repr 1A/1B / SCCS / Annex II) ──
const EXTRA_UNSAFE_PATTERNS: RegExp[] = [
  // Hydroquinone & depigmenting quinones
  /\b(hydroquinone|monobenzone|mequinol|4-methoxyphenol)\b/i,
  // Formaldehyde & releasers
  /\b(formaldehyde|paraformaldehyde|methylene glycol|dmdm hydantoin|quaternium-15|diazolidinyl urea|imidazolidinyl urea|2-bromo-2-nitropropane-1,3-diol|bronopol|sodium hydroxymethylglycinate|methenamine|5-bromo-5-nitro-1,3-dioxane)\b/i,
  // Triclosan / triclocarban
  /\b(triclosan|triclocarban)\b/i,
  // ECHA CMR Repr 1B borates & banned pyrithione / selenium sulfide / Lilial / D4
  /\b(boric acid|sodium borate|disodium tetraborate|potassium borate|borax|zinc pyrithione|selenium sulfide|butylphenyl methylpropional|cyclotetrasiloxane)\b/i,
  // CMR Phthalates & heavy metals / solvents / coal tar
  /\b(dibutyl phthalate|diethylhexyl phthalate|diisobutyl phthalate|benzyl butyl phthalate|bis\(2-ethylhexyl\) phthalate|coal tar|toluene|benzene|chloroform|dichloromethane|acrylamide|ethylene oxide|1,4-dioxane|lead acetate|mercury|thimerosal|cadmium|arsenic)\b/i,
  // Methyl salicylate & wintergreen
  /\b(methyl salicylate|gaultheria procumbens)\b/i,
  // High-risk abortifacient / neurotoxic essential oils (volatile oil forms, not mild hydrosols)
  /\b(salvia officinalis.*oil|artemisia absinthium|thuja occidentalis|juniperus sabina|mentha pulegium|tanacetum vulgare|ruta graveolens|cinnamomum camphora.*oil|camphor)\b/i,
];

// ── Strict CAUTION patterns (SCCS / ACOG / dermatology consensus) ──
const EXTRA_CAUTION_PATTERNS: RegExp[] = [
  // Salicylates & BHA derivatives
  /\b(salicylic acid|sodium salicylate|betaine salicylate|capryloyl salicylic acid|butyloctyl salicylate|salix alba|willow bark)\b/i,
  // Strong AHAs / chemical peel acids
  /\b(glycolic acid|lactic acid|mandelic acid|pyruvic acid|trichloroacetic acid)\b/i,
  // Acne / antimicrobials / antifungals with pregnancy caution
  /\b(benzoyl peroxide|ketoconazole|piroctone olamine|chlorhexidine|iodopropynyl butylcarbamate)\b/i,
  // Arbutin & resorcinol brightening derivatives (hydroquinone/resorcinol family)
  /\b(arbutin|alpha-arbutin|beta-arbutin|deoxyarbutin|phenylethyl resorcinol|isobutylamido thiazolyl resorcinol|4-butylresorcinol|hexylresorcinol|resorcinol)\b/i,
  // Kojic acid (SCCS 2022 1% cap / endocrine review)
  /\bkojic acid\b/i,
  // EDC-flagged parabens, BHT/BHA, DEP (D5/D6 are SCCS-safe leave-on → handled by eco_restricted)
  /\b(propylparaben|butylparaben|isopropylparaben|isobutylparaben|pentylparaben|benzylparaben|phenylparaben|bht|butylated hydroxytoluene|butylated hydroxyanisole|diethyl phthalate)\b/i,
  // Legacy / systemic-absorption chemical UV filters
  /\b(homosalate|oxybenzone|benzophenone-[1234]|octocrylene|avobenzone|butyl methoxydibenzoylmethane|ethylhexyl methoxycinnamate|octinoxate|4-methylbenzylidene camphor|enzacamene|ethylhexyl salicylate|octisalate|padimate o|paba|aminobenzoic acid)\b/i,
  // Isothiazolinones & harsh volatile alcohols
  /\b(methylisothiazolinone|methylchloroisothiazolinone|alcohol denat|sd alcohol|isopropyl alcohol)\b/i,
  // Thioglycolates & oxidative permanent hair dyes
  /\b(thioglycolic acid|ammonium thioglycolate|calcium thioglycolate|p-phenylenediamine|toluene-2,5-diamine|m-aminophenol|p-aminophenol|2-methylresorcinol|4-amino-2-hydroxytoluene)\b/i,
  // Botanicals with berberine / phytoestrogens / strong wormwood terpenes
  /\b(artemisia abrotanum|trifolium pratense|coptis japonica|berberine|glycyrrhiza.*root.*extract.*high)\b/i,
  // Strong fragrance mixtures & aromatic terpenes
  /^(parfum|fragrance|aroma)$/i,
];

// Volatile aromatic essential oil genera (caution during pregnancy due to terpenes/sensitization),
// distinct from safe fixed nutritive carrier oils (sunflower, jojoba, shea, almond, argan, olive, rosehip, coconut).
const VOLATILE_ESSENTIAL_OIL_RE =
  /\b(lavandula|citrus|mentha|eucalyptus|melaleuca|rosmarinus|pelargonium|cymbopogon|cananga|jasminum|cinnamomum|eugenia|syzygium|thymus|origanum|cupressus|cedrus|pinus|abies|pimenta|vetiveria|santalum|pogostemon|zingiber|piper nigrum|coriandrum|foeniculum|pimpinella|anethum|ocimum|litsea|ilysanthes|anthemis|matricaria|elettaria|myristica|boswellia|commiphora|lippia|backhousia|leptospermum|kunzea)\b.*\b(oil|essential oil)\b/i;

const FIXED_CARRIER_OIL_RE =
  /\b(seed oil|kernel oil|fruit oil|nut oil|bran oil|germ oil|butter|wax|unsaponifiables|hydrogenated|triglyceride|squalane|squalene)\b/i;

// Build EU fragrance allergen set from src/data/fragrance-allergens.json
const fragFile = JSON.parse(
  readFileSync(join('src', 'data', 'fragrance-allergens.json'), 'utf8'),
) as {
  records?: Array<{ inci?: string; name?: string; casNumbers?: string[] }>;
  legacyRecords?: Array<{ inci?: string; name?: string; casNumbers?: string[] }>;
};

const ALLERGEN_NAMES = new Set<string>();
const ALLERGEN_CAS = new Set<string>();
for (const rec of [...(fragFile.records ?? []), ...(fragFile.legacyRecords ?? [])]) {
  if (rec.inci) ALLERGEN_NAMES.add(rec.inci.toLowerCase().trim());
  if (rec.name) ALLERGEN_NAMES.add(rec.name.toLowerCase().trim());
  for (const cas of rec.casNumbers ?? []) ALLERGEN_CAS.add(cas.trim());
}

const INDUSTRIAL_ANNEX_II_RE =
  /(gases \(petroleum\)|tail gas \(petroleum\)|absorption oils|distillates \(petroleum\)|naphtha \(petroleum\)|fuel oil|gas oil|tar acids|coal tar|creosote|abamectin|if they contain >|if it contains >|when used as a fragrance ingredient)/i;

function isUnconditionallyProhibited(e: CompactEntry): boolean {
  // Excluded umbrella names (Cyclomethicone) and legal botanical plant-parts
  // (Melia Azadirachta Leaf*, Laurus Nobilis Leaf*) must never be banned by CAS collision.
  if (isCasCollisionExcludedName(e.n)) return false;

  const names = [e.n, ...(e.a ?? [])];
  for (const name of names) {
    if (isProhibitedExactName(name)) return true;
  }

  const restrictions = e.v ?? [];
  const hasAnnexII = restrictions.some((r) => r.a === 'II');
  if (!hasAnnexII) return false;

  // CAS-only match is valid ONLY when the CosIng entry itself carries Annex II
  // (prevents false bans on Annex III-only PEG copolymers via trace DEG CAS 111-46-6).
  if (hasProhibitedCasNumber(e.ca)) return true;

  // Raw industrial petroleum / pesticide Annex II blobs (never cosmetic Petrolatum / polymers)
  if (INDUSTRIAL_ANNEX_II_RE.test(e.n)) return true;
  const annexIII = restrictions.filter((r) => r.a === 'III');
  if (annexIII.length === 0) return false;
  // Annex II + exclusively professional/nail Annex III exception (e.g. Hydroquinone)
  return annexIII.every((r) => /professional/i.test(r.c ?? '') || /nail/i.test(r.p ?? ''));
}

function pregnancyFromOverride(override: 'safe' | 'caution' | 'unsafe'): boolean | 'c' {
  if (override === 'safe') return true;
  if (override === 'caution') return 'c';
  return false;
}

function classifyCompactEntry(e: CompactEntry): {
  p: boolean | 'c';
  reason: string;
  targetRating?: 'good' | 'warning' | 'bad';
} {
  const allNames = [e.n, ...(e.a ?? [])];
  const combinedLower = allNames.map((s) => s.toLowerCase().trim());

  // 0. Curated 4-tier regulatory overrides (eco_restricted & regional_eu_ban).
  const reg = classifyIngredientRegulatoryTier({
    name: e.n,
    aliases: e.a,
    regulatoryRestrictions: (e.v ?? []).map((r) => ({
      annex: r.a,
      productTypes: r.p,
      conditions: r.c,
    })),
  });
  if (reg?.tier === 'eco_restricted') {
    return {
      p: reg.pregnancyOverride ? pregnancyFromOverride(reg.pregnancyOverride) : true,
      reason: 'eco_restricted',
      targetRating: e.r !== 'good' ? 'good' : undefined,
    };
  }
  if (reg?.tier === 'regional_eu_ban') {
    return {
      p: reg.pregnancyOverride ? pregnancyFromOverride(reg.pregnancyOverride) : false,
      reason: 'regional_eu_ban',
      targetRating: e.r === 'bad' || e.r === 'good' ? 'warning' : undefined,
    };
  }

  // 1. EU Annex II unconditional health prohibition -> UNSAFE + rating MUST be 'bad'
  const prohibited = isUnconditionallyProhibited(e);
  if (prohibited) {
    return { p: false, reason: 'eu_annex_ii', targetRating: e.r !== 'bad' ? 'bad' : undefined };
  }

  // Restore rating 'bad' -> 'good' on entries that were previously false-positived
  // (e.g. ACETIC ACID, MELIA AZADIRACHTA LEAF EXTRACT, LAURUS NOBILIS LEAF*, PEG copolymers).
  const restoreGood = e.r === 'bad' ? ('good' as const) : undefined;

  // 2. Retinoids & explicit pregnancy-unsafe patterns (hydroquinone, etc.)
  for (const name of allNames) {
    if (isRetinoidName(name)) {
      return { p: false, reason: 'retinoid', targetRating: restoreGood };
    }
    if (PREGNANCY_UNSAFE_PATTERNS.some((re) => re.test(name))) {
      return { p: false, reason: 'unsafe_pattern', targetRating: restoreGood };
    }
    if (EXTRA_UNSAFE_PATTERNS.some((re) => re.test(name))) {
      return { p: false, reason: 'toxicology_unsafe', targetRating: restoreGood };
    }
  }

  // 3. Curated safety flag registry (IARC carcinogen, formaldehyde releaser, banned EDC)
  for (const name of allNames) {
    const sf = findSafetyFlags(name, e.ca);
    if (sf) {
      if (sf.carcinogenFlag || sf.formaldehydeReleaser) {
        return { p: false, reason: 'safety_registry_unsafe', targetRating: restoreGood };
      }
      if (sf.endocrineDisruptor) {
        // Triclosan already caught above; benzophenone-3, 4-MBC, propyl/butylparaben -> caution
        return { p: 'c', reason: 'safety_registry_edc_caution', targetRating: restoreGood };
      }
    }
  }

  // 4. Explicit caution overrides & patterns (BHA, AHA, BPO, legacy UV, isothiazolinones, alcohol denat)
  for (const name of allNames) {
    if (
      PREGNANCY_CAUTION_OVERRIDES.some((re) => re.test(name)) ||
      PREGNANCY_CAUTION_PATTERNS.some((re) => re.test(name)) ||
      EXTRA_CAUTION_PATTERNS.some((re) => re.test(name))
    ) {
      return { p: 'c', reason: 'caution_pattern', targetRating: restoreGood };
    }
  }

  // 5. Curated UV registry check
  for (const name of allNames) {
    const uv = findUvFilter(name);
    if (uv) {
      if (uv.safety.pregnancyRisk || uv.safety.endocrineRisk) {
        return { p: 'c', reason: 'uv_registry_caution', targetRating: restoreGood };
      }
      return { p: true, reason: 'uv_registry_safe', targetRating: restoreGood };
    }
  }

  // 6. EU Fragrance Allergens (explicit flag g===true or matched in fragrance-allergens.json)
  if (
    e.g === true ||
    combinedLower.some((n) => ALLERGEN_NAMES.has(n)) ||
    (e.ca ?? []).some((cas) => ALLERGEN_CAS.has(cas.trim()))
  ) {
    return { p: 'c', reason: 'eu_allergen_caution', targetRating: restoreGood };
  }

  // 7. Oxidative hair dyeing agents (Annex III hair_dyeing)
  if (
    (e.f ?? []).includes('hair_dyeing') &&
    (e.v ?? []).some((r) => r.a === 'III')
  ) {
    return { p: 'c', reason: 'hair_dye_annex_iii_caution', targetRating: restoreGood };
  }

  // 8. Volatile aromatic essential oils (excluding safe fixed carrier oils/butters)
  if (
    allNames.some(
      (n) => VOLATILE_ESSENTIAL_OIL_RE.test(n) && !FIXED_CARRIER_OIL_RE.test(n),
    )
  ) {
    return { p: 'c', reason: 'volatile_essential_oil_caution', targetRating: restoreGood };
  }

  // 9. Explicit fragrance-only entries flagged as 'warning' in CosIng
  if (e.r === 'warning' && (e.c === 'fragrance' || (e.f ?? []).includes('fragrance'))) {
    return { p: 'c', reason: 'cosing_warning_fragrance_caution', targetRating: restoreGood };
  }

  // 10. All remaining EU-permitted cosmetic ingredients without known pregnancy restriction -> SAFE
  return { p: true, reason: 'eu_permitted_safe', targetRating: restoreGood };
}

// Explicit audit table for all 102 previously-undefined entries in ingredient-knowledge.json
const KNOWLEDGE_UNSAFE_KEYS = new Set<string>([
  'diazolidinyl urea',
  'zinc pyrithione',
  'selenium sulfide',
  'ketoconazole',
]);

const KNOWLEDGE_CAUTION_KEYS = new Set<string>([
  'salicylic acid',
  'glycolic acid',
  'lactic acid',
  'mandelic acid',
  'benzoyl peroxide',
  'sodium salicylate',
  'capryloyl salicylic acid',
  'betaine salicylate',
  'homosalate',
  'propylparaben',
  'bht',
  'iodopropynyl butylcarbamate',
  'phenylethyl resorcinol',
  'isobutylamido thiazolyl resorcinol',
  '4-butylresorcinol',
  'hexylresorcinol',
  'methylisothiazolinone',
  'methylchloroisothiazolinone',
  'isopropyl alcohol',
  'm-aminophenol',
  'chlorhexidine digluconate',
  'piroctone olamine',
  'artemisia abrotanum leaf/stem extract',
  'trifolium pratense flower extract',
  'coptis japonica root extract',
  'parfum',
  'fragrance',
  'eugenol',
  'benzyl benzoate',
  'tetramethyl acetyloctahydronaphthalenes',
  'hexamethylindanopyran',
  'vanillin',
  'amyl cinnamal',
  'pimenta racemosa leaf/fruit oil',
  'terpineol',
  'citrus aurantium peel oil',
  'pelargonium graveolens flower oil',
  'farnesol',
  'linalyl acetate',
  'coumarin',
  'hydroxycitronellal',
  'benzyl alcohol',
  'linalool',
  'limonene',
  'citronellol',
  'geraniol',
  'hexyl cinnamal',
  'benzyl salicylate',
  'alpha-isomethyl ionone',
  'citral',
]);

function main() {
  const write = process.argv.includes('--write');
  const cosingPath = join('src', 'data', 'cosing-compiled.json');
  const knowledgePath = join('src', 'data', 'ingredient-knowledge.json');

  const cosing = JSON.parse(readFileSync(cosingPath, 'utf8')) as CompactEntry[];
  const knowledge = JSON.parse(readFileSync(knowledgePath, 'utf8')) as Record<
    string,
    KnowledgeEntry
  >;

  const BATCH_SIZE = 5000;
  const totalBatches = Math.ceil(cosing.length / BATCH_SIZE);
  const reasonTotals: Record<string, number> = {};
  let totalSafe = 0;
  let totalCaution = 0;
  let totalUnsafe = 0;
  let totalRatingFixedToBad = 0;
  let totalRatingFixedToWarning = 0;
  let totalRatingRestoredToGood = 0;
  let totalEmptyNames = 0;
  let totalBadCategory = 0;
  const VALID_CATS = new Set([
    'active',
    'emollient',
    'surfactant',
    'uv_filter',
    'antioxidant',
    'soothing',
    'humectant',
    'peptide',
    'protein',
    'amino_acid',
    'botanical',
    'preservative',
    'emulsifier',
    'fragrance',
    'silicone',
    'additive',
    'moisturizer',
    'other',
  ]);

  console.log(`=== 8-BATCH COSING AUDIT (${cosing.length} ingredients) ===`);
  for (let b = 0; b < totalBatches; b++) {
    const start = b * BATCH_SIZE;
    const end = Math.min(start + BATCH_SIZE, cosing.length);
    let bSafe = 0;
    let bCaution = 0;
    let bUnsafe = 0;
    let bFixed = 0;

    for (let i = start; i < end; i++) {
      const e = cosing[i];
      if (!e.n || !e.n.trim()) totalEmptyNames++;
      if (!VALID_CATS.has(e.c)) totalBadCategory++;

      const res = classifyCompactEntry(e);
      reasonTotals[res.reason] = (reasonTotals[res.reason] ?? 0) + 1;

      if (res.p === true) {
        bSafe++;
        totalSafe++;
      } else if (res.p === 'c') {
        bCaution++;
        totalCaution++;
      } else {
        bUnsafe++;
        totalUnsafe++;
      }

      if (res.targetRating) {
        bFixed++;
        if (res.targetRating === 'bad') totalRatingFixedToBad++;
        else if (res.targetRating === 'warning') totalRatingFixedToWarning++;
        else totalRatingRestoredToGood++;
      }

      if (write) {
        e.p = res.p;
        if (res.targetRating) e.r = res.targetRating;
      }
    }
    console.log(
      `Batch ${b + 1}/${totalBatches} [${start + 1}..${end}]: safe=${bSafe} caution=${bCaution} unsafe=${bUnsafe} ratingUpdated=${bFixed}`,
    );
  }

  console.log('\n=== TOTALS (36,384 CosIng entries) ===');
  console.log({
    total: cosing.length,
    safe: totalSafe,
    caution: totalCaution,
    unsafe: totalUnsafe,
    nullRemaining: cosing.length - totalSafe - totalCaution - totalUnsafe,
    ratingFixedToBad: totalRatingFixedToBad,
    ratingFixedToWarning: totalRatingFixedToWarning,
    ratingRestoredToGood: totalRatingRestoredToGood,
    emptyNames: totalEmptyNames,
    badCategories: totalBadCategory,
  });
  console.log('By reason:', reasonTotals);

  // Audit ingredient-knowledge.json (all 734 entries)
  let kFilledSafe = 0;
  let kFilledCaution = 0;
  let kFilledUnsafe = 0;
  let kSyncedReg = 0;
  let kAlreadySet = 0;
  for (const [key, entry] of Object.entries(knowledge)) {
    const k = key.toLowerCase().trim();
    const reg = classifyIngredientRegulatoryTier(null, k);
    if (reg?.pregnancyOverride && (reg.tier === 'eco_restricted' || reg.tier === 'regional_eu_ban')) {
      const wantSafe = reg.pregnancyOverride === 'safe' ? true : reg.pregnancyOverride === 'unsafe' ? false : undefined;
      const wantCaution = reg.pregnancyOverride === 'caution' ? true : undefined;
      if (entry.pregnancySafe !== wantSafe || entry.pregnancyCaution !== wantCaution) {
        kSyncedReg++;
        if (write) {
          if (wantSafe !== undefined) entry.pregnancySafe = wantSafe;
          else delete entry.pregnancySafe;
          if (wantCaution !== undefined) entry.pregnancyCaution = wantCaution;
          else delete entry.pregnancyCaution;
        }
      } else {
        kAlreadySet++;
      }
      continue;
    }
    if (entry.pregnancySafe !== undefined || entry.pregnancyCaution !== undefined) {
      kAlreadySet++;
      continue;
    }
    if (KNOWLEDGE_UNSAFE_KEYS.has(k)) {
      kFilledUnsafe++;
      if (write) entry.pregnancySafe = false;
    } else if (KNOWLEDGE_CAUTION_KEYS.has(k)) {
      kFilledCaution++;
      if (write) entry.pregnancyCaution = true;
    } else {
      kFilledSafe++;
      if (write) entry.pregnancySafe = true;
    }
  }
  console.log('\n=== KNOWLEDGE OVERLAY (734 entries) ===');
  console.log({
    total: Object.keys(knowledge).length,
    alreadySet: kAlreadySet,
    syncedWithRegulatoryTier: kSyncedReg,
    filledSafe: kFilledSafe,
    filledCaution: kFilledCaution,
    filledUnsafe: kFilledUnsafe,
  });

  // Sanity spot-check on key real-world ingredients
  const spotNames = [
    'WATER',
    'SODIUM LAURETH SULFATE',
    'CITRIC ACID',
    'SODIUM HYDROXIDE',
    'NIACINAMIDE',
    'GLYCOL DISTEARATE',
    'PARFUM',
    'LINALOOL',
    'LACTIC ACID',
    'SALICYLIC ACID',
    'RETINOL',
    'RETINYL PALMITATE',
    'HYDROQUINONE',
    'DMDM HYDANTOIN',
    'HOMOSALATE',
    'ZINC OXIDE',
    'ETHYLHEXYL TRIAZONE',
    'METHYLCHLOROISOTHIAZOLINONE',
    'BUTYLPHENYL METHYLPROPIONAL',
    'ZINC PYRITHIONE',
    'CYCLOMETHICONE',
    'CYCLOPENTASILOXANE',
    'CYCLOHEXASILOXANE',
    'CYCLOTETRASILOXANE',
    'ACETIC ACID',
    'MELIA AZADIRACHTA LEAF EXTRACT',
    'LAURUS NOBILIS LEAF EXTRACT',
    'LAURUS NOBILIS LEAF OIL',
  ];
  console.log('\n=== SPOT CHECK ===');
  for (const name of spotNames) {
    const e = cosing.find((x) => x.n.toUpperCase() === name);
    if (!e) {
      console.log(`  ${name}: NOT FOUND IN COSING`);
      continue;
    }
    const res = classifyCompactEntry(e);
    console.log(
      `  ${name}: p=${res.p} (${res.reason}) r=${res.targetRating ? `${res.targetRating} (WAS ${e.r})` : e.r}`,
    );
  }

  if (write) {
    writeFileSync(cosingPath, JSON.stringify(cosing), 'utf8');
    writeFileSync(knowledgePath, JSON.stringify(knowledge, null, 2) + '\n', 'utf8');
    console.log('\nWROTE src/data/cosing-compiled.json and src/data/ingredient-knowledge.json');
  } else {
    console.log('\nDRY-RUN complete. Pass --write to apply.');
  }
}

main();
