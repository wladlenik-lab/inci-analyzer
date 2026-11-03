/**
 * Аудит данных и «Мэтча»: насыщенность базы знаний, покрытие каталога,
 * готовность волос и качество ранжирования. Без LLM, только факты по файлам.
 *
 * Запуск: npx tsx scripts/audit-data-and-match.ts
 */
import { readFileSync } from 'node:fs';
import { brandOriginOf } from '../src/services/match/query/brandOrigin';
import { parseMatchQuery } from '../src/services/match/query/parseMatchQuery';
import { recommendable, searchProducts } from '../src/services/match/query/searchProducts';
import { HAIR_ENRICHMENT_OVERLAY } from '../src/data/hairEnrichmentOverlay';
import { ALL_CATEGORIES, buildIndexes } from '../src/services/match/productDb';
import { rankByGoal } from '../src/services/match/goalEngine';
import { goalsFor } from '../src/data/match-goals';
import { applyFilters, type MatchResultFilters } from '../src/services/match/resultFilters';
import { auditGate, formatGateSummary } from './lib/auditGate';
import type { MatchProduct, MatchProfileContext } from '../src/services/match/types';

const read = <T,>(p: string): T => JSON.parse(readFileSync(p, 'utf8')) as T;

const products = read<MatchProduct[]>('src/data/products-compiled.json');
const knowledge = read<Record<string, Record<string, unknown>>>('src/data/ingredient-knowledge.json');
const cosing = read<{ n: string }[]>('src/data/cosing-compiled.json');

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
const pct = (n: number, d: number) => `${((n / (d || 1)) * 100).toFixed(1)}%`;

/** data/brand-fixes.json: ручные правки бренда (применяет сборщик) и принятые наблюдения. */
interface BrandFixFile {
  fixes: Array<{ id: string; brand: string; why: string }>;
  accepted: Array<{ id: string; brand: string; why: string }>;
}

// ─── A. База знаний ──────────────────────────────────────────────────────────
const kEntries = Object.entries(knowledge);
const grades: Record<string, number> = {};
let cited = 0;
let working = 0;
let withMax = 0;
let mechanism = 0;
let enText = 0;
let hairFn = 0;
for (const [, e] of kEntries) {
  const g = String(e.evidenceGrade ?? '—');
  grades[g] = (grades[g] ?? 0) + 1;
  if (/PMC|DOI|CIR|SCCS|CosIng|IARC|EU Reg|http/i.test(String(e.source ?? ''))) cited += 1;
  const wc = e.workingConcentrations as { min?: number; max?: number } | undefined;
  if (wc && (wc.min != null || wc.max != null)) working += 1;
  if (wc?.max != null) withMax += 1;
  if (e.mechanismRu || e.mechanismEn) mechanism += 1;
  if (e.descriptionEn || e.mechanismEn) enText += 1;
  if (Array.isArray(e.hairFunctions) && (e.hairFunctions as unknown[]).length) hairFn += 1;
}

console.log('=== A. БАЗА ЗНАНИЙ ===');
console.log(`ingredient-knowledge: ${kEntries.length} записей; grades: ${JSON.stringify(grades)}`);
console.log(`  конкретный источник: ${cited} (${pct(cited, kEntries.length)})`);
console.log(`  workingConcentrations: ${working} (${pct(working, kEntries.length)}); из них с max: ${withMax}`);
console.log(`  mechanism(RU/EN): ${mechanism} (${pct(mechanism, kEntries.length)}); EN-текст: ${enText}; hairFunctions в базе: ${hairFn} (они живут в hair-оверлее)`);
console.log(`cosing-compiled: ${cosing.length}; hair-обогатитель: ${Object.keys(HAIR_ENRICHMENT_OVERLAY).length} ингредиентов`);
const overlay = Object.values(HAIR_ENRICHMENT_OVERLAY) as {
  hairFunctions?: string[];
  hairTypeFit?: Record<string, number>;
}[];
console.log(
  `  с hairFunctions: ${overlay.filter((o) => o.hairFunctions?.length).length}; с hairTypeFit: ${overlay.filter((o) => o.hairTypeFit && Object.keys(o.hairTypeFit).length).length}`,
);

