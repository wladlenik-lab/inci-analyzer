/**
 * download-obf-products.ts — harvest raw face-care products from Open Beauty
 * Facts for the «Мэтч» product database.
 *
 * Strategy (validated by .dbg/probe-obf-*.ts and .dbg/diag-*.ts):
 *   - v2 /api/v2/search IGNORES search_terms (returns same 74k-product set for
 *     any term) → text search MUST go through cgi/search.pl (v1), which
 *     respects search_terms and returns compact `ingredients[]` ids.
 *   - v2 brands_tags crawl works fine → keep it for curated brands.
 *   - Polite pacing: 400 ms between requests, custom User-Agent, one retry
 *     on 429/5xx with backoff.
 *
 * Output: data/obf-products-raw.json
 *   { harvestedAt, stats, products: RawObfProduct[] }
 *
 * Run: npx tsx scripts/download-obf-products.ts
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export {};

const V2_BASE = 'https://world.openbeautyfacts.org/api/v2/search';
const CGI_BASE = 'https://world.openbeautyfacts.org/cgi/search.pl';
const UA = {
  'User-Agent': 'INCIAnalyzer-MatchHarvest/1.0 (product DB build; contact: local dev)',
};
const PAGE_SIZE = 100;
/**
 * v1 (cgi/search.pl) обрывает соединение на больших страницах: замерено —
 * page_size=24 отдаёт 24 товара, а 50 и 100 заканчиваются `TypeError:
 * terminated`. Поэтому для текстового поиска размер свой, и раньше весь
 * текстовый этап молча возвращал ноль товаров (fetch → null → «+0» в логе,
 * неотличимое от «совпадений нет»).
 */
const CGI_PAGE_SIZE = 24;
const PACE_MS = 400;
const MAX_PAGES_PER_TERM = 12;
const MAX_PAGES_PER_BRAND = 6;
/** v2 no-filter pagination walks the whole catalog (diag: page sets differ).
 * 40 pages ≈ top-4000 products by default (popularity/completeness) order.
 * NOTE: API caps depth at ~1000 — pages past 10 return empty. */
const CATALOG_PAGES = 12;

/** Country slices bypass the 1000-deep catalog cap: each country's top-1000
 * is a separate slice (france count=20709, germany=6154, south-korea=37). */
const COUNTRIES = [
  'france',
  'germany',
  'spain',
  'italy',
  'united-kingdom',
  'united-states',
  'poland',
  'netherlands',
  'sweden',
  'turkey',
  'south-korea',
  'japan',
  'belgium',
  'austria',
  'switzerland',
];
const PAGES_PER_COUNTRY = 10;

