/**
 * COSING Database Cleanup Script — v2 (Aggressive)
 *
 * 1. Remove garbage (OCR artifacts, addresses, non-ingredients)
 * 2. Resolve accented/French entries to known English INCI names
 * 3. Auto-rate remaining unknowns based on category heuristics
 *
 * Usage: npx tsx scripts/cleanup-cosing.ts
 */

import fs from 'fs';
import path from 'path';

interface CompactEntry {
  n: string;
  a: string[];
  c: string;
  r: string;
  p: boolean | null;
  d: number | null;
  f: string[];
  x: string[];
  s: string[];
  u: number | null;
  g: boolean | null;
  t: string;
}

// ── Utilities ──────────────────────────────────────────────────────────────

/** Strip diacritical marks: é→e, ö→o, ñ→n, etc. */
function deaccent(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// ── 1. Garbage detection ───────────────────────────────────────────────────

const NOISE_KEYWORDS = [
  'CIGARETTES', 'CIGARETTE', 'VENTE AU', 'MAROC', 'RABAT',
  'www.', 'http', 'https', '.com', '.org',
  'Made in', 'DISTRIBUÉ', 'DISTRIBUE', 'Fabriqué',
  'Laboratoires', 'LABORATOIRES',
  'Code F.I.L', 'Code F.I.', 'F.I.L.',
  'cosnova', 'Beiersdorf', 'Unilever',
  'Canada & GCC', 'NIVEA',
  'промойте', 'шампунь', 'подходящ', 'дарит коже',
  'заточены', 'высоколегированная', 'амфолерные',
];

const COMPANY_PATTERNS = /\b(Ltd\.?|Inc\.|Corp\.|GmbH|S\.A\.|SARL|LLC|AG|KG|S\.r\.l\.|Pty\.?|Ltd|Co\.)\b/i;
const ADDRESS_PATTERNS = /\b(Hamburg|Birmingham|Frankfurt|Road|Street|Blvd|Ave\.|Rd\.|P\.O\.|Box\s\d|postal|postcode)\b/i;
const ARABIC_PATTERN = /[\u0600-\u06FF]{3,}/;
const CJK_PATTERN = /[\u4E00-\u9FFF]{2,}/;

function isGarbage(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed.length < 4) return true;
  if (/^[\d\s.%\-+()]+$/.test(trimmed)) return true;
  if (/^[А-Яа-яЁё\s]+$/.test(trimmed)) return true;
  if (NOISE_KEYWORDS.some(kw => trimmed.includes(kw))) return true;
  if (trimmed.length > 60 && trimmed.split(' ').length > 6) return true;
  // Starts with digit (but not CI color index like "CI 12345")
  if (/^\d/.test(trimmed) && !/^CI\s/i.test(trimmed)) return true;
  // More than 6 words = likely a description, not an ingredient name
  if (trimmed.split(/\s+/).length > 6) return true;
  if (/&[a-z]+;/.test(trimmed)) return true;
  if (/\+\d{2,3}\s\d{2,}/.test(trimmed)) return true;
  if (COMPANY_PATTERNS.test(trimmed)) return true;
  if (ADDRESS_PATTERNS.test(trimmed)) return true;
  if (ARABIC_PATTERN.test(trimmed)) return true;
  if (CJK_PATTERN.test(trimmed)) return true;
  if (/\*{2,}|!{2,}|_{3,}/.test(trimmed)) return true;
  // Email addresses
  if (/@/.test(trimmed)) return true;
  // Multiple language separators (e.g. "ingredients/ingrédients/ingredientes")
  const slashParts = trimmed.split('/');
  if (slashParts.length > 2) return true;
  // Contains backslash (OCR artifact)
  if (/\\/.test(trimmed)) return true;
  // Very long names are likely OCR artifacts from product labels
  // Only apply to names > 60 chars (legitimate INCI names can be up to ~55)
  if (trimmed.length > 60) return true;
  // Looks like a sentence (many short words, no INCI-like structure)
  const words = trimmed.split(/\s+/);
  if (words.length > 7) return true;
  return false;
}

// ── 2. French / accented → English alias map ──────────────────────────────

