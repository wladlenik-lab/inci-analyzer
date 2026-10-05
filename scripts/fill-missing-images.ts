/**
 * fill-missing-images.ts — дозаполняет отсутствующие фото карточек каталога из
 * Open Beauty Facts и измеряет, какой получилась бы полнота состава (`cmp`).
 *
 * Зачем отдельный скрипт, а не пересборка каталога: пересборка меняет набор
 * карточек и их id, а здесь правка точечная — заполняется ТОЛЬКО пустое поле
 * `img` у OBF-карточек, всё остальное остаётся байт в байт. Хосты картинок
 * ограничены списком из CSP (index.html), иначе новое фото превратилось бы в
 * тихий серый placeholder: `src/data/product-image-csp.test.ts` такое ловит, но
 * лучше не приносить это в данные.
 *
 * Заодно скрипт считает, каким был бы `cmp = resolvedRaw / total` на живых тегах
 * OBF. Это измерение, а не правка: знаменатель содержит мусорные теги вроде
 * `en:atomy-absolute-bb-in-gredients` (OBF режет заголовки секций этикетки),
 * поэтому низкий `cmp` может означать «этикетка распознана плохо», а может —
 * «у OBF грязные теги». Решение по `cmp` принимается по этим числам, а не на глаз.
 *
 * Запуск:
 *   npx tsx scripts/fill-missing-images.ts            # отчёт без записи
 *   npx tsx scripts/fill-missing-images.ts --write    # применить к JSON
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildInciNameIndex, resolveInci } from '../src/services/match/productsCompile';

export {};

const V2_PRODUCT = 'https://world.openbeautyfacts.org/api/v2/product';
const UA = { 'User-Agent': 'INCIAnalyzer-CatalogRefresh/1.0 (product DB maintenance)' };
/** Хосты, разрешённые в img-src (index.html). Всё остальное не подставляем. */
const ALLOWED_IMG_HOSTS = [
  'images.openbeautyfacts.org',
  'static.openbeautyfacts.org',
  'world.openbeautyfacts.org',
  'hollyshop.ru',
];
const PACE_MS = 300;
/** Сколько карточек измерить для статистики `cmp` (не только те, что без фото). */
const CMP_SAMPLE_EVERY = 17;

interface Card {
  i: string;
  b: string;
  n: string;
  img?: string;
  ci: string[];
  c: string[];
  cmp?: number;
  src?: string;
  [key: string]: unknown;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchProduct(code: string): Promise<{ image_url?: string; tags: string[] } | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(
        `${V2_PRODUCT}/${encodeURIComponent(code)}?fields=code,image_url,ingredients_tags`,
        { headers: UA },
      );
      if (!res.ok) {
        console.error(`! HTTP ${res.status} для ${code}`);
        return null;
      }
      const json = (await res.json()) as { product?: { image_url?: string; ingredients_tags?: string[] } };
      return {
        image_url: json.product?.image_url,
        tags: Array.isArray(json.product?.ingredients_tags) ? json.product.ingredients_tags : [],
      };
    } catch (error) {
      console.error(`! fetch failed (${String(error).slice(0, 60)}) code=${code}`);
      await sleep(1200 * (attempt + 1));
    }
  }
  return null;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

async function main() {
  const write = process.argv.includes('--write');
  const target = join('src', 'data', 'products-compiled.json');
  const cards = JSON.parse(readFileSync(target, 'utf8')) as Card[];
  const cosing = JSON.parse(readFileSync(join('src', 'data', 'cosing-compiled.json'), 'utf8')) as {
    n: string;
    a?: string[];
  }[];
  const knowledge = JSON.parse(
    readFileSync(join('src', 'data', 'ingredient-knowledge.json'), 'utf8'),
  ) as Record<string, unknown>;
  const index = buildInciNameIndex(cosing, Object.keys(knowledge), [['fragrance', 'parfum']]);

  const needImage = cards.filter((c) => String(c.i).startsWith('obf:') && !c.img);
  const sample = cards.filter(
    (c, i) => String(c.i).startsWith('obf:') && i % CMP_SAMPLE_EVERY === 0,
  );
  const queue = [...new Map([...needImage, ...sample].map((c) => [c.i, c])).values()];

  console.log(
    `CARDS total=${cards.length} needImage=${needImage.length} cmpSample=${sample.length} queue=${queue.length}`,
  );

  const images = new Map<string, string>();
  const cmpRows: Array<{ id: string; cmp: number; total: number; resolved: number }> = [];
  let noImage = 0;
  let blockedHost = 0;

  for (const card of queue) {
    const code = String(card.i).slice(4);
    const data = await fetchProduct(code);
    if (!data) continue;

    if (!card.img && data.image_url) {
      const host = hostOf(data.image_url);
      if (host && ALLOWED_IMG_HOSTS.includes(host)) images.set(card.i, data.image_url);
      else blockedHost++;
    } else if (!card.img) {
      noImage++;
    }

    if (data.tags.length > 0) {
      const resolved = resolveInci(data.tags, index);
      cmpRows.push({
        id: card.i,
        cmp: Math.round((resolved.resolvedRaw / resolved.total) * 100) / 100,
        total: resolved.total,
        resolved: resolved.resolvedRaw,
      });
    }
    await sleep(PACE_MS);
  }

  console.log(
    `IMAGES filled=${images.size} obfHasNoImage=${noImage} blockedByCsp=${blockedHost} (write=${write})`,
  );
  for (const [id, url] of [...images].slice(0, 8)) console.log(`  IMG ${id} -> ${url.slice(0, 70)}`);

  if (cmpRows.length) {
    const sorted = cmpRows.map((r) => r.cmp).sort((a, b) => a - b);
    const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
    const full = cmpRows.filter((r) => r.cmp >= 0.99).length;
    const low = cmpRows.filter((r) => r.cmp < 0.5).length;
    console.log(
      `CMP sample=${cmpRows.length} min=${sorted[0]} p25=${q(0.25)} median=${q(0.5)} p75=${q(0.75)} max=${sorted[sorted.length - 1]}`,
    );
    console.log(`CMP full(>=0.99)=${full} low(<0.5)=${low}`);
    for (const r of cmpRows.slice(0, 6))
      console.log(`  CMP ${r.id} ${r.resolved}/${r.total} = ${r.cmp}`);
  }

  if (!write) {
    console.log('\nDRY-RUN: файл не изменён. Повторите с --write, чтобы применить.');
    return;
  }
  let changed = 0;
  for (const card of cards) {
    const url = images.get(card.i);
    if (url && !card.img) {
      card.img = url;
      changed++;
    }
  }
  writeFileSync(target, JSON.stringify(cards));
  console.log(`\nWROTE ${target}: заполнено фото=${changed}`);
}

void main();
