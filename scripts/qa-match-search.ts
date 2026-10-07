/**
 * qa-match-search.ts — прогоновая проверка строки поиска «Мэтча» на РЕАЛЬНОМ
 * каталоге: что разбор понял, сколько нашёл и чем пришлось пожертвовать.
 *
 * Нужен потому, что юнит-тесты живут на фикстурах, а честный вопрос «а у нас
 * вообще есть умывалки Mamonde?» можно задать только по products-compiled.json.
 *
 * Запуск: npx tsx scripts/qa-match-search.ts ["свой запрос"]
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildIndexes } from '../src/services/match/productDb';
import { mergeCuratedProducts } from '../src/services/match/curatedCatalog';
import { parseMatchQuery, describeFacets } from '../src/services/match/query/parseMatchQuery';
import { searchEligible, searchProducts } from '../src/services/match/query/searchProducts';
import { refineOptions } from '../src/services/match/query/refineQuery';
import { relatedProducts } from '../src/services/match/query/relatedProducts';
import type { MatchProduct, MatchProfileContext } from '../src/services/match/types';

const read = <T>(p: string[]): T =>
  JSON.parse(readFileSync(join(...p), 'utf8')) as unknown as T;

const base = read<MatchProduct[]>(['src', 'data', 'products-compiled.json']);
const curated = read<MatchProduct[]>(['src', 'data', 'match-curated-compiled.json']);
const db = buildIndexes(mergeCuratedProducts(base, curated));

const profile: MatchProfileContext = {
  pregnancy: false,
  sensitivity: 'low',
  strictMode: false,
  allergies: [],
};

const QUERIES = [
  'мне нужна умывалка от корейского бренда Mamonde',
  'мне нужна корейская умывалка',
  'нужно средство для снятия макияжа от какого-нибудь европейского бренда',
  'мне нужна французская косметика для снятия макияжа',
  'мне нужна сыворотка от французского бренда Bobbi Brown',
  'сыворотка Bobbi Brown',
  'антиэйдж крем до 3000 рублей без отдушки',
  'увлажняющая сыворотка с ниацинамидом',
  'шампунь от выпадения волос',
  'санскрин для жирной кожи',
  'патчи под глаза',
  'что-нибудь для чувствительной кожи от покраснений',
  // Формы и марки из диагноза «пустой выдачи» (07.10.2026): каждый запрос ниже
  // когда-то отвечал нулём, хотя карточки в каталоге лежат.
  'скраб для лица',
  'пилинг для лица',
  'термальная вода',
  'мыло для умывания',
  'крем для рук',
  'гидрофильное масло',
  'несмываемый уход для волос',
  'retinol cream',
  'collagen cream',
  'vitamin cream',
  'syoss',
  'nivea',
  'garnier',
  'eye cream',
  'micellar water',
  'hair mask',
];

const cli = process.argv.slice(2);
const queries = cli.length ? cli : QUERIES;

console.log(`catalog: ${db.products.length} products (${base.length} + ${curated.length} curated)\n`);
let empty = 0;
for (const q of queries) {
  const facets = parseMatchQuery(q, db.products);
  const out = searchProducts(db.products, facets, profile);
  if (out.results.length === 0) empty++;
  const top = out.results.slice(0, 3).map((r) => `${r.product.b} · ${r.product.n}`);
  console.log(`❯ ${q}`);
  console.log(`  понял:      ${describeFacets(facets) || '—'}`);
  console.log(
    `  нашли:      ${out.results.length} точных, ${out.unverified.length} без подтверждённой страны, ` +
      `отсеяно безопасностью ${out.safetyExcluded}`,
  );
  if (out.relaxed.length) console.log(`  сняли:       ${out.relaxed.join(', ')}`);
  if (out.unmatchedTerms.length) console.log(`  не помогло:  ${out.unmatchedTerms.join(', ')}`);
  top.forEach((t, i) => console.log(`  ${i + 1}. ${t}`));
  const eligible = searchEligible(db.products, profile, facets).eligible;
  if (out.results.length) {
    for (const group of refineOptions(eligible, facets)) {
      const pills = group.options
        .map((o) => `${o.value}${o.active ? '•' : ''}(${o.count})`)
        .join(' ');
      console.log(`  уточнить[${group.kind.padEnd(8)}]: ${pills}`);
    }
  }
  if (out.results.length) {
    const rel = relatedProducts(db.products, out.results[0].product, profile);
    console.log(
      `  аналоги:    ${rel.similar.map((r) => r.product.b + ' · ' + r.product.n).join(' | ') || '—'}`,
    );
    console.log(
      `  в пару:     ${rel.pairs.map((x) => x.result.product.b + ' · ' + x.result.product.n).join(' | ') || '—'}`,
    );
  }
  console.log('');
}

/**
 * Главная метрика прогона: сколько типовых запросов вернули пустой экран.
 * Число обязано быть нулевым для запросов, под которые в каталоге есть
 * карточки, — иначе регрессия поиска заметна только по жалобе пользователя.
 */
console.log(`\nпустых выдач: ${empty}/${queries.length}`);
if (empty > 0) process.exitCode = 1;