// ─── B. Покрытие реального каталога ──────────────────────────────────────────
const catalogIncis = new Set<string>();
for (const p of products) for (const n of p.ci) catalogIncis.add(norm(n));
const known = new Map(kEntries.map(([k, v]) => [norm(k), v]));
const cosingNames = new Set(cosing.map((c) => norm(c.n)));
const covered = [...catalogIncis].filter((n) => known.has(n));
const inCosing = [...catalogIncis].filter((n) => cosingNames.has(n));
const coveredWorking = covered.filter((n) => {
  const wc = known.get(n)?.workingConcentrations as { min?: number } | undefined;
  return wc?.min != null;
});
const outside = [...catalogIncis].filter((n) => !cosingNames.has(n));

console.log('\n=== B. ПОКРЫТИЕ КАТАЛОГА ===');
console.log(`уникальных INCI в каталоге: ${catalogIncis.size}`);
console.log(`  в базе знаний: ${covered.length} (${pct(covered.length, catalogIncis.size)})`);
console.log(`  в COSING: ${inCosing.length} (${pct(inCosing.length, catalogIncis.size)})`);
console.log(`  из покрытых — с порогом рабочей концентрации: ${coveredWorking.length} (${pct(coveredWorking.length, covered.length)})`);
console.log(`  вне COSING (в UI = «не распознано»): ${outside.length}; примеры: ${outside.slice(0, 10).join(', ')}`);

const freqRaw = read<Record<string, unknown>>('data/ingredient-frequency.json');
const freqMap = (freqRaw.ingredients ?? freqRaw) as Record<string, number>;
console.log(
  `частотный файл сам отчитывается: total=${String(freqRaw.total)}, экспертных=${String(freqRaw.expertDistinct)}, ` +
    `частотно-взвешенное покрытие экспертами=${String(freqRaw.frequencyWeightedExpertCoverage)}`,
);
const freq = Object.entries(freqMap).sort((a, b) => b[1] - a[1]);
const total = freq.reduce((s, [, n]) => s + n, 0);
let acc = 0;
let at90 = -1;
freq.forEach(([, n], i) => {
  acc += n;
  if (at90 < 0 && acc / total >= 0.9) at90 = i + 1;
});
const topKnown = freq.slice(0, 200).filter(([n]) => known.has(norm(n)));
const topWorking = freq
  .slice(0, 200)
  .filter(([n]) => (known.get(norm(n))?.workingConcentrations as { min?: number } | undefined)?.min != null);
console.log(`частот: ${freq.length} уникальных, ${total} встречаний; 90% объёма покрывается топ-${at90} позициями`);
console.log(`топ-200 частотных: в базе ${topKnown.length}/200, с порогом работы ${topWorking.length}/200`);
const topMissing = freq.slice(0, 60).filter(([n]) => !known.has(norm(n))).map(([n]) => n);
console.log(`топ-60 частотных БЕЗ записи в базе (${topMissing.length}): ${topMissing.slice(0, 20).join(', ')}`);

// ─── C. Каталог и «Мэтч» ─────────────────────────────────────────────────────
console.log('\n=== C. КАТАЛОГ / МЭТЧ ===');
const byCat = new Map<string, number>();
for (const p of products) for (const c of p.c) byCat.set(c, (byCat.get(c) ?? 0) + 1);
console.log(`карточек: ${products.length}; категории: ${JSON.stringify(Object.fromEntries(byCat))}`);
const hair = products.filter((p) => p.c.includes('hair'));
console.log(`волосы: ${hair.length}, с подтипом hc: ${hair.filter((p) => p.hc).length} (${pct(hair.filter((p) => p.hc).length, hair.length)})`);
const cmpPresent = products.filter((p) => p.cmp !== undefined).length;
console.log(
  `полнота состава: поле cmp есть у ${cmpPresent} из ${products.length} — при отсутствии cmp честная плашка «распознано не полностью» не может сработать ни для одной карточки`,
);
const hcTally = new Map<string, number>();
for (const p of hair) hcTally.set(p.hc ?? '—', (hcTally.get(p.hc ?? '—') ?? 0) + 1);
console.log(`подтипы волос: ${JSON.stringify(Object.fromEntries(hcTally))}`);
console.log(`кура-карточек (face) в этом файле: ${products.filter((p) => p.face).length} — кура лежит отдельным файлом и подмешивается в productDb`);
console.log(`hero: ${products.filter((p) => p.hero?.length).length}; cf: ${products.filter((p) => p.cf?.length).length}; tr: ${products.filter((p) => p.tr.length).length}; q: ${products.filter((p) => p.q != null).length}; pop: ${products.filter((p) => p.pop != null).length}; spf: ${products.filter((p) => p.spf != null).length}`);
const brands = [...new Set(products.map((p) => p.b))];
const withOrigin = brands.filter((b) => brandOriginOf(b));
console.log(`брендов: ${brands.length}, со страной: ${withOrigin.length} (${pct(withOrigin.length, brands.length)}); карточек со страной: ${products.filter((p) => brandOriginOf(p.b)).length} (${pct(products.filter((p) => brandOriginOf(p.b)).length, products.length)})`);

