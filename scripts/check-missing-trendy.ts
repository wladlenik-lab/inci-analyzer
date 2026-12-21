/**
 * Check what trendy ingredients are missing and analyze why
 *
 * Починено 18.10.2026: скрипт звал `resolveIngredients`, не инициализировав
 * кэш, и спрашивал map по UPPERCASE-имени, тогда как живой резолвер ключи
 * нормализует в нижний регистр. Итог был всегда один — «все отсутствуют».
 * Теперь тот же путь, что у пользователя: загрузка COSING →
 * `resolveIngredientsByNamesSync`, и поиск тем же нормализованным ключом.
 *
 * Запуск: npx tsx scripts/check-missing-trendy.ts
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

const trendyIngredients = readGeneratedJson<TrendyIngredient[]>(
  'data/trendy-ingredients-found.json',
  'Generate it with scripts/check-trendy.ts first.',
);
await loadCosingData();

// Ключ ответа — нормализованное имя, поэтому ищем тем же ключом, а не как
// записано в списке (иначе «BAKUCHIOL» никогда не совпадёт с «bakuchiol»).
const allNames = trendyIngredients.map((i) => i.inci);
const resolved = resolveIngredientsByNamesSync(allNames);

const missing: TrendyIngredient[] = [];
for (const ing of trendyIngredients) {
  if (!resolved.has(normalizeIngredientName(ing.inci))) missing.push(ing);
}

console.log(`Trendy names in list: ${trendyIngredients.length}`);
console.log(`Missing trendy ingredients: ${missing.length}\n`);

// Sample 30 missing ingredients
console.log('Sample of 30 missing trendy ingredients:\n');
for (const ing of missing.slice(0, 30)) {
  console.log(`❌ ${ing.inci}`);
  console.log(`   Category: ${ing.category}`);
  console.log(`   Functions: ${ing.func}`);
  console.log(`   CAS: ${ing.cas}\n`);
}

// Group by category
const categoryCount = new Map<string, number>();
for (const ing of missing) {
  const count = categoryCount.get(ing.category) || 0;
  categoryCount.set(ing.category, count + 1);
}

console.log('\nMissing by category:\n');
for (const [cat, count] of [...categoryCount.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`${cat.padEnd(50)} ${count}`);
}
