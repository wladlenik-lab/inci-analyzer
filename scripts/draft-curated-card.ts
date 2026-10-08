/**
 * draft-curated-card.ts — заготовщик ЧЕРНОВИКОВ курастных карточек со страниц
 * магазина (hollyshop / cream.shop / goldapple).
 *
 * ЗАЧЕМ. Цена, наличие и состав в каталоге живут только как НАБЛЮДЕНИЯ с
 * `url + checkedAt` (src/services/match/curatedCatalog.ts это требует и не
 * пропускает дальше). Поэтому цена не может появиться «из головы»: её можно
 * только снять со страницы. При этом решение «какую задачу средство решает» —
 * редакторское, а не парсинговое: скрипт заполняет факты и оставляет `support`
 * пустым, а в каталог черновик не попадает никогда.
 *
 * ДВЕ ЗАЩИТЫ от известных этому репо провалов:
 *  1. «harvest, молча давший ноль»: карточка без цены, штрихкода или состава НЕ
 *     создаётся, а причина пропуска печатается в отчёте;
 *  2. «пересборка, съевшая ручные правки»: скрипт пишет только в
 *     `data/curated-drafts/` и никогда не трогает `data/match-curated-products.json`.
 *
 * Запуск:
 *   npx tsx scripts/draft-curated-card.ts <url> [<url> …]        # отчёт
 *   npx tsx scripts/draft-curated-card.ts --write <url> …        # сохранить черновики
 *   npx tsx scripts/draft-curated-card.ts --write --category pads <url> …
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { splitInci } from '../src/utils/inciParser';

export {};

const UA = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) INCIAnalyzer-CatalogRefresh/1.0',
  'accept-language': 'ru',
};
/** Пауза между запросами: мы читаем витрину, а не атакуем её. */
const PACE_MS = 800;
const DRAFTS_DIR = 'data/curated-drafts';
/** Прадоподобие цены в рублях: ниже — почти всегда осколок разбора, а не товар. */
const MIN_PLAUSIBLE_PRICE = 50;

/** Секция хлебных крошек → категория каталога. Только то, что страница сказала сама. */
const BREADCRUMB_CATEGORY: Array<[RegExp, string]> = [
  [/пэды|pedy/i, 'pads'],
  [/тоники|toniki/i, 'toner'],
  [/сыворотки|syvorotki|serum/i, 'serum'],
  [/крем|krem|cream/i, 'cream'],
  [/солнцезащит|sunscreen|spf/i, 'spf'],
  [/умыван|ochishchenie|penk|gely|cleanser/i, 'cleanser'],
  [/маск|mask/i, 'mask'],
];

export interface DraftCard {
  /** Ставится deliberately false: черновики не имеют статуса проверенных. */
  needsReview: true;
  sourceUrl: string;
  checkedAt: string;
  brand: string;
  name: string;
  category: string | null;
  role: string | null;
  sku: string;
  price: number;
  currency: 'RUB';
  stock: 'in_stock' | 'out_of_stock' | 'unknown';
  package: { quantity: number; unit: 'ml' | 'g' } | null;
  country: string;
  skinTypes: string;
  declaredActives: string;
  rawInci: string[];
  image: string | null;
  /** Утверждения о целях — только руками: парсер их не выдумывает. */
  support: never[];
  /**
   * rating из JSON-LD переносится как есть, с разделением `reviewCount` и
   * `ratingCount`: на живой витрине 4.9 сопровождается именно reviewCount,
   * а в каталоге `count` — это число оценок. Подменить одно другим —
   * подделать наблюдение, поэтому черновик показывает разницу, а не выбор.
   */
  rating: { value: number; reviewCount?: number; ratingCount?: number } | null;
}

/** Ключи вроде «Вес (гр)» и «Объём (мл)» несут regex-метасимволы — без экранирования
 *  они становились группой захвата, и поле молча оставалось пустым. */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Один блок `<em>ключ</em><strong>значение</strong>` из спецификации товара. */
function spec(html: string, key: string): string {
  const re = new RegExp(
    `<em>\\s*${escapeRe(key)}\\s*<\\/em>\\s*<strong>([\\s\\S]*?)<\\/strong>`,
    'i',
  );
  const m = html.match(re);
  return m ? m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() : '';
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'");
}

/**
 * Блок состава. На живой странице `data-rel="ingredients"` встречается дважды:
 * первый — ярлык таба «Состав», второй — сама панель. Прежний поиск брал первый
 * попадание и затем добирал 12 000 символов, в результате чего в `rawInci`
 * попадал абзац описания, разбитый по запятым, — «заполненное» поле с мусором
 * внутри. Поэтому перебираем все кандидаты, берём самый составоподобный и
 * проверяем его на правдоподобие.
 */
function looksLikeInci(items: string[]): boolean {
  if (items.length < 5) return false;
  const latin = items.filter((n) => /[A-Za-z]/.test(n)).length;
  if (latin / items.length < 0.7) return false;
  // Инструкция/абзац выдаёт себя длинными «ингредиентами» и кириллицей.
  if (items.some((n) => n.length > 60)) return false;
  const cyrillic = items.filter((n) => /[а-яё]/i.test(n)).length;
  return cyrillic / items.length < 0.2;
}