const FRENCH_TO_ENGLISH: Record<string, string> = {
  'eau': 'Aqua', 'eau purifiée': 'Aqua', 'eau distillée': 'Aqua',
  'glycérine': 'Glycerin', 'glycérol': 'Glycerin',
  'éthylhexylglycérine': 'Ethylhexylglycerin',
  'butylène glycol': 'Butylene Glycol', 'propylène glycol': 'Propylene Glycol',
  'hexylène glycol': 'Hexylene Glycol', 'dipropylène glycol': 'Dipropylene Glycol',
  'huile de coco': 'Cocos Nucifera Oil', "huile d'olive": 'Olea Europaea Fruit Oil',
  'huile de jojoba': 'Simmondsia Chinensis Seed Oil',
  "huile d'amande douce": 'Prunus Amygdalus Dulcis Oil',
  'huile de tournesol': 'Helianthus Annuus Seed Oil',
  'huile de ricin': 'Ricinus Communis Seed Oil',
  'beurre de karité': 'Butyrospermum Parkii Butter',
  'beurre de cacao': 'Theobroma Cacao Seed Butter',
  "cire d'abeille": 'Cera Alba', 'cire de carnauba': 'Copernicia Cerifera Cera',
  'alcool cétéarylique': 'Cetearyl Alcohol', 'alcool cétylique': 'Cetyl Alcohol',
  'alcool stéarylique': 'Stearyl Alcohol', 'alcool béhénylique': 'Behenyl Alcohol',
  'alcool laurylique': 'Lauryl Alcohol', 'alcool myristylique': 'Myristyl Alcohol',
  'céteareth-20': 'Ceteareth-20', 'céteareth-12': 'Ceteareth-12',
  'céteareth-25': 'Ceteareth-25',
  'stéarate de glycéryle': 'Glyceryl Stearate',
  'stéarate de PEG-100': 'PEG-100 Stearate',
  'laureth sulfate de sodium': 'Sodium Laureth Sulfate',
  'laurylsulfate de sodium': 'Sodium Lauryl Sulfate',
  'cocamidopropylbétaïne': 'Cocamidopropyl Betaine',
  'glucoside de décyle': 'Decyl Glucoside', 'glucoside de coco': 'Coco-Glucoside',
  'glucoside de lauryle': 'Lauryl Glucoside',
  'céramide NP': 'Ceramide NP', 'céramide AP': 'Ceramide AP',
  'céramide EOP': 'Ceramide EOP', 'céramide NS': 'Ceramide NS',
  'céramide AS': 'Ceramide AS',
  'acide hyaluronique': 'Hyaluronic Acid', 'hyaluronate de sodium': 'Sodium Hyaluronate',
  'rétinol': 'Retinol', 'tocophérol': 'Tocopherol',
  'acétate de tocophéryle': 'Tocopheryl Acetate',
  'acide ascorbique': 'Ascorbic Acid',
  'phénoxyéthanol': 'Phenoxyethanol', 'benzoate de sodium': 'Sodium Benzoate',
  'sorbate de potassium': 'Potassium Sorbate', 'acide sorbique': 'Sorbic Acid',
  'acide benzoïque': 'Benzoic Acid', 'déhydroacétate de sodium': 'Sodium Dehydroacetate',
  'parabène de méthyle': 'Methylparaben', 'parabène de propyle': 'Propylparaben',
  'carbomère': 'Carbomer', 'gomme xanthane': 'Xanthan Gum',
  'gomme de guar': 'Guar Gum',
  'diméthicone': 'Dimethicone', 'cyclométhicone': 'Cyclomethicone',
  'phényl triméthicone': 'Phenyl Trimethicone', 'amodiméthicone': 'Amodimethicone',
  'acide glycolique': 'Glycolic Acid', 'acide lactique': 'Lactic Acid',
  'acide salicylique': 'Salicylic Acid', 'acide citrique': 'Citric Acid',
  'acide mandélique': 'Mandelic Acid',
  'cholestérol': 'Cholesterol', 'lécithine': 'Lecithin', 'squalane': 'Squalane',
  'triglycéride caprylique/caprique': 'Caprylic/Capric Triglyceride',
  'oxyde de zinc': 'Zinc Oxide', 'dioxyde de titane': 'Titanium Dioxide',
  'phosphate de potassium': 'Potassium Phosphate',
  'phosphate dipotassique': 'Dipotassium Phosphate',
  'sulfate de magnésium': 'Magnesium Sulfate',
  'chlorure de sodium': 'Sodium Chloride',
  'hydroxyde de sodium': 'Sodium Hydroxide',
  'parfum': 'Parfum', 'urée': 'Urea', 'allantoïne': 'Allantoin',
  'caféine': 'Caffeine',
  'alcool benzylique': 'Benzyl Alcohol', 'alcool dénaturé': 'Alcohol Denat',
  'extrait de': 'Extract',  // generic prefix
  'huile essentielle de': 'Essential Oil',
  'huile de': 'Oil',
};

