/**
 * Entity Extractor for Spirit AI Expert System.
 *
 * Extracts ingredient names, product types, and skin concerns from user questions.
 * Uses cosingResolver search for ingredient matching plus the knowledge overlay
 * for canonical names.
 *
 * Design notes:
 * - Vitamin shortcuts ("витамин с", "vit c", "вит. е") are collapsed BEFORE
 *   tokenization so the single-letter token never gets filtered out.
 * - Russian dictionary matching supports declined forms via stem prefixes.
 * - Fuzzy matching uses real Damerau-Levenshtein edit distance.
 * - `canonicalTerms` carries clean English names that match knowledge-overlay
 *   keys even when COSING only knows a chemical synonym.
 */

import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { searchIngredientFuzzy, findIngredientByName } from '../cosingResolver';
import { RU_TO_EN_INGREDIENT, RU_STEMS } from '../ruIngredientNames';

export interface ExtractedEntities {
  ingredients: IngredientDBEntry[];
  productTypes: string[];
  concerns: string[];
  rawIngredientTerms: string[]; // original terms from question (for display)
  /** Clean canonical (English/overlay-key) terms resolved from the question. */
  canonicalTerms?: string[];
  rawQuestion?: string; // original (trimmed) question text
}

// ─── Known product types (RU + EN) ─────────────────────────────────────────────
const PRODUCT_TYPES: Record<string, string> = {
  // Russian
  крем: 'cream',
  сыворотка: 'serum',
  серум: 'serum',
  тоник: 'toner',
  тонер: 'toner',
  гель: 'gel',
  лосьон: 'lotion',
  маска: 'mask',
  скраб: 'scrub',
  пилинг: 'peel',
  пенка: 'cleanser',
  мыло: 'soap',
  шампунь: 'shampoo',
  бальзам: 'balm',
  кондиционер: 'conditioner',
  масло: 'oil',
  спрей: 'spray',
  эссенция: 'essence',
  увлажняющ: 'moisturizer',
  солнцезащит: 'sunscreen',
  // English
  cream: 'cream',
  serum: 'serum',
  toner: 'toner',
  gel: 'gel',
  lotion: 'lotion',
  mask: 'mask',
  scrub: 'scrub',
  peel: 'peel',
  cleanser: 'cleanser',
  shampoo: 'shampoo',
  conditioner: 'conditioner',
  balm: 'balm',
  oil: 'oil',
  spray: 'spray',
  essence: 'essence',
  moisturizer: 'moisturizer',
  moisturiser: 'moisturizer',
  sunscreen: 'sunscreen',
  spf: 'spf',
};

// ─── Known skin types / concerns (RU + EN) ──────────────────────────────────────
const SKIN_CONCERNS: Record<string, string> = {
  // Russian
  жирная: 'oily',
  сухая: 'dry',
  чувствительная: 'sensitive',
  комбинированная: 'combination',
  нормальная: 'normal',
  акне: 'acne',
  прыщи: 'acne',
  угри: 'acne',
  пигментация: 'hyperpigmentation',
  пятна: 'hyperpigmentation',
  морщины: 'wrinkles',
  старение: 'aging',
  омоложение: 'anti-aging',
  покраснения: 'redness',
  раздражение: 'irritation',
  обезвоженная: 'dehydrated',
  тусклая: 'dull',
  поры: 'pores',
  'черные точки': 'blackheads',
  купероз: 'couperose',
  розацеа: 'rosacea',
  // English
  oily: 'oily',
  dry: 'dry',
  sensitive: 'sensitive',
  combination: 'combination',
  normal: 'normal',
  acne: 'acne',
  breakout: 'acne',
  pimple: 'acne',
  hyperpigmentation: 'hyperpigmentation',
  'dark spots': 'hyperpigmentation',
  wrinkles: 'wrinkles',
  aging: 'aging',
  'anti-aging': 'anti-aging',
  redness: 'redness',
  irritation: 'irritation',
  dehydrated: 'dehydrated',
  dull: 'dull',
  pores: 'pores',
  blackheads: 'blackheads',
  couperose: 'couperose',
  rosacea: 'rosacea',
};

