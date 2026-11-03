/**
 * Покрытие парсера: какие РЕАЛЬНЫЕ названия из этикеток база не узнаёт вовсе.
 *
 * Отличие от `mine-ingredient-frequency.ts`: тот скрипт считает частотность и
 * «тонкие» записи (имя есть, экспертных данных нет). Здесь вопрос другой и он
 * про доверие: если человек вставил состав, а один ингредиент парсер не
 * распознал, экран показывает «неизвестный ингредиент» — и пользователь делает
 * вывод, что разбирать его состав нельзя. Поэтому измеряется именно НЕРАЗОЗНАННОЕ
 * имя, по всему живому каталогу, а не только очередь с устройств.
 *
 * Запуск: npx tsx scripts/audit-parser-coverage.ts
 */
import { readFileSync } from 'node:fs';
import { normalizeInci } from '../src/utils/inciParser';
import { resolveIngredientsByNamesSync } from '../src/services/ingredientDbService';
import { loadCosingData, isCosingLoaded } from '../src/services/cosingLoader';
import { isRestrictionClause, normalizeIngredientList } from '../src/services/match/productsCompile';

interface Row {
  b: string;
  n: string;
  ci: string[];
}

const catalog = JSON.parse(readFileSync('src/data/products-compiled.json', 'utf8')) as Row[];
const seed = (
  JSON.parse(readFileSync('data/products-seed.json', 'utf8')) as {
    products: { brand: string; name: string; inci: string[] }[];
  }
).products.map((p) => ({ b: p.brand, n: p.name, ci: p.inci }));

const sources = [...catalog, ...seed];

// Измеряем ТОТ вид каталога, который видит приложение: карточки проходят через
// загрузочную нормализацию productDb. Иначе аудит пугал бы «пробелами», которые
// пользователь увидеть не может, и молчал бы о реально показанных.
const cleaned = sources.map((p) => normalizeIngredientList(p));
const polluted = sources
  .map((p, i) => ({ before: p, after: cleaned[i] }))
  .filter((x) => x.before.ci !== x.after.ci)
  .map((x) => x.before);
if (polluted.length) {
  console.log(
    `Карточек с текстом ограничения вместо ингредиента (убраны при загрузке): ${polluted.length}`,
  );
  for (const p of polluted) {
    const junk = p.ci.filter(isRestrictionClause);
    console.log(`  ${p.b} ${p.n} → ${junk.length} строк(и): ${junk[0].slice(0, 70)}…`);
  }
}

if (!isCosingLoaded()) await loadCosingData();

const unknownByLabel = new Map<string, { count: number; products: string[] }>();
let totalTokens = 0;
let totalUnknown = 0;
const productsWithUnknown: { name: string; unknown: string[] }[] = [];

for (const p of cleaned) {
  const raw = p.ci.join(', ');
  // Тот же путь, что у пользователя: парсер → нормализация → резолв по базе.
  const names = normalizeInci(raw);
  const dbMap = resolveIngredientsByNamesSync(names);
  const unknown: string[] = [];
  for (const name of names) {
    totalTokens++;
    if (!dbMap.has(name)) {
      unknown.push(name);
      totalUnknown++;
      const entry = unknownByLabel.get(name) ?? { count: 0, products: [] };
      entry.count++;
      if (entry.products.length < 3) entry.products.push(`${p.b} ${p.n}`);
      unknownByLabel.set(name, entry);
    }
  }
  if (unknown.length) productsWithUnknown.push({ name: `${p.b} ${p.n}`, unknown });
}

console.log(
  `Источников: ${sources.length} · позиций INCI: ${totalTokens} · неразознанных: ${totalUnknown} ` +
    `(${((totalUnknown / totalTokens) * 100).toFixed(2)}%)`,
);
console.log(`Средств хотя бы с одним неразознанным именем: ${productsWithUnknown.length}`);

const ranked = [...unknownByLabel.entries()].sort((a, b) => b[1].count - a[1].count);
console.log(`\nУникальных неразознанных имён: ${ranked.length}\n`);
console.log('топ-60 (имя × сколько раз встретился):');
for (const [name, info] of ranked.slice(0, 60)) {
  console.log(`  ${String(info.count).padStart(4)} ×  ${name}`);
  console.log(`          пример: ${info.products.join(' | ').slice(0, 110)}`);
}

console.log('\nсредства с наибольшим числом пробелов:');
for (const p of [...productsWithUnknown].sort((a, b) => b.unknown.length - a.unknown.length).slice(0, 12)) {
  console.log(`  ${p.name.slice(0, 60)} → ${p.unknown.slice(0, 8).join(', ')}`);
}
