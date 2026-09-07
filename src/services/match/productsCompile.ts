/**
 * productsCompile.ts — pure build-time logic for the «Мэтч» product database.
 *
 * Turns raw Open Beauty Facts records (+ curated seed) into compact,
 * match-ready product entries. No I/O here: all functions take data as
 * parameters so they are unit-testable in isolation.
 *
 * Pipeline position: scripts/download-obf-products.ts (raw)
 *   → productsCompile.ts (this file)
 *   → scripts/build-products-db.ts (writes src/data/products-compiled.json)
 */

export type MatchCategoryId =
  | 'serum'
  | 'cream'
  | 'spf'
  | 'mask'
  | 'toner'
  | 'cleanser'
  | 'pads'
  | 'hair';

/** 0 = budget, 1 = mid, 2 = premium, 3 = luxury */
export type BudgetTier = 0 | 1 | 2 | 3;

export interface RawProductRecord {
  code: string;
  product_name?: string;
  generic_name?: string;
  brands?: string;
  categories_tags_en?: string[];
  ingredients_tags?: string[];
  image_url?: string;
}

export interface SeedProduct {
  id: string;
  brand: string;
  name: string;
  categories: MatchCategoryId[];
  inci: string[];
  img: string;
  spf?: number;
  tier?: BudgetTier;
}

/** Compact product entry as stored in products-compiled.json */
export interface CompactProduct {
  i: string; // id: barcode or seed slug
  b: string; // brand
  n: string; // display name
  c: MatchCategoryId[]; // matched categories, priority-ordered
  ci: string[]; // canonical INCI names (lowercase, ordered as on label)
  tr: string[]; // trait ids (see TRAIT_* sets below)
  t: BudgetTier; // budget tier from curated brand table
  img: string; // remote image URL (never bundled)
  spf?: number; // parsed SPF value when present in name
  p?: 1; // contains >=1 knowledge-overlay ingredient with pregnancySafe=false
  cf?: string[]; // concern-fit tags: union of knowledge `bestFor` across INCI
  rt?: string[]; // retailer ids where the brand is sold (plan Step 6)
  q?: number; // quality score 0..100 (plan Step 7) — gate low-quality out
  pop?: number; // popularity proxy 0..100 (retail+tier+seed) (plan Step 7)
  src: 'obf' | 'seed';
}

// ─── INCI canonization ───────────────────────────────────────────────────────

/**
 * Canonize an OBF ingredient tag ("en:niacinamide", "en:ci-77891") into a
 * lowercase lookup key ("niacinamide", "ci 77891"). Returns null for tags
 * we cannot use (non-English, empty, junk).
 */
export function canonizeObfTag(tag: string): string | null {
  if (!tag.startsWith('en:')) return null;
  const raw = tag
    .slice(3)
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (raw.length < 2) return null;
  return raw;
}

/**
 * Build variant → canonical lookup map from COSING compact entries and
 * knowledge-overlay keys. All keys are lowercase; canonical form is the
 * COSING display name lowercased.
 *
 * For every canonical name we also register loose variants, because OBF tags
 * normalize punctuation differently ("en:peg-40-..." → "peg 40 ..." while
 * COSING keeps "PEG-40 ..."; "Alcohol Denat." keeps the dot):
 *   - hyphens → spaces
 *   - dots removed
 *   - parenthetical qualifiers dropped ("Oryza Sativa (Rice) Bran Water"
 *     → "oryza sativa bran water")
 * extraAliases: curated [alias, canonical] pairs for high-frequency OBF names
 * that are not INCI ("fragrance" → "parfum").
 */
export function buildInciNameIndex(
  cosingEntries: Array<{ n: string; a?: string[] }>,
  knowledgeKeys: string[],
  extraAliases: Array<[string, string]> = [],
): Map<string, string> {
  const index = new Map<string, string>();
  const addVariant = (key: string, canonical: string) => {
    if (key.length >= 2 && !index.has(key)) index.set(key, canonical);
  };
  const addAllVariants = (key: string, canonical: string) => {
    addVariant(key, canonical);
    const noHyphens = key.replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
    if (noHyphens !== key) addVariant(noHyphens, canonical);
    const noDots = key.replace(/\./g, '').trim();
    if (noDots !== key) addVariant(noDots, canonical);
    const noParens = key.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (noParens !== key) addVariant(noParens, canonical);
    // Slash blends: "Caprylic/Capric Triglyceride" — OBF often tags only the
    // tail part ("en:capric-triglyceride").
    if (key.includes('/')) {
      const tail = key.split('/').slice(1).join(' ').trim();
      addVariant(tail, canonical);
    }
  };

  for (const e of cosingEntries) {
    const canonical = e.n.toLowerCase();
    index.set(canonical, canonical);
    addAllVariants(canonical, canonical);
    for (const alias of e.a ?? []) {
      addAllVariants(alias.toLowerCase().trim(), canonical);
    }
  }
  for (const [alias, canonical] of extraAliases) {
    addVariant(alias.toLowerCase().trim(), canonical.toLowerCase());
  }
  for (const key of knowledgeKeys) {
    const k = key.toLowerCase().trim();
    if (!index.has(k)) index.set(k, k);
  }
  return index;
}