// Russian → INCI dictionaries (RU_TO_EN_INGREDIENT, RU_STEMS) live in
// ../ruIngredientNames so the global search can reuse them.

// ─── Common "stopwords" to ignore when searching for ingredients ─────────────────
const STOPWORDS = new Set([
  'что',
  'это',
  'такой',
  'такая',
  'такое',
  'как',
  'где',
  'когда',
  'зачем',
  'почему',
  'можно',
  'нужно',
  'ли',
  'или',
  'и',
  'а',
  'но',
  'в',
  'на',
  'для',
  'от',
  'по',
  'из',
  'к',
  'о',
  'об',
  'при',
  'до',
  'после',
  'чем',
  'чего',
  'чему',
  'чем',
  'меня',
  'мне',
  'тебе',
  'тебя',
  'правильно',
  'лучше',
  'хочу',
  'стоит',
  'поможет',
  'подойдет',
  'подойдёт',
  'использовать',
  'использования',
  'пользоваться',
  'наносить',
  'применять',
  'уход',
  'ухода',
  'рутина',
  'рутину',
  'рутины',
  'косметик',
  'косметика',
  'кожа',
  'кожи',
  'кожу',
  'лицо',
  'лица',
  'лицу',
  'начать',
  'ввести',
  'вводить',
  'выбрать',
  'сделать',
  'собственно',
  'вред',
  'польза',
  'работает',
  'делать',
  'сжечь',
  'ожог',
  'различие',
  'разница',
  'отличаются',
  'отличие',
  'the',
  'a',
  'an',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'have',
  'has',
  'had',
  'do',
  'does',
  'did',
  'will',
  'would',
  'could',
  'should',
  'may',
  'might',
  'shall',
  'can',
  'need',
  'dare',
  'ought',
  'what',
  'which',
  'who',
  'whom',
  'whose',
  'where',
  'when',
  'how',
  'why',
  'in',
  'on',
  'at',
  'to',
  'for',
  'of',
  'with',
  'by',
  'from',
  'about',
  'and',
  'or',
  'but',
  'not',
  'no',
  'nor',
  'so',
  'yet',
  'both',
  'either',
  'my',
  'your',
  'his',
  'her',
  'its',
  'our',
  'their',
  'me',
  'you',
  'him',
  'us',
  'them',
  'this',
  'that',
  'these',
  'those',
  'some',
  'any',
  'all',
  'each',
  'tell',
  'show',
  'give',
  'find',
  'search',
  'list',
  'describe',
  'explain',
  'use',
  'using',
  'apply',
  'start',
  'skin',
  'face',
  'routine',
  'care',
  'расскажи',
  'опиши',
  'найди',
  'покажи',
  'помоги',
  'подскажи',
  'могу',
  'моё',
  'моя',
  'мой',
  'мои',
  'моей',
  'своей',
  'очень',
  'довольно',
  'немного',
  'много',
  'мало',
]);

/**
 * Abbreviation patterns for common cosmetic ingredient acronyms.
 * Maps short forms to full ingredient names for proper matching.
 */