const profile: MatchProfileContext = {
  pregnancy: false,
  sensitivity: 'low',
  strictMode: false,
  allergies: [],
  concerns: [],
};
const { eligible, safetyExcluded } = recommendable(products, profile);
console.log(`recommendable: ${eligible.length} из ${products.length} (исключено по безопасности: ${safetyExcluded})`);

console.log('\n  ЗАПРОСЫ ПОИСКА («что человек реально получит»):');
const probe = (label: string, raw: string, extra?: Record<string, unknown>) => {
  const facets = { ...parseMatchQuery(raw, products), ...(extra ?? {}) };
  const out = searchProducts(products, facets as never, profile);
  const first = out.results[0]?.product;
  const top = out.results.slice(0, 3).map((r) => r.product.n);
  console.log(
    `  ${label.padEnd(32)} answer=${String(out.results.length).padStart(3)} «${raw}» → ${JSON.stringify(facets.category ?? null)}/${(facets.goals ?? []).join('+') || '—'} top3=${top.join(' | ').slice(0, 60)}`,
  );
  return out;
};
probe('сыворотка', 'сыворотка');
probe('сыворотка + тап «антиэйдж»', 'сыворотка', { goals: ['lines'], explicit: ['goals'] });
probe('корейская умывалка', 'корейская умывалка');
probe('умывалка до 2000 ₽', 'умывалка до 2000');
probe('крем без отдушек', 'крем без отдушек');
probe('шампунь от перхоти', 'шампунь от перхоти');
probe('маска для волос', 'маска для волос');
probe('SPF чувствительной коже', 'spf чувствительной коже');
probe('французский бренд', 'французский крем');
probe('несуществующий бренд', 'сыворотка Несуществующей Марки ХХ');

const dup = new Map<string, number>();
for (const p of products) {
  const key = `${norm(p.b)}|${norm(p.n)}`;
  dup.set(key, (dup.get(key) ?? 0) + 1);
}
console.log(`\n  дубли (бренд+название): ${[...dup.values()].filter((n) => n > 1).length}`);
const perfumes = products.filter((p) => /eau de parfum|eau de toilette|body spray|parfum\b/i.test(`${p.b} ${p.n}`));
console.log(`  ароматы в каталоге: ${perfumes.length}; в уходовых категориях: ${perfumes.filter((p) => !p.c.includes('hair')).length}`);
console.log(`  примеры: ${perfumes.slice(0, 6).map((p) => `${p.b} ${p.n}[${p.c.join('+')}]`).join(' | ')}`);

const one = searchProducts(products, parseMatchQuery('сыворотка', products), profile);
const two = searchProducts(products, parseMatchQuery('сыворотка', products), profile);
console.log(
  `  детерминированность ранжирования: ${JSON.stringify(one.results.map((r) => r.product.i)) === JSON.stringify(two.results.map((r) => r.product.i))}`,
);
console.log(`  ослабления на «сыворотка»: ${JSON.stringify(one.relaxed)}`);

// ─── E. Анкета: выполнимы ли обещания и различим ли выбор цели ───────────────
// Аудит задом наперёд: не «что мы просим у пользователя», а «чем каталог может
// ответить». Три вопроса: (1) есть ли пара категория×цель с нулём карточек;
// (2) даёт ли выбор цели иной ответ внутри категории; (3) предлагает ли UI
// фильтр, под которым карточек нет вовсе (гарантированно пустой экран).
const FILTER_TRAITS = [
  'no-fragrance',
  'no-alcohol',
  'no-silicones',
  'no-essential-oils',
  'no-sls',
  'vegan-friendly',
];
const auditDb = buildIndexes(products);
let goalPairs = 0;
const unfillable: string[] = [];
const indistinct: string[] = [];
const emptyFilters: string[] = [];
const thinnest: Array<[number, string]> = [];