export interface ResolvedInci {
  /** Canonical names, deduplicated, in label order. */
  matched: string[];
  /** Total usable (en:) ingredient tags on the raw product. */
  total: number;
}

/** Resolve OBF ingredient tags against the name index. Order preserved. */
export function resolveInci(tags: string[], index: Map<string, string>): ResolvedInci {
  const matched: string[] = [];
  const seen = new Set<string>();
  let total = 0;
  for (const tag of tags) {
    const key = canonizeObfTag(tag);
    if (!key) continue;
    total++;
    const canonical = index.get(key);
    if (canonical && !seen.has(canonical)) {
      seen.add(canonical);
      matched.push(canonical);
    }
  }
  return { matched, total };
}

// ─── Categorization ──────────────────────────────────────────────────────────

const OBF_CAT_MAP: Array<[string, MatchCategoryId]> = [
  ['sunscreens', 'spf'],
  // diag-obf-cats: OBF also uses these singular/legacy tags (~145 INCI-rich hits)
  ['sunscreen', 'spf'],
  ['suncare', 'spf'],
  ['in-sun-protections', 'spf'],
  ['face-masks', 'mask'],
  ['sheet-masks', 'mask'],
  ['serums', 'serum'],
  ['face-serums', 'serum'],
  ['toner', 'toner'], // singular variant seen in raw tags
  ['toners', 'toner'],
  ['face-toners', 'toner'],
  ['face-cleansers', 'cleanser'],
  ['facial-cleansers', 'cleanser'],
  ['cleansers', 'cleanser'],
  ['face-creams', 'cream'],
  ['face-moisturizers', 'cream'],
  ['moisturizers', 'cream'],
  ['hair-care', 'hair'],
  ['shampoos', 'hair'],
  ['hair-conditioners', 'hair'],
  ['hair-masks', 'hair'],
];

/** Hair products are their own match category (plan Step 7) — no longer out of scope. */
const HAIR_RE =
  /\b(shampoo|conditioner|hair mask|hairmask|scalp|hair serum|hair oil)\b|hair|saç|şampuan|sampuan|cabello|capelli|haar\b/i;

/** Face pads (peeling/toner pads) — own category (plan Step 7). */
const PADS_RE = /\b(pads?|peeling pad|toner pads?|cotton pads?)\b|пэд|пэды/i;

/** Non-face, non-hair products are out of scope for «Мэтч».
 *  Includes Turkish/Spanish/Italian/German body & hair words — OBF is
 *  heavily multilingual (diag: vücut, saç, dudak, şampuan, ampuan...).
 *  `hair` is a substring (not \b) to catch compounds like PhytoHair. */
const BODY_RE =
  /\b(body|hand|hands|foot|feet|shampoo|conditioner|shower|deodorant|scalp|beard|bath|soap|intimate|sun oil|lash|lashes|brow|nail|nails)\b|hair|vücut|saç|dudak|şampuan|sampuan|ampuan|sabun|ayak|cabello|capelli|haar\b|el kremi|tırnak|bacak/i;

/** Lip products are never in scope — hard-excluded even when a face signal
 *  (e.g. OBF `sunscreens` tag on a lip balm) would otherwise rescue them. */
const LIP_RE = /\blips?\b|dudak|ruj\b|lèvre|labial|lippen|labbra/i;