// ── 3. Auto-rating heuristics for unknown entries ─────────────────────────

/** Known safe botanical / common ingredient patterns */
const SAFE_PATTERNS = [
  /^.*extract$/i, /^.*oil$/i, /^.*butter$/i, /^.*wax$/i,
  /^.*water$/i, /^.*juice$/i, /^.*powder$/i, /^.*seed$/i,
  /^.*leaf$/i, /^.*root$/i, /^.*flower$/i, /^.*fruit$/i,
  /^.*bark$/i, /^.*stem$/i, /^.*resin$/i, /^.*gum$/i,
  /^.*protein$/i, /^.*enzyme$/i, /^.*ferment$/i,
  /^sodium\s/i, /^potassium\s/i, /^magnesium\s/i, /^calcium\s/i,
  /^zinc\s/i, /^iron\s/i, /^copper\s/i, /^aluminum\s/i,
  /^PEG-\d+/i, /^PPG-\d+/i, /^Polysorbate\s\d+/i,
  /^Steareth-\d+/i, /^Ceteareth-\d+/i, /^Laureth-\d+/i,
  /^Trideceth-\d+/i, /^Oleth-\d+/i, /^Ceteth-\d+/i,
  /^CI\s\d+/i,  // Color index
  /^Red\s\d+/i, /^Yellow\s\d+/i, /^Blue\s\d+/i, /^Green\s\d+/i,
  /^.*stearate$/i, /^.*palmitate$/i, /^.*oleate$/i,
  /^.*glucoside$/i, /^.*betaine$/i,
  /^.*oxide$/i, /^.*chloride$/i, /^.*sulfate$/i, /^.*phosphate$/i,
  /^.*carbonate$/i, /^.*hydroxide$/i, /^.*silicate$/i,
  /^.*glycol$/i, /^.*glycerin/i,
  /^Poly.*mer$/i, /^Poly.*ene$/i, /^VP\//i,
  /^.*copolymer$/i, /^.*crosspolymer$/i,
  /^.*starch$/i, /^.*cellulose$/i, /^.*dextrin$/i,
  /^Hydrogenated\s/i, /^Hydrolyzed\s/i, /^Hydroxy/i,
  /^.*clay$/i, /^.*kaolin$/i, /^.*mica$/i,
  /^Isopropyl\s/i, /^Isobutyl\s/i, /^Isostearyl\s/i,
  /^C\d+-\d+\s/i,  // Carbon chain (C12-15 Alkyl...)
  /^.*-\d+$/i,  // Numbered polymers (Polyester-4, etc.)
  /^Maltodextrin$/i, /^Dextrin$/i, /^Xylitol$/i, /^Sorbitol$/i,
  /^Paraffin$/i, /^Paraffinum\s/i, /^Petrolatum$/i,
  /^Butane$/i, /^Isobutane$/i, /^Propane$/i,
  /^Octyl/i, /^Decyl\s/i, /^Lauryl\s/i, /^Myristyl\s/i,
  /^Panthenyl\s/i, /^Ethylhexyl/i,
  /^Cera\s/i, /^Ceresin$/i,
  /^Silica$/i, /^Talc$/i, /^Titanium\s/i,
  /^.*amide$/i, /^.*amine$/i,
  /^Disteardimonium\s/i, /^Behentrimonium\s/i, /^Cetrimonium\s/i,
  /^.*methicone$/i, /^.*siloxane$/i,
  /^Propylene\sCarbonate$/i, /^Butylene\sGlycol/i,
  /^Pentylene\sGlycol/i, /^Hexylene\sGlycol/i, /^Caprylyl\sGlycol/i,
  /^.*hexanediol$/i, /^.*pentanediol$/i, /^.*butanediol$/i,
  /^Polyisobutene$/i, /^Hydrogenated\sPolyisobutene$/i,
  /^Corn\sStarch$/i, /^Rice\sStarch$/i, /^Tapioca\sStarch$/i,
  /^Alpha-Glucan/i, /^Inulin$/i,
];

