/**
 * Пред-релизный аудит анализаторов: три РЕАЛЬНЫХ средства через каждый из 22
 * специализированных анализаторов, плюс проверка структурных инвариантов того,
 * что в итоге видит пользователь (шкалы, нерешённые INCI, тексты нарратива,
 * утечки «кожа ↔ волосы», детерминированность, расхождение оценки и шкал).
 *
 * Запуск: npx tsx scripts/audit-launch-readiness.ts
 *
 * Отличие от scripts/audit-real-analyzers.ts: тот проверяет «ожидаемые слова в
 * выводе» (рукописные expectations), этот — инварианты формы и честности,
 * которые нельзя нарушить незаметно.
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { analyzeProductWithRouter } from '../src/services/ProductAnalyzerRouter';
import { buildNarrative } from '../src/services/narrative';
import { ANALYZER_SCORING_MANIFEST, scaleIdsFor } from '../src/services/scoring/analyzerManifest';
import { auditGate, formatGateSummary } from './lib/auditGate';
import { QA_PRODUCTS, type QATestProduct } from '../src/data/qaProducts';
import type { Subcategory, UserProfile } from '../src/types';

/** Профиль с заполненными волосами: иначе narrative уходит в fallback и мы
 *  проверяем не тот код, который видит пользователь. */

const profile: UserProfile = {
  skinType: 'combination',
  concerns: [],
  pregnancy: false,
  strictMode: false,
  sensitivity: 'medium',
  language: 'ru',
  hairType: 'wavy',
  hairPorosity: 'medium',
  curlType: '2b',
  scalpType: 'normal',
  hairThickness: 'medium',
  colorTreated: true,
  hairConcerns: ['dandruff'],
} as unknown as UserProfile;

const TITLES: Record<string, string> = {
  serum: 'Сыворотка',
  retinol: 'Ретинол-средство',
  exfoliant: 'Эксфолиант',
  spf: 'Солнцезащитное средство',
  cleanser: 'Очищение',
  eye_cream: 'Крем для кожи вокруг глаз',
  toner: 'Тонер',
  face_oil: 'Масло для лица',
  spot_treatment: 'Точечное средство',
  mask: 'Маска',
  cream: 'Крем',
  essence: 'Эссенция',
  shampoo: 'Шампунь',
  conditioner: 'Кондиционер',
  hair_mask: 'Маска для волос',
  hair_oil: 'Масло для волос',
  hair_serum: 'Сыворотка для волос',
  leave_in: 'Несмываемый уход',
  scalp_care: 'Уход за кожей головы',
  hair_spf: 'Защита волос от солнца',
  styling: 'Стайлинг',
  scalp_scrub: 'Скраб для кожи головы',
};

interface Card {
  i: string;
  b: string;
  n: string;
  ci: string[];
  c: string[];
  hc?: string;
}

const CATALOG: Card[] = JSON.parse(
  readFileSync('src/data/products-compiled.json', 'utf8'),
) as Card[];

/** Живые этикетки каталога (OBF/ритейлеры) по типу средства. */
const CATALOG_PICK: Record<string, (c: Card) => boolean> = {
  cleanser: (c) => /cleans|wash|foam|умывал/i.test(c.n) && !/hair|scalp/i.test(c.n),
  toner: (c) => /toner|тоник/i.test(c.n) && !/hair|scalp/i.test(c.n),
  serum: (c) => /serum|сыворот/i.test(c.n) && !/hair|scalp|lash/i.test(c.n),
  cream: (c) => /cream|крем/i.test(c.n) && !/eye|hair|scalp|shave/i.test(c.n),
  mask: (c) => /mask|маска/i.test(c.n) && !/hair|scalp/i.test(c.n),
  spf: (c) => /spf|sunscreen|sun fluid|солнц/i.test(c.n) && !/hair/i.test(c.n),
  eye_cream: (c) => /eye|odesnaround|окологлазн/i.test(c.n),
  retinol: (c) => /retinol|retinal/i.test(c.n) && !/hair/i.test(c.n),
  exfoliant: (c) => /peeling|exfoli|glycolic|lactic acid|\baha\b|\bbha\b/i.test(c.n),
  essence: (c) => /essence|ampoule/i.test(c.n) && !/hair/i.test(c.n),
  face_oil: (c) => /face oil|facial oil|elixir|эликсир/i.test(c.n) && !/hair/i.test(c.n),
  spot_treatment: (c) => /spot|pimple|blemish|patch|точеч/i.test(c.n) && !/hair/i.test(c.n),
  shampoo: (c) => c.hc === 'shampoo',
  conditioner: (c) => c.hc === 'conditioner',
  hair_mask: (c) => c.hc === 'hair_mask',
  hair_oil: (c) => c.hc === 'hair_oil',
  hair_serum: (c) => c.hc === 'hair_serum',
  leave_in: (c) => c.hc === 'leave_in',
  scalp_care: (c) => c.hc === 'scalp' && !/scrub|peeling|скраб/i.test(c.n),
  scalp_scrub: (c) => c.hc === 'scalp' && /scrub|peeling|скраб/i.test(c.n),
  styling: (c) => c.hc === 'styling',
  hair_spf: (c) => /hair|волос/i.test(c.n) && /spf|sun|uv/i.test(c.n),
};