const ABBREVIATION_PATTERNS: Array<[RegExp, string]> = [
  [/\bsls\b/gi, 'sodium lauryl sulfate'],
  [/\bsles\b/gi, 'sodium laureth sulfate'],
  [/\baha\b/gi, 'aha acids'],
  [/\bbha\b/gi, 'salicylic acid'],
  [/\bpha\b/gi, 'gluconolactone'],
  [/\bspf\b/gi, 'sunscreen filters'],
  [/\buv\b/gi, 'uv filters'],
  [/\buvb\b/gi, 'uvb filters'],
  [/\buva\b/gi, 'uva filters'],
  [/\bq10\b/gi, 'ubiquinone'],
  [/\bcoq10\b/gi, 'ubiquinone'],
  [/\begcg\b/gi, 'green tea extract'],
  [/\bnmf\b/gi, 'natural moisturizing factor'],
  [/\btea\s+tree\b/gi, 'tea tree oil'],
  [/\bvit\s*c\b/gi, 'vitamin c'],
  [/\bvit\s*e\b/gi, 'vitamin e'],
  [/\bvit\s*a\b/gi, 'vitamin a'],
  [/\bvit\s*b3\b/gi, 'niacinamide'],
  [/\bvit\s*b5\b/gi, 'panthenol'],
];

/**
 * Vitamin / short-token shortcuts collapsed before tokenization.
 * Handles RU Cyrillic "с" and Latin "c" interchangeably.
 */
const VITAMIN_PATTERNS: Array<[RegExp, string]> = [
  [/(витамин|вит\.?|vitamin|vit\.?)\s*[cс]\b/gi, 'vitamin c'],
  [/(витамин|вит\.?|vitamin|vit\.?)\s*[eе]\b/gi, 'vitamin e'],
  [/(витамин|вит\.?|vitamin|vit\.?)\s*[aа]\b/gi, 'vitamin a'],
  [/(витамин|вит\.?|vitamin|vit\.?)\s*[bв]\s*[33]\b/gi, 'niacinamide'],
  [/(витамин|вит\.?|vitamin|vit\.?)\s*[bв]\s*[55]\b/gi, 'panthenol'],
  [/(витамин|вит\.?|vitamin|vit\.?)\s*[bв]\s*[77]\b/gi, 'biotin'],
  [/l-?аскорбиновой|l-?аскорбиновая|l-?ascorbic/gi, 'l-ascorbic acid'],
];

/**
 * Vitamin group patterns - these are category queries, not specific ingredients.
 * Returns a special token that the response builder can handle as a category search.
 */
const VITAMIN_GROUP_PATTERNS: Array<[RegExp, string]> = [
  [/витамины\s+группы\s*[bвб]/gi, '@@vitamin_group_b@@'],
  [/витамины\s+группы\s*[aа]/gi, '@@vitamin_group_a@@'],
  [/vitamin\s+b\s+group/i, '@@vitamin_group_b@@'],
  [/vitamin\s+a\s+group/i, '@@vitamin_group_a@@'],
  [/b\s+vitamins?/i, '@@vitamin_group_b@@'],
  [/a\s+vitamins?/i, '@@vitamin_group_a@@'],
];