/** Known warning patterns */
const WARNING_PATTERNS = [
  /^.*sulfate$/i, /^.*sulphate$/i,
  /^Alcohol\sDenat/i, /^SD\sAlcohol/i, /^Ethanol$/i,
  /^.*paraben$/i, /^Methylparaben$/i, /^Propylparaben$/i,
  /^Fragrance$/i, /^Parfum$/i, /^.*phthalate$/i,
  /^.*formaldehyde$/i, /^DMDM\sHydantoin/i,
  /^Oxybenzone$/i, /^Octinoxate$/i,
  /^.*-isomethyl\sionone/i, /^.*cinnamal/i, /^.*eugenol/i,
  /^Limonene$/i, /^Linalool$/i, /^Citronellol$/i, /^Geraniol$/i,
  /^Benzyl\s/i,
];

function autoRate(entry: CompactEntry): string | null {
  const name = entry.n;

  // Check warning patterns first
  if (WARNING_PATTERNS.some(p => p.test(name))) return 'warning';

  // Check safe patterns
  if (SAFE_PATTERNS.some(p => p.test(name))) return 'good';

  // Category-based heuristics
  switch (entry.c) {
    case 'botanical': return 'good';
    case 'humectant': return 'good';
    case 'silicone': return 'good';
    case 'emollient': return 'good';
    case 'preservative': return 'warning';
    case 'fragrance': return 'warning';
    case 'uv_filter': return 'warning';
    case 'other':
    case 'active':
    case 'surfactant':
    case 'emulsifier':
    case 'additive': {
      // Valid-looking INCI names
      if (
        name.length >= 4 && name.length <= 60 &&
        !/^\d/.test(name) &&                    // Doesn't start with digit
        name.split(' ').length <= 6              // Not too many words
      ) {
        return 'good';
      }
      return null;
    }
    default: return null;
  }
}

// ── 4. Main cleanup logic ─────────────────────────────────────────────────