const SKIN_ONLY = /комедоген|морщин|акне|постакне|жирный блеск|пор\b|расширенн.*пор|кожа лица|лица|увлажнения лица/i;
const HAIR_ONLY = /волос|кудряв|локон|пористост|ломк|секущ|кончики|кожа головы|шампун|кондиционер|несмываем|причёск|укладк/i;

interface Candidate {
  product: string;
  inci: string;
  source: 'qa' | 'catalog';
}

const qaByType = new Map<string, QATestProduct[]>();
for (const p of QA_PRODUCTS) {
  const list = qaByType.get(p.typeId) ?? [];
  list.push(p);
  qaByType.set(p.typeId, list);
}

function candidates(typeId: string, limit = 3): Candidate[] {
  const out: Candidate[] = [];
  for (const p of qaByType.get(typeId) ?? []) {
    out.push({ product: `${p.brand} ${p.name}`, inci: p.inci, source: 'qa' });
    if (out.length >= 2) break;
  }
  const pick = CATALOG_PICK[typeId];
  if (pick) {
    const pool = CATALOG.filter(pick)
      .filter((c) => c.ci.length >= 5)
      .sort((a, b) => b.ci.length - a.ci.length)
      .slice(0, 12);
    for (const c of pool) {
      if (out.length >= limit) break;
      const inci = c.ci.map((n) => n.charAt(0).toUpperCase() + n.slice(1)).join(', ');
      const name = `${c.b} ${c.n}`;
      if (out.some((x) => x.product === name)) continue;
      out.push({ product: name, inci, source: 'catalog' });
    }
  }
  return out.slice(0, limit);
}

interface Row {
  analyzer: string;
  family: string;
  product: string;
  source: string;
  score: number;
  scales: Record<string, number>;
  unresolvedPct: number;
  issues: string[];
  /** Информационное наблюдение: не проблема, но полезно видеть в отчёте. */
  note: string;
}

const rows: Row[] = [];

