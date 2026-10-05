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
 * Adds: hc (hair sub-type), hero (top-positioned actives).
 * Repairs: обрывки INCI-имён в `ci` (см. repairSplitNames).
 *
 * Run: npx tsx scripts/enrich-products-compiled.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildInciNameIndex,
  enrichProduct,
  repairSplitNames,
  type CompactProduct,
} from '../src/services/match/productsCompile';

export {};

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

  const hcCounts: Record<string, number> = {};
  let withHero = 0;
  for (const p of enriched) {
    if (p.hc) hcCounts[p.hc] = (hcCounts[p.hc] ?? 0) + 1;
    if (p.hero && p.hero.length > 0) withHero++;
  }

  writeFileSync(target, JSON.stringify(enriched));

  const sizeKb = Math.round(JSON.stringify(enriched).length / 1024);
  console.log('=== enrich-products-compiled report ===');
  console.log('total products:', enriched.length);
  console.log(`INCI names repaired: cards=${repairedCards} removedTokens=${removedTokens}`);
  console.log('hair sub-types:', JSON.stringify(hcCounts));
  console.log('products with hero actives:', withHero);
  console.log(`output: ${target} (${sizeKb} KB)`);
}

main();
