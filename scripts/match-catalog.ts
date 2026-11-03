import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compileCuratedCatalog, resolveCatalogSources, validateCuratedCatalog, fresh } from '../src/services/match/curatedCatalog';
import { buildInciNameIndex, resolveCategoryCollisions, type CompactProduct } from '../src/services/match/productsCompile';
import { FACE_GOALS, type CuratedCatalog } from '../src/services/match/faceTypes';
import { buildIndexes } from '../src/services/match/productDb';
import { rankByGoal } from '../src/services/match/goalEngine';

const path = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const load = (p: string): unknown => JSON.parse(readFileSync(path(p), 'utf8'));
const catalog = resolveCatalogSources(load('data/match-curated-products.json'));
const errors = validateCuratedCatalog(catalog);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
const verified = catalog as CuratedCatalog;
const names = buildInciNameIndex(load('src/data/cosing-compiled.json') as Array<{ n: string; a?: string[] }>, [], [['fragrance', 'parfum']]);
const compiled = compileCuratedCatalog(verified, names);
const output = `${JSON.stringify(compiled)}\n`;
if (process.argv.includes('--compile')) {
  writeFileSync(path('src/data/match-curated-compiled.json'), output);
} else if (!process.argv.includes('--baseline')) {
  if (readFileSync(path('src/data/match-curated-compiled.json'), 'utf8') !== output) {
    console.error('Curated overlay is out of date. Run npm run match:compile.'); process.exit(1);
  }
}
if (process.argv.includes('--baseline')) {
  const db = buildIndexes(load('src/data/products-compiled.json') as CompactProduct[]);
  // Ключ — цель поиска (FACE_GOALS), значение — id той же цели в анкетном
  // словаре. `shine` добавлен 15.10.2026 вместе с целью «жирный блеск» в
  // FACE_GOALS: без записи `oldGoals[goal]` не индексировался бы весь baseline.
  const oldGoals = { basic: 'dryness', dryness: 'dryness', breakouts: 'blackheads', blackheads: 'blackheads', shine: 'shine', redness: 'redness', marks: 'postacne', lines: 'wrinkles', sun: 'spf-daily' } as const;
  const samples = FACE_GOALS.flatMap(goal => [1500, 3000, 5000].map(budget => ({
    goal, budget,
    note: 'Legacy ranking has no RUB price constraint; captured without pretending brand tier is price.',
    top: rankByGoal(db, { category: goal === 'sun' ? 'spf' : ['basic', 'dryness', 'redness'].includes(goal) ? 'cream' : 'serum' }, oldGoals[goal], {}, { pregnancy: false, sensitivity: 'low', strictMode: false }).slice(0, 3).map(r => ({ id: r.product.i, name: r.product.n, score: r.score })),
  })));
  writeFileSync(path('data/match-ranking-baseline.json'), `${JSON.stringify(samples, null, 2)}\n`);
}
const roles = Object.fromEntries(['cleanser', 'moisturizer', 'sunscreen', 'treatment'].map(role => [role, verified.products.filter(p => p.role === role).length]));
const retailers = Object.fromEntries(['goldapple', 'holyshop', 'cremshop'].map(id => [id, verified.products.filter(p => p.offers.some(o => o.retailer === id)).length]));
const due = verified.products.filter(p => !p.offers.some(o => fresh(o.price?.source, 7, Date.now()) && fresh(o.stock?.source, 7, Date.now()))).map(p => p.id);

/**
 * Инвариант нормализации «шаг vs текстура», которую применяет
 * productDb.loadProductDb на входе каталога («cream-to-foam cleanser» —
 * очищение, а не крем). Правка обязана (а) не оставлять карточку без категории
 * и (б) чистить ровно то, что объясняется названием: резкий скачок числа
 * ниже — сигнал, что правило поехало не туда.
 */
const shippedRaw = load('src/data/products-compiled.json') as unknown;
const shipped = (Array.isArray(shippedRaw) ? shippedRaw : (shippedRaw as { products: unknown[] }).products) as Array<{ n?: string; c?: CompactProduct['c'] }>;
let categoryCollisionsResolved = 0;
const emptied: string[] = [];
for (const p of shipped) {
  if (!p.c?.length) continue;
  const next = resolveCategoryCollisions(p.c, p.n ?? '');
  if (next.length === 0) emptied.push(p.n ?? '(без имени)');
  else if (next.length !== p.c.length) categoryCollisionsResolved++;
}
if (emptied.length) {
  console.error(`CATEGORY_COLLISION emptied ${emptied.length} cards: ${emptied.slice(0, 5).join(' | ')}`);
  process.exit(1);
}

console.log(JSON.stringify({ verified: verified.products.length, target: verified.target, roles, retailers, weeklyRecheckDue: due, catalogSize: shipped.length, categoryCollisionsResolved }, null, 2));
