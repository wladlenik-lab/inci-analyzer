/**
 * Пополнение каталога из полной выгрузки Open Beauty Facts (лицензия ODbL).
 *
 *   curl -O https://static.openbeautyfacts.org/data/en.openbeautyfacts.org.products.csv.gz
 *   npx tsx scripts/import-obf-dump.ts <путь к .csv.gz> [--dry-run]
 *   npx tsx scripts/enrich-products-compiled.ts
 *
 * Почему выгрузка, а не API (download-obf-products.ts): API отдаёт не глубже
 * тысячи позиций на запрос, а здесь вся база одним файлом.
 *
 * Скрипт только ДОБАВЛЯЕТ: существующие карточки, их фото и правки не трогает.
 * Составы не дописываются и не угадываются. Карточка берётся, если этикетка
 * распознана справочником хотя бы на 80 % и в ней не меньше 8 ингредиентов.
 */
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import {
  buildInciNameIndex,
  categorizeProduct,
  dedupKeyOf,
  extractTraits,
  isNonCareProduct,
  parseSpf,
  repairSplitNames,
  retailersForBrand,
  tierForBrand,
  type BudgetTier,
  type CompactProduct,
  type TraitContext,
} from '../src/services/match/productsCompile';
import { normalizeIngredientName } from '../src/data/ingestRegistry';
import { findUvFilter } from '../src/data/uvRegistry';
import { splitInci, stripInciHeader } from '../src/utils/inciParser';

const CATALOG = 'src/data/products-compiled.json';
const MIN_INGREDIENTS = 8;
const MAX_INGREDIENTS = 90;
const MIN_RECOGNIZED = 0.8;

/** Юрлица, которые OBF ставит на место марки: настоящая идёт следом. */
const COMPANIES = new Set(
  [
    "l'oreal norge as",
    'unilever',
    'henkel',
    'beiersdorf',
    'procter gamble',
    'p g',
    'brynild gruppen as',
    'swiss toniq geneva',
    'les cosmetiques design paris',
    'johnson johnson',
    'colgate palmolive',
    'pierre fabre',
    'laboratoires expanscience',
    'coty',
    'estee lauder companies',
    'lvmh',
    'kao',
    'shiseido company',
    'reckitt',
    'gsk',
  ].map(brandKey),
);

/** Как марку пишут на упаковке: OBF хранит «kiehl-s-since-1851». */
const BRAND_DISPLAY: Record<string, string> = {
  loreal: "L'Oréal Paris",
  lorealparis: "L'Oréal Paris",
  lorealprofessionnel: "L'Oréal Professionnel",
  kiehlssince1851: "Kiehl's",
  kiehls: "Kiehl's",
  larocheposay: 'La Roche-Posay',
  burtsbees: "Burt's Bees",
  yvesrocher: 'Yves Rocher',
  thebodyshop: 'The Body Shop',
  headshoulders: 'Head & Shoulders',
  lovebeautyandplanet: 'Love Beauty and Planet',
  ogx: 'OGX',
  dm: 'dm',
  tresemme: 'TRESemmé',
  avene: 'Avène',
  eauthermaleavene: 'Avène',
  svr: 'SVR',
  dhc: 'DHC',
  elf: 'e.l.f.',
  garnierdelialambresolaire: 'Garnier',
};

/**
 * Тело, руки, душ, бритьё — на языках, которые правила каталога не знают:
 * «Douche Crème» и «Crème pieds» иначе попадали в кремы для лица.
 */
const NOT_FACE =
  /(?<!\p{L})(?:douche|dusch\p{L}*|ducha|doccia|shower|bain|bath|bagno|bade\p{L}*|pieds?|fu(?:ß|ss)\p{L}*|feet|foot|pies|piedi|mains?|hand\p{L}*|manos|mani|körper\p{L}*|corps|corpo\p{L}*|body\p{L}*|bodylotion|lichaam\p{L}*|cuerpo|intim\p{L}*|rasage|rasier\p{L}*|shav\p{L}*|pre-shave|afeitar|barbe|bart\p{L}*|beard|savon\p{L}*|soap\p{L}*|seifen?\p{L}*|jab[oó]n\p{L}*|sapone|nagel\p{L}*|nails?|ongles?|d[eé]o|d[eé]odor\p{L}*|zahn\p{L}*|tooth\p{L}*|dent\p{L}*|tattoo\p{L}*|massage\p{L}*|couches?|windel\p{L}*|diaper|nappy|lingettes?|lippen\p{L}*|lèvres|labial\p{L}*|lips?|тел[оа]|рук|ног|душ[а]?)(?!\p{L})/iu;
const FACE =
  /(?<!\p{L})(?:visage|face|facial\p{L}*|gesicht\p{L}*|rostro|cara|viso|yeux|eyes?|augen\p{L}*|ojos|occhi|twarz\p{L}*|лиц[оа])(?!\p{L})/iu;