/** Basic text normalization: ё→е, punctuation, whitespace. */
function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[?!,.;:()«»"'`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Apply abbreviation patterns before normalization. */
function applyAbbreviations(text: string): string {
  let out = text;
  for (const [re, replacement] of ABBREVIATION_PATTERNS) {
    out = out.replace(re, replacement);
  }
  return out;
}

/** Collapse vitamin shortcuts before tokenization. */
function applyVitaminShortcuts(qLower: string): string {
  let out = qLower;
  for (const [re, replacement] of VITAMIN_PATTERNS) {
    out = out.replace(re, replacement);
  }
  // Also apply vitamin group patterns
  for (const [re, replacement] of VITAMIN_GROUP_PATTERNS) {
    out = out.replace(re, replacement);
  }
  return out;
}

/**
 * Extract entities from a user question.
 */
export async function extractEntities(question: string): Promise<ExtractedEntities> {
  const q = question.trim();
  // Apply abbreviations BEFORE normalization so SLS, AHA, etc. are expanded
  const qExpanded = applyAbbreviations(q);
  const qLower = normalizeText(qExpanded);

  // 0. Check for vitamin group tokens BEFORE ingredient extraction
  // These are category queries, not specific ingredients
  const vitaminGroupTokens: string[] = [];
  for (const [re, token] of VITAMIN_GROUP_PATTERNS) {
    if (re.test(qLower)) {
      vitaminGroupTokens.push(token);
    }
  }

  // 1. Extract product types
  const productTypes = extractProductTypes(qLower);

  // 2. Extract skin concerns
  const concerns = extractConcerns(qLower);

  // 3. Extract ingredient names (async — uses COSING fuzzy search)
  const { ingredients, rawIngredientTerms, canonicalTerms } = await extractIngredients(qLower);

  // If we found vitamin group tokens, add them to rawIngredientTerms
  // so the response builder can detect them
  const allRawTerms = [...rawIngredientTerms, ...vitaminGroupTokens];

  return {
    ingredients,
    productTypes,
    concerns,
    rawIngredientTerms: allRawTerms,
    canonicalTerms,
    rawQuestion: qExpanded,
  };
}

// ─── Concern stems (Russian declensions / EN) ──────────────────────────────────
// Matched as substrings so we catch declined forms ("прыщей", "сухой", "жирная").
const CONCERN_STEMS: Array<[string, string]> = [
  ['прыщ', 'acne'],
  ['угр', 'acne'],
  ['акне', 'acne'],
  ['высыпан', 'acne'],
  ['жирн', 'oily'],
  ['себум', 'oily'],
  ['жирност', 'oily'],
  ['сух', 'dry'],
  ['шелуш', 'dry'],
  ['стянут', 'dry'],
  ['обезвож', 'dehydrated'],
  ['чувствительн', 'sensitive'],
  ['реактивн', 'sensitive'],
  ['комбинир', 'combination'],
  ['смешанн', 'combination'],
  ['пигмент', 'hyperpigmentation'],
  ['пятн', 'hyperpigmentation'],
  ['морщин', 'wrinkles'],
  ['старен', 'aging'],
  ['омолож', 'aging'],
  ['возрастн', 'aging'],
  ['анти-эйдж', 'anti-aging'],
  ['антиэйдж', 'anti-aging'],
  ['anti-age', 'anti-aging'],
  ['покрасн', 'redness'],
  ['раздраж', 'irritation'],
  ['тускл', 'dull'],
  ['расширенн', 'pores'],
  ['черн', 'blackheads'],
  ['чёрн', 'blackheads'],
  ['купероз', 'couperose'],
  ['розацеа', 'rosacea'],
  ['розаце', 'rosacea'],
  ['увлажн', 'dehydrated'],
];

function extractProductTypes(qLower: string): string[] {
  const found: string[] = [];
  for (const [term, type] of Object.entries(PRODUCT_TYPES)) {
    if (qLower.includes(term) && !found.includes(type)) {
      found.push(type);
    }
  }
  return found;
}

function extractConcerns(qLower: string): string[] {
  const found: string[] = [];
  // Check multi-word terms first, then single words
  const sortedTerms = Object.keys(SKIN_CONCERNS).sort((a, b) => b.length - a.length);
  for (const term of sortedTerms) {
    if (qLower.includes(term)) {
      const concern = SKIN_CONCERNS[term];
      if (!found.includes(concern)) {
        found.push(concern);
      }
    }
  }
  // Stem matching for Russian declensions
  for (const [stem, concern] of CONCERN_STEMS) {
    if (qLower.includes(stem) && !found.includes(concern)) {
      found.push(concern);
    }
  }
  return found;
}

/** Translate an exact Russian term/phrase via the dictionary. */
function translateRuTerm(term: string): string | null {
  return RU_TO_EN_INGREDIENT[term] ?? null;
}

/** Translate a Russian word via stem prefixes (declined forms). */
function translateRuStem(word: string): string | null {
  for (const [stem, en] of RU_STEMS) {
    if (word.startsWith(stem)) return en;
  }
  return null;
}

/**
 * Resolve a canonical (English) term to a COSING entry.
 * Prefers exact lookup, falls back to fuzzy search with strict validation.
 */
async function resolveCosing(term: string): Promise<IngredientDBEntry | null> {
  try {
    const exact = await findIngredientByName(term);
    if (exact && isPlausibleMatch(term, exact)) return exact;
    const results = await searchIngredientFuzzy(term, 5);
    for (const r of results) {
      if (isPlausibleMatch(term, r)) return r;
    }
  } catch {
    /* COSING not loaded */
  }
  return null;
}

/**
 * Validate a COSING candidate against the searched term.
 * Rejects chemical synonyms (query "salicylic acid" vs "Benzoic acid, 2-hydroxy-")
 * unless the entry's aliases explicitly mention the term.
 */
function isPlausibleMatch(term: string, entry: IngredientDBEntry): boolean {
  const name = entry.name.toLowerCase();
  if (name === term || name.includes(term) || term.includes(name)) return true;
  if (entry.aliases.some((a) => a.toLowerCase().includes(term) || term.includes(a.toLowerCase()))) {
    return true;
  }
  return false;
}

/**
 * Extract ingredient names by trying n-gram combinations, RU translations,
 * and fuzzy matching with real edit distance.
 */
async function extractIngredients(qLower: string): Promise<{
  ingredients: IngredientDBEntry[];
  rawIngredientTerms: string[];
  canonicalTerms: string[];
}> {
  // Collapse vitamin shortcuts first so "витамин с" survives tokenization
  const prepared = applyVitaminShortcuts(qLower);

  // Tokens for n-gram search: drop stopwords but keep anything >= 2 chars
  const words = prepared
    .split(/\s+/)
    .map((w) => w.replace(/[-−–—]/g, '-'))
    .filter((w) => w.length > 0);
  const searchWords = words.filter(
    (w) => (w.length >= 2 || /[a-z0-9]/i.test(w)) && !STOPWORDS.has(w),
  );

  if (searchWords.length === 0) {
    return { ingredients: [], rawIngredientTerms: [], canonicalTerms: [] };
  }

  const found: IngredientDBEntry[] = [];
  const rawTerms: string[] = [];
  const canonicalTerms: string[] = [];
  const usedIndices = new Set<number>();

  const pushResult = (
    entry: IngredientDBEntry | null,
    rawTerm: string,
    canonical: string | null,
    range: number[],
  ) => {
    if (canonical && !canonicalTerms.includes(canonical)) canonicalTerms.push(canonical);
    if (!rawTerms.includes(rawTerm)) rawTerms.push(rawTerm);
    if (entry && !found.some((f) => f.name === entry.name)) found.push(entry);
    range.forEach((idx) => usedIndices.add(idx));
  };

  // ── Step 0: full-phrase dictionary lookup on the ORIGINAL prepared text ──
  // (multi-word RU names before stopword removal already happened, so also
  //  scan the raw prepared string for dictionary phrases)
  const phraseHits: string[] = [];
  const dictKeys = Object.keys(RU_TO_EN_INGREDIENT).sort((a, b) => b.length - a.length);
  let scanned = prepared;
  // Word-boundary matcher that works for Cyrillic too (JS \b is ASCII-only)
  const boundaryRe = (escaped: string) =>
    new RegExp(`(^|[^a-zа-яеё0-9])${escaped}($|[^a-zа-яеё0-9])`, 'i');
  for (const key of dictKeys) {
    if (boundaryRe(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(scanned)) {
      phraseHits.push(key);
      scanned = scanned.replace(boundaryRe(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), ' ');
    }
  }
  // Also English canonical names mentioned directly (e.g. "retinol", "hyaluronic acid")
  for (const candidate of [
    'hyaluronic acid',
    'salicylic acid',
    'glycolic acid',
    'lactic acid',
    'azelaic acid',
    'mandelic acid',
    'ferulic acid',
    'tranexamic acid',
    'kojic acid',
    'ascorbic acid',
    'l-ascorbic acid',
    'vitamin c',
    'vitamin e',
    'vitamin a',
    'niacinamide',
    'retinol',
    'retinal',
    'bakuchiol',
    'panthenol',
    'tocopherol',
    'benzoyl peroxide',
    'zinc oxide',
    'titanium dioxide',
    'squalane',
    'glycerin',
    'centella asiatica',
    'ceramide',
    'peptides',
    'copper peptide',
    'snail mucin',
    'tea tree oil',
    'coconut oil',
    'shea butter',
    'jojoba oil',
  ]) {
    if (
      boundaryRe(candidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(scanned) &&
      !phraseHits.some((p) => RU_TO_EN_INGREDIENT[p] === candidate)
    ) {
      phraseHits.push(`@@en@@${candidate}`);
    }
  }

  for (const hit of phraseHits) {
    const isEn = hit.startsWith('@@en@@');
    const phrase = isEn ? hit.slice(6) : hit;
    const canonical = isEn ? phrase : RU_TO_EN_INGREDIENT[phrase];
    if (!canonical || canonicalTerms.includes(canonical)) continue;
    const entry = await resolveCosing(canonical);
    rawTerms.push(isEn ? phrase : phrase);
    pushResult(
      entry,
      phrase,
      canonical,
      // Mark overlapping token indices as used
      searchWords
        .map((w, i) =>
          phrase.split(' ').some((pw) => w.startsWith(pw) || pw.startsWith(w)) ? i : -1,
        )
        .filter((i) => i >= 0),
    );
  }

  // ── Step 1: single-word Russian translations (exact + stems) ──
  for (let i = 0; i < searchWords.length; i++) {
    if (usedIndices.has(i)) continue;
    const word = searchWords[i];
    const translated = translateRuTerm(word) ?? translateRuStem(word);
    if (translated) {
      if (!canonicalTerms.includes(translated)) {
        const entry = await resolveCosing(translated);
        pushResult(entry, word, translated, [i]);
      } else {
        usedIndices.add(i);
      }
    }
  }

  // ── Step 2: n-gram fuzzy search for remaining words (EN names, etc.) ──
  for (let ngram = Math.min(3, searchWords.length); ngram >= 1; ngram--) {
    for (let i = 0; i <= searchWords.length - ngram; i++) {
      const range = Array.from({ length: ngram }, (_, k) => i + k);
      if (range.some((idx) => usedIndices.has(idx))) continue;

      const term = searchWords.slice(i, i + ngram).join(' ');
      if (ngram === 1 && term.length < 4) continue;
      // Skip pure Cyrillic words here — they were handled via dictionary/stems
      if (/[\u0400-\u04FF]/.test(term)) continue;

      try {
        const results = await searchIngredientFuzzy(term, 3);
        if (results.length === 0) continue;

        const best = results[0];
        const bestName = best.name.toLowerCase();

        const isGoodMatch =
          bestName.includes(term) ||
          term.includes(bestName) ||
          best.aliases.some(
            (a) => a.toLowerCase().includes(term) || term.includes(a.toLowerCase()),
          ) ||
          (term.length >= 5 && levenshteinRatio(term, bestName) >= 0.78);

        if (isGoodMatch) {
          pushResult(best, term, null, range);
        }
      } catch {
        // COSING not loaded yet — ignore
      }
    }
  }

  return { ingredients: found, rawIngredientTerms: rawTerms, canonicalTerms };
}

/**
 * Real Levenshtein distance (Wagner-Fischer, two rows).
 */
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let curr = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1, // deletion
        curr[j - 1] + 1, // insertion
        prev[j - 1] + cost, // substitution
      );
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}

/** Similarity ratio (0-1) based on real edit distance. */
function levenshteinRatio(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  // Compare against the window of the longer string for substring-ish cases
  const dist = levenshtein(a, b);
  return 1 - dist / maxLen;
}