for (const cat of ALL_CATEGORIES) {
  const bySignature = new Map<string, string[]>();
  for (const goal of goalsFor(cat)) {
    goalPairs += 1;
    const ranked = rankByGoal(auditDb, { category: cat }, goal.id, {}, profile);
    if (ranked.length === 0) {
      unfillable.push(`${cat}/${goal.id}`);
      continue;
    }
    thinnest.push([ranked.length, `${cat}/${goal.id}`]);
    const signature = ranked
      .slice(0, 20)
      .map((r) => r.product.i)
      .join(',');
    bySignature.set(signature, [...(bySignature.get(signature) ?? []), goal.id]);
    // Чипы «без …» показываются в любой категории; минеральный/химический
    // фильтры — только там, где UI их действительно рисует (hasSpf = 'spf').
    for (const trait of FILTER_TRAITS) {
      const f: MatchResultFilters = { freeFrom: [trait], spf: 'any', retailers: [] };
      if (applyFilters(ranked, f).length === 0) emptyFilters.push(`${cat}/${goal.id}/${trait}`);
    }
    if (cat === 'spf') {
      for (const spf of ['mineral', 'chemical'] as const) {
        const f: MatchResultFilters = { freeFrom: [], spf, retailers: [] };
        if (applyFilters(ranked, f).length === 0)
          emptyFilters.push(`${cat}/${goal.id}/spf:${spf}`);
      }
    }
  }
  for (const [, list] of bySignature) {
    if (list.length > 1) indistinct.push(`${cat}: ${list.join(' = ')}`);
  }
}
// Живой путь поиска (ТО, ЧТО ВИДИТ ЧЕЛОВЕК). Анкетный движок `rankByGoal` в UI
// больше не вызывается, и измерять только его — значит отчитываться числом, которое
// ничего не описывает. Здесь тот же вопрос задается поиску: различает ли тап по
// цели выдачу на той же полке.
const searchIndistinct: string[] = [];
for (const cat of ALL_CATEGORIES) {
  const bySig = new Map<string, string[]>();
  for (
    const goal of [
      'basic',
      'dryness',
      'breakouts',
      'blackheads',
      'shine',
      'redness',
      'marks',
      'lines',
      'sun',
    ] as const
  ) {
    const facets = {
      ...parseMatchQuery('', products),
      category: cat,
      goals: [goal],
      explicit: ['goals'],
    };
    const res = searchProducts(products, facets as never, profile);
    if (res.results.length === 0) continue;
    const sig = res.results.slice(0, 20).map((r) => r.product.i).join(',');
    bySig.set(sig, [...(bySig.get(sig) ?? []), goal]);
  }
  for (const [, list] of bySig) {
    if (list.length > 1) searchIndistinct.push(`${cat}: ${list.join(' = ')}`);
  }
}
console.log(`AUDIT_GOALS одинаковых ответов в ЖИВОМ поиске=${searchIndistinct.length}`);
for (const s of searchIndistinct) console.log(`  SAME_ANSWER_SEARCH ${s}`);
console.log(
  [
    '  причина известна и кодом не лечится: в словаре cf `pores` и `oily` висят на одних',
    '  и тех же ингредиентах (ниацинамид, цинк PCA, гамамелис, салициловая кислота), то есть',
    '  каталог не различает «чёрные точки» и «жирный блеск» данными. Развести их можно только',
    '  разбором базы знаний по каждому ингредиенту с источником, а не весами в ранжировщике.',
  ].join('\n'),
);

thinnest.sort((a, b) => a[0] - b[0]);
console.log('\n  анкета «Мэтча» против каталога (AUDIT_GOALS):');
console.log(`AUDIT_GOALS pairs=${goalPairs} unfillable=${unfillable.length}`);
for (const u of unfillable) console.log(`  UNFILLABLE ${u}`);
console.log(`AUDIT_GOALS indistinguishable-goal-groups=${indistinct.length}`);
for (const i of indistinct) console.log(`  SAME_ANSWER ${i}`);
console.log(`AUDIT_GOALS guaranteed-empty-offered-filters=${emptyFilters.length}`);
for (const e of emptyFilters.slice(0, 12)) console.log(`  EMPTY_FILTER ${e}`);
console.log(
  `  тончайшие ответы: ${thinnest.slice(0, 5).map(([n, l]) => `${l}=${n}`).join(' | ')}`,
);