const SEARCH_TERMS = [
  // Product types
  'face serum',
  'serum',
  'face cream',
  'moisturizer',
  'sunscreen',
  'sun cream',
  'face mask',
  'sheet mask',
  'toner',
  'face cleanser',
  'cleanser',
  'essence',
  'ampoule',
  'eye cream',
  'gel cream',
  'sleeping mask',
  'micellar',
  'peeling',
  'day cream',
  'night cream',
  'bb cream',
  'facial oil',
  'face mist',
  'clay mask',
  'eye gel',
  'spf 50',
  'moisturising cream',
  'face lotion',
  // Face-specific product types in major OBF languages (diag-obf-cats:
  // DE/FR/PL/IT/TR catalogs are deep but English terms don't reach them)
  'gesichtscreme',
  'tagescreme',
  'nachtcreme',
  'gesichtsmaske',
  'augencreme',
  'gesichtsserum',
  'reinigungsgel',
  'crème visage',
  'masque visage',
  'crème de nuit',
  'crème de jour',
  'eau micellaire',
  'lotion tonique',
  'sérum visage',
  'soin visage',
  'krem do twarzy',
  'maseczka',
  'tonik do twarzy',
  'crema viso',
  'maschera viso',
  'crema facial',
  'mascarilla facial',
  'crema de noche',
  'yüz kremi',
  'yüz maskesi',
  'yüz toniği',
  // Toner-focused terms (OBF toner coverage is thin — diag-toner-opportunity)
  'face toner',
  'gesichtswasser',
  'tonique',
  'tonico',
  'rose water',
  'hydrolat',
  // Hair terms. До этого список был почти целиком «лицевым», и волосатые
  // карточки попадали в каталог только из брендовых/страновых обходов. В
  // собранном каталоге это дало перекос: shampoo=151, а hair_mask=2, scalp=2,
  // leave_in=4, hair_serum=9 — то есть «маска для волос» фактически не
  // отвечала. Порядок намеренный: сначала тонкие категории, шампуни в конце.
  'hair mask',
  'hair treatment mask',
  'haarmaske',
  'masque cheveux',
  'maschera capelli',
  'mascarilla capilar',
  'maska do włosów',
  'saç maskesi',
  'scalp scrub',
  'scalp tonic',
  'scalp serum',
  'leave-in conditioner',
  'leave in treatment',
  'hair serum',
  'haarserum',
  'sérum cheveux',
  'hair oil',
  'haaröl',
  'huile capillaire',
  'olejek do włosów',
  'hair conditioner',
  'haarspülung',
  'après-shampooing',
  'balsamo capelli',
  'acondicionador',
  'odżywka do włosów',
  'saç kremi',
  'shampoo',
  // Korean / Japanese brand names as TEXT search — v2 brand tags miss them
  // (probe: beauty-of-joseon=0 via brands_tags), but product names match.
  'cosrx',
  'innisfree',
  'laneige',
  'missha',
  'etude',
  'mizon',
  'benton',
  'klairs',
  'purito',
  'isntree',
  'skin1004',
  'beauty of joseon',
  'some by mi',
  'round lab',
  'torriden',
  'anua',
  'numbuzin',
  'manyo',
  'elizavecca',
  'holika holika',
  'dr jart',
  'medicube',
  'hada labo',
  'biore uv',
  'skin aqua',
  // Russian / CIS brand names as TEXT search (same logic as Korean brands:
  // v2 brand tags miss them, but product names may match)
  'natura siberica',
  'librederm',
  'black pearl',
  'art fact',
  'planeta organica',
  'recepies of grandmother agafia',
  'clean line',
  'novosvit',
  'siberina',
];

/**
 * Curated brands. Korean brands are nearly absent from OBF brand tags
 * (probe: 0–4 products each) but text search finds them; the seed file
 * (data/products-seed.json) covers what OBF lacks entirely.
 */
const BRANDS = [
  // Western pharmacy / derm
  'la-roche-posay', 'cerave', 'vichy', 'bioderma', 'avene', 'eucerin',
  'uriage', 'topicrem', 'mixa', 'svr', 'ducray',
  // Mass market
  'nivea', 'garnier', 'neutrogena', 'olay', 'l-oreal-paris',
  // Indie / active-focused western
  'the-ordinary', 'the-inkey-list', 'good-molecules', 'paula-s-choice',
  'geek-gorgeous', 'cos-de-baha', 'revolution-skincare', 'the-body-shop',
  'pixi', 'first-aid-beauty', 'madhippie', 'facetheory', 'q+a',
  // Korean (sparse on OBF brand tags, harvested anyway)
  'cosrx', 'beauty-of-joseon', 'some-by-mi', 'isntree', 'skin1004',
  'purito', 'dear-klairs', 'innisfree', 'laneige', 'etude-house', 'missha',
  'mizon', 'benton', 'iunik', 'axis-y', 'round-lab', 'torriden',
  'vt-cosmetics', 'medicube', 'anua', 'numbuzin', 'haruharu-wonder',
  'manyo', 'elizavecca', 'secret-key', 'holika-holika', 'the-face-shop',
  'dr-jart',
  // More k-beauty / j-beauty
  'the-saem', 'apieu', 'huxley', 'thank-you-farmer', 'sioris', 'whamisa',
  'pyunkang-yul', 'abib', 'beplain', 'heimish', 'neogen', 'd-alba',
  // Western premium / derm / niche
  'embryolisse', 'garancia', 'nuxe', 'caudalie', 'kiehl-s', 'clinique',
  'clarins', 'estee-lauder', 'shiseido', 'origins', 'murad', 'dermalogica',
  'drunk-elephant', 'tatcha', 'fresh', 'sunday-riley', 'eltamd', 'cetaphil',
  'aveeno', 'vanicream', 'filorga', 'rilastil', 'babor', 'lavera', 'weleda',
  'yves-rocher', 'sephora', 'rituals', 'kiko-milano',
  // Russian / CIS brands (sparse on OBF, text search may find some)
  'natura-siberica', 'librederm', 'black-pearl', 'art-fact',
  'evalar', 'novosvit', 'green-pharma', 'siberina', 'organic-shop',
  'repev', 'clean-line', 'sto-receptov-krasoty', 'barkhatnie-tyagotchki',
  'planeta-organica', 'grandmother-agafias-recipes',
];