function ingredientsOf(html: string): string[] {
  let best: string[] = [];
  for (const m of html.matchAll(/data-rel="ingredients"[\s\S]{0,40}>([\s\S]{0,12000}?)<\/div>/gi)) {
    const text = decodeEntities(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    const cut = text.search(/Активные компоненты|Способ применения|Описание|\bОтзывы\b/i);
    const body = cut > 0 ? text.slice(0, cut) : text;
    const items = splitInci(body)
      .map((n) => n.trim())
      .filter((n) => n.length > 1);
    if (items.length > best.length) best = items;
  }
  return looksLikeInci(best) ? best : [];
}

/** JSON-LD Product — самый надёжный источник цены/наличия/sku на этой витрине. */
function jsonLdBlocks(html: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  // Тег не обязателен в точной форме `type="application/ld+json"`: на живой
  // странице атрибуты стоят в другом порядке, и строгий шаблон молча не нашёл
  // бы ни одного блока — отсюда «нет публичной цены» там, где цена есть.
  for (const m of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1].trim());
      for (const item of Array.isArray(data) ? data : [data]) {
        if (item && typeof item === 'object') out.push(item as Record<string, unknown>);
      }
    } catch {
      /* блок не разобран — идём дальше: спецификация и так есть в разметке */
    }
  }
  return out;
}

function jsonLdProduct(html: string): Record<string, unknown> | null {
  return jsonLdBlocks(html).find((x) => x['@type'] === 'Product') ?? null;
}

/** Имена хлебных крошек из JSON-LD: категория берётся из того, что сказала витрина. */
function breadcrumbNames(html: string): string {
  const list = jsonLdBlocks(html).find((x) => x['@type'] === 'BreadcrumbList');
  const items = list?.itemListElement;
  if (Array.isArray(items) && items.length) {
    return items
      .map((i) => String((i as Record<string, unknown>).name ?? ''))
      .filter(Boolean)
      .join(' / ');
  }
  const nav = html.match(/breadcrumb[s]?[\s\S]{0,1500}/i);
  return nav ? nav[0].replace(/<[^>]+>/g, ' ') : '';
}

/**
 * Цена из offers. Отдельно защищается от собственного бага: захват «2950»
 * одной цифрой дал бы 2 ₽ и прошёл бы как настоящее наблюдение, поэтому у
 * числа есть нижняя граница правдоподобия для рубля.
 */
function priceOf(offers: Record<string, unknown>[]): { price: number | null; problems: string[] } {
  const problems: string[] = [];
  for (const o of offers) {
    const raw = o.price ?? o.lowPrice ?? o.highPrice;
    if (raw == null) continue;
    const n = Number(String(raw).replace(/[\s\u00a0]/g, ''));
    if (Number.isFinite(n) && n > 0) {
      if (n < MIN_PLAUSIBLE_PRICE) {
        problems.push(`цена ${n} ₽ выглядит артефактом разбора (ниже ${MIN_PLAUSIBLE_PRICE} ₽)`);
        continue;
      }
      if (String(o.priceCurrency ?? 'RUB').toUpperCase() !== 'RUB') {
        problems.push(`валюта ${String(o.priceCurrency)} — в каталоге только рубли`);
        continue;
      }
      return { price: n, problems };
    }
  }
  return { price: null, problems };
}

/**
 * Картинка из JSON-LD: витрина отдаёт её то строкой, то объектом
 * `{"@type":"ImageObject","url":…}`, то массивом таких объектов. Наивный
 * String() давал «[object Object]», и в черновик ехал мусор вместо ссылки.
 */
function imageOf(ld: Record<string, unknown> | null): string | null {
  const raw = ld?.image;
  const first = Array.isArray(raw) ? raw[0] : raw;
  let path: string | null = null;
  if (typeof first === 'string') path = first.trim();
  else if (first && typeof first === 'object') {
    const url = (first as Record<string, unknown>).url;
    if (typeof url === 'string') path = url.trim();
  }
  if (!path || path.includes('object Object')) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `https://hollyshop.ru${path.startsWith('/') ? path : `/${path}`}`;
}

function availability(v: unknown): DraftCard['stock'] {
  const s = typeof v === 'string' ? v : ((v as Record<string, unknown>)?.['@type'] ?? '');
  if (/InStock/i.test(String(s))) return 'in_stock';
  if (/OutOfStock|SoldOut/i.test(String(s))) return 'out_of_stock';
  return 'unknown';
}

/**
 * Разобрать страницу товара. Возвращает черновик либо список причин, по которым
 * черновик не создаётся — «молча ноль» здесь запрещено.
 */