// ─── F. Поле бренда: мусор из сырых данных OBF ───────────────────────────────
// Встречаются карточки, у которых в `b` записано название товара или целое
// предложение: «Serum aktywne do twarzy C.B3», «Lacto Calamine is sold by
// Piramal Pharma Ltd.». Пользователь видит это как бренд, а догадка бренда по
// префиксу раньше принимала запрос «serum» за такую марку (парсер теперь
// защищён: слова предметной области брендом не считаются).
//
// Автоматической нормализации нет по-прежнему — пришлось бы выдумывать марку.
// Правится только то, что сама запись называет бренд (data/brand-fixes.json,
// применяет enrich-products-compiled.ts), а то, где выдумывать нечего, живёт в
// `accepted` с основанием и из подозрений снимается. Наблюдение остаётся
// инструментом роста: оно должно считать НОВОЕ грязное поле, а не повторять
// то, что уже разобрано руками.
// Список осознанно узкий: «Herbal Essences», «Desert Essence» и
// «Benessence» — настоящие бренды, в списке подозрительных их быть не должно.
// «Sunscreen» и «balm» из списка исключены после замера: Black Girl Sunscreen —
// настоящая марка, а шумное наблюдение перестают читать.
const GENERIC_BRAND_TOKENS = new Set([
  'serum',
  'cream',
  'mask',
  'toner',
  'shampoo',
  'cleanser',
  'lotion',
  'крем',
  'маска',
  'шампунь',
  'сыворотка',
]);
const brandFixes = read<BrandFixFile>('data/brand-fixes.json');
const acceptedBrandIds = new Set(brandFixes.accepted.map((a: { id: string }) => a.id));
const fixedBrandsById = new Map(
  brandFixes.fixes.map((f: { id: string; brand: string }) => [f.id, f.brand]),
);
const brandSuspects: string[] = [];
let brandsReviewed = 0;
let brandsStillBroken = 0;
for (const p of products) {
  const raw = (p.b ?? '').trim();
  if (!raw) continue;
  // Правка из brand-fixes.json ещё не применена к файлу (или была потеряна при
  // пересборке) — это уже не «наблюдение», а сломанный конвейер.
  const wanted = fixedBrandsById.get(p.i);
  if (wanted && raw !== wanted) {
    brandsStillBroken++;
    brandSuspects.push(`BRAND_SUSPECT ${p.i} [fix-not-applied] "${raw.slice(0, 40)}" → "${wanted}"`);
    continue;
  }
  if (acceptedBrandIds.has(p.i)) {
    brandsReviewed++;
    continue;
  }
  const reasons: string[] = [];
  const tokens = raw.toLowerCase().split(/[^a-zа-я0-9]+/i).filter(Boolean);
  if (tokens.some((tok) => GENERIC_BRAND_TOKENS.has(tok))) reasons.push('generic-word');
  if (raw.length > 40) reasons.push('too-long');
  if (raw.toLowerCase() === (p.n ?? '').trim().toLowerCase()) reasons.push('equals-name');
  if (reasons.length > 0)
    brandSuspects.push(
      `BRAND_SUSPECT ${p.i} [${reasons.join(',')}] "${raw.slice(0, 48)}"`,
    );
}
console.log(
  `\nAUDIT_BRANDS suspects=${brandSuspects.length} of ${products.length}` +
    ` (разобрано и принято: ${brandsReviewed}, правок не применено: ${brandsStillBroken})`,
);
for (const line of brandSuspects.slice(0, 20)) console.log(`  ${line}`);

// Вердикт для CI. UNFILLABLE и EMPTY_FILTER — нарушения обещания (анкета
// предлагает то, чем каталог ответить не может). SAME_ANSWER — наблюдение:
// сегодня cream/toner не различают blackheads и shine из-за вложенных маркеров
// и трёхзначной шкалы percent; лечится данными/шкалой, а не кодом.
// BRAND_SUSPECT — тоже наблюдение: это грязь в исходных данных OBF, которую
// нельзя исправить, не придумав бренд; список нужен, чтобы она не росла.
const gateIssues = [
  ...unfillable.map((u) => `UNFILLABLE ${u}`),
  ...emptyFilters.map((e) => `EMPTY_FILTER ${e}`),
  ...indistinct.map((i) => `SAME_ANSWER ${i}`),
  ...searchIndistinct.map((i) => `SAME_ANSWER_SEARCH ${i}`),
  ...brandSuspects,
];
const gate = auditGate(gateIssues, {
  observations: ['SAME_ANSWER', 'SAME_ANSWER_SEARCH', 'BRAND_SUSPECT'],
});
for (const line of formatGateSummary('match-catalog', gate)) console.log(line);
process.exitCode = gate.exitCode;