const V2_FIELDS = [
  'code',
  'product_name',
  'generic_name',
  'brands',
  'categories_tags',
  'ingredients_tags',
  'image_url',
].join(',');

const CGI_FIELDS = [
  'code',
  'product_name',
  'generic_name',
  'brands',
  'categories_tags',
  'ingredients',
  'image_url',
].join(',');

interface RawObfProduct {
  code: string;
  product_name?: string;
  generic_name?: string;
  brands?: string;
  categories_tags_en?: string[];
  ingredients_tags?: string[];
  image_url?: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function normalizeCategories(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  return tags
    .filter((t): t is string => typeof t === 'string' && t.startsWith('en:'))
    .map((t) => t.slice(3));
}

function normRecord(p: any, ingredientTags: string[]): RawObfProduct {
  return {
    code: String(p.code ?? ''),
    product_name: p.product_name,
    generic_name: p.generic_name,
    brands: p.brands,
    categories_tags_en: normalizeCategories(p.categories_tags),
    ingredients_tags: ingredientTags,
    image_url: p.image_url,
  };
}

async function fetchJson(url: string): Promise<any | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { headers: UA });
      if (res.status === 429 || res.status >= 500) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
      if (!res.ok) {
        console.error(`\n! HTTP ${res.status} ${url.slice(0, 110)}`);
        return null;
      }
      return await res.json();
    } catch (error) {
      // Молчаливый null здесь уже один раз стоил нам всего текстового этапа:
      // ошибка сети выглядела как «совпадений нет».
      console.error(
        `\n! fetch failed (${String(error).slice(0, 60)}) ${url.slice(0, 90)}`,
      );
      await sleep(1500 * (attempt + 1));
    }
  }
  return null;
}

/** Text search via v1 search.pl — the only endpoint honoring search_terms. */
async function fetchTermPage(term: string, page: number): Promise<RawObfProduct[]> {
  const url =
    `${CGI_BASE}?search_terms=${encodeURIComponent(term)}&search_simple=1&action=process` +
    `&json=true&page_size=${CGI_PAGE_SIZE}&page=${page}&lc=en&fields=${CGI_FIELDS}`;
  const data = await fetchJson(url);
  if (!data) return [];
  return (data.products ?? []).map((p: any) => {
    // v1 ingredient ids ("en:water", "fr:eau") — keep English tags only.
    const tags = (p.ingredients ?? [])
      .map((i: any) => i?.id)
      .filter((id: unknown): id is string => typeof id === 'string' && id.startsWith('en:'));
    return normRecord(p, tags);
  });
}

/** Brand crawl via v2 — brands_tags filter works there. */
async function fetchBrandPage(brand: string, page: number): Promise<RawObfProduct[]> {
  const filter = brand ? `brands_tags=${encodeURIComponent(brand)}&` : '';
  const url = `${V2_BASE}?${filter}fields=${V2_FIELDS}&page_size=${PAGE_SIZE}&page=${page}&lc=en`;
  const data = await fetchJson(url);
  if (!data) return [];
  return (data.products ?? []).map((p: any) =>
    normRecord(p, Array.isArray(p.ingredients_tags) ? p.ingredients_tags : []),
  );
}

/** Country-sliced catalog crawl via v2. */
async function fetchCountryPage(country: string, page: number): Promise<RawObfProduct[]> {
  const url =
    `${V2_BASE}?countries_tags=${encodeURIComponent(country)}` +
    `&fields=${V2_FIELDS}&page_size=${PAGE_SIZE}&page=${page}&lc=en`;
  const data = await fetchJson(url);
  if (!data) return [];
  return (data.products ?? []).map((p: any) =>
    normRecord(p, Array.isArray(p.ingredients_tags) ? p.ingredients_tags : []),
  );
}