export function parseProductPage(
  html: string,
  url: string,
  opts: { category?: string; role?: string; checkedAt?: string } = {},
): { draft?: DraftCard; problems: string[] } {
  const problems: string[] = [];
  const ld = jsonLdProduct(html);
  const ldOffers = (Array.isArray(ld?.offers) ? ld?.offers : [ld?.offers]).filter(
    Boolean,
  ) as Array<Record<string, unknown>>;
  const offer = ldOffers[0];

  const name = decodeEntities(
    (ld?.name as string) || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '',
  )
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const sku = String(ld?.sku || spec(html, 'Штрихкод') || '').trim();
  const rawInci = ingredientsOf(html);
  const { price, problems: priceProblems } = priceOf(ldOffers);
  const problems2 = [...problems, ...priceProblems];

  if (!name) problems2.push('нет названия товара');
  if (!/^\d{8,14}$/.test(sku)) problems2.push('нет штрихкода/sku');
  if (price == null) problems2.push('нет публичной цены');
  if (rawInci.length < 3) problems2.push(`слишком короткий список INCI (${rawInci.length})`);

  const brand = decodeEntities(
    typeof ld?.brand === 'string'
      ? ld.brand
      : (((ld?.brand as Record<string, unknown>)?.name as string) ?? '') || spec(html, 'Производитель'),
  ).trim();
  if (!brand) problems2.push('не указан производитель');

  const crumbs = breadcrumbNames(html);
  const category =
    opts.category ?? BREADCRUMB_CATEGORY.find(([re]) => re.test(crumbs))?.[1] ?? null;
  if (!category) problems2.push('категория не распознана по крошкам — передайте --category');

  if (problems2.length) return { problems: problems2 };
  // Цена обязательна и выше уже проверена; повтор нужен, чтобы тип остался
  // `number` без приведения — а не потому что мы ждём тут null.
  if (price == null) return { problems: [...problems2, 'нет публичной цены'] };

  const weight = spec(html, 'Вес (гр)');
  const volume = spec(html, 'Объём (мл)');
  const pack =
    weight && Number(weight) > 0
      ? { quantity: Number(weight), unit: 'g' as const }
      : volume && Number(volume) > 0
        ? { quantity: Number(volume), unit: 'ml' as const }
        : null;

  const ar = (ld?.aggregateRating ?? null) as Record<string, unknown> | null;
  const ratingValue = ar ? Number(ar.ratingValue ?? ar['@value']) : NaN;
  const rating =
    ar && Number.isFinite(ratingValue)
      ? {
          value: ratingValue,
          ...(ar.reviewCount != null ? { reviewCount: Number(ar.reviewCount) } : {}),
          ...(ar.ratingCount != null ? { ratingCount: Number(ar.ratingCount) } : {}),
        }
      : null;

  return {
    problems: problems2,
    draft: {
      needsReview: true,
      sourceUrl: url,
      checkedAt: opts.checkedAt ?? new Date().toISOString().slice(0, 10) + 'T00:00:00Z',
      brand,
      name,
      category,
      role: opts.role ?? null,
      sku,
      price,
      currency: 'RUB',
      stock: offer ? availability(offer.availability) : 'unknown',
      package: pack,
      country: spec(html, 'Страна'),
      skinTypes: spec(html, 'Тип кожи'),
      declaredActives: spec(html, 'Активные компоненты'),
      rawInci,
      image: imageOf(ld),
      support: [],
      rating,
    },
  };
}

const slugOf = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const flag = (name: string): string | undefined => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const urls = args.filter((a) => /^https:\/\//.test(a));
  if (!urls.length) {
    console.error('использование: npx tsx scripts/draft-curated-card.ts [--write] <url> …');
    process.exit(1);
  }

  if (write) mkdirSync(DRAFTS_DIR, { recursive: true });
  let made = 0;
  const skipped: string[] = [];

  for (const url of urls) {
    try {
      const res = await fetch(url, { headers: UA });
      const html = await res.text();
      if (!res.ok) {
        skipped.push(`${url} — HTTP ${res.status}`);
        continue;
      }
      const { draft, problems } = parseProductPage(html, url, {
        category: flag('--category'),
        role: flag('--role'),
      });
      if (!draft) {
        skipped.push(`${url} — ${problems.join('; ')}`);
        continue;
      }
      made++;
      console.log(
        `${draft.category}/${draft.brand} ${draft.name.slice(0, 40)} → ${draft.price} ₽, ${draft.stock}, INCI ${draft.rawInci.length}`,
      );
      if (write) {
        const file = join(DRAFTS_DIR, `${slugOf(draft.brand + '-' + draft.name)}.json`);
        writeFileSync(file, JSON.stringify(draft, null, 2) + '\n', 'utf8');
      }
    } catch (err) {
      skipped.push(`${url} — сбой ${(err as Error).message}`);
    }
    await new Promise((r) => setTimeout(r, PACE_MS));
  }

  console.log(
    `\nчерновиков: ${made} из ${urls.length}${write ? ` (→ ${DRAFTS_DIR}/)` : ' (отчёт без записи)'}`,
  );
  if (skipped.length) {
    console.log('пропущено (причина названа, молчаливого нуля нет):');
    for (const s of skipped) console.log('  • ' + s);
  }
}

if (process.argv[1] && process.argv[1].includes('draft-curated-card')) void main();
