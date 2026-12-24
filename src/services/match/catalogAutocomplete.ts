/**
 * catalogAutocomplete.ts — fast, typo-tolerant, cross-script live autocomplete
 * over the local Match product catalog (`products-compiled.json`, ~1,400 items).
 *
 * Handles:
 *  • Exact & prefix brand/product matches (STRICTLY highest priority — fuzzy
 *    matching never pollutes or outranks exact queries).
 *  • Russian ↔ Latin transliteration (`селемакс` / `цераве` / `косркс`).
 *  • Russian `е` ↔ `ё` normalization & diacritics stripping (`L'Oréal` → `loreal`).
 *  • Cross-script phonetic folding (`Celimax` = `Celemax` = `селемакс` =
 *    `силимакс` = `целимакс` → identical phonetic skeleton `silimaks`).
 *  • Damerau-Levenshtein typo tolerance (transpositions, insertions, deletions,
 *    substitutions) with length-scaled thresholds to avoid short-word noise.
 *  • Mistyped RU ↔ EN keyboard layout fallback (`судшьфч` → `celimax`).
 */
import type { MatchProduct } from './types';
import { isNonCareProduct } from './productsCompile';
import { ruToLatin } from './query/transliterate';

export type AutocompleteMatchKind = 'exact' | 'prefix' | 'translit' | 'fuzzy';

export interface AutocompleteSuggestion {
  product: MatchProduct;
  score: number;
  matchedBy: AutocompleteMatchKind;
}

interface IndexedProduct {
  product: MatchProduct;
  brandNorm: string;
  nameNorm: string;
  fullNorm: string;
  rawTokens: string[];
  latinTokens: string[];
  phoneticTokens: string[];
  phoneticCompact: string;
  fullCompact: string;
  qualityBoost: number;
}

export interface CatalogSearchIndex {
  items: IndexedProduct[];
}

// ── Keyboard layout swap tables (RU ЙЦУКЕН ↔ EN QWERTY) ────────────────────
const EN_KEYS = "`qwertyuiop[]asdfghjkl;'zxcvbnm,./";
const RU_KEYS = 'ёйцукенгшщзхъфывапролджэячсмитьбю.';
const EN_TO_RU = new Map<string, string>();
const RU_TO_EN = new Map<string, string>();
for (let i = 0; i < EN_KEYS.length; i++) {
  EN_TO_RU.set(EN_KEYS[i], RU_KEYS[i]);
  RU_TO_EN.set(RU_KEYS[i], EN_KEYS[i]);
}

/** Swap mistyped EN↔RU keyboard layout (e.g. `судшьфч` → `celimax`). */
export function swapKeyboardLayout(text: string): string {
  const lower = text.toLowerCase();
  const hasCyr = /[а-яё]/.test(lower);
  const map = hasCyr ? RU_TO_EN : EN_TO_RU;
  let out = '';
  for (const ch of lower) {
    out += map.get(ch) ?? ch;
  }
  return out;
}

/** Normalize common multilingual brand title abbreviations (`доктор`/`doctor` → `dr`, `сент`/`saint` → `st`). */
export function normalizeBrandAbbreviations(norm: string): string {
  return norm
    .replace(/(^|\s)(?:доктор|доктора|др|doctor|doc)(?=\s|$)/g, '$1dr')
    .replace(/(^|\s)(?:сент|сен|saint)(?=\s|$)/g, '$1st');
}

/** Lowercase, fold `ё → е`, strip diacritics, remove apostrophes, normalize spaces & abbreviations. */
export function normalizeSearchText(text: string): string {
  const base = text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9а-я]+/g, ' ')
    .trim();
  return normalizeBrandAbbreviations(base);
}

function tokenize(norm: string): string[] {
  return norm ? norm.split(' ').filter((t) => t.length > 0) : [];
}

const CYR_PHONETIC: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'f',
  г: 'k',
  д: 'd',
  е: 'i',
  ё: 'i',
  ж: 'z',
  з: 'z',
  и: 'i',
  й: 'i',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'a',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 's',
  ч: 's',
  ш: 's',
  щ: 's',
  ъ: '',
  ы: 'i',
  ь: '',
  э: 'i',
  ю: 'u',
  я: 'a',
};