async function harvest(
  label: string,
  fetchPage: (page: number) => Promise<RawObfProduct[]>,
  maxPages: number,
  sink: Map<string, RawObfProduct>,
  pageSize: number = PAGE_SIZE,
): Promise<void> {
  for (let page = 1; page <= maxPages; page++) {
    const products = await fetchPage(page);
    let fresh = 0;
    for (const p of products) {
      if (!p.code || sink.has(p.code)) continue;
      sink.set(p.code, p);
      fresh++;
    }
    process.stdout.write(
      `\r${label.padEnd(24)} page ${page}/${maxPages}  +${fresh}  (total ${sink.size})   `,
    );
    if (products.length < pageSize) break; // last page
    await sleep(PACE_MS);
  }
  process.stdout.write('\n');
}

async function main() {
  const startedAt = Date.now();
  const sink = new Map<string, RawObfProduct>();

  console.log('=== OBF harvest: text search (cgi/search.pl) ===');
  for (const term of SEARCH_TERMS) {
    await harvest(
      `term: ${term}`,
      (p) => fetchTermPage(term, p),
      MAX_PAGES_PER_TERM,
      sink,
      CGI_PAGE_SIZE,
    );
    await sleep(PACE_MS);
  }

  console.log('\n=== OBF harvest: catalog walk (v2, no filter) ===');
  await harvest('catalog', (p) => fetchBrandPage('', p), CATALOG_PAGES, sink);

  console.log('\n=== OBF harvest: country slices (v2) ===');
  for (const country of COUNTRIES) {
    await harvest(`country: ${country}`, (p) => fetchCountryPage(country, p), PAGES_PER_COUNTRY, sink);
    await sleep(PACE_MS);
  }

  console.log('\n=== OBF harvest: brands (v2) ===');
  for (const brand of BRANDS) {
    await harvest(`brand: ${brand}`, (p) => fetchBrandPage(brand, p), MAX_PAGES_PER_BRAND, sink);
    await sleep(PACE_MS);
  }

  const products = [...sink.values()];
  const withInci = products.filter((p) => (p.ingredients_tags ?? []).length >= 8).length;
  const withImage = products.filter((p) => !!p.image_url).length;
  const withBrand = products.filter((p) => !!p.brands).length;

  // Не пишем бесполезный дамп. Пустой data/obf-products-raw.json опаснее
  // отсутствующего: билдер каталога на нём собрал бы базу из одних seed-карточек.
  // Порог — не «хоть что-то», а минимум, ниже которого сборку делать нельзя
  // (в build-products-db.ts стоит парный порог по INCI-богатым товарам).
  const MIN_HARVEST = 500;
  if (withInci < MIN_HARVEST) {
    console.error(
      `\n✖ Харвест не удался: товаров=${products.length}, с ≥8 тегами INCI=${withInci} ` +
        `(нужно ≥ ${MIN_HARVEST}). Файл НЕ записан. Смотрите строки «fetch failed» выше: ` +
        `обычно это обрыв соединения или смена параметров API.`,
    );
    process.exitCode = 1;
    return;
  }

  const out = {
    harvestedAt: new Date().toISOString(),
    stats: {
      total: products.length,
      withInci8plus: withInci,
      withImage,
      withBrand,
      terms: SEARCH_TERMS.length,
      brands: BRANDS.length,
      durationSec: Math.round((Date.now() - startedAt) / 1000),
    },
    products,
  };

  mkdirSync('data', { recursive: true });
  const target = join('data', 'obf-products-raw.json');
  writeFileSync(target, JSON.stringify(out));
  console.log(`\n✅ Wrote ${target}`);
  console.log(
    `   total=${products.length}  inci>=8: ${withInci}  image: ${withImage}  brand: ${withBrand}` +
      `  duration: ${out.stats.durationSec}s`,
  );
}

main().catch((e) => {
  console.error('❌ harvest failed:', e);
  process.exit(1);
});
