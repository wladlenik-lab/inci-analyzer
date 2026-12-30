/**
 * Гигиена каталога: предметы вне «лица и волос», которые всё ещё попадают в
 * полки и в ответы «Мэтча».
 *
 * Причина (16.10.2026). Проклик и разбор выдачи показали не «нерелевантные
 * средства», а предметы другого назначения: урологические прокладки Poise сидели
 * на полке `pads` (лицевые пэды), зубная паста-корректор Hismile — на полке
 * `serum`, пять «Detergente intimo» — на полке `cleanser`. Человек, который
 * ищет умывалку для лица, получает средство интимной гигиены с «100%
 * совпадением».
 *
 * Что проверяет скрипт после каждого обновления каталога:
 *   1. такие предметы не остаются в выдаче (фильтр `isNonCareProduct` их ловит);
 *   2. лицевые карточки, похожие на чужие слова, НЕ вырезаны: «Bull dog» — это
 *      бренд Bulldog (крем после бритья), «Namaste Kitten» — человеческий
 *      очищающий гель. Молча съесть товар фильтром опаснее, чем пропустить
 *      прокладку, поэтому этот список зафиксирован здесь так же строго, как первый.
 *   3. волосяное средство не несёт лицевую полку (см. правило «орган важнее
 *      формата» в productsCompile.resolveCategoryCollisions).
 *
 * Выход ≠ 0, если что-то из трёх пунктов нарушено — годится как CI-гейт.
 * Запуск: npm run audit:hygiene
 */
import { readFileSync } from 'node:fs';
import {
  isNonCareProduct,
  isDecorativeCosmetic,
  isFragranceProduct,
  isHairDyeProduct,
  isDepilatoryProduct,
  isOralCareProduct,
  isHygieneProduct,
  normalizeProductCategories,
} from '../src/services/match/productsCompile';
import type { MatchCategoryId } from '../src/services/match/productsCompile';

interface Row {
  i: string;
  b: string;
  n: string;
  c: MatchCategoryId[];
  ci: string[];
  hc?: string;
}

const rows = JSON.parse(readFileSync('src/data/products-compiled.json', 'utf8')) as Row[];
const FACE_SHELVES: MatchCategoryId[] = [
  'serum',
  'cream',
  'toner',
  'mask',
  'pads',
  'exfoliant',
  'cleanser',
  'spf',
];

/** Предметы, которые обязаны быть исключены (проверено по составу, не по слуху). */
const MUST_BE_EXCLUDED: Array<[string, string, string]> = [
  ['Poise', 'Fresh Protection Pads', 'состав: целлюлоза, полипропилен, суперарбсорбент'],
  ['Angel Consulting', 'HismileTeeth Brightening V34 Colour Corrector Serum', 'зубной корректор: ксилит, пиррофосфат, silica'],
  ['lactacyd', 'Detergente Intimo Lactacyd', 'интимная гигиена'],
  ['Esselunga', 'Detergente intimo camomilla', 'интимная гигиена'],
  ['Neutromed', 'Detergente intimo uomo', 'интимная гигиена'],
  ['Clymia', 'Miasense - Detergente Intimo', 'интимная гигиена'],
];

/** Лицевые средства, которые фильтр вырезать НЕ имеет права. */
const MUST_BE_KEPT: Array<[string, string, string]> = [
  ['Bull dog', 'Sensitive Aftershave Balm', 'бренд Bulldog, крем для лица после бритья'],
  ['Bulldog', 'Original Face Wash', 'умывалка для лица'],
  ['I Dew Care', 'Namaste Kitten Clarifying Cannabis Sativa Hemp Seed Oil Cleanser', 'лицевой очищающий гель'],
  ['Darphin', 'Éclat Sublime Radiance Boosting Capsules With Pro-Vitamin C and E', 'лицевая сыворотка в капсулах'],
  ['The Ordinary', 'Niacinamide 10% + Zinc 1%', 'лицевая сыворотка'],
  ['CeraVe', 'Moisturising Cream', 'базовый крем для лица'],
];

let bad = 0;
function fail(msg: string) {
  bad++;
  console.log(`  ❌ ${msg}`);
}

console.log(`карточек в каталоге: ${rows.length}`);

// ─── 1. Обязаны быть отсеяны ──────────────────────────────────────────────
console.log('\n1. Предметы вне «лица и волос» отсеяны фильтром:');
for (const [b, n, why] of MUST_BE_EXCLUDED) {
  const ok = isNonCareProduct({ b, n });
  if (!ok) fail(`${b} ${n} — не отсеян (${why})`);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${(b + ' ' + n).slice(0, 58).padEnd(58)} ${why}`);
}

// ─── 2. Обязаны остаться ─────────────────────────────────────────────────
console.log('\n2. Лицевые средства фильтром не тронуты:');
for (const [b, n, why] of MUST_BE_KEPT) {
  const excluded = isNonCareProduct({ b, n });
  if (excluded) fail(`${b} ${n} — вырезан зря (${why})`);
  console.log(`  ${!excluded ? 'OK  ' : 'FAIL'} ${(b + ' ' + n).slice(0, 58).padEnd(58)} ${why}`);
}

// ─── 3. Ни одна карточка (в том виде, как её видит приложение) не несёт
//      волосЫ + лицевую полку. Файл каталога — генерируемый артефакт с
//      шумом OBF, а нормализация полок происходит при загрузке (productDb →
//      normalizeProductCategories), поэтому проверять надо нормализованный
//      вид: иначе аудит ругался бы на данные, которые никто не видит.
console.log('\n3. Двойных полок (волосы + лицевая полка) в выдаче не осталось:');
const fixed = rows.map((r) => normalizeProductCategories(r));
const double = fixed.filter((r) => r.c.includes('hair') && r.c.some((x) => FACE_SHELVES.includes(x)));
if (double.length) {
  for (const r of double.slice(0, 12)) {
    fail(`[${r.c.join('+')}] ${r.b} ${r.n}`);
  }
} else {
  console.log('  OK   таких карточек 0');
}

// ─── 4. Полный объём отсева (чтобы фильтр не разрадался молча) ───────────
const excludedRows = rows.filter((r) => isNonCareProduct(r));
const byCause = new Map<string, number>();
for (const r of excludedRows) {
  const cause = isHygieneProduct(r)
    ? 'предмет гигиены'
    : isOralCareProduct(r)
      ? 'полость рта'
      : isHairDyeProduct(r)
        ? 'окрашивание волос'
        : isDepilatoryProduct(r)
          ? 'депиляция'
          : isFragranceProduct(r)
            ? 'парфюм'
            : isDecorativeCosmetic(r)
              ? 'декоративная'
              : 'прочее';
  byCause.set(cause, (byCause.get(cause) ?? 0) + 1);
}
console.log(`\n4. Всего отсеяно карточек: ${excludedRows.length} из ${rows.length} (${((excludedRows.length / rows.length) * 100).toFixed(1)}%)`);
for (const [cause, n] of [...byCause.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`     ${String(n).padStart(3)} × ${cause}`);
}

console.log(`\n${bad === 0 ? '✅ гигиена каталога в норме' : `❌ нарушений: ${bad}`}`);
process.exit(bad === 0 ? 0 : 1);