for (const entry of ANALYZER_SCORING_MANIFEST.filter((e) => e.family !== 'legacy')) {
  const sub: Subcategory = {
    id: entry.analyzerId,
    title: TITLES[entry.analyzerId] ?? entry.analyzerId,
    description: '',
    icon: 'Droplets',
    type: entry.family === 'hair' ? 'hair' : 'face',
  };
  for (const cand of candidates(entry.analyzerId)) {
    const row: Row = {
      analyzer: entry.analyzerId,
      family: entry.family,
      product: cand.product,
      source: cand.source,
      score: NaN,
      scales: {},
      unresolvedPct: 0,
      issues: [],
      note: '',
    };
    rows.push(row);
    try {
      const result = await analyzeProductWithRouter({
        rawComposition: cand.inci,
        productType: sub,
        profile,
      });
      const narrative = buildNarrative(result, profile, []);

      row.score = result.overallScore;
      const scales = (result.scales ?? []).filter((s) => s.id !== 'overall');
      row.scales = Object.fromEntries(
        scales.map((s) => [s.id, s.maxScore ? Math.round((s.score / s.maxScore) * 100) : NaN]),
      );

      const total = result.ingredients.length;
      const unresolved = result.ingredients.filter((i) => i.rating === 'unknown').length;
      row.unresolvedPct = total ? Math.round((unresolved / total) * 100) : 100;

      // ── инварианты ────────────────────────────────────────────────────────
      if (!Number.isFinite(result.overallScore) || result.overallScore < 0 || result.overallScore > 10)
        row.issues.push(`SCORE_RANGE=${result.overallScore}`);
      if (scales.length === 0) row.issues.push('SCALES_EMPTY');
      const scaleKeys = scales.map((s) => s.id);
      // Контракт строгий: показанные шкалы = dimensions манифеста (порядок не
      // важен). Фuzzy-сравнение по подстроке маскировало расхождения имён.
      const notDeclared = scaleKeys.filter((k) => !entry.dimensions.includes(k));
      const notShown = entry.dimensions.filter((d) => !scaleKeys.includes(d));
      if (notDeclared.length || notShown.length)
        row.issues.push(
          `MANIFEST_DRIFT: не в манифесте=[${notDeclared.join(',')}] не показано=[${notShown.join(',')}]`,
        );
      const pcts = Object.values(row.scales);
      if (pcts.some((v) => !Number.isFinite(v))) row.issues.push(`SCALES_OFF: ${JSON.stringify(row.scales)}`);
      if (pcts.length) {
        // Среднее — не простое: приложение считает итог взвешенно, а часть
        // шкал несёт adaptive weight. Без этого мы приписали бы приложению
        // собственную погрешность измерения. Вес 0 — тоже известный вес
        // (строка показывается как контекст и в балл не входит).
        const withW = scales.map((s) => ({
          pct: s.maxScore ? (s.score / s.maxScore) * 100 : NaN,
          w: typeof s.weight === 'number' ? s.weight : null,
        }));
        const known = withW.filter((x) => Number.isFinite(x.pct));
        const weighted = known.filter((x) => x.w !== null);
        let mean: number;
        if (weighted.length === known.length && weighted.length > 0) {
          const sumW = weighted.reduce((s, x) => s + (x.w as number), 0);
          mean = weighted.reduce((s, x) => s + x.pct * (x.w as number), 0) / sumW;
        } else {
          mean = known.reduce((s, x) => s + x.pct, 0) / known.length;
        }
        if (Math.abs(mean / 10 - result.overallScore) > 2.5)
          // Это уже не ложь UI: раздел «Как сложился балл» показывает
          // scoreParts, а полоски подписаны как профиль типа. Остаётся
          // наблюдение — насколько профиль расходится с числом.
          row.note = `PROFILE_VS_SCORE bars=${(mean / 10).toFixed(1)} final=${result.overallScore} weights=${weighted.length}/${known.length}`;
      }
      // Разбор балла обязан складываться в показанное число — это обещание
      // раздела «Как сложился балл». Строки профиля средства (scales) к числу
      // отношения не имеют, поэтому проверяется именно scoreParts.
      const parts = result.scoreParts ?? [];
      if (parts.length === 0) {
        row.issues.push('PARTS_MISSING');
      } else {
        const partsSum = Math.round(parts.reduce((a, p) => a + p.points, 0) * 10) / 10;
        if (partsSum !== result.overallScore)
          row.issues.push(`PARTS_SUM sum=${partsSum} shown=${result.overallScore}`);
        const unaccounted = parts.find((p) => p.id === 'unaccounted');
        if (unaccounted) row.issues.push(`PARTS_UNACCOUNTED=${unaccounted.points}`);
      }
      // Измерение веса по шкалам: манифест даёт вес измерению, но если у него
      // нет соответствующей шкалы, пользователь видит итог, который не сходится
      // с показанными полосками.
      const mode = entry.modes[0];
      if (mode) {
        const unmatched = Object.entries(mode.weights)
          .filter(([, w]) => w > 0)
          .flatMap(([k]) => scaleIdsFor(entry, k))
          .filter((sid) => !scaleKeys.includes(sid));
        if (unmatched.length)
          row.issues.push(`WEIGHTED_BUT_UNSHOWN: [${unmatched.join(',')}] вес есть, шкалы нет`);
      }
      if (row.unresolvedPct > 25) row.issues.push(`LOW_RESOLUTION=${row.unresolvedPct}%`);

      const flat = [
        narrative?.title,
        narrative?.subtitle,
        narrative?.headline,
        narrative?.paragraph,
        narrative?.effectSummary,
        narrative?.activesSummary,
        ...(narrative?.promises ?? []).map((p) => `${p.title} ${p.body}`),
        ...(narrative?.attention ?? []).map((a) => `${a.title} ${a.body} ${a.action ?? ''}`),
        ...(narrative?.rationale ?? []).map((r) => `${r.title} ${r.subline}`),
        result.scoreExplanation,
      ]
        .filter(Boolean)
        .join(' | ');
      if (!narrative?.title || !narrative?.headline) row.issues.push('NARR_MISSING');
      const leak = flat.match(/undefined|NaN|\[object Object\]/);
      if (leak) row.issues.push(`NARR_LEAK: ${leak[0]}`);
      const rawKey = flat.match(/[a-z]+(\.[a-z]+){2,}/);
      if (rawKey) row.issues.push(`NARR_RAW_KEY: ${rawKey[0]}`);

      if (entry.family === 'hair' && SKIN_ONLY.test(flat))
        row.issues.push(`SKIN_TEXT_ON_HAIR: ${flat.match(SKIN_ONLY)?.[0]} (surface=${narrative?.config?.surface})`);
      if (entry.family === 'face' && HAIR_ONLY.test(flat))
        row.issues.push(`HAIR_TEXT_ON_FACE: ${flat.match(HAIR_ONLY)?.[0]} (surface=${narrative?.config?.surface})`);
      if (entry.family === 'face' && /skin/i.test(String(narrative?.config?.surface)) === false)
        row.issues.push(`SUSPECT_SURFACE: face-анализатор дал surface=${narrative?.config?.surface}`);
      // Комедогенность — свойство leave-on на лице. Поверхность нарратива и
      // «Сравнение» её фильтруют, поэтому остаётся наблюдением: поле в данных
      // для волос есть, но пользователю его не показывают.
      if (entry.family === 'hair' && (result.comedogenicIndex ?? 0) > 0)
        row.note = `${row.note ? row.note + ' | ' : ''}COMEDO_ON_HAIR=${result.comedogenicIndex}`;
      if (!result.analysisConfidence?.level) row.issues.push('NO_CONFIDENCE');

      // Детерминированность: тот же вход ещё раз.
      const again = await analyzeProductWithRouter({
        rawComposition: cand.inci,
        productType: sub,
        profile,
      });
      if (again.overallScore !== result.overallScore)
        row.issues.push(`NONDETERMINISTIC: ${result.overallScore} → ${again.overallScore}`);
    } catch (error) {
      row.issues.push(`CRASH: ${(error as Error).message.slice(0, 120)}`);
    }
  }
}

