/**
 * Verification Script: Trendy Ingredients Coverage
 * Checks if popular/trendy ingredients from data/trendy-ingredients-found.json
 * are properly resolved and categorized in COSING database.
 *
 * Починено 18.10.2026. Прежняя версия врала двумя способами: она звала
 * `resolveIngredients` без инициализации кэша (резолвер пустой → «не найдено»
 * всё) и читала `ing.confidence`, которого у записи реестра нет (exact/fuzzy
 * всегда 0). Плюс поиск шёл по UPPERCASE-ключу, а живой map нормализует имена в
 * нижний регистр. Теперь один путь с приложением: загрузка COSING →
 * `resolveIngredientsByNamesSync`, и честкая пара «распознано / не распознано».
 *
 * Это отчёт, а не гейт: постоянная проверка покрытия — `npm run audit:coverage`
 * и `scripts/parser-coverage.test.ts`. Запуск:
 *   npx tsx scripts/verify-trendy-ingredients.ts
 */
import { normalizeIngredientName } from '../src/data/ingestRegistry';
import { loadCosingData } from '../src/services/cosingLoader';
import { resolveIngredientsByNamesSync } from '../src/services/ingredientDbService';
import { readGeneratedJson } from './lib/readGeneratedJson';

interface TrendyIngredient {
  inci: string;
  category: string;
  func: string;
  cas: string;
}

// Sample trendy ingredients to verify (from different categories)
const SPOT_CHECK_INGREDIENTS = [
  // Retinoids
  'BAKUCHIOL',
  'RETINAL',
  'HYDROXYPINACOLONE RETINOATE',

  // Peptides
  'PALMITOYL TRIPEPTIDE-1',
  'ACETYL HEXAPEPTIDE-8',
  'COPPER TRIPEPTIDE-1',

  // Advanced actives
  'NIACINAMIDE',
  'TRANEXAMIC ACID',
  'KOJIC ACID',

  // Korean beauty trends
  'CENTELLA ASIATICA EXTRACT',
  'PROPOLIS EXTRACT',
  'SNAIL SECRETION FILTRATE',

  // Trendy unknowns (may not be in COSING)
  'PDRN',
  'EXOSOMES',
  'SPICULES',
];

const trendyIngredients = readGeneratedJson<TrendyIngredient[]>(
  'data/trendy-ingredients-found.json',
  'Generate it with scripts/check-trendy.ts first.',
);

await loadCosingData();
const resolved = resolveIngredientsByNamesSync(trendyIngredients.map((i) => i.inci));

/** Распознано ли имя (ключ map — нормализованное имя). */
const isRecognized = (name: string) => resolved.has(normalizeIngredientName(name));

console.log('🔍 COSING Coverage Verification — Trendy Ingredients\n');
console.log('='.repeat(80));
console.log(`\n📊 Trendy names in list: ${trendyIngredients.length}`);

const found = [...new Set(trendyIngredients.map((i) => normalizeIngredientName(i.inci)))].filter(
  (key) => resolved.has(key),
).length;
const notFound = trendyIngredients.length - found;

console.log(
  `\n✅ Recognized: ${found} (${((found / trendyIngredients.length) * 100).toFixed(1)}%)`,
);
console.log(`❌ Not recognized: ${notFound} (${((notFound / trendyIngredients.length) * 100).toFixed(1)}%)`);
console.log(
  '   (exact/fuzzy раньше не различались: у записи реестра нет поля confidence)',
);

// Spot checks
console.log('\n' + '='.repeat(80));
console.log('\n🎯 Spot Check: Popular Ingredients\n');

for (const name of SPOT_CHECK_INGREDIENTS) {
  const ing = resolved.get(normalizeIngredientName(name));
  if (ing) {
    console.log(`✅ ${ing.name}`);
    console.log(`        Category: ${ing.category}, Rating: ${ing.rating}`);
    console.log(
      `        Functions: ${ing.functions.slice(0, 3).join(', ')}${ing.functions.length > 3 ? '…' : ''}`,
    );
    if (ing.prohibitedFlag === true) console.log('        ⛔ запрещён в ЕС (COSING Annex II)');
  } else {
    console.log(`❌ NOT FOUND | ${name}`);
  }
  console.log('');
}

