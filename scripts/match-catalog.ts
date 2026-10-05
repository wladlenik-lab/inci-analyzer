import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compileCuratedCatalog, resolveCatalogSources, validateCuratedCatalog, fresh } from '../src/services/match/curatedCatalog';
import { buildInciNameIndex, type CompactProduct } from '../src/services/match/productsCompile';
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
  const oldGoals = { basic: 'dryness', dryness: 'dryness', breakouts: 'blackheads', blackheads: 'blackheads', redness: 'redness', marks: 'postacne', lines: 'wrinkles', sun: 'spf-daily' } as const;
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
console.log(JSON.stringify({ verified: verified.products.length, target: verified.target, roles, retailers, weeklyRecheckDue: due }, null, 2));