// ─── ОТЧЁТ ───────────────────────────────────────────────────────────────────
console.log('\n=== ПОСРЕАЛЬНЫЕ ПРОБЕГИ ===');
for (const r of rows) {
  const flag = r.issues.length ? '⚠' : '✓';
  console.log(
    `${flag} ${r.analyzer.padEnd(14)} ${r.source.padEnd(8)} score=${String(r.score).padStart(2)} unres=${String(r.unresolvedPct).padStart(3)}% ${r.product.slice(0, 46)}`,
  );
  for (const i of r.issues) console.log(`    · ${i}`);
  if (r.note) console.log(`    ~ ${r.note}`);
}

const byCode = new Map<string, number>();
for (const r of rows) for (const i of r.issues) {
  const code = i.split(/[:=]/)[0];
  byCode.set(code, (byCode.get(code) ?? 0) + 1);
}
console.log('\n=== СВОДКА ПО КОДАМ ===');
for (const [code, n] of [...byCode].sort((a, b) => b[1] - a[1])) console.log(`${code.padEnd(24)} ${n}`);

const perType = new Map<string, { n: number; sum: number; issues: number; qa: number }>();
for (const r of rows) {
  const cur = perType.get(r.analyzer) ?? { n: 0, sum: 0, issues: 0, qa: 0 };
  cur.n += 1;
  cur.sum += Number.isFinite(r.score) ? r.score : 0;
  cur.issues += r.issues.length;
  cur.qa += r.source === 'qa' ? 1 : 0;
  perType.set(r.analyzer, cur);
}
console.log('\n=== ПО АНАЛИЗАТОРАМ (средний балл / проблем / из QA-датасета) ===');
for (const [t, v] of perType)
  console.log(`${t.padEnd(14)} n=${v.n} avg=${(v.sum / v.n).toFixed(1)} issues=${v.issues} qa=${v.qa}`);
console.log(
  `\nИТОГО прогонов: ${rows.length}; с проблемами: ${rows.filter((r) => r.issues.length).length}; всего проблем: ${rows.reduce((s, r) => s + r.issues.length, 0)}`,
);

// ─── ВЕРДИКТ ДЛЯ CI ─────────────────────────────────────────────────────────
// Наблюдения (не регрессии, гейт не роняют):
//   • PROFILE_VS_SCORE — полоски профиля средства считает типоспецифичный
//     анализатор, а итог — универсальный скорер; разбор числа живёт в scoreParts;
//   • COMEDO_ON_HAIR — поле данных, которое ни одна поверхность для волос
//     больше не показывает (нарратив фильтрует, «Сравнение» скрывает строки).
const OBSERVATION_CODES = ['PROFILE_VS_SCORE', 'COMEDO_ON_HAIR'];
const gate = auditGate(
  rows.flatMap((r) => [...r.issues, ...(r.note ? r.note.split(' | ') : [])]),
  { observations: OBSERVATION_CODES },
);
for (const line of formatGateSummary('launch-readiness', gate)) console.log(line);
process.exitCode = gate.exitCode;
