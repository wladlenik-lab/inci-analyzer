/**
 * qa-match-quality.ts — измерение качества подбора «Мэтча» на живом каталоге.
 *
 * Зачем: фидбек 13.10.2026 был «выдаёт одно и то же, хотя качественных средств
 * сотни». Слова «стало лучше» без чисел ничего не значат, поэтому скрипт гоняет
 * фиксированный набор русских запросов через боевой движок и печатает то, что
 * человек видит на экране:
 *  • сколько средств нашлось (было 30 максимум — потолок выдачи);
 *  • сколько РАЗНЫХ марок в первых 12 (повтор одной марки = «список кончился»);
 *  • чем пахнет «востребованность»: одинаковый `dem` у половины каталога — это
 *    снова сортировка по id, ровно та болезнь, с которой уходили;
 *  • закрывает ли рутина свои шаги (умывание → … → крем/SPF) реальными карточками.
 *
 * Выход печатается в data/match-quality-baseline.json ОДНИМ намеренным коммитом
 * (обновлять его молча, по ходу другой правки, нельзя — иначе он перестаёт быть
 * измерением и становится декорацией).
 *
 * Запуск: npx tsx scripts/qa-match-quality.ts [--write]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildIndexes } from '../src/services/match/productDb';
import { parseMatchQuery } from '../src/services/match/query/parseMatchQuery';
import { searchProducts, demandOf } from '../src/services/match/query/searchProducts';
import { rankForStep } from '../src/services/match/routineBuilder';
import { planRoutine } from '../src/services/match/routineShelves';
import type { MatchProduct, MatchProfileContext } from '../src/services/match/types';
import type { CosmeticGoal } from '../src/types';

const OUTPUT = join('data', 'match-quality-baseline.json');

const profile: MatchProfileContext = {
  pregnancy: false,
  sensitivity: 'low',
  strictMode: false,
  allergies: [],
};

/**
 * Фиксированный набор: те формулировки, которыми человек реально пользуется.
 * `empty` помечает запросы, ЧЕСТНЫЙ ответ на которые — пустой экран: марка,
 * которой нет в каталоге, и разговорное «посоветуй что-нибудь» (движок
 * намеренно не выдаёт весь каталог вместо ответа). Требовать от них выдачи —
 * значит заставить движок врать.
 */
type Expectation = 'answer' | 'empty';

const QUERIES: Array<{ query: string; expect: Expectation }> = [
  { query: 'крем для лица', expect: 'answer' },
  { query: 'увлажняющий крем', expect: 'answer' },
  { query: 'сыворотка с ниацинамидом', expect: 'answer' },
  { query: 'умывалка', expect: 'answer' },
  { query: 'гель для умывания', expect: 'answer' },
  { query: 'санскрин', expect: 'answer' },
  { query: 'тоник', expect: 'answer' },
  { query: 'маска для волос', expect: 'answer' },
  { query: 'шампунь от перхоти', expect: 'answer' },
  { query: 'средство от прыщей', expect: 'answer' },
  { query: 'сыворотка от постакне', expect: 'answer' },
  { query: 'крем для кожи вокруг глаз', expect: 'answer' },
  { query: 'умывалка без отдушки', expect: 'answer' },
  { query: 'корейская умывалка', expect: 'answer' },
  { query: 'бюджетный крем', expect: 'answer' },
  { query: 'пэды', expect: 'answer' },
  { query: 'мицеллярная вода', expect: 'answer' },
  { query: 'скраб', expect: 'answer' },
  { query: 'средство от морщин', expect: 'answer' },
  { query: 'восстановление барьера', expect: 'answer' },
  { query: 'найди что-то от косрикс', expect: 'answer' },
  // Celimax добавлен в каталог (7 карточек), поэтому теперь честный ответ — выдача.
  { query: 'от селимакс', expect: 'answer' },
  { query: 'что-нибудь хорошее', expect: 'empty' },
  { query: 'zzzqqq', expect: 'empty' },
];

const ROUTINE_GOAL_SETS: CosmeticGoal[][] = [
  ['hydration'],
  ['acne', 'pore_minimizing'],
  ['antiaging'],
  ['brightening', 'even_tone'],
  ['barrier_repair', 'soothing'],
  ['hydration', 'antiaging'],
];

interface QueryReport {
  query: string;
  expect: Expectation;
  found: number;
  brandsTop12: number;
  brandsAll: number;
  /** Что движок понял: короткая подпись фасетов (для отладки, не для UI). */
  facets: string;
  relaxed: string[];
}

