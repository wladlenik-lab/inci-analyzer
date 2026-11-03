/**
 * enrich-products-compiled.ts — offline post-process of «Мэтч» product DB.
 *
 * WHY: data/obf-products-raw.json (the builder's raw input) is not committed,
 * so we cannot re-run build-products-db.ts to add the new derived fields. This
 * script reads the *compiled* JSON (which already carries ordered `ci`, `b`,
 * `n`, `c`) and recomputes the pure, offline-only fields via the SAME
 * `enrichProduct` used by the builder — so re-running it (or a future real
 * rebuild) yields identical output. Idempotent by construction.
 *
 * Adds: hc (hair sub-type), hero (top-positioned actives), dem + demSrc
 * (востребованность по сверяемым факторам), firstSeen (дата появления у нас —
 * только у новых карточек).
 * Repairs: обрывки INCI-имён в `ci` (см. repairSplitNames) и поле бренда там,
 * где сама запись называет марку (data/brand-fixes.json).
 * Collapses: дубли одного и того же средства (см. collapseDuplicates), отчёт —
 * data/match-dedup-report.json.
 *
 * Run: npx tsx scripts/enrich-products-compiled.ts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyDemand,
  buildInciNameIndex,
  collapseDuplicates,
  DEMAND_QUALITY_FLOOR,
  enrichProduct,
  repairSplitNames,
  stampFirstSeen,
  type CompactProduct,
} from '../src/services/match/productsCompile';

export {};

/** data/brand-fixes.json: ручные правки бренда и принятые наблюдения. */
interface BrandFixFile {
  fixes: Array<{ id: string; brand: string; why: string }>;
  accepted: Array<{ id: string; brand: string; why: string }>;
}

/** Те же алиасы, что в build-products-db.ts: расхождение дало бы разный результат
 *  у этого скрипта и у будущей пересборки каталога. */
const EXTRA_ALIASES: Array<[string, string]> = [
  ['fragrance', 'parfum'],
  ['vitamin e', 'tocopherol'],
];