/** Декоративная косметика, которую правила каталога пропускают по слову «cream». */
const DECORATIVE =
  /(?<!\p{L})(?:contour\p{L}*|bronz\p{L}*|blush\p{L}*|highlighter|concealer|foundation|mascara|eyeliner|lipstick|make-?up(?! remover)|fond de teint|anti-?cernes|puder|poudre|teint[ée]e?s?|getönt\p{L}*|tinted)(?!\p{L})/iu;

function deaccent(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function brandKey(s: string): string {
  return deaccent(s)
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/g, '');
}

function titleCase(s: string): string {
  return s.replace(
    /(^|[\s(/&-])(\p{Ll})/gu,
    (_m, before: string, ch: string) => before + ch.toUpperCase(),
  );
}

function resolveBrand(field: string, known: Map<string, string>): string | null {
  const parts = field
    .split(',')
    .map((b) => b.trim())
    .filter(Boolean);
  const brand = parts.find((b) => !COMPANIES.has(brandKey(b)));
  if (!brand) return null;
  const key = brandKey(brand);
  if (key.length < 2 || key.length > 32) return null;
  if (known.has(key)) return known.get(key)!;
  if (BRAND_DISPLAY[key]) return BRAND_DISPLAY[key];
  const readable = /\s/.test(brand) ? brand : brand.replace(/-/g, ' ');
  return readable === readable.toLowerCase() ? titleCase(readable) : readable;
}

function cleanTitle(raw: string, brand: string): string {
  let name = raw
    .replace(/&quot;|["«»“”]/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    // Объём и цена — не часть названия: «Shampoo 250 ml» и «Shampoo» — одно средство.
    .replace(/[,(–-]?\s*\b\d+(?:[.,]\d+)?\s?(?:ml|cl|l|g|gr|oz|fl\.?\s?oz|мл|г)\b\.?\)?/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.;:–-]+|[\s,;:–-]+$/g, '')
    .trim();
  const escaped = brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  name = name.replace(new RegExp(`^${escaped}\\s*[-–:|]?\\s+`, 'i'), '');
  return /\p{Lu}{4,}/u.test(name) && name === name.toUpperCase()
    ? titleCase(name.toLowerCase())
    : name.charAt(0).toUpperCase() + name.slice(1);
}

/** Мусорные названия: штрихкод, одно слово-категория, чужая письменность. */
function isUsableTitle(name: string, brand: string): boolean {
  if (name.length < 6 || name.length > 110) return false;
  if (/[^\p{Script=Latin}\p{Script=Cyrillic}\p{N}\p{P}\p{S}\p{Zs}\p{M}]/u.test(name)) return false;
  if ((name.match(/\p{L}/gu) ?? []).length < 5) return false;
  if (/\b(?:test|unknown|sample|xxx)\b/i.test(name)) return false;
  return brandKey(name) !== brandKey(brand);
}

async function main() {
  const [dump, ...flags] = process.argv.slice(2);
  if (!dump) throw new Error('Укажите путь к en.openbeautyfacts.org.products.csv.gz');
  const load = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

  const catalog = load<CompactProduct[]>(CATALOG);
  const cosing = load<Array<{ n: string; a?: string[] }>>('src/data/cosing-compiled.json');
  const knowledge = load<
    Record<string, { comedogenic?: number; pregnancySafe?: boolean; bestFor?: string[] }>
  >('src/data/ingredient-knowledge.json');
  const tiers = Object.fromEntries(
    Object.entries(load<Record<string, unknown>>('data/brand-tiers.json')).filter(
      ([k, v]) => !k.startsWith('_') && typeof v === 'number',
    ),
  ) as Record<string, BudgetTier>;
  const retailers = load<Record<string, string[]>>('data/retailers.json');

  const index = buildInciNameIndex(cosing, Object.keys(knowledge), [
    ['fragrance', 'parfum'],
    ['vitamin e', 'tocopherol'],
  ]);
  const byName = new Map(Object.entries(knowledge).map(([k, v]) => [k.toLowerCase(), v]));
  const traitCtx: TraitContext = {
    comedogenicOf: (name) => byName.get(name)?.comedogenic ?? null,
    uvTypeOf: (name) => {
      const type = findUvFilter(name)?.type;
      return type ? (type === 'mineral' ? 'mineral' : 'chemical') : null;
    },
  };

  const knownBrands = new Map(catalog.map((p) => [brandKey(p.b), p.b]));
  const ids = new Set(catalog.map((p) => p.i));
  const titles = new Set(catalog.map((p) => dedupKeyOf(p.b, p.n)));
  /** Одна формула той же марки под разными названиями — это фасовки и языки. */
  const formulas = new Set(catalog.map((p) => `${brandKey(p.b)}|${p.ci.join(',')}`));
  const today = new Date().toISOString().slice(0, 10);
  const stats: Record<string, number> = {};
  const skip = (reason: string) => {
    stats[reason] = (stats[reason] ?? 0) + 1;
  };
  const added: CompactProduct[] = [];

  const lines = createInterface({
    input: createReadStream(dump).pipe(createGunzip()),
    crlfDelay: Infinity,
  });
  let columns: Map<string, number> | null = null;
  for await (const line of lines) {
    const cells = line.split('\t');
    if (!columns) {
      columns = new Map(cells.map((name, i) => [name, i]));
      continue;
    }
    const get = (name: string) => cells[columns!.get(name) ?? -1]?.trim() ?? '';
    const id = `obf:${get('code')}`;
    const rawInci = get('ingredients_text');
    if (!rawInci || rawInci.length > 8000) {
      skip('нет состава');
      continue;
    }
    if (ids.has(id)) {
      skip('уже в каталоге');
      continue;
    }
    const brand = resolveBrand(get('brands_en') || get('brands_tags'), knownBrands);
    if (!brand) {
      skip('нет марки');
      continue;
    }
    const name = cleanTitle(get('product_name'), brand);
    if (!isUsableTitle(name, brand)) {
      skip('негодное название');
      continue;
    }
    const tags = get('categories_tags')
      .split(',')
      .filter((t) => t.startsWith('en:'))
      .map((t) => t.slice(3));
    const categories = categorizeProduct(name, get('generic_name'), tags);
    const wrongPlace =
      !categories.includes('hair') &&
      (DECORATIVE.test(name) || (NOT_FACE.test(name) && !FACE.test(name)));
    if (
      categories.length === 0 ||
      wrongPlace ||
      isNonCareProduct({ n: name, b: brand, c: categories })
    ) {
      skip('не уход за лицом и волосами');
      continue;
    }

    const tokens = splitInci(stripInciHeader(rawInci))
      .map(normalizeIngredientName)
      .filter((t) => t.length > 2);
    const matched: string[] = [];
    let recognized = 0;
    for (const token of tokens) {
      const canonical = index.get(token) ?? index.get(token.replace(/-/g, ' '));
      if (!canonical) continue;
      recognized++;
      if (!matched.includes(canonical)) matched.push(canonical);
    }
    const ci = repairSplitNames(matched, index);
    const share = tokens.length ? recognized / tokens.length : 0;
    if (ci.length < MIN_INGREDIENTS || ci.length > MAX_INGREDIENTS || share < MIN_RECOGNIZED) {
      skip('состав распознан плохо');
      continue;
    }

    const title = dedupKeyOf(brand, name);
    const formula = `${brandKey(brand)}|${ci.join(',')}`;
    if (titles.has(title) || formulas.has(formula)) {
      skip('дубль');
      continue;
    }
    titles.add(title);
    formulas.add(formula);
    ids.add(id);
    if (!knownBrands.has(brandKey(brand))) knownBrands.set(brandKey(brand), brand);

    const facts = ci.map((n) => byName.get(n)).filter((f) => f !== undefined);
    const concerns = [...new Set(facts.flatMap((f) => f.bestFor ?? []))];
    const stores = retailersForBrand(brand, retailers);
    const spf = categories.includes('spf') ? parseSpf(name) : undefined;
    added.push({
      i: id,
      b: brand,
      n: name,
      c: categories,
      ci,
      tr: extractTraits(ci, traitCtx),
      t: tierForBrand(brand, tiers),
      img: '',
      ...(facts.some((f) => f.pregnancySafe === false) && { p: 1 as const }),
      ...(concerns.length > 0 && { cf: concerns }),
      src: 'obf',
      ...(stores.length > 0 && { rt: stores }),
      ...(spf && { spf }),
      cmp: Math.round(share * 100) / 100,
      firstSeen: today,
    });
    skip('ДОБАВЛЕНО');
  }

  const brandsBefore = new Set(catalog.map((p) => brandKey(p.b))).size;
  const all = [...catalog, ...added];
  console.table(stats);
  console.log(
    `карточек: ${catalog.length} → ${all.length}, марок: ${brandsBefore} → ${new Set(all.map((p) => brandKey(p.b))).size}`,
  );
  if (flags.includes('--dry-run')) {
    for (let i = 0; i < added.length; i += Math.ceil(added.length / 40)) {
      const p = added[i];
      console.log(`${p.b} | ${p.n} | ${p.c.join('+')} | ${p.ci.length} | ${p.ci.slice(0, 3).join(', ')}`);
    }
    return;
  }
  writeFileSync(CATALOG, JSON.stringify(all));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