const CATEGORY_RULES: Array<{ cat: MatchCategoryId; re: RegExp }> = [
  {
    // \b is ASCII-only in JS — non-ASCII words (güneş, sérum) use plain substring.
    cat: 'spf',
    re: /\b(spf\s*:?\s*\d+|lsf\s*:?\s*\d+|sunscreen|sunblock|sun\s?(cream|milk|spray|lotion|gel|essence|serum)|solaire|sun protection|sun protect|uv protect)\b|güneş|protector solar|sonnen(creme|milch|schutz)/i,
  },
  {
    cat: 'mask',
    // `maske` as substring catches compounds (Gesichtsmaske) and Turkish
    // inflections (maskesi); maseczka is Polish for face mask.
    re: /\b(mask|masque|peel[- ]off|peeling|clay mask|sheet mask|sleeping pack|overnight mask|mascarilla|maschera|maseczka)\b|maske/i,
  },
  {
    cat: 'serum',
    re: /serum|sérum|ampoule|ampule|\bampul|concentrate|booster|elixir|essence|facial oil|face oil|\bsiero\b/i,
  },
  {
    cat: 'toner',
    re: /\b(toner|tonic|tonique|face mist|facial mist|facial lotion|face lotion|tonico|gesichtswasser)\b|\btonik\b/i,
  },
  {
    cat: 'cleanser',
    // `reinigung` as substring catches German compounds (Reinigungsgel)
    re: /\b(cleanser|cleansing|face wash|facial wash|micellar|micellaire|nettoyant|foaming|limpiador|limpiadora|detergente)\b|reinigung|temizleyici|temizleme|yüz yıkama/i,
  },
  {
    cat: 'cream',
    // cream(?!soap): "Cream Soap" bars are cleansers, not moisturisers.
    // `creme` as substring catches German compounds (Tagescreme, Nachtcreme,
    // Gesichtscreme, Augencreme) which have no word boundary before "creme".
    re: /\b(cream(?!\s+soap)|crème|crema|moisturizer|moisturiser|emulsion|gel[- ]cream|balm\b(?![^)]*lip)|day care|night care|eye (cream|contour|gel|care))\b|creme|\bkremi\b|\bkrem\b|nemlendirici/i,
  },
  {
    cat: 'pads',
    re: PADS_RE,
  },
];

/**
 * Assign match categories from product name + OBF category tags.
 * Returns priority-ordered categories (spf > mask > serum > toner > cleanser
 * > cream); empty array = out of scope (body/hair/lip) or unrecognized.
 */
export function categorizeProduct(
  productName: string,
  genericName: string,
  obfCategories: string[],
): MatchCategoryId[] {
  const text = `${productName} ${genericName}`.replace(/\s+/g, ' ').trim();
  if (LIP_RE.test(text)) return [];
  const lowerTags = obfCategories.map((c) => c.toLowerCase());
  const faceSignal =
    /\b(face|facial|visage|skin|eye|eyes|rostro|cara|gesicht)\b|yüz|cilt bakım/i.test(text) ||
    lowerTags.some((c) => c.startsWith('face') || c.startsWith('facial') || c === 'sunscreens');
  // Hair is its own category (not out of scope) when there's no face signal.
  if (HAIR_RE.test(text) && !faceSignal) return ['hair'];
  if (BODY_RE.test(text) && !faceSignal) return [];

  const result: MatchCategoryId[] = [];
  for (const { cat, re } of CATEGORY_RULES) {
    if (re.test(text)) result.push(cat);
  }
  for (const [obfCat, cat] of OBF_CAT_MAP) {
    if (lowerTags.includes(obfCat) && !result.includes(cat)) result.push(cat);
  }
  return result;
}

/** Parse SPF value from product name (SPF or German LSF). Undefined when absent/implausible. */
export function parseSpf(text: string): number | undefined {
  const m = /(?:spf|lsf)\s*:?\s*(\d{1,3})/i.exec(text);
  if (!m) return undefined;
  const v = Number(m[1]);
  return v >= 2 && v <= 100 ? v : undefined;
}

// ─── Traits ──────────────────────────────────────────────────────────────────

const FRAGRANCE_TERMS = new Set([
  'parfum',
  'fragrance',
  'aroma',
  'perfume',
  'limonene',
  'linalool',
  'citronellol',
  'geraniol',
  'citral',
  'eugenol',
  'coumarin',
  'hexyl cinnamal',
  'amyl cinnamal',
  'benzyl benzoate',
  'benzyl cinnamate',
  'benzyl salicylate',
  'farnesol',
  'isoeugenol',
  'cinnamal',
  'cinnamyl alcohol',
  'alpha-isomethyl ionone',
  'hydroxycitronellal',
]);