function main() {
  const target = join('src', 'data', 'products-compiled.json');
  const products = JSON.parse(readFileSync(target, 'utf-8')) as CompactProduct[];
  // ── Починка имён ──────────────────────────────────────────────────────────
  // OBF отдаёт «Styrene/Acrylates Copolymer» двумя тегами, а полное название
  // масла — парой «butyrospermum parkii butter» + «butter». В составе карточки
  // это выглядело как отдельные «ингредиенты» (стирол, сливочное масло) и
  // сдвигало позиции для оценки концентраций. Склеиваем/убираем только то, что
  // подтверждает индекс COSING, — ничего не выдумываем.
  const cosing = JSON.parse(
    readFileSync(join('src', 'data', 'cosing-compiled.json'), 'utf-8'),
  ) as Array<{ n: string; a?: string[] }>;
  const knowledge = JSON.parse(
    readFileSync(join('src', 'data', 'ingredient-knowledge.json'), 'utf-8'),
  ) as Record<string, unknown>;
  const index = buildInciNameIndex(cosing, Object.keys(knowledge), EXTRA_ALIASES);

  let repairedCards = 0;
  let removedTokens = 0;
  const withRepair = products.map((p) => {
    const ci = repairSplitNames(p.ci, index);
    if (ci.length === p.ci.length && ci.every((n, i) => n === p.ci[i])) return p;
    repairedCards++;
    removedTokens += p.ci.length - ci.length;
    return { ...p, ci };
  });

  const enriched = withRepair.map(enrichProduct);

  // ── Бренд ──────────────────────────────────────────────────────────────────
  // OBF кладёт в поле бренда то название товара, то целое предложение
  // («Lacto Calamine is sold by Piramal Pharma Ltd.», «Serum aktywne do twarzy
  // C.B3»). Для человека это марка в подписи карточки, а поиск по марке такую
  // карточку не находит. Правится ТОЛЬКО то, что утверждает сама запись: список
  // с основанием — data/brand-fixes.json. Автоматической нормализации здесь нет
  // намеренно (решение проекта: не выдумывать бренд из текста наугад).
  const brandFixes = JSON.parse(
    readFileSync(join('data', 'brand-fixes.json'), 'utf-8'),
  ) as BrandFixFile;
  const fixById = new Map(brandFixes.fixes.map((f) => [f.id, f]));
  let brandsFixed = 0;
  const withBrands = enriched.map((p) => {
    const fix = fixById.get(p.i);
    if (!fix || p.b === fix.brand) return p;
    brandsFixed++;
    return { ...p, b: fix.brand };
  });
  // Правка бренда меняет и всё, что из него выведено (класс цены, страна,
  // теги), поэтому карточки с исправленной маркой проходят enrichProduct ещё раз.
  const reEnriched = withBrands.map((p) =>
    fixById.has(p.i) && p.b === fixById.get(p.i)!.brand ? enrichProduct(p) : p,
  );

  // ── Дубли ─────────────────────────────────────────────────────────────────
  // Одна банка под двумя штрихкодами и в двух написаниях выглядит как два
  // разных средства, а в выдаче — как «мы больше ничего не нашли». Оставленную
  // карточку выбирает duplicateWorth, поэтому в отчёт попадает и id, и name.
  const curatedIds = new Set<string>(
    (
      JSON.parse(
        readFileSync(join('src', 'data', 'match-curated-compiled.json'), 'utf-8'),
      ) as CompactProduct[]
    ).map((p) => p.i),
  );
  const dedup = collapseDuplicates(reEnriched, curatedIds);

  // ── Новизна ───────────────────────────────────────────────────────────────
  // Дата ставится только тому, чего в предыдущем файле не было. Прежним
  // карточкам «сегодня» писать нельзя: сортировка «по новизне» стала бы
  // трюком, а не информацией.
  const previousIds = new Set(products.map((p) => p.i));
  const stamped = stampFirstSeen(
    dedup.products,
    previousIds,
    new Date().toISOString().slice(0, 10),
  );

  // ── Востребованность ─────────────────────────────────────────────────────
  const observedPath = join('data', 'product-engagement-scores.json');
  const observed = existsSync(observedPath)
    ? (JSON.parse(readFileSync(observedPath, 'utf-8')) as Record<string, { score: number }>)
    : undefined;
  const final = applyDemand(stamped.products, DEMAND_QUALITY_FLOOR, observed);

  const hcCounts: Record<string, number> = {};
  let withHero = 0;
  const demHist = new Map<number, number>();
  for (const p of final) {
    if (p.hc) hcCounts[p.hc] = (hcCounts[p.hc] ?? 0) + 1;
    if (p.hero && p.hero.length > 0) withHero++;
    const bucket = Math.floor((p.dem ?? 0) / 10) * 10;
    demHist.set(bucket, (demHist.get(bucket) ?? 0) + 1);
  }
  // Гейт честности: если два значения `dem` держат больше 40% каталога,
  // сортировка по востребованности снова стала «по id» — ровно та болезнь,
  // из-за которой пользователь видел один и тот же список.
  const dominant = [...demHist.entries()].sort((a, b) => b[1] - a[1])[0];
  const share = dominant ? dominant[1] / final.length : 0;

  writeFileSync(target, JSON.stringify(final));
  writeFileSync(
    join('data', 'match-dedup-report.json'),
    `${JSON.stringify({ generatedBy: 'scripts/enrich-products-compiled.ts', collapsed: dedup.collapsed }, null, 2)}\n`,
  );

  const sizeKb = Math.round(JSON.stringify(final).length / 1024);
  console.log('=== enrich-products-compiled report ===');
  console.log(`total products: ${final.length} (before dedup ${products.length})`);
  console.log(`INCI names repaired: cards=${repairedCards} removedTokens=${removedTokens}`);
  console.log(`duplicates collapsed: ${dedup.collapsed.length}`);
  console.log(`brands fixed from data/brand-fixes.json: ${brandsFixed}`);
  console.log(`firstSeen stamped for new cards: ${stamped.added}`);
  console.log('hair sub-types:', JSON.stringify(hcCounts));
  console.log('products with hero actives:', withHero);
  console.log(
    `demand buckets: ${JSON.stringify(Object.fromEntries([...demHist].sort((a, b) => a[0] - b[0])))} `,
  );
  console.log(
    `demand dominant bucket ${dominant?.[0] ?? '-'} holds ${(share * 100).toFixed(1)}% ${share > 0.4 ? '— FAIL: сортировка по востребованности вырождается' : ''}`,
  );
  console.log(`output: ${target} (${sizeKb} KB)`);
  if (share > 0.4) process.exitCode = 1;
}

main();