function cleanupCosing() {
  const filePath = path.resolve('src/data/cosing-compiled.json');
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as CompactEntry[];

  const beforeTotal = raw.length;
  const beforeUnknown = raw.filter(e => e.r === 'unknown').length;

  console.log(`\n📊 COSING Database Cleanup v2`);
  console.log(`   Total entries: ${beforeTotal.toLocaleString()}`);
  console.log(`   Unknown: ${beforeUnknown.toLocaleString()} (${(beforeUnknown / beforeTotal * 100).toFixed(1)}%)\n`);

  // Phase 1: Build deaccented index of known ingredients
  const knownByDeaccent = new Map<string, CompactEntry>();
  const knownByLower = new Map<string, CompactEntry>();
  for (const entry of raw) {
    if (entry.r !== 'unknown') {
      const deacc = deaccent(entry.n.toLowerCase());
      if (!knownByDeaccent.has(deacc)) knownByDeaccent.set(deacc, entry);
      const lower = entry.n.toLowerCase();
      if (!knownByLower.has(lower)) knownByLower.set(lower, entry);
      // Also index aliases
      for (const alias of (entry.a || [])) {
        const aliasDeacc = deaccent(alias.toLowerCase());
        if (!knownByDeaccent.has(aliasDeacc)) knownByDeaccent.set(aliasDeacc, entry);
        const aliasLower = alias.toLowerCase();
        if (!knownByLower.has(aliasLower)) knownByLower.set(aliasLower, entry);
      }
    }
  }
  console.log(`   Known index: ${knownByLower.size.toLocaleString()} (lower), ${knownByDeaccent.size.toLocaleString()} (deaccented)`);

  // Phase 2: Process entries
  const kept: CompactEntry[] = [];
  const seenLower = new Set<string>();
  let removedGarbage = 0;
  let resolvedAlias = 0;
  let removedDupes = 0;
  let addedAliases = 0;
  let autoRated = 0;
  let autoRatedByRating: Record<string, number> = {};

  for (const entry of raw) {
    const name = entry.n.trim();

    // ── Garbage removal ──
    if (isGarbage(name)) {
      removedGarbage++;
      continue;
    }

    // ── Deduplicate by lowercase ──
    const lowerName = name.toLowerCase();
    const deaccName = deaccent(lowerName);

    if (entry.r === 'unknown') {
      // ── Try French alias map ──
      const englishName = FRENCH_TO_ENGLISH[lowerName] || FRENCH_TO_ENGLISH[deaccName];
      if (englishName !== undefined) {
        if (englishName === null) { removedGarbage++; continue; } // null = skip
        const knownEntry = knownByLower.get(englishName.toLowerCase()) || knownByDeaccent.get(deaccent(englishName.toLowerCase()));
        if (knownEntry && !knownEntry.a.includes(name)) {
          knownEntry.a.push(name);
          addedAliases++;
        }
        resolvedAlias++;
        continue;
      }

      // ── Try deaccented match to known ingredient ──
      const knownMatch = knownByDeaccent.get(deaccName) || knownByLower.get(lowerName);
      if (knownMatch) {
        if (!knownMatch.a.includes(name)) {
          knownMatch.a.push(name);
          addedAliases++;
        }
        resolvedAlias++;
        continue;
      }
    }

    // ── Deduplicate ──
    if (seenLower.has(lowerName)) {
      removedDupes++;
      continue;
    }
    seenLower.add(lowerName);

    // ── Auto-rate unknown entries ──
    if (entry.r === 'unknown') {
      const newRating = autoRate(entry);
      if (newRating) {
        entry.r = newRating;
        autoRated++;
        autoRatedByRating[newRating] = (autoRatedByRating[newRating] || 0) + 1;
      }
    }

    kept.push(entry);
  }

  // Phase 3: Report
  const unknownAfter = kept.filter(e => e.r === 'unknown').length;

  console.log(`\n📋 Cleanup Results:`);
  console.log(`   Garbage removed:         ${removedGarbage.toLocaleString()}`);
  console.log(`   Aliases resolved:        ${resolvedAlias.toLocaleString()}`);
  console.log(`   Aliases added to known:  ${addedAliases.toLocaleString()}`);
  console.log(`   Duplicates removed:      ${removedDupes.toLocaleString()}`);
  console.log(`   Auto-rated:              ${autoRated.toLocaleString()}`);
  if (autoRatedByRating['good']) console.log(`     → good:    ${autoRatedByRating['good'].toLocaleString()}`);
  if (autoRatedByRating['warning']) console.log(`     → warning: ${autoRatedByRating['warning'].toLocaleString()}`);
  console.log('');
  console.log(`   BEFORE: ${beforeTotal.toLocaleString()} entries (${beforeUnknown.toLocaleString()} unknown, ${(beforeUnknown / beforeTotal * 100).toFixed(1)}%)`);
  console.log(`   AFTER:  ${kept.length.toLocaleString()} entries (${unknownAfter.toLocaleString()} unknown, ${(unknownAfter / kept.length * 100).toFixed(1)}%)`);
  console.log(`   Removed: ${(beforeTotal - kept.length).toLocaleString()} entries`);
  console.log('');

  // Phase 4: Save
  fs.writeFileSync(filePath, JSON.stringify(kept, null, 0));
  console.log(`✅ Saved to ${filePath}`);

  // Verify
  const verify = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  console.log(`✅ Verified: ${verify.length.toLocaleString()} entries`);

  // Category breakdown of remaining unknowns
  const remaining = kept.filter(e => e.r === 'unknown');
  if (remaining.length > 0) {
    const byCat: Record<string, number> = {};
    remaining.forEach(e => { byCat[e.c] = (byCat[e.c] || 0) + 1; });
    console.log(`\n📊 Remaining unknown by category:`);
    Object.entries(byCat).sort((a, b) => b[1] - a[1]).forEach(([cat, count]) => {
      console.log(`   ${cat}: ${count.toLocaleString()}`);
    });
  }
}

cleanupCosing();