const ALCOHOL_TERMS = new Set([
  'alcohol',
  'alcohol denat.',
  'alcohol denat',
  'sd alcohol',
  'sd alcohol 39-c',
  'sd alcohol 40',
  'sd alcohol 40-b',
  'isopropyl alcohol',
  'ethanol',
  'ethyl alcohol',
  'denatured alcohol',
]);

const SLS_TERMS = new Set([
  'sodium lauryl sulfate',
  'sodium laureth sulfate',
  'ammonium lauryl sulfate',
  'ammonium laureth sulfate',
  'sodium lauryl sulphate',
  'sodium laureth sulphate',
]);

const SILICONE_TERMS = new Set([
  'dimethicone',
  'cyclopentasiloxane',
  'cyclohexasiloxane',
  'cyclomethicone',
  'cyclotetrasiloxane',
  'dimethiconol',
  'amodimethicone',
  'trimethicone',
  'phenyl trimethicone',
  'dimethicone crosspolymer',
  'polydimethylsiloxane',
]);

const ESSENTIAL_OIL_TERMS = new Set([
  'lavandula angustifolia oil',
  'lavender oil',
  'citrus limon peel oil',
  'citrus aurantium dulcis peel oil',
  'citrus aurantium bergamia fruit oil',
  'citrus paradisi peel oil',
  'eucalyptus globulus leaf oil',
  'melaleuca alternifolia leaf oil',
  'mentha piperita oil',
  'rosmarinus officinalis leaf oil',
  'pelargonium graveolens oil',
  'cananga odorata flower oil',
  'ocimum basilicum oil',
  'menthol',
  'camphor',
]);

/** Silicone suffix heuristic: last word ends with -cone/-conol/-xane. */
const SILICONE_SUFFIX_RE = /(cone|conol|xane)$/;

/** Conservative list of Malassezia (fungal acne) feeding ingredients:
 *  C11+ fatty acids/esters, triglycerides, oleic-rich oils, polysorbates
 *  and sorbitan esters. Heuristic, not a medical claim. */
const FUNGAL_ACNE_TERMS = new Set([
  'stearic acid',
  'palmitic acid',
  'myristic acid',
  'lauric acid',
  'oleic acid',
  'linoleic acid',
  'isopropyl myristate',
  'isopropyl palmitate',
  'isopropyl stearate',
  'isopropyl isostearate',
  'ethylhexyl palmitate',
  'ethylhexyl stearate',
  'decyl oleate',
  'glyceryl stearate',
  'glyceryl stearate se',
  'peg-100 stearate',
  'polysorbate 20',
  'polysorbate 40',
  'polysorbate 60',
  'polysorbate 80',
  'sorbitan stearate',
  'sorbitan oleate',
  'sorbitan laurate',
  'sorbitan palmitate',
  'sorbitan sesquioleate',
  'olea europaea (olive) fruit oil',
  'olea europaea fruit oil',
  'cocos nucifera (coconut) oil',
  'cocos nucifera oil',
]);

/** Ester suffix heuristic: *myristate/*palmitate/*stearate/*oleate/*laurate. */
const FUNGAL_ESTER_RE = /(myristate|palmitate|stearate|oleate|laurate)$/;

/** Metal/amine soaps (sodium stearate...) are not fungal acne triggers. */
const FUNGAL_EXCLUDE_RE = /^(sodium|potassium|ammonium|triethanolamine)\b/;

/** Animal-derived markers (incl. bee products) — absence = vegan-friendly.
 *  Ferments (galactomyces, bifida) are microbial and stay vegan. */
const ANIMAL_DERIVED_TERMS = new Set([
  'snail secretion filtrate',
  'honey extract',
  'mel',
  'mel extract',
  'royal jelly',
  'royal jelly extract',
  'propolis extract',
  'propolis wax',
  'beeswax',
  'cera alba',
  'collagen',
  'hydrolyzed collagen',
  'soluble collagen',
  'elastin',
  'hydrolyzed elastin',
  'milk protein',
  'hydrolyzed milk protein',
  'lactose',
  'lanolin',
  'keratin',
  'hydrolyzed keratin',
  'silk powder',
  'hydrolyzed silk',
]);

export interface TraitContext {
  /** Comedogenic index 0-5 for a canonical name, null when unknown. */
  comedogenicOf: (name: string) => number | null;
  /** UV filter type for a canonical name, null when not a UV filter. */
  uvTypeOf: (name: string) => 'mineral' | 'chemical' | null;
}

