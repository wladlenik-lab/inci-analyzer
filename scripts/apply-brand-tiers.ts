/**
 * Переносит классы цены из `data/brand-tiers.json` в собранный каталог.
 *
 * Полная пересборка каталога стёрла бы ручные правки карточек, поэтому меняем
 * только поле `t`. После запуска нужен `npm run cache:version`: он обновит
 * сжатый файл, который скачивает приложение.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { tierForBrand, type BudgetTier } from '../src/services/match/productsCompile';

const root = resolve(import.meta.dirname, '..');
const file = resolve(root, 'src/data/products-compiled.json');
const tiers = JSON.parse(readFileSync(resolve(root, 'data/brand-tiers.json'), 'utf8')) as Record<
  string,
  BudgetTier
>;

const text = readFileSync(file, 'utf8');
const products = JSON.parse(text) as { b: string; t: BudgetTier }[];
const before = [0, 0, 0, 0];
const after = [0, 0, 0, 0];
let changed = 0;
for (const product of products) {
  const tier = tierForBrand(product.b, tiers);
  before[product.t]++;
  after[tier]++;
  if (tier !== product.t) changed++;
  product.t = tier;
}
// Формат файла прежний: одна строка, если так и было.
const indent = text.startsWith('[\n') || text.startsWith('[\r\n') ? 2 : undefined;
writeFileSync(file, JSON.stringify(products, null, indent) + (text.endsWith('\n') ? '\n' : ''));
console.log(`изменено ${changed} из ${products.length}; было ${before}, стало ${after}`);
