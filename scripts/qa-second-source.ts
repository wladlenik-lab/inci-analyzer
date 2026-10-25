/**
 * Второй независимый источник для записей корпуса с одним источником.
 *
 * Для каждого продукта без второго домена скрипт:
 *   1) ищет карточку в INCIDecoder (поиск по бренду и названию, затем по бренду)
 *      и извлекает состав из блока Ingredients overview или meta description;
 *   2) ищет карточку в Open Beauty Facts (поиск по бренду и названию, затем по
 *      бренду) и сравнивает ingredients_text;
 *   3) принимает источник только при строгом совпадении состава
 *      (containment ≥ 0.9 и overlap ≥ 0.65 либо совпадение первых 8 токенов
 *      при containment ≥ 0.8) и только с домена, отличного от уже имеющихся.
 *
 * Результат сливается с qa/corpus/second-sources.json (существующие записи не
 * теряются), полный отчёт по попыткам пишется в qa/corpus/second-source-report.json.
 *
 * Запуск:
 *   npx tsx scripts/qa-second-source.ts
 *   npx tsx scripts/qa-second-source.ts --only=id1,id2
 */

import { readFile, writeFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { QA_MATRIX, externalSourceDomains, provenanceTierOf } from '../src/data/qaBrandMatrix';
import { splitInci } from '../src/utils/inciParser';

interface SourceRef {
  url: string;
  kind: string;
  accessedAt: string;
  note?: string;
}

type SourceOrigin = 'incidecoder' | 'openbeautyfacts' | 'brand-site' | 'web';
type SourceKind = 'database' | 'brand' | 'retailer';

/**
 * Кандидат-источник: страница, с которой удалось снять список ингредиентов.
 * Сверкой с корпусом занимается вызывающий код — так же работает и
 * qa-refresh-formulas.ts, которому нужен актуальный состав, а не совпадение
 * со старой строкой корпуса.
 */
export interface Probe {
  url: string;
  kind: SourceKind;
  origin: SourceOrigin;
  name: string;
  inci: string;
  /** Похожести названия кандидата на поисковое имя продукта (0..1). */
  score: number;
}

interface Hit extends Probe {
  containment: number;
  overlap: number;
  prefix: boolean;
  accepted: boolean;
}

interface Attempt {
  id: string;
  brand: string;
  name: string;
  currentHosts: string[];
  hits: Hit[];
  chosen: Hit | null;
}

const ACCESSED = '2026-10-25';
const DEBUG = process.argv.includes('--debug');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) inci-analyzer-qa/1.0';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function decodeEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num: string) => String.fromCodePoint(parseInt(num, 10)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function deaccent(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function normalizeToken(raw: string): string {
  return deaccent(raw)
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\s*%/g, ' ')
    .replace(/\b(aqua|water|eau)\b/g, 'water')
    .replace(/\b(?:parfum\s*[/&]\s*fragrance|fragrance\s*[/&]\s*parfum)\b/g, 'fragrance')
    .replace(/\b(parfum|fragrance|aroma)\b/g, 'fragrance')
    .replace(/\bfragrance fragrance\b/g, 'fragrance')
    .replace(/\bn[º°]\s*\.?\s*/gi, 'no ')
    .replace(/\b(and|plus)\b/g, ' ')
    .replace(/[^a-z0-9%]+/g, ' ')
    // «Aqua (Water, Eau)» после замены синонимов даёт «water water water».
    .replace(/\b(\w+)(?:\s+\1)+\b/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokens(inci: string): string[] {
  const out: string[] = [];
  for (const part of splitInci(inci)) {
    const token = normalizeToken(part);
    if (token.length > 1 && !/^(may contain|ingredients?)$/.test(token)) out.push(token);
  }
  return out;
}

export function compare(a: string, b: string): { containment: number; overlap: number; prefix: boolean } {
  const A = new Set(tokens(a));
  const B = new Set(tokens(b));
  if (A.size === 0 || B.size === 0) return { containment: 0, overlap: 0, prefix: false };
  const inter = [...A].filter((token) => B.has(token)).length;
  const union = new Set([...A, ...B]).size;
  const firstA = tokens(a).slice(0, 8);
  const firstB = tokens(b).slice(0, 8);
  const prefix =
    firstA.length >= 6 && firstB.length >= 6 && firstA.every((token, index) => token === firstB[index]);
  return {
    containment: inter / Math.min(A.size, B.size),
    overlap: inter / union,
    prefix,
  };
}

export function isAccepted(containment: number, overlap: number, prefix: boolean): boolean {
  // Тот же состав: почти все ингредиенты совпадают и лишних строк немного.
  if (containment >= 0.9 && overlap >= 0.7) return true;
  // Совпадает начало списка — допускаем только почти полное совпадение.
  return prefix && containment >= 0.95 && overlap >= 0.8;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function nameWords(value: string): string[] {
  return normalizeToken(value)
    .split(' ')
    .filter(
      (word) =>
        (word.length >= 3 || /^\d+$/.test(word)) &&
        !/^(the|and|for|with|cream|serum|mask|shampoo|toner)$/.test(word),
    );
}

function nameOverlap(query: string, candidate: string): number {
  const q = new Set(nameWords(query));
  const c = new Set(nameWords(candidate));
  if (q.size === 0) return 0;
  let hit = 0;
  for (const word of q) if (c.has(word)) hit += 1;
  return hit / q.size;
}

async function request(url: string, asJson = false): Promise<unknown | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await sleep(350 + attempt * 700);
    try {
      const response = await fetch(url, { headers: { 'user-agent': UA } });
      if (response.status === 429 || response.status >= 500) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
      if (!response.ok) return null;
      return asJson ? await response.json() : await response.text();
    } catch {
      await sleep(1000 * (attempt + 1));
    }
  }
  return null;
}