/**
 * Cross-script phonetic skeleton:
 * maps RU and EN spellings of the same cosmetic name into an identical
 * consonant+vowel skeleton (e.g. `Celimax`, `Celemax`, `селемакс`, `силимакс`,
 * `целимакс` all fold to `silimaks`).
 */
export function phoneticFold(text: string): string {
  const norm = normalizeSearchText(text);
  if (!norm) return '';

  // 1. Transliterate Cyrillic segments into phonetic Latin
  let latin = '';
  for (let i = 0; i < norm.length; ) {
    const ch = norm[i];
    if (ch >= 'а' && ch <= 'я') {
      const pair = norm.slice(i, i + 2);
      if (pair === 'кс') {
        latin += 'ks';
        i += 2;
        continue;
      }
      if (pair === 'дж') {
        latin += 'z';
        i += 2;
        continue;
      }
      if (pair === 'тс') {
        latin += 's';
        i += 2;
        continue;
      }
      latin += CYR_PHONETIC[ch] ?? ch;
      i += 1;
    } else {
      latin += ch;
      i += 1;
    }
  }

  // 2. Apply English/French/Korean-brand phonetic equivalences
  const folded = latin
    .replace(/sch|tch|sh|ch/g, 's')
    .replace(/ph/g, 'f')
    .replace(/ck|qu/g, 'k')
    .replace(/th/g, 't')
    .replace(/gh/g, 'k')
    .replace(/wh/g, 'u')
    .replace(/x/g, 'ks')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/[cgq]/g, 'k')
    .replace(/v/g, 'f')
    .replace(/w/g, 'u')
    .replace(/j/g, 'z')
    .replace(/[ey]/g, 'i')
    .replace(/o/g, 'a')
    // Collapse repeated characters (`ll→l`, `ss→s`, `ee→i`)
    .replace(/(.)\1+/g, '$1');

  return folded.trim();
}

/**
 * Optimal String Alignment (Damerau-Levenshtein) distance with early exit.
 * Treats adjacent character transpositions (`cleimax` ↔ `celimax`) as 1 edit.
 */