/**
 * Derive deterministic trait flags from the canonical INCI list.
 * Traits are only asserted when they are checkable facts of the formula.
 */
export function extractTraits(canonicalInci: string[], ctx: TraitContext): string[] {
  const traits: string[] = [];

  const hasAny = (set: Set<string>) => canonicalInci.some((n) => set.has(n));
  const hasSilicone =
    hasAny(SILICONE_TERMS) ||
    canonicalInci.some((n) => SILICONE_SUFFIX_RE.test(n.split(' ').pop() ?? ''));

  if (!hasAny(FRAGRANCE_TERMS)) traits.push('no-fragrance');
  if (!hasAny(ALCOHOL_TERMS)) traits.push('no-alcohol');
  if (!hasAny(SLS_TERMS)) traits.push('no-sls');
  if (!hasSilicone) traits.push('no-silicones');
  if (!hasAny(ESSENTIAL_OIL_TERMS)) traits.push('no-essential-oils');
  if (canonicalInci.some((n) => (ctx.comedogenicOf(n) ?? 0) >= 3)) traits.push('comedo-risk');
  const hasFungalTrigger = canonicalInci.some(
    (n) =>
      FUNGAL_ACNE_TERMS.has(n) ||
      /triglyceride$/.test(n) ||
      (FUNGAL_ESTER_RE.test(n) && !FUNGAL_EXCLUDE_RE.test(n)),
  );
  if (hasFungalTrigger) traits.push('fungal-acne-risk');
  if (!canonicalInci.some((n) => ANIMAL_DERIVED_TERMS.has(n))) traits.push('vegan-friendly');

  const uvTypes = canonicalInci
    .map((n) => ctx.uvTypeOf(n))
    .filter((t): t is 'mineral' | 'chemical' => t !== null);
  if (uvTypes.length > 0) {
    const mineral = uvTypes.filter((t) => t === 'mineral').length;
    if (mineral === uvTypes.length) traits.push('mineral-filters');
    else if (mineral === 0) traits.push('chemical-filters');
    else traits.push('mixed-filters');
  }

  return traits;
}

// ─── Budget tiers ────────────────────────────────────────────────────────────

/**
 * Map a brand string (possibly multi-brand "Nivea, Nivea Sun") to a curated
 * budget tier. Unknown brands default to 1 (mid) — the honest middle.
 */
export function tierForBrand(brand: string, tiers: Record<string, BudgetTier>): BudgetTier {
  const variants = brand
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const v of variants) {
    for (const [key, tier] of Object.entries(tiers)) {
      if (v === key || v.includes(key)) return tier;
    }
  }
  return 1;
}

/** Retailer ids where the brand is sold (substring match, plan Step 6). */
export function retailersForBrand(
  brand: string,
  retailers: Record<string, string[]>,
): string[] {
  const lower = brand.toLowerCase();
  const out = new Set<string>();
  for (const [key, ids] of Object.entries(retailers)) {
    if (key.startsWith('_')) continue;
    if (lower.includes(key)) for (const id of ids) out.add(id);
  }
  return [...out];
}

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

/** Quality score 0..100 from safety traits + INCI richness (plan Step 7).
 *  Recalibrated so the scale actually spreads: a clean, label-complete formula
 *  scores high; red-flag combos (comedogenic + fungal + fragrance) fall below
 *  the gate and are never recommended. */
export function computeQuality(tr: string[], ci: string[]): number {
  let q = 40;
  if (tr.includes('no-fragrance')) q += 12;
  if (tr.includes('no-alcohol')) q += 10;
  if (tr.includes('no-sls')) q += 8;
  if (tr.includes('no-essential-oils')) q += 8;
  if (tr.includes('comedo-risk')) q -= 20;
  if (tr.includes('fungal-acne-risk')) q -= 15;
  q += Math.min(10, ci.length); // richer, label-accurate INCI = more trustworthy
  return clamp(q);
}

/** Popularity proxy 0..100: retail presence + brand tier + curated seed (plan Step 7). */
export function computePopularity(
  rt: string[] | undefined,
  tier: BudgetTier,
  isSeed: boolean,
): number {
  const tierBase = [20, 40, 60, 70][tier] ?? 40;
  let pop = tierBase;
  if (rt && rt.length > 0) pop += 20 + 5 * rt.length;
  if (isSeed) pop += 15; // curated bestsellers
  return clamp(pop);
}
