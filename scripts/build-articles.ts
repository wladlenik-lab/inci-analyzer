/**
 * Собирает `data/articles/*.md` в список и части с текстами и проверяет их.
 *
 *   npm run articles          — собрать (упаковку делает `npm run cache:version`)
 *   npm run articles:check    — только проверить: для CI
 *
 * Главная проверка — правда о составе. Если статья о средстве называет
 * компонент, которого в его составе нет, сборка останавливается. Исключение —
 * явное отрицание рядом («без отдушки», «ретинола здесь нет»).
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { parseArticles, type ArticleDraft } from '../src/services/articles/articleSource';
import { readingMinutes } from '../src/services/articles/articleText';
import { ARTICLE_KINDS, COVER_SCENES, type ArticleMeta, type CoverId } from '../src/services/articles/types';
import { findClaims, GLOSSARY } from '../src/services/articles/claims';
import { ALL_CATEGORIES } from '../src/services/match/productDb';
import type { MatchProduct } from '../src/services/match/types';
import { styleProblems } from './lib/textStyle';

const root = resolve(import.meta.dirname, '..');
const sourceDir = resolve(root, 'data/articles');
const outDir = resolve(root, 'src/data/articles');
const PER_PART = 60;
const LIMITS = { title: [8, 90], lead: [30, 240], body: [420, 2600] } as const;
const checkOnly = process.argv.includes('--check');

const read = <T>(path: string): T => JSON.parse(readFileSync(resolve(root, path), 'utf8')) as T;
const products = new Map(
  [
    ...read<MatchProduct[]>('src/data/products-compiled.json'),
    ...read<MatchProduct[]>('src/data/match-curated-compiled.json'),
  ].map((product) => [product.i, product]),
);

/** `--only=p-anua` показывает замечания одного файла: так правят по частям. */
const only = process.argv.find((arg) => arg.startsWith('--only='))?.slice(7);
const problems: string[] = [];
const drafts = readdirSync(sourceDir)
  .filter((file) => file.endsWith('.md'))
  .sort()
  .flatMap((file) => parseArticles(readFileSync(resolve(sourceDir, file), 'utf8'), basename(file)));

const covers = new Set<string>([...ALL_CATEGORIES, ...COVER_SCENES]);
/** От частного к общему: у пэдов обложка пэдов, хотя они лежат и на полке тонеров. */
const COVER_ORDER = ['hair', 'pads', 'spf', 'exfoliant', 'serum', 'mask', 'toner', 'cleanser', 'cream'];

function check(draft: ArticleDraft, product: MatchProduct | undefined): void {
  const fail = (text: string): void => void problems.push(`${draft.where} — ${text}`);
  const size = (name: keyof typeof LIMITS, value: string) => {
    const [min, max] = LIMITS[name];
    if (value.length < min || value.length > max)
      fail(`${name}: ${value.length} знаков, нужно ${min}–${max}`);
  };
  const body = draft.body.join('\n');
  size('title', draft.title);
  size('lead', draft.lead);
  size('body', body);
  if (draft.body.length < 2) fail('текст одним куском');
  const text = [draft.title, draft.lead, body].join('\n');
  for (const problem of styleProblems(`${draft.lead} ${body.replaceAll('\n', ' ')}`)) fail(problem);
  for (const problem of styleProblems(draft.title, { rhythm: false })) fail(problem);
  if (draft.kind === 'product') {
    if (!product) return fail('такого средства нет в каталоге');
    for (const claim of findClaims(text, new Set(product.ci)))
      fail(`«${claim.word}» в тексте, но не в составе: …${claim.context}…`);
  } else if (!draft.cover || !covers.has(draft.cover)) {
    fail(`неизвестная обложка «${draft.cover ?? ''}»`);
  }
}

const seenIds = new Set<string>();
const seenTitles = new Map<string, string>();
const seenOpenings = new Map<string, string>();
const index: ArticleMeta[] = [];
const parts: Record<string, string[]>[] = [];
/** Знак «это сравнение, а не состав» нужен только проверке. */
const clean = (text: string): string => text.replaceAll('~', '');

for (const draft of drafts) {
  const product = draft.kind === 'product' ? products.get(draft.key) : undefined;
  check(draft, product);
  Object.assign(draft, {
    title: clean(draft.title),
    lead: clean(draft.lead),
    body: draft.body.map(clean),
  });
  const id = `${draft.kind}:${draft.key}`;
  if (seenIds.has(id)) problems.push(`${draft.where} — повтор`);
  seenIds.add(id);
  const title = draft.title.toLowerCase();
  if (seenTitles.has(title)) problems.push(`${draft.where} — заголовок как у ${seenTitles.get(title)}`);
  seenTitles.set(title, draft.where);
  // Одинаковые первые слова выдают писанное по шаблону.
  const opening = (draft.body[0] ?? '').split(/\s+/).slice(0, 5).join(' ').toLowerCase();
  if (seenOpenings.has(opening))
    problems.push(`${draft.where} — начинается как ${seenOpenings.get(opening)}: «${opening}»`);
  seenOpenings.set(opening, draft.where);

  const part = Math.floor(index.length / PER_PART);
  (parts[part] ??= {})[id] = draft.body;
  const mentioned = Object.entries(GLOSSARY)
    .filter(([, { re }]) => re.test([draft.title, draft.lead, ...draft.body].join(' ').toLowerCase()))
    .flatMap(([, { inci }]) => inci.find((name) => !product || product.ci.includes(name)) ?? []);
  index.push({
    id,
    kind: draft.kind,
    title: draft.title,
    lead: draft.lead,
    cover: (product
      ? (COVER_ORDER.find((category) => product.c.includes(category as never)) ?? 'cream')
      : draft.cover) as CoverId,
    ...(product ? { product: product.i, brand: product.b, name: product.n } : {}),
    tags: [...new Set([...draft.tags, ...mentioned])].slice(0, 6),
    min: readingMinutes(draft.body),
    part,
  });
}

const shown = only ? problems.filter((line) => line.startsWith(only)) : problems;
if (shown.length > 0) {
  console.error(shown.join('\n'));
  console.error(`\nСтатей ${drafts.length}, замечаний ${shown.length}`);
  process.exit(1);
}
const kinds = ARTICLE_KINDS.map(
  (kind) => `${kind} ${index.filter((article) => article.kind === kind).length}`,
);
if (!checkOnly) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const write = (name: string, value: unknown) =>
    writeFileSync(resolve(outDir, name), `${JSON.stringify(value)}\n`);
  write('index.json', index);
  parts.forEach((part, i) => write(`${String(i).padStart(2, '0')}.json`, part));
}
console.log(`Статей ${index.length}: ${kinds.join(', ')}; частей ${parts.length}`);