export function damerauLevenshtein(a: string, b: string, max = 2): number {
  if (a === b) return 0;
  const alen = a.length;
  const blen = b.length;
  if (Math.abs(alen - blen) > max) return max + 1;
  if (alen === 0) return blen <= max ? blen : max + 1;
  if (blen === 0) return alen <= max ? alen : max + 1;

  let prev2: number[] = [];
  let prev1 = Array.from({ length: blen + 1 }, (_, j) => j);

  for (let i = 1; i <= alen; i++) {
    const curr = new Array<number>(blen + 1);
    curr[0] = i;
    let rowMin = i;
    for (let j = 1; j <= blen; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(prev1[j] + 1, curr[j - 1] + 1, prev1[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, prev2[j - 2] + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev1;
    prev1 = curr;
  }

  return prev1[blen];
}

function fuzzyAllowance(len: number): number {
  if (len < 4) return 0;
  if (len <= 6) return 1;
  return 2;
}

const indexCache = new WeakMap<MatchProduct[], CatalogSearchIndex>();

/** Build (and WeakMap-cache) the fast autocomplete index for a catalog array. */
export function buildCatalogSearchIndex(products: MatchProduct[]): CatalogSearchIndex {
  const cached = indexCache.get(products);
  if (cached) return cached;

  const items: IndexedProduct[] = [];
  for (const product of products) {
    if (isNonCareProduct(product)) continue;
    const brandNorm = normalizeSearchText(product.b);
    const nameNorm = normalizeSearchText(product.n);
    const fullNorm = `${brandNorm} ${nameNorm}`.trim();
    const rawTokens = [...new Set([...tokenize(brandNorm), ...tokenize(nameNorm)])];
    const latinTokens = [...new Set(rawTokens.map((t) => ruToLatin(t)))];
    const phoneticTokens = [...new Set(rawTokens.map((t) => phoneticFold(t)).filter(Boolean))];
    const fullCompact = fullNorm.replace(/\s+/g, '');
    const phoneticCompact = phoneticFold(fullNorm).replace(/\s+/g, '');
    const qualityBoost =
      (product.face?.complete ? 25 : 0) +
      Math.round((product.q ?? 60) / 10) +
      Math.round((product.dem ?? product.pop ?? 0) / 20);

    items.push({
      product,
      brandNorm,
      nameNorm,
      fullNorm,
      rawTokens,
      latinTokens,
      phoneticTokens,
      phoneticCompact,
      fullCompact,
      qualityBoost,
    });
  }

  const index: CatalogSearchIndex = { items };
  indexCache.set(products, index);
  return index;
}

interface TokenMatch {
  score: number;
  kind: AutocompleteMatchKind;
}

function scoreSingleToken(
  qt: string,
  qtLatin: string,
  qtPhonetic: string,
  qtSwapped: string,
  qtSwappedPhonetic: string,
  item: IndexedProduct,
): TokenMatch | null {
  // Tier 5: Exact token match on raw text
  if (item.rawTokens.includes(qt)) {
    return { score: 1000, kind: 'exact' };
  }

  // Tier 4: Exact prefix on raw token (e.g. `celi` → `celimax`)
  for (const tok of item.rawTokens) {
    if (tok.startsWith(qt)) {
      const tightness = Math.round((qt.length / tok.length) * 60);
      return { score: 820 + tightness, kind: 'prefix' };
    }
  }

  // Tier 3: Substring in raw full text OR ruToLatin exact/prefix
  if (qt.length >= 3 && item.fullCompact.includes(qt)) {
    return { score: 660, kind: 'prefix' };
  }
  if (qtLatin !== qt && qtLatin.length >= 2) {
    if (item.latinTokens.includes(qtLatin)) return { score: 630, kind: 'translit' };
    for (const tok of item.latinTokens) {
      if (tok.startsWith(qtLatin)) {
        return { score: 570 + Math.round((qtLatin.length / tok.length) * 40), kind: 'translit' };
      }
    }
  }

  // Tier 2: Exact or prefix match on cross-script phonetic skeleton
  // (`Celimax` / `Celemax` / `селемакс` / `силимакс` / `целимакс` → `silimaks`)
  if (qtPhonetic.length >= 3) {
    const isTranslitInput = /[а-яё]/.test(qt);
    if (item.phoneticTokens.includes(qtPhonetic)) {
      return { score: 520, kind: isTranslitInput ? 'translit' : 'fuzzy' };
    }
    for (const ptok of item.phoneticTokens) {
      if (ptok.startsWith(qtPhonetic)) {
        const tightness = Math.round((qtPhonetic.length / ptok.length) * 40);
        return { score: 450 + tightness, kind: isTranslitInput ? 'translit' : 'fuzzy' };
      }
    }
    if (qtPhonetic.length >= 5 && item.phoneticCompact.includes(qtPhonetic)) {
      return { score: 410, kind: isTranslitInput ? 'translit' : 'fuzzy' };
    }
  }

  // Tier 1.5: Swapped keyboard layout (`судшьфч` → `celimax`)
  if (qtSwapped.length >= 3 && qtSwapped !== qt) {
    if (item.rawTokens.includes(qtSwapped)) return { score: 380, kind: 'fuzzy' };
    if (item.rawTokens.some((tok) => tok.startsWith(qtSwapped))) {
      return { score: 340, kind: 'fuzzy' };
    }
    if (
      qtSwappedPhonetic.length >= 4 &&
      item.phoneticTokens.some((ptok) => ptok.startsWith(qtSwappedPhonetic))
    ) {
      return { score: 310, kind: 'fuzzy' };
    }
  }

  // Tier 1: Damerau-Levenshtein typo tolerance on latin & phonetic tokens
  const maxRaw = fuzzyAllowance(qtLatin.length);
  if (maxRaw > 0) {
    let bestDist = maxRaw + 1;
    for (const tok of item.latinTokens) {
      // Compare full token OR same-length prefix for live typing typos (`celema` → `celimax`)
      const target =
        tok.length > qtLatin.length + 1 && qtLatin.length >= 4 ? tok.slice(0, qtLatin.length) : tok;
      const d = damerauLevenshtein(qtLatin, target, maxRaw);
      if (d < bestDist) bestDist = d;
      if (bestDist === 1) break;
    }
    if (bestDist <= maxRaw) {
      return { score: 290 - bestDist * 55, kind: 'fuzzy' };
    }
  }

  const maxPhon = qtPhonetic.length >= 8 ? 2 : qtPhonetic.length >= 5 ? 1 : 0;
  if (maxPhon > 0) {
    let bestDist = maxPhon + 1;
    for (const ptok of item.phoneticTokens) {
      const target =
        ptok.length > qtPhonetic.length + 1 && qtPhonetic.length >= 5
          ? ptok.slice(0, qtPhonetic.length)
          : ptok;
      const d = damerauLevenshtein(qtPhonetic, target, maxPhon);
      if (d < bestDist) bestDist = d;
      if (bestDist === 1) break;
    }
    if (bestDist <= maxPhon) {
      return { score: 220 - bestDist * 50, kind: 'fuzzy' };
    }
  }

  return null;
}

const KIND_RANK: Record<AutocompleteMatchKind, number> = {
  exact: 4,
  prefix: 3,
  translit: 2,
  fuzzy: 1,
};

/**
 * Live autocomplete search over the local catalog.
 * Returns up to `limit` ranked suggestions. Exact/prefix matches ALWAYS
 * dominate fuzzy/phonetic matches so valid searches are never degraded.
 */
export function suggestCatalogProducts(
  products: MatchProduct[],
  query: string,
  limit = 7,
): AutocompleteSuggestion[] {
  const normQuery = normalizeSearchText(query);
  if (normQuery.length < 2) return [];

  const index = buildCatalogSearchIndex(products);
  const queryTokens = tokenize(normQuery);
  if (queryTokens.length === 0) return [];

  const compactQuery = normQuery.replace(/\s+/g, '');
  const compactPhonetic = phoneticFold(normQuery).replace(/\s+/g, '');

  const preparedTokens = queryTokens.map((qt) => {
    const swapped = normalizeSearchText(swapKeyboardLayout(qt)).replace(/\s+/g, '');
    return {
      qt,
      qtLatin: ruToLatin(qt),
      qtPhonetic: phoneticFold(qt),
      qtSwapped: swapped,
      qtSwappedPhonetic: phoneticFold(swapped),
    };
  });

  const hits: AutocompleteSuggestion[] = [];
  let strongCount = 0;

  for (const item of index.items) {
    let totalScore = 0;
    let matchedCount = 0;
    let bestKind: AutocompleteMatchKind = 'fuzzy';

    // Direct full-phrase boost (e.g. `la roche posay` or `beauty of joseon`)
    if (item.fullNorm.startsWith(normQuery) || item.nameNorm.startsWith(normQuery)) {
      totalScore += 400;
      bestKind = 'exact';
    } else if (item.fullNorm.includes(normQuery)) {
      totalScore += 220;
      bestKind = 'prefix';
    } else if (compactQuery.length >= 4 && item.fullCompact.includes(compactQuery)) {
      totalScore += 180;
      bestKind = 'prefix';
    } else if (compactPhonetic.length >= 5 && item.phoneticCompact.includes(compactPhonetic)) {
      totalScore += 120;
      bestKind = /[а-яё]/.test(normQuery) ? 'translit' : 'fuzzy';
    }

    for (const tok of preparedTokens) {
      const m = scoreSingleToken(
        tok.qt,
        tok.qtLatin,
        tok.qtPhonetic,
        tok.qtSwapped,
        tok.qtSwappedPhonetic,
        item,
      );
      if (m) {
        matchedCount++;
        totalScore += m.score;
        if (KIND_RANK[m.kind] > KIND_RANK[bestKind]) bestKind = m.kind;
      }
    }

    // Require ALL query tokens to match for 1-2 word queries; allow 1 missed
    // filler word for 3+ word queries while giving full matches a large bonus.
    const required = queryTokens.length <= 2 ? queryTokens.length : queryTokens.length - 1;
    if (matchedCount < required) continue;
    if (matchedCount === queryTokens.length && queryTokens.length > 1) {
      totalScore += 350;
    }

    const finalScore = totalScore + item.qualityBoost;
    if (bestKind === 'exact' || bestKind === 'prefix') strongCount++;
    hits.push({ product: item.product, score: finalScore, matchedBy: bestKind });
  }

  // Exact-search protection: if we already have enough strong exact/prefix
  // matches, drop noisy low-confidence fuzzy-only tail entries.
  const filtered =
    strongCount >= limit ? hits.filter((h) => h.matchedBy !== 'fuzzy' || h.score >= 450) : hits;

  filtered.sort(
    (a, b) =>
      b.score - a.score ||
      (b.product.q ?? 0) - (a.product.q ?? 0) ||
      a.product.n.length - b.product.n.length ||
      a.product.i.localeCompare(b.product.i),
  );

  return filtered.slice(0, limit);
}
