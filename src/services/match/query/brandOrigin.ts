/**
 * brandOrigin.ts — «откуда бренд» для текстового поиска в «Мэтче».
 *
 * Чистая детерминированная функция: куратская таблица стран + нормализация
 * имени бренда. Никаких сетевых запросов и никаких догадок: бренд, которого нет
 * в таблице, возвращает null, и вызывающий обязан показать «страна не
 * подтверждена», а не выдуманный флаг.
 */
import {
  BRANDS_BY_COUNTRY,
  BRAND_COUNTRY_ADJECTIVE,
  COUNTRY_REGIONS,
  type BrandCountryCode,
} from '../../../data/brand-origins';

export interface BrandOrigin {
  country: BrandCountryCode;
  /** Ключи региона: 'european', 'asian', 'k-beauty', 'nordic', 'americas'… */
  regions: string[];
  /** Национальный ключ страны ('korean', 'french'…). */
  adjective: string;
}

/**
 * Буквы без разложения по NFD: «Tołpa» (ł), «Otacı» (ı) — без этой руки
 * нормализация молча съедает символ и ключ таблицы не сходится с каталогом.
 */
const MANUAL_FOLDS: [RegExp, string][] = [
  [/ł/g, 'l'],
  [/Ł/g, 'L'],
  [/ı/g, 'i'],
  [/İ/g, 'I'],
  [/đ/g, 'd'],
  [/ø/g, 'o'],
  [/æ/g, 'ae'],
  [/ß/g, 'ss'],
];

const CYRILLIC = /[\u0400-\u04FF]/;

/**
 * Снимаем диакритику ТОЛЬКО с латиницы. Наивный `NFD + strip` по всему слову
 * убивает и кириллицу: «й» распадается в «и» + breve, и «корейская» превращается
 * в «кориская», из-за чего разбор терял все русские слова с «й».
 */
function deaccentLatin(s: string): string {
  let out = '';
  for (const ch of s) {
    if (CYRILLIC.test(ch)) {
      out += ch;
      continue;
    }
    const stripped = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    out += stripped || ch;
  }
  return out;
}

/**
 * «a'pieu» → «apieu», «Dr.Ceuracle» → «dr ceuracle», «Avène» → «avene».
 * Единая нормализация для паттернов таблицы и для имён из каталога.
 */
export function normalizeBrandKey(raw: string): string {
  return (
    deaccentLatin(
      MANUAL_FOLDS.reduce((acc, [re, to]) => acc.replace(re, to), raw)
        .toLowerCase()
        .replace(/ё/g, 'е'),
    )
      // Кириллица и латиница остаются, всё остальное — в пробел.
      .replace(/[^a-z0-9а-я]+/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

interface CompiledPattern {
  tokens: string[];
  compact: string;
  /** '=' в таблице: бренд обязан совпадать с паттерном целиком (защита «fresh»). */
  exact: boolean;
  origin: BrandOrigin;
}

function compile(): CompiledPattern[] {
  const out: CompiledPattern[] = [];
  for (const [country, list] of Object.entries(BRANDS_BY_COUNTRY)) {
    const origin: BrandOrigin = {
      country: country as BrandCountryCode,
      regions: COUNTRY_REGIONS[country as BrandCountryCode] ?? [],
      adjective: BRAND_COUNTRY_ADJECTIVE[country as BrandCountryCode],
    };
    for (const entry of list) {
      const exact = entry.startsWith('=');
      const key = normalizeBrandKey(exact ? entry.slice(1) : entry);
      const tokens = key.split(' ').filter(Boolean);
      if (tokens.length === 0) continue;
      out.push({ tokens, compact: tokens.join(''), exact, origin });
    }
  }
  // Сначала более специфичные (длинные) паттерны — «la roche posay» важнее «roche».
  return out.sort((a, b) => b.compact.length - a.compact.length);
}

/** Индекс совпадений: brandKey → страна (собирается один раз). */
let patternIndex: CompiledPattern[] | null = null;

function matchTokens(hay: string[], needle: string[]): boolean {
  if (needle.length > hay.length) return false;
  for (let start = 0; start + needle.length <= hay.length; start++) {
    let ok = true;
    for (let i = 0; i < needle.length; i++) {
      if (hay[start + i] !== needle[i]) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

/**
 * Совпадает ли паттерн с именем бренда.
 * 1) '=' — только полное совпадение;
 * 2) последовательность токенов («dr ceuracle» внутри «Dr. Ceuracle Hyal»);
 * 3) компактная подстрока — для слитного написания («apieu» против «A'pieu»),
 *    но НЕ для коротких паттернов: «dm» внутри «admirable» — уже выдумка.
 */
function patternHits(pattern: CompiledPattern, tokens: string[], compact: string): boolean {
  if (pattern.exact) return compact === pattern.compact;
  if (matchTokens(tokens, pattern.tokens)) return true;
  return pattern.compact.length >= 5 && compact.includes(pattern.compact);
}

/**
 * Страна бренда по его отображаемому имени из каталога. null = не куратировано.
 */
const originByBrand = new Map<string, BrandOrigin | null>();

/**
 * Страна марки. Ответ запоминаем: фильтры спрашивают о каждой карточке каталога десятки
 * раз, а перебор всего списка марок на слабом телефоне складывался в секунды ожидания.
 */
export function brandOriginOf(brand: string | undefined): BrandOrigin | null {
  if (!brand) return null;
  let origin = originByBrand.get(brand);
  if (origin === undefined) {
    origin = findOrigin(brand);
    originByBrand.set(brand, origin);
  }
  return origin;
}

function findOrigin(brand: string): BrandOrigin | null {
  if (!brand) return null;
  if (!patternIndex) patternIndex = compile();
  const key = normalizeBrandKey(brand);
  if (!key) return null;
  const tokens = key.split(' ');
  const compact = tokens.join('');
  for (const pattern of patternIndex) {
    if (patternHits(pattern, tokens, compact)) return pattern.origin;
  }
  return null;
}

/** Совпадает ли страна/регион бренда с ключом из запроса ('korean', 'european'…). */
export function originMatchesRegion(origin: BrandOrigin | null, region: string): boolean {
  if (!origin) return false;
  return origin.adjective === region || origin.regions.includes(region);
}

/**
 * ВСЕ паттерны таблицы, которые срабатывают на имя бренда. В норме — ноль или
 * один, и все с одной страной; инвариант в тесте ловит конфликт («derma» рядом
 * с «bioderma» из разных стран), который иначе молча решает первый ключ.
 */
export function allOriginsForBrand(brand: string): BrandOrigin[] {
  if (!patternIndex) patternIndex = compile();
  const key = normalizeBrandKey(brand);
  if (!key) return [];
  const tokens = key.split(' ');
  const compact = tokens.join('');
  const out: BrandOrigin[] = [];
  for (const pattern of patternIndex) {
    if (patternHits(pattern, tokens, compact)) out.push(pattern.origin);
  }
  return out;
}

/** Все известные паттерны — нужен тестам на устаревание ключей. */
export function allBrandPatterns(): Array<{ pattern: string; country: BrandCountryCode }> {
  const out: Array<{ pattern: string; country: BrandCountryCode }> = [];
  for (const [country, list] of Object.entries(BRANDS_BY_COUNTRY)) {
    for (const entry of list) {
      out.push({ pattern: entry.replace(/^=/, ''), country: country as BrandCountryCode });
    }
  }
  return out;
}