function facetsSummary(f: ReturnType<typeof parseMatchQuery>): string {
  return [
    f.category ? `cat=${f.category}` : '',
    f.hairSub ? `sub=${f.hairSub}` : '',
    f.brand ? `brand=${f.brand}` : '',
    f.brandGuess ? `guess=${f.brandGuess}` : '',
    f.origin ? `origin=${f.origin}` : '',
    f.goals.length ? `goals=${f.goals.join('/')}` : '',
    f.traits.length ? `traits=${f.traits.join('/')}` : '',
    f.ingredients.length ? `actives=${f.ingredients.join('/')}` : '',
    f.priceClass !== undefined ? `class=${f.priceClass}` : '',
    f.eyeOnly ? 'eye' : '',
    f.makeupRemover ? 'mk' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function main(): void {
  const products = JSON.parse(
    readFileSync(join('src', 'data', 'products-compiled.json'), 'utf-8'),
  ) as MatchProduct[];
  const db = buildIndexes(products);

  const queries: QueryReport[] = QUERIES.map(({ query, expect }) => {
    const facets = parseMatchQuery(query, products);
    const outcome = searchProducts(products, facets, profile);
    const top = outcome.results.slice(0, 12);
    return {
      query,
      expect,
      found: outcome.results.length,
      brandsTop12: new Set(top.map((r) => r.product.b.toLowerCase())).size,
      brandsAll: new Set(outcome.results.map((r) => r.product.b.toLowerCase())).size,
      facets: facetsSummary(facets),
      relaxed: outcome.relaxed,
    };
  });

  // Распределение востребованности: вырожденная шкала = «сортировка по id».
  const demCounts = new Map<number, number>();
  for (const p of products) {
    const bucket = Math.floor(demandOf(p) / 10) * 10;
    demCounts.set(bucket, (demCounts.get(bucket) ?? 0) + 1);
  }
  const dominant = [...demCounts.entries()].sort((a, b) => b[1] - a[1])[0];

  const routines = ROUTINE_GOAL_SETS.map((goals) => {
    const plan = planRoutine(goals, { pregnancy: false, allergies: [] });
    const steps = [...plan.am, ...plan.pm, ...plan.weekly]
      .filter(({ kind }) => kind === 'shelf')
      .map(({ spec }) => ({
        ...spec,
        found: rankForStep(db, spec.type, spec.actives, profile, {}, goals, spec.activeMode),
      }));
    return {
      goals,
      steps: steps.length,
      closed: steps.filter(({ found }) => found.length > 0).length,
      unmet: steps.filter(({ found }) => found.length === 0).map(({ id }) => id),
      // Лента из одной марки — витрина магазина, а не выбор.
      brands: Math.min(
        ...steps.map(({ found }) => new Set(found.slice(0, 12).map(({ b }) => b.toLowerCase())).size),
      ),
      // Санскрин в шаге «крем» — тот класс поломки, из-за которого порядок
      // шагов теряет смысл.
      spfLeakInCreamStep: steps.some(
        ({ type, found }) =>
          ['cream', 'face_oil', 'eye_cream'].includes(type) &&
          found.some(({ c, spf }) => c.includes('spf') || spf != null),
      ),
    };
  });

  const report = {
    _description:
      'Измерение качества подбора «Мэтча»: выдача, разнообразие марок, шкала востребованности и покрытие шагов рутины. Пишет scripts/qa-match-quality.ts.',
    catalog: products.length,
    totals: {
      queriesWithResults: queries.filter((q) => q.found > 0).length,
      queries: queries.length,
      answeredAsExpected:
        queries.filter((q) => (q.expect === 'answer') === q.found > 0).length,
      // Запросы с явным фильтром бренда (напр. «от косрикс») по определению
      // выдают 1 марку — разнообразие марок проверяем на общих запросах.
      minBrandsInTop12: Math.min(
        ...queries
          .filter((q) => q.found >= 12 && !q.facets.includes('brand='))
          .map((q) => q.brandsTop12),
      ),
      maxResults: Math.max(...queries.map((q) => q.found)),
      dominantDemandShare: dominant ? Math.round((dominant[1] / products.length) * 100) : 0,
      routineStepsClosed: routines.reduce((n, r) => n + r.closed, 0),
      routineStepsTotal: routines.reduce((n, r) => n + r.steps, 0),
    },
    demandBuckets: Object.fromEntries([...demCounts].sort((a, b) => a[0] - b[0])),
    queries,
    routines,
  };

  console.log(JSON.stringify(report.totals, null, 2));
  console.log('--- по запросам ---');
  for (const q of queries) {
    console.log(
      `${String(q.found).padStart(4)} найдено · ${q.brandsTop12} марок в топ-12 · ${q.facets || 'без фасетов'} · «${q.query}»${q.expect === 'empty' ? ' (пустой ответ и есть правильный)' : ''}`,
    );
  }
  console.log('--- рутина ---');
  for (const r of routines) {
    console.log(
      `${r.goals.join('+')}: ${r.closed}/${r.steps} шагов, ${r.brands} марок${r.spfLeakInCreamStep ? ', ⚠ SPF в шаге крем' : ''}${r.unmet.length ? `, не закрыто: ${r.unmet.join(',')}` : ''}`,
    );
  }

  // Гейты: то, что было сломано и не имеет права сломаться молча.
  const problems: string[] = [];
  const wrongAnswers = queries.filter((q) => (q.expect === 'answer') !== q.found > 0);
  if (wrongAnswers.length) {
    problems.push(
      `${wrongAnswers.length} запросов ответили не так, как должны: ${wrongAnswers
        .map((q) => `«${q.query}» → ${q.found}`)
        .join(', ')}`,
    );
  }
  if (report.totals.dominantDemandShare > 40) {
    problems.push(
      `шкала востребованности выродилась: ${report.totals.dominantDemandShare}% в одном ведре`,
    );
  }
  if (report.totals.minBrandsInTop12 < 4) {
    problems.push(
      `в топ-12 какого-то запроса меньше 4 марок (${report.totals.minBrandsInTop12}) — разнообразие пропало`,
    );
  }
  if (routines.some((r) => r.spfLeakInCreamStep)) {
    problems.push('санскрин закрыл шаг «крем» — порядок рутины врёт');
  }
  if (report.totals.routineStepsClosed < report.totals.routineStepsTotal) {
    problems.push(
      `рутина закрывает не все шаги: ${report.totals.routineStepsClosed} из ${report.totals.routineStepsTotal}`,
    );
  }
  if (problems.length) {
    console.error('QA FAIL:\n - ' + problems.join('\n - '));
    process.exitCode = 1;
  }

  if (process.argv.includes('--write')) {
    writeFileSync(OUTPUT, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`written: ${OUTPUT}`);
  } else if (!existsSync(OUTPUT)) {
    console.log('сравнение не с чем: baseline ещё не записан (--write один раз, намеренно)');
  }
}

main();