// Check categories distribution
console.log('='.repeat(80));
console.log('\n📈 Category Distribution (recognized trendy ingredients)\n');

const categoryCount = new Map<string, number>();
for (const ing of resolved.values()) {
  categoryCount.set(ing.category, (categoryCount.get(ing.category) || 0) + 1);
}
for (const [cat, count] of [...categoryCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)) {
  const pct = ((count / resolved.size) * 100).toFixed(1);
  console.log(`${cat.padEnd(20)} ${String(count).padStart(4)} (${pct.padStart(5)}%)`);
}

// Rating distribution — и отдельно запрещённые: «good» у запрещённого вещества
// быть не может, это как раз то, что чинилось 18.10.2026.
console.log('\n' + '='.repeat(80));
console.log('\n⭐ Rating Distribution (recognized trendy ingredients)\n');

const ratingCount = new Map<string, number>();
for (const ing of resolved.values()) {
  ratingCount.set(ing.rating, (ratingCount.get(ing.rating) || 0) + 1);
}
for (const [rating, count] of [...ratingCount.entries()].sort((a, b) => b[1] - a[1])) {
  const pct = ((count / resolved.size) * 100).toFixed(1);
  const emoji = rating === 'good' ? '✅' : rating === 'warning' ? '⚠️' : '❌';
  console.log(`${emoji} ${rating.padEnd(10)} ${String(count).padStart(4)} (${pct.padStart(5)}%)`);
}
const prohibited = [...resolved.values()].filter((i) => i.prohibitedFlag === true);
console.log(`\n⛔ Запрещённых по Annex II среди распознанных: ${prohibited.length}`);
for (const p of prohibited.slice(0, 10)) console.log(`   ${p.name}`);

// Check for missing "hot" ingredients
console.log('\n' + '='.repeat(80));
console.log('\n🔥 Newer names (may legitimately be absent from COSING)\n');

for (const name of ['PDRN', 'EXOSOMES', 'SPICULES']) {
  const ing = resolved.get(normalizeIngredientName(name));
  console.log(
    ing
      ? `✅ ${name} — FOUND (${ing.name}, category: ${ing.category})`
      : `➖ ${name} — в COSING не значится (новые имена, не ошибка покрытия)`,
  );
}

// Итог. Важно: trendy-ingredients-found.json — сырая выгрузка поиска, а не
// то, что реально приносят пользователи. Половина её строк — не INCI вовсе
// («EXOSOMES», «PDRN», обрывки фраз), поэтому низкий процент здесь — не
// дыра покрытия. Настоящая метрика покрытия — `npm run audit:coverage` и
// scripts/parser-coverage.test.ts (по составам каталога), а этот скрипт
// показывает, чем конкретно стоит пополнить базу.
console.log('\n' + '='.repeat(80));
console.log('\n📝 ИТОГ (это отчёт по сырой выгрузке, а не метрика покрытия)\n');

const coveragePct = (found / trendyIngredients.length) * 100;
console.log(`Распознано из выгрузки: ${coveragePct.toFixed(1)}% — ${notFound} имён не нашли запись в реестре`);
console.log('Покрытие по реальным составам каталога: npm run audit:coverage');
const byCategory = new Map<string, number>();
for (const ing of trendyIngredients) {
  if (isRecognized(ing.inci)) continue;
  byCategory.set(ing.category || '—', (byCategory.get(ing.category || '—') ?? 0) + 1);
}
console.log('\nКуда смотреть при курировании (топ категорий нераспознанного):');
for (const [cat, count] of [...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)) {
  console.log(`   ${cat.padEnd(24)} ${count}`);
}

console.log('\n' + '='.repeat(80) + '\n');