export function extractIdInci(html: string): string | null {
  const start = html.indexOf('Ingredients overview');
  if (start >= 0) {
    const end = html.indexOf('Highlights', start);
    const chunk = html.slice(start, end > start ? end : start + 20000);
    const names = [...chunk.matchAll(/href="\/ingredients\/[^"]+"[^>]*>([^<]+)<\/a>/g)].map((match) =>
      decodeEntities(match[1]),
    );
    const unique: string[] = [];
    for (const name of names) {
      if (/^(more|less)$/i.test(name)) continue;
      if (unique.some((item) => normalizeToken(item) === normalizeToken(name))) continue;
      unique.push(name);
    }
    if (unique.length >= 3) return unique.join(', ');
  }
  const meta = html.match(/<meta\s+name="description"\s+content="([^"]+)"/i);
  if (meta) {
    const description = decodeEntities(meta[1]);
    const marker = description.match(/ingredients(?:\s*\([^)]*\))?\s*explained\s*:\s*(.+)$/i);
    if (marker) {
      const inci = marker[1].replace(/\s*\.\s*$/, '').trim();
      if (tokens(inci).length >= 3) return inci;
    }
  }
  return null;
}

export async function probesFromIncidecoder(
  brand: string,
  searchName: string,
): Promise<Probe[]> {
  const queryName = `${brand} ${searchName}`;
  const queries = [queryName, searchName, brand];
  const links = new Map<string, number>();
  for (const query of queries) {
    const html = (await request(
      `https://incidecoder.com/search?query=${encodeURIComponent(query)}`,
    )) as string | null;
    if (!html) continue;
    const found = [...new Set([...html.matchAll(/href="(\/products\/[^"]+)"/g)].map((m) => m[1]))]
      .filter((link) => link !== '/products/create')
      .map((link) => ({ link, score: nameOverlap(queryName, link) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
    for (const { link, score } of found) {
      if (score > (links.get(link) ?? -1)) links.set(link, score);
    }
  }

  const probes: Probe[] = [];
  const ordered = [...links.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  for (const [link, score] of ordered) {
    const html = (await request(`https://incidecoder.com${link}`)) as string | null;
    if (!html) continue;
    const inci = extractIdInci(html);
    if (!inci) continue;
    const title = decodeEntities(
      html.match(/<title>([^<]+)<\/title>/i)?.[1] ?? link.replace(/-/g, ' '),
    );
    probes.push({
      url: `https://incidecoder.com${link}`,
      kind: 'database',
      origin: 'incidecoder',
      name: title.replace(/\s+ingredients.*$/i, ''),
      inci,
      score,
    });
  }
  return probes;
}

export function cleanObfInci(raw: string): string {
  return raw
    .replace(/[*_]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^(?:ingredients?|ingr[ée]dients?)\s*[:\-]\s*/i, '')
    .trim();
}

function obfIngredients(item: Record<string, unknown>): string {
  for (const [key, value] of Object.entries(item)) {
    if (!/^ingredients_text(_[a-z]{2})?$/.test(key)) continue;
    if (typeof value === 'string' && value.trim().length >= 20) return value;
  }
  return '';
}

const SHOPIFY_BRANDS: Record<string, string> = {
  COSRX: 'www.cosrx.com',
  K18: 'www.k18hair.com',
  Olaplex: 'olaplex.com',
  Moroccanoil: 'www.moroccanoil.com',
  'The Inkey List': 'uk.theinkeylist.com',
  'Living Proof': 'www.livingproof.com',
  "It's A 10": 'itsa10haircare.com',
  Skin1004: 'skin1004.com',
};

function htmlToText(html: string): string {
  const decoded = html
    .replace(/\\u002f/gi, '/')
    .replace(/\\\//g, '/')
    .replace(/\\n/g, ' ')
    .replace(/\\"/g, '"')
    .replace(/\\u003c/gi, '<')
    .replace(/\\u003e/gi, '>');
  return decodeEntities(
    decoded
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/\s+/g, ' ');
}

const INCI_START =
  /^(aqua|water|alcohol denat|sodium (chloride|lauroyl|coco|hydroxide| pca)|salicylic|glycolic|snail|glycerin|glycerine|cetearyl|cyclopentasiloxane|dimethicone|caprylic|cyclomethicone|butylene|niacinamide|propylene|propanediol|centella|cocos|c13|cetearyl ethylhexanoate|mel |honey)/i;

function normalizeSeparators(text: string): string {
  // Ритейлеры-бюллетени («AQUA • PROPYLENE GLYCOL • …») и списки через « - ».
  const bullets = text.includes('•') ? text.replace(/\s*•\s*/g, ', ') : text;
  const commas = (bullets.match(/,/g) ?? []).length;
  const dashes = (bullets.match(/\s[-–]\s(?=[A-Za-z0-9])/g) ?? []).length;
  if (commas < 5 && dashes >= 5) return bullets.replace(/\s[-–]\s(?=[A-Za-z0-9])/g, ', ');
  return bullets;
}

const INCI_END =
  /(?:Disclaimer|Please|Warnings?|Caution|FREE OF|Free of|No protein|How to|Directions|Made in|Cruelty|Store in|Keep out|For external|Ingredients are|benefits?|Specifications|Container Size|Country of Origin|Additional Information|Description|Развернуть|Свернуть|Подробнее|Показать полностью|Смотреть все|СПОСОБ ПРИМЕНЕНИЯ|Способ применения|МЕРЫ ПРЕДОСТОРОЖНОСТИ|Меры предосторожности|ПОКАЗАНИЯ|Состав комплек|Противопоказания)/i;

function cleanInciCandidate(raw: string): string | null {
  let text = htmlToText(raw)
    .replace(/^(?:FULL\s+)?(?:KEY\s+)?(?:INGREDIENTS?|СОСТАВ|Состав)\s*(?:LIST)?\s*[:.\-]?\s*/i, '')
    .trim();
  text = normalizeSeparators(text);
  const end = text.search(INCI_END);
  if (end > 40) text = text.slice(0, end);
  const period = text.search(/\.\s/);
  if (period > 80) text = text.slice(0, period + 1);
  if ((text.match(/,/g) ?? []).length < 8) return null;
  const first = text.split(',')[0].trim();
  if (first.length > 60) return null;
  if (/\b(?:clinically|proven|tackle|resurface|refresh|helps?|buy|shop|keratosis|pilaris|worth|add)\b/i.test(text)) {
    return null;
  }
  if (!INCI_START.test(first)) {
    return null;
  }
  return tokens(text).length >= 4 ? text : null;
}

function extractStructuredInci(html: string): string | null {
  const decoded = html
    .replace(/\\u002f/gi, '/')
    .replace(/\\\//g, '/')
    .replace(/\\n/g, ' ')
    .replace(/\\"/g, '"')
    .replace(/\\u003c/gi, '<')
    .replace(/\\u003e/gi, '>');
  const patterns = [
    /"name"\s*:\s*"Full Ingredient List"\s*,\s*"value"\s*:\s*"([^"]+)"/i,
    /"(?:ingredients|ingredient_list|full_ingredients)"\s*:\s*"([^"]{80,})"/i,
  ];
  for (const pattern of patterns) {
    const match = decoded.match(pattern);
    if (!match) continue;
    const candidate = cleanInciCandidate(match[1]);
    if (candidate) return candidate;
  }
  return null;
}

export function extractInciFromPage(html: string): string | null {
  const structured = extractStructuredInci(html);
  if (structured) return structured;
  const text = htmlToText(html);
  const markers = [
    'FULL INGREDIENTS LIST',
    'Ingredients',
    'СОСТАВ',
    'Состав',
    'Water (Aqua',
    'Aqua (Water',
    'Aqua/Water',
    'Water/Aqua',
    'Water/Eau',
    'Water (Eau)',
    'Alcohol Denat',
    'Snail Secretion Filtrate',
    'Sodium Lauroyl',
    'Glycolic Acid',
  ];
  let best: string | null = null;
  for (const marker of markers) {
    let from = 0;
    while (from < text.length) {
      const at = text.indexOf(marker, from);
      if (at < 0) break;
      from = at + marker.length;
      let chunk = text.slice(at, at + 5000);
      const end = chunk.search(INCI_END);
      if (end > 40) chunk = chunk.slice(0, end);
      chunk = chunk.replace(/^(?:FULL\s+)?(?:Key\s+)?(?:Ingredients?|СОСТАВ|Состав)\s*(?:LIST)?\s*[:.\-]?\s*/i, '').trim();
      chunk = normalizeSeparators(chunk);
      if ((chunk.match(/,/g) ?? []).length < 5) continue;
      const first = chunk.split(',')[0].trim();
      if (!INCI_START.test(first) && !/^sodium /i.test(first)) {
        continue;
      }
      const period = chunk.search(/\.\s/);
      if (period > 80) chunk = chunk.slice(0, period + 1);
      if (!best || chunk.length > best.length) best = chunk;
    }
  }
  if (!best || tokens(best).length < 4) return null;
  return best;
}

interface CatalogProduct {
  title: string;
  handle: string;
}

const catalogCache = new Map<string, CatalogProduct[]>();

export async function probesFromBrandCatalog(
  brand: string,
  searchName: string,
): Promise<Probe[]> {
  const domain = SHOPIFY_BRANDS[brand];
  if (!domain) return [];
  let catalog = catalogCache.get(domain);
  if (!catalog) {
    const json = (await request(`https://${domain}/products.json?limit=250`, true)) as {
      products?: CatalogProduct[];
    } | null;
    catalog = json?.products ?? [];
    catalogCache.set(domain, catalog);
  }
  const ranked = catalog
    .map((item) => ({ item, score: nameOverlap(searchName, item.title) }))
    .filter((entry) => entry.score >= 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  if (DEBUG) {
    console.log(
      `\n  [catalog] ${catalog.length} items, top: ${ranked
        .map((entry) => `${entry.item.title} (${entry.score.toFixed(2)})`)
        .join(' | ')}`,
    );
  }

  const probes: Probe[] = [];
  for (const { item, score } of ranked) {
    const html = (await request(`https://${domain}/products/${item.handle}`)) as string | null;
    if (!html) continue;
    const inci = extractInciFromPage(html);
    if (!inci) continue;
    if (DEBUG) {
      console.log(`\n  [brand] ${item.title} score=${score.toFixed(2)} inci=${inci.slice(0, 100)}`);
    }
    probes.push({
      url: `https://${domain}/products/${item.handle}`,
      kind: 'brand',
      origin: 'brand-site',
      name: item.title,
      inci,
      score,
    });
  }
  return probes;
}

export async function probesFromOpenBeautyFacts(
  brand: string,
  searchName: string,
): Promise<Probe[]> {
  const words = nameWords(searchName);
  const queries = [
    [brand, words[0], words[1]].filter(Boolean).join(' '),
    // Только название: у масс-маркета бренд-запрос («Nivea», «Garnier»)
    // вываливает тысячи карточек и нужная не попадает в первые страницы,
    // а узкое название находится сразу.
    words.slice(0, 4).join(' '),
    brand,
  ].filter((query, index, list) => query.length > 2 && list.indexOf(query) === index);

  const seen = new Set<string>();
  const products: Array<Record<string, unknown>> = [];
  for (const query of queries) {
    for (let page = 1; page <= 3; page += 1) {
      const url =
        'https://world.openbeautyfacts.org/cgi/search.pl?search_terms=' +
        `${encodeURIComponent(query)}&search_simple=1&action=process&json=1` +
        `&fields=code,product_name,brands,ingredients_text,ingredients_text_en` +
        `&page_size=50&page=${page}`;
      const json = (await request(url, true)) as {
        products?: Array<Record<string, unknown>>;
      } | null;
      const batch = json?.products ?? [];
      for (const item of batch) {
        const code = String(item.code ?? item._id ?? '');
        if (!code || seen.has(code)) continue;
        seen.add(code);
        products.push(item);
      }
      if (batch.length < 50) break;
    }
    if (products.length >= 150) break;
  }

  const nameRanked = products
    .map((item) => ({
      item,
      score: nameOverlap(
        `${brand} ${searchName}`,
        `${String(item.brands ?? '')} ${String(item.product_name ?? '')}`,
      ),
    }))
    .sort((a, b) => b.score - a.score);

  const probes: Probe[] = [];
  let detailFetches = 0;
  for (const { item, score } of nameRanked.slice(0, 20)) {
    let raw = obfIngredients(item);
    if (!raw && score >= 0.2 && detailFetches < 6) {
      detailFetches += 1;
      const code = String(item.code ?? item._id ?? '');
      const detail = (await request(
        `https://world.openbeautyfacts.org/api/v2/product/${encodeURIComponent(code)}.json`,
        true,
      )) as { product?: Record<string, unknown> } | null;
      raw = obfIngredients(detail?.product ?? {});
    }
    if (!raw || raw.length < 20) continue;
    if (score < 0.25) continue;
    const code = String(item.code ?? item._id ?? '');
    probes.push({
      url: `https://world.openbeautyfacts.org/product/${code}`,
      kind: 'database',
      origin: 'openbeautyfacts',
      name: `${String(item.brands ?? '')} — ${String(item.product_name ?? '')}`.trim(),
      inci: cleanObfInci(raw),
      score,
    });
  }
  return probes;
}

const MIRROR_HOSTS = [
  'inkeedecoder.com',
  'skinsort.com',
  'skincarisma.com',
  'skinsignal.com',
  'beautymasterlist.com',
  'acnetracker.com',
  'lumiskin.app',
  'millionmarker.com',
  'isitclean.app',
  'formunova.com',
  'skinstacker.com',
  'beautydewlabs.com',
  'reddit.com',
  'facebook.com',
  'youtube.com',
  'pinterest.com',
  'tiktok.com',
  'instagram.com',
  'twitter.com',
  'x.com',
  'amazon.',
  'ebay.',
  'walmart.com',
];

function decodeDdgLink(href: string): string | null {
  let decoded = href;
  if (href.startsWith('//')) decoded = `https:${href}`;
  if (decoded.includes('uddg=')) {
    try {
      decoded = decodeURIComponent(decoded.split('uddg=')[1].split('&')[0]);
    } catch {
      return null;
    }
  }
  return /^https?:\/\//.test(decoded) ? decoded : null;
}

export async function probesFromWeb(
  brand: string,
  searchName: string,
  excludeHosts: string[],
): Promise<Probe[]> {
  const queries = [`"${searchName}" ingredients`, `"${searchName}" INCI`];
  const urls = new Map<string, string>();
  for (const query of queries) {
    await sleep(1200);
    const html = (await request(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
    )) as string | null;
    if (!html) continue;
    const results = [
      ...html.matchAll(/<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g),
    ];
    for (const match of results) {
      const url = decodeDdgLink(match[1]);
      if (!url) continue;
      const host = hostOf(url);
      if (!host || excludeHosts.includes(host)) continue;
      if (host === 'incidecoder.com' || host === 'world.openbeautyfacts.org') continue;
      if (MIRROR_HOSTS.some((mirror) => host.includes(mirror))) continue;
      const title = decodeEntities(match[2].replace(/<[^>]+>/g, '')).trim();
      if (!urls.has(url)) urls.set(url, title);
    }
  }

  const brandKey = normalizeToken(brand).replace(/ /g, '').slice(0, 7);
  const isBrandHost = (url: string) =>
    brandKey.length >= 5 && hostOf(url).replace(/[^a-z0-9]/g, '').includes(brandKey);
  const ordered = [...urls.entries()].sort((a, b) => Number(isBrandHost(b[0])) - Number(isBrandHost(a[0]))).slice(0, 8);

  const probes: Probe[] = [];
  for (const [url, title] of ordered) {
    const html = (await request(url)) as string | null;
    if (!html) continue;
    const inci = extractInciFromPage(html);
    if (!inci) continue;
    probes.push({
      url,
      kind: isBrandHost(url) ? 'brand' : 'retailer',
      origin: 'web',
      name: title,
      inci,
      score: nameOverlap(`${brand} ${searchName}`, title),
    });
  }
  return probes;
}

/**
 * Все кандидаты для продукта со всех доступных площадок. `excludeHosts` —
 * домены, которые уже числятся источниками (вторая ссылка с того же домена
 * независимым подтверждением не считается).
 */
export async function collectProbes(options: {
  brand: string;
  searchName: string;
  excludeHosts?: string[];
  sources?: SourceOrigin[];
}): Promise<Probe[]> {
  const { brand, searchName } = options;
  const exclude = options.excludeHosts ?? [];
  const wanted = options.sources ?? ['incidecoder', 'openbeautyfacts', 'brand-site', 'web'];
  const probes: Probe[] = [];
  if (wanted.includes('incidecoder') && !exclude.includes('incidecoder.com')) {
    probes.push(...(await probesFromIncidecoder(brand, searchName)));
  }
  if (wanted.includes('openbeautyfacts') && !exclude.includes('world.openbeautyfacts.org')) {
    probes.push(...(await probesFromOpenBeautyFacts(brand, searchName)));
  }
  if (wanted.includes('brand-site')) probes.push(...(await probesFromBrandCatalog(brand, searchName)));
  if (wanted.includes('web')) probes.push(...(await probesFromWeb(brand, searchName, exclude)));
  const seen = new Set<string>();
  return probes.filter((probe) => !seen.has(probe.url) && Boolean(seen.add(probe.url)));
}

function chooseHit(hits: Hit[], currentHosts: string[]): Hit | null {
  const seen = new Set<string>();
  const eligible: Hit[] = [];
  for (const hit of hits) {
    if (!hit.accepted) continue;
    if (currentHosts.includes(hostOf(hit.url))) continue;
    if (seen.has(hit.url)) continue;
    seen.add(hit.url);
    eligible.push(hit);
  }
  eligible.sort((a, b) => b.containment - a.containment || b.overlap - a.overlap);
  return eligible[0] ?? null;
}

function formatNote(hit: Hit): string {
  const percent = Math.round(hit.containment * 100);
  const source =
    hit.origin === 'incidecoder'
      ? 'INCIDecoder'
      : hit.origin === 'openbeautyfacts'
        ? 'Open Beauty Facts'
        : hit.origin === 'brand-site'
          ? 'официальный сайт бренда'
          : `страница ${hostOf(hit.url)}`;
  const prefix = hit.prefix ? ', совпадают первые ингредиенты' : '';
  return `${source}; состав совпадает на ${percent}%${prefix}`;
}

/**
 * Список ингредиентов по ссылке-источнику: у баз (INCIDecoder, Open Beauty
 * Facts) свой формат страниц, поэтому разбор идёт по домену.
 */
export async function inciFromSourceUrl(url: string): Promise<string | null> {
  const host = hostOf(url);
  if (host.includes('incidecoder.com')) {
    const html = (await request(url)) as string | null;
    return html ? extractIdInci(html) : null;
  }
  const obf = url.match(/openbeautyfacts\.org\/product\/(\d+)/);
  if (obf) {
    const json = (await request(
      `https://world.openbeautyfacts.org/api/v2/product/${obf[1]}.json`,
      true,
    )) as { product?: Record<string, unknown> } | null;
    const item = json?.product ?? {};
    for (const [key, value] of Object.entries(item)) {
      if (!/^ingredients_text(_[a-z]{2})?$/.test(key)) continue;
      if (typeof value === 'string' && value.trim().length >= 20) return cleanObfInci(value);
    }
    return null;
  }
  const html = (await request(url)) as string | null;
  return html ? extractInciFromPage(html) : null;
}

async function main(): Promise<void> {
  const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
  const only = new Set(
    onlyArg
      ? onlyArg
          .slice('--only='.length)
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean)
      : [],
  );
  const aliases = (
    JSON.parse(await readFile(path.resolve('qa/corpus/source-aliases.json'), 'utf8')) as {
      aliases?: Record<string, string>;
    }
  ).aliases ?? {};
  const configPath = path.resolve('qa/corpus/second-sources.json');
  const existing = JSON.parse(await readFile(configPath, 'utf8')) as {
    generatedAt?: string;
    sources: Record<string, SourceRef>;
  };
  const sources = { ...(existing.sources ?? {}) };

  const targets = QA_MATRIX.filter(
    (product) =>
      provenanceTierOf(product) !== 'confirmed' &&
      !sources[product.id] &&
      (only.size === 0 || only.has(product.id)),
  );
  console.log(`single-source targets: ${targets.length}`);

  const attempts: Attempt[] = [];
  for (const product of targets) {
    const currentHosts = product.sources.map((source) => hostOf(source.url));
    const searchName = aliases[product.id] ?? product.name;
    process.stdout.write(`\n▸ ${product.brand} — ${product.name} … `);
    const hits: Hit[] = [];
    try {
      const probes = await collectProbes({
        brand: product.brand,
        searchName,
        excludeHosts: currentHosts,
      });
      for (const probe of probes) {
        const metric = compare(product.inci, probe.inci);
        // Слабое совпадение названия допустимо только при почти идентичном
        // составе: иначе соседний продукт бренда давал бы ложное «подтверждение».
        const weakName =
          probe.origin === 'brand-site' ? probe.score < 0.5 : probe.origin === 'openbeautyfacts' && probe.score < 0.3;
        if (weakName && metric.containment < 0.95) continue;
        hits.push({
          ...probe,
          ...metric,
          accepted: isAccepted(metric.containment, metric.overlap, metric.prefix),
        });
      }
    } catch (error) {
      console.log(`ERR ${error instanceof Error ? error.message : String(error)}`);
    }
    const chosen = chooseHit(hits, currentHosts);
    attempts.push({
      id: product.id,
      brand: product.brand,
      name: product.name,
      currentHosts,
      hits,
      chosen,
    });
    if (chosen) {
      sources[product.id] = {
        url: chosen.url,
        kind: chosen.kind,
        accessedAt: ACCESSED,
        note: formatNote(chosen),
      };
      console.log(`OK ${Math.round(chosen.containment * 100)}% ${hostOf(chosen.url)}`);
    } else if (hits.length > 0) {
      const best = hits.sort((a, b) => b.containment - a.containment)[0];
      console.log(`below-threshold best=${Math.round(best.containment * 100)}% ${hostOf(best.url)}`);
    } else {
      console.log('not-found');
    }
  }

  await writeFile(
    configPath,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), sources }, null, 2)}\n`,
    'utf8',
  );
  await writeFile(
    path.resolve('qa/corpus/second-source-report.json'),
    `${JSON.stringify({ generatedAt: new Date().toISOString(), attempts }, null, 2)}\n`,
    'utf8',
  );

  const found = attempts.filter((attempt) => attempt.chosen).length;
  const lacking = QA_MATRIX.filter((product) => {
    const domains = new Set(externalSourceDomains(product));
    const extra = sources[product.id];
    if (extra) domains.add(hostOf(extra.url));
    return domains.size < 2;
  });
  console.log(`\nsecond sources found: ${found}/${attempts.length}`);
  console.log(`still lacking a second domain: ${lacking.length}`);
  for (const product of lacking) console.log(`  · ${product.id}`);
}

const isDirectRun =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
