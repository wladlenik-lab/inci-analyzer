/**
 * Собирает `data/ingredients/*.md` в `src/data/ingredient-cards.json` и проверяет.
 *
 *   npm run ingredients          — собрать и упаковать
 *   npm run ingredients:check    — только проверить: для CI
 *   npx tsx scripts/build-ingredients.ts --missing — частые компоненты без карточки
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { INGREDIENT_CARD_EN, INGREDIENT_CARD_RU } from '../src/data/ingredientCardCopy';
import { plainRole } from '../src/services/ingredients/plainRole';
import { parseCards } from '../src/services/ingredients/ingredientSource';
import type { CardsFile } from '../src/services/ingredients/types';
import { styleProblems } from './lib/textStyle';

const root = resolve(import.meta.dirname, '..');
const sourceDir = resolve(root, 'data/ingredients');
const out = resolve(root, 'src/data/ingredient-cards.json');
const read = <T>(path: string): T => JSON.parse(readFileSync(resolve(root, path), 'utf8')) as T;

/** Знаков: у активов три абзаца, у основы один. */
const LIMITS = { what: [60, 420], how: [90, 620], why: [70, 620], plain: [40, 360] } as const;

const registry = new Set(read<{ n: string }[]>('src/data/cosing-compiled.json').map(({ n }) => n.toLowerCase()));
const frequency = new Map<string, number>();
for (const file of ['src/data/products-compiled.json', 'src/data/match-curated-compiled.json'])
  for (const { ci } of read<{ ci: string[] }[]>(file))
    for (const name of new Set(ci)) frequency.set(name, (frequency.get(name) ?? 0) + 1);

const drafts = readdirSync(sourceDir)
  .filter((file) => file.endsWith('.md'))
  .sort()
  .flatMap((file) => parseCards(readFileSync(resolve(sourceDir, file), 'utf8'), file));

const problems: string[] = [];
const file: CardsFile = { cards: {}, same: {} };
const openings = new Map<string, string>();
for (const { key, same, card, where } of drafts) {
  const fail = (text: string): void => void problems.push(`${where} — ${text}`);
  const size = (part: string, [min, max]: readonly [number, number], name: string) => {
    if (part.length < min || part.length > max) fail(`${name}: ${part.length} знаков, нужно ${min}–${max}`);
  };
  if (key in file.cards) fail('повтор карточки');
  if (!card.e || card.e.length < 20) fail('нет английского текста');
  if (card.h) {
    size(card.w, LIMITS.what, 'что это');
    size(card.h, LIMITS.how, 'как работает');
    size(card.u ?? '', LIMITS.why, 'зачем');
    if (!card.g) fail('нет целей ухода');
    for (const problem of styleProblems([card.w, card.h, card.u].join(' '))) fail(problem);
  } else {
    size(card.w, LIMITS.plain, 'справка');
    for (const problem of styleProblems(card.w, { rhythm: false })) fail(problem);
  }
  const opening = card.w.split(/\s+/).slice(0, 4).join(' ').toLowerCase();
  if (openings.has(opening)) fail(`начинается как ${openings.get(opening)}: «${opening}»`);
  openings.set(opening, where);
  // Лекарств в косметическом реестре нет, но о них спрашивают.
  if (!registry.has(key) && !frequency.has(key) && !/рецепт|лекарств/.test(card.x ?? ''))
    fail('такого INCI нет ни в реестре, ни в каталоге');
  file.cards[key] = card;
  for (const name of same) {
    if (name in file.same || name in file.cards) fail(`«${name}» уже занято`);
    file.same[name] = key;
  }
}
for (const name of Object.keys(file.same)) if (name in file.cards) problems.push(`«${name}» и карточка, и чужое написание`);

const known = (name: string): boolean => name in file.cards || name in file.same;
if (process.argv.includes('--missing')) {
  const missing = [...frequency].filter(([name]) => !known(name)).sort((a, b) => b[1] - a[1]);
  console.log(missing.slice(0, 250).map(([name, count]) => `${name} ${count}`).join('; '));
}
if (problems.length > 0) {
  console.error(problems.join('\n'));
  console.error(`\nКарточек ${drafts.length}, замечаний ${problems.length}`);
  process.exit(1);
}
const total = [...frequency.values()].reduce((sum, count) => sum + count, 0);
const covered = [...frequency].filter(([name]) => known(name)).reduce((sum, [, count]) => sum + count, 0);
const active = drafts.filter(({ card }) => card.h).length;

/**
 * Прежние тексты базы знаний больше нигде не живут: описание берётся из карточки, а если её
 * нет, из справки по назначению. Машинные поля (дозы, комедогенность, беременность) целы.
 */
const KNOWLEDGE = 'src/data/ingredient-knowledge.json';
const OLD_TEXTS = [
  'mechanismRu',
  'mechanismEn',
  'funFactRu',
  'funFactEn',
  'usageTiming',
  'usageTimingEn',
  'foundInRu',
  'foundInEn',
  'actionRu',
  'actionEn',
  'alternatives',
];
function syncedKnowledge(): Record<string, Record<string, unknown>> {
  const knowledge = read<Record<string, Record<string, unknown>>>(KNOWLEDGE);
  for (const [name, entry] of Object.entries(knowledge)) {
    const card = file.cards[file.same[name] ?? name];
    const role = plainRole(name);
    entry.descriptionRu = card?.w ?? INGREDIENT_CARD_RU.plain[role];
    entry.descriptionEn = card?.e ?? INGREDIENT_CARD_EN.plain[role];
    for (const field of OLD_TEXTS) delete entry[field];
  }
  return knowledge;
}
if (!process.argv.includes('--check')) {
  writeFileSync(out, `${JSON.stringify(file)}\n`);
  writeFileSync(resolve(root, KNOWLEDGE), `${JSON.stringify(syncedKnowledge(), null, 2)}\n`);
}
console.log(
  `Карточек ${drafts.length}: активов ${active}, основы ${drafts.length - active}; написаний ${Object.keys(file.same).length}. ` +
    `Закрыто ${Math.round((covered / total) * 100)} % упоминаний в каталоге`,
);
