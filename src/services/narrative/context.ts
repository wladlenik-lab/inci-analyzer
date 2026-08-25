/**
 * narrative/context.ts — сборка NarrativeModel из AnalysisResult + profile + bag.
 *
 * Ничего не пересчитывает: только собирает уже посчитанные сигналы в
 * человеческую подачу. Выбор вариантов детерминирован (hash analysis.id).
 */
import type {
  AnalysisResult,
  CosmeticBagItem,
  UserProfile,
} from '../../types';
import { getDominantAction, sortActions } from '../productActions';
import { analyzeRoutineInline } from '../localAnalysisService';
import { getNarrativeBand } from './bands';
import { getCategoryConfig } from './categoryConfig';
import { fill, pickVariant } from './pick';
import type {
  ActiveBadge,
  NarrativeActiveRow,
  NarrativeAttentionCard,
  NarrativeModel,
  NarrativePromise,
  NarrativeRationaleRow,
  NarrativeSurface,
  PromiseEvidence,
} from './types';
import { HERO_HEADLINES, HERO_PARAGRAPHS } from './pools/hero';
import { GENERIC_PROMISE, NEGATIVE_PROMISES, PROMISES } from './pools/promises';
import { ACTIVE_COMMENTS, BADGE_LABELS } from './pools/actives';
import { ATTENTION_CLEAN, ATTENTION_GROUPS, UNKNOWN_DATA_COPY } from './pools/attention';
import {
  BAG_NOTES,
  EMPTY_STATES,
  ROUTE_PM_NOTE,
  ROUTE_STEP_LINES,
} from './pools/routine';
import { HERO_HEADLINES_EN, HERO_PARAGRAPHS_EN } from './pools/heroEn';
import { GENERIC_PROMISE_EN, NEGATIVE_PROMISES_EN, PROMISES_EN } from './pools/promisesEn';
import { ACTIVE_COMMENTS_EN, BADGE_LABELS_EN } from './pools/activesEn';
import { ATTENTION_CLEAN_EN, ATTENTION_GROUPS_EN, UNKNOWN_DATA_COPY_EN } from './pools/attentionEn';
import {
  BAG_NOTES_EN,
  COMPATIBLE_CHIPS_EN,
  EMPTY_STATES_EN,
  ROUTE_PM_NOTE_EN,
  ROUTE_STEP_LINES_EN,
} from './pools/routineEn';
import {
  AXIS_LABEL_EN,
  BASIC_CARE_CAP_EN,
  CATEGORY_COPY_EN,
  CATEGORY_NOUN_EN,
  CONCERN_GOAL_EN,
  FALLBACK_NOUN_EN,
} from './categoryCopyEn';

// ─── Вспомогательные словари ────────────────────────────────────────────────

const CONCERN_GOAL_RU: Record<string, string> = {
  anti_aging: 'антивозрастной уход',
  antiaging: 'антивозрастной уход',
  acne: 'контроль воспалений',
  sensitive: 'спокойствие кожи',
  soothing: 'спокойствие кожи',
  barrier: 'восстановление барьера',
  barrier_repair: 'восстановление барьера',
  brightening: 'ровный тон',
  pigmentation: 'ровный тон',
  postacne: 'ровный тон',
  even_tone: 'ровный тон',
  hydration: 'увлажнение',
  pores: 'чистые поры',
  pore_minimizing: 'чистые поры',
};

type Gender = 'm' | 'f' | 'n' | 'pl';

const CATEGORY_GENDER: Record<string, Gender> = {
  cleanser: 'n',
  exfoliant: 'm',
  scalp_scrub: 'm',
  toner: 'm',
  pads: 'pl',
  essence: 'f',
  mask: 'f',
  serum: 'f',
  retinol: 'n',
  spot_treatment: 'n',
  eye_cream: 'm',
  cream: 'm',
  face_oil: 'n',
  spf: 'm',
  hair_spf: 'm',
  shampoo: 'm',
  conditioner: 'm',
  hair_mask: 'f',
  hair_serum: 'f',
  hair_oil: 'n',
  leave_in: 'm',
  styling: 'm',
  scalp_care: 'm',
};

const AXIS_ADJECTIVE: Record<string, Record<Gender, string>> = {
  hydration: { m: 'Увлажняющий', f: 'Увлажняющая', n: 'Увлажняющее', pl: 'Увлажняющие' },
  barrier: { m: 'Восстанавливающий', f: 'Восстанавливающая', n: 'Восстанавливающее', pl: 'Восстанавливающие' },
  antioxidant: { m: 'Антиоксидантный', f: 'Антиоксидантная', n: 'Антиоксидантное', pl: 'Антиоксидантные' },
  soothing: { m: 'Успокаивающий', f: 'Успокаивающая', n: 'Успокаивающее', pl: 'Успокаивающие' },
  brightening: { m: 'Осветляющий', f: 'Осветляющая', n: 'Осветляющее', pl: 'Осветляющие' },
  exfoliation: { m: 'Отшелушивающий', f: 'Отшелушивающая', n: 'Отшелушивающее', pl: 'Отшелушивающие' },
  anti_aging: { m: 'Антивозрастной', f: 'Антивозрастная', n: 'Антивозрастное', pl: 'Антивозрастные' },
  sebum_control: { m: 'Себорегулирующий', f: 'Себорегулирующая', n: 'Себорегулирующее', pl: 'Себорегулирующие' },
  sun_protection: { m: 'Солнцезащитный', f: 'Солнцезащитная', n: 'Солнцезащитное', pl: 'Солнцезащитные' },
  anti_acne: { m: 'Противовоспалительный', f: 'Противовоспалительная', n: 'Противовоспалительное', pl: 'Противовоспалительные' },
  cleansing: { m: 'Очищающий', f: 'Очищающая', n: 'Очищающее', pl: 'Очищающие' },
  conditioning: { m: 'Кондиционирующий', f: 'Кондиционирующая', n: 'Кондиционирующее', pl: 'Кондиционирующие' },
  smoothing: { m: 'Разглаживающий', f: 'Разглаживающая', n: 'Разглаживающее', pl: 'Разглаживающие' },
  strengthening: { m: 'Укрепляющий', f: 'Укрепляющая', n: 'Укрепляющее', pl: 'Укрепляющие' },
  dandruff_control: { m: 'Противоперхотный', f: 'Противоперхотная', n: 'Противоперхотное', pl: 'Противоперхотные' },
  scalp_soothing: { m: 'Успокаивающий', f: 'Успокаивающая', n: 'Успокаивающее', pl: 'Успокаивающие' },
  film_forming: { m: 'Защитный', f: 'Защитная', n: 'Защитное', pl: 'Защитные' },
  volume: { m: 'Объёмный', f: 'Объёмная', n: 'Объёмное', pl: 'Объёмные' },
};

const ROLE_RU: Record<string, string> = {
  core: 'Основной актив',
  supportive: 'Поддержка',
  weak: 'Слабый сигнал',
  trace: 'Следовой',
};

const ROLE_EN: Record<string, string> = {
  core: 'Core active',
  supportive: 'Support',
  weak: 'Weak signal',
  trace: 'Trace',
};

/** EN adjectives for the serif title («Hydrating serum»). */
const AXIS_ADJECTIVE_EN: Record<string, string> = {
  hydration: 'Hydrating',
  barrier: 'Barrier-repairing',
  antioxidant: 'Antioxidant',
  soothing: 'Soothing',
  brightening: 'Brightening',
  exfoliation: 'Exfoliating',
  anti_aging: 'Anti-aging',
  sebum_control: 'Sebum-regulating',
  sun_protection: 'Sun-protective',
  anti_acne: 'Anti-acne',
  cleansing: 'Cleansing',
  conditioning: 'Conditioning',
  smoothing: 'Smoothing',
  strengthening: 'Strengthening',
  dandruff_control: 'Anti-dandruff',
  scalp_soothing: 'Soothing',
  film_forming: 'Protective',
  volume: 'Volumizing',
};

const CHIP_KEYS = ['retinol', 'vitamin_c', 'acids', 'peptides', 'niacinamide', 'ceramides'];
const CHIP_RU: Record<string, string> = {
  retinol: 'Ретинол',
  vitamin_c: 'Витамин C',
  acids: 'Кислоты',
  peptides: 'Пептиды',
  niacinamide: 'Ниацинамид',
  ceramides: 'Церамиды',
};

const RATING_SCORE: Record<string, number> = {
  excellent: 9,
  good: 7,
  neutral: 5,
  poor: 3,
  avoid: 2,
};

function ruPlural(n: number, forms: [string, string, string]): string {
  const abs = Math.abs(n) % 100;
  const d = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (d === 1) return forms[0];
  if (d >= 2 && d <= 4) return forms[1];
  return forms[2];
}

// ─── Классификация флагов по группам ────────────────────────────────────────

const NEGATIVE_PROMISE_GROUPS = ['drying', 'irritant', 'alcohol', 'comedogenic', 'ph'];

function classifyIssue(text: string): string | null {
  const t = text.toLowerCase();
  if (/(fragr|parfum|aromat|отдуш|ароматиз)/.test(t)) return 'fragrance';
  if (/(pregnan|беремен|лактац)/.test(t)) return 'pregnancy';
  if (/(retinol|retinal|retinyl|tretinoin|adapalene|ретино)/.test(t)) return 'pregnancy';
  if (/(endocrin|эндокрин)/.test(t)) return 'endocrine';
  if (/(fungal|malassezia|грибков)/.test(t)) return 'fungal';
  if (/(alcohol|спирт|ethanol|denat)/.test(t)) return 'alcohol';
  if (/(comedogen|комедог|поры|акне-рис)/.test(t)) return 'comedogenic';
  if (/(dry|суш|сухост|sulfat|sls|sles|па в|сурфакт)/.test(t)) return 'drying';
  if (/(ph|кислотн|баланс)/.test(t)) return 'ph';
  if (/(irrit|menthol|раздраж|essential|мят|камфор)/.test(t)) return 'irritant';
  return null;
}

function collectIssueGroups(analysis: AnalysisResult): string[] {
  const groups = new Set<string>();

  for (const flag of analysis.productProfile?.flags ?? []) {
    if (flag.tone !== 'warning') continue;
    const g = classifyIssue(`${flag.code} ${flag.labelRu}`);
    if (g) groups.add(g);
  }
  for (const warning of analysis.warnings ?? []) {
    const g = classifyIssue(warning);
    if (g) groups.add(g);
  }
  if (analysis.endocrine?.hasDisruptors) groups.add('endocrine');
  if (analysis.fungalAcne && !analysis.fungalAcne.isSafe) groups.add('fungal');
  const comedo = analysis.comedogenicAnalysis;
  if (comedo && ['moderate', 'high', 'very_high'].includes(comedo.riskLevel)) {
    groups.add('comedogenic');
  }
  return [...groups];
}

// ─── Детекторы активов для рутины ───────────────────────────────────────────

function nameHas(ingredients: AnalysisResult['ingredients'], re: RegExp): boolean {
  return ingredients.some((i) => re.test(i.name.toLowerCase()));
}

const RE_RETINOID = /retinol|retinal|retinyl|tretinoin|adapalene/;
const RE_ACID = /(glycolic|salicylic|lactic|mandelic|azelaic|citric) acid|aha|bha|pha/;
const RE_VITC = /ascorbic|vitamin c/;
const RE_PEPTIDE = /peptide|copper/;
const RE_NIACIN = /niacinamide/;
const RE_CERAMIDE = /ceramide/;

// ─── Сборка модели ──────────────────────────────────────────────────────────

export function buildNarrative(
  analysis: AnalysisResult,
  profile: UserProfile,
  bag?: CosmeticBagItem[],
): NarrativeModel {
  const seed = analysis.id || 'narrative';
  const band = getNarrativeBand(analysis.overallScore);
  const config = getCategoryConfig(analysis.productType);
  const surface: NarrativeSurface = config.surface;
  const L = profile.language === 'en';

  // Языковой выбор пулов (EN — зеркальные копии той же формы/длины).
  const HEADLINES = L ? HERO_HEADLINES_EN : HERO_HEADLINES;
  const PARAGRAPHS = L ? HERO_PARAGRAPHS_EN : HERO_PARAGRAPHS;
  const PROMISES_L = L ? PROMISES_EN : PROMISES;
  const GENERIC_L = L ? GENERIC_PROMISE_EN : GENERIC_PROMISE;
  const NEG_L = L ? NEGATIVE_PROMISES_EN : NEGATIVE_PROMISES;
  const COMMENTS_L = L ? ACTIVE_COMMENTS_EN : ACTIVE_COMMENTS;
  const BADGES_L = L ? BADGE_LABELS_EN : BADGE_LABELS;
  const ATT_L = L ? ATTENTION_GROUPS_EN : ATTENTION_GROUPS;
  const UNK_L = L ? UNKNOWN_DATA_COPY_EN : UNKNOWN_DATA_COPY;
  const CLEAN_L = L ? ATTENTION_CLEAN_EN : ATTENTION_CLEAN;
  const STEPS_L = L ? ROUTE_STEP_LINES_EN : ROUTE_STEP_LINES;
  const PM_L = L ? ROUTE_PM_NOTE_EN : ROUTE_PM_NOTE;
  const BAG_L = L ? BAG_NOTES_EN : BAG_NOTES;
  const EMPTY_L = L ? EMPTY_STATES_EN : EMPTY_STATES;
  const catCopy = L
    ? (CATEGORY_COPY_EN[config.id] ?? {
        nuance: config.nuance,
        routineNotes: config.routineNotes,
      })
    : { nuance: config.nuance, routineNotes: config.routineNotes };

  const actions = analysis.productProfile?.actions ?? [];
  const dominant = getDominantAction(actions);
  const signals = analysis.concentrationAnalysis?.activeSignals ?? [];
  const workingSignals = signals.filter(
    (s) => s.verdict === 'above_effective_threshold' || s.verdict === 'possible_working_range',
  );

  // ── Заголовок и подзаголовок ──
  const nounEn = CATEGORY_NOUN_EN[config.id] ?? FALLBACK_NOUN_EN;
  // Fallback-существительное «Средство» — средний род; неизвестные id берут его.
  const gender = CATEGORY_GENDER[config.id] ?? 'n';
  const adjective = L
    ? dominant
      ? AXIS_ADJECTIVE_EN[dominant.axis]
      : undefined
    : dominant
      ? AXIS_ADJECTIVE[dominant.axis]?.[gender]
      : undefined;
  // Защита от тавтологий вида «Очищающее очищение».
  const tautology = config.id === 'cleanser' && (dominant?.axis as string) === 'cleansing';
  const title =
    adjective && !tautology
      ? L
        ? `${adjective} ${nounEn.toLowerCase()}`
        : `${adjective} ${config.noun.toLowerCase()}`
      : L
        ? nounEn
        : config.noun;
  // «Очищение (волосы)» — хвост для волос не должен торчать в face-категориях.
  const axisLabel = L
    ? (dominant ? (AXIS_LABEL_EN[dominant.axis] ?? 'basic care') : 'basic care')
    : (dominant?.labelRu ?? '').replace(' (волосы)', '') || 'базовый уход';
  const subtitle = L
    ? `${nounEn} · ${axisLabel.toLowerCase()}`
    : `${config.noun} · ${axisLabel.toLowerCase()}`;

  // ── Персональные слоты ──
  const goalDict = L ? CONCERN_GOAL_EN : CONCERN_GOAL_RU;
  const userGoal = (profile.concerns ?? [])
    .map((c) => goalDict[c])
    .find((g): g is string => typeof g === 'string');
  const goal = userGoal ?? axisLabel.toLowerCase();

  const activesLine =
    workingSignals.length === 0
      ? L
        ? 'no working actives'
        : 'рабочих активов нет'
      : L
        ? `${workingSignals.length} working active${workingSignals.length > 1 ? 's' : ''}`
        : `${workingSignals.length} ${ruPlural(workingSignals.length, [
            'актив в рабочей дозе',
            'актива в рабочих дозах',
            'активов в рабочих дозах',
          ])}`;

  const slots = {
    goal,
    axis: axisLabel,
    activesLine,
    nuance: catCopy.nuance,
  };

  // ── Hero ─
  const headline = pickVariant(HEADLINES[band], `${seed}:headline:${band}`);
  const paragraphTemplate = pickVariant(
    PARAGRAPHS[band][config.family],
    `${seed}:para:${band}:${config.family}`,
  );
  let paragraph = fill(paragraphTemplate, slots);
  // Категорийный нюанс должен звучать в каждом hero: если шаблон не содержит
  // слота {nuance}, добавляем его отдельным предложением.
  if (!paragraphTemplate.includes('{nuance}')) {
    paragraph = `${paragraph} ${catCopy.nuance}`;
  }

  // ── Проблемные группы → негативные promise / attention ──
  const issues = collectIssueGroups(analysis);
  const negGroups = issues.filter((g) => NEGATIVE_PROMISE_GROUPS.includes(g)).slice(0, 2);
  const warnGroups = issues.filter((g) => !NEGATIVE_PROMISE_GROUPS.includes(g)).slice(0, 3);

  // ── Promises ──
  const promises: NarrativePromise[] = [];
  for (const action of sortActions(actions).slice(0, 3)) {
    if (action.strength < 1) continue;
    const contributors = action.contributors ?? [];
    const contributorSignal = signals.find((s) =>
      contributors.some((c) => c.toLowerCase().includes(s.name.toLowerCase().slice(0, 6))),
    );
    const evidence: PromiseEvidence =
      contributorSignal?.verdict === 'above_effective_threshold'
        ? 'confirmed'
        : contributorSignal?.verdict === 'possible_working_range' || action.strength >= 2
          ? 'likely'
          : 'weak';
    const copy =
      PROMISES_L[action.axis]?.[surface] ?? PROMISES_L[action.axis]?.skin ?? GENERIC_L;
    const entry = copy[evidence];
    promises.push({
      title: pickVariant(entry.titles, `${seed}:promise:${action.axis}:${evidence}`),
      body: fill(entry.body, { contributors: contributors.slice(0, 3).join(', ') }),
      evidence,
      ingredients: contributors.slice(0, 3),
      negative: false,
    });
    if (promises.length >= 3) break;
  }
  for (const g of negGroups) {
    const copy = NEG_L[g];
    promises.push({
      title: pickVariant(copy.titles, `${seed}:neg:${g}`),
      body: pickVariant(copy.bodies, `${seed}:negb:${g}`),
      evidence: 'likely',
      ingredients: [],
      negative: true,
    });
  }

  const promisesIntro =
    promises.length > 0
      ? pickVariant(
          L
            ? [
                'The formula’s promises — and how far each is confirmed.',
                'What the INCI promises — and what of it is real.',
              ]
            : [
                'Обещания формулы — и насколько каждое подтверждено.',
                'Что состав обещает — и что из этого реально.',
              ],
          `${seed}:promisesIntro`,
        )
      : pickVariant(EMPTY_L.promises, `${seed}:promisesEmpty`);

  // ── Активы и дозы ──
  const sortedSignals = [...signals].sort((a, b) => b.overallEvidenceScore - a.overallEvidenceScore);
  const actives: NarrativeActiveRow[] = sortedSignals.slice(0, 4).map((s) => {
    const badge: ActiveBadge =
      s.verdict === 'above_effective_threshold'
        ? 'working'
        : s.verdict === 'possible_working_range'
          ? 'likely'
          : 'trace';
    const pool = COMMENTS_L[badge][config.rinseOff ? 'rinseOff' : 'leaveOn'];
    return {
      name: s.name,
      meta: `${(L ? ROLE_EN : ROLE_RU)[s.role]} · ${s.concentrationLabel}`,
      badge,
      badgeLabel: BADGES_L[badge],
      comment: pickVariant(pool, `${seed}:active:${s.name}:${badge}`),
    };
  });
  for (const m of analysis.marketingIngredients ?? []) {
    if (actives.length >= 5) break;
    if (actives.some((a) => a.name.toLowerCase() === m.toLowerCase())) continue;
    actives.push({
      name: m,
      meta: L ? 'End of list' : 'Конец списка',
      badge: 'marketing',
      badgeLabel: BADGES_L.marketing,
      comment: pickVariant(
        COMMENTS_L.marketing[config.rinseOff ? 'rinseOff' : 'leaveOn'],
        `${seed}:mkt:${m}`,
      ),
    });
  }

  const totalActives = signals.length;
  const activesSummary =
    totalActives === 0
      ? pickVariant(EMPTY_L.actives, `${seed}:activesEmpty`)
      : workingSignals.length > 0
        ? pickVariant(
            L
              ? [
                  `${workingSignals.length} of ${totalActives} actives are in working doses. The rest were added for the label.`,
                  `${workingSignals.length} of ${totalActives} actives look working — that is the essence of the formula.`,
                ]
              : [
                  `${workingSignals.length} из ${totalActives} ${ruPlural(totalActives, [
                    'актива',
                    'активов',
                    'активов',
                  ])} — в рабочих дозах. Остальные добавлены для этикетки.`,
                  `${workingSignals.length} из ${totalActives} активов выглядят рабочими — это и есть суть формулы.`,
                ],
            `${seed}:activesSummary`,
          )
        : pickVariant(
            L
              ? [
                  'No working doses were found — the actives here are for the label.',
                  'Not a single active reaches the working threshold.',
                ]
              : [
                  'Рабочих доз не найдено — активы здесь для этикетки.',
                  'Ни один актив не дотягивает до рабочего порога.',
                ],
            `${seed}:activesSummary0`,
          );

  // ── Attention ──
  const attention: NarrativeAttentionCard[] = warnGroups.map((g) => {
    const copy = ATT_L[g];
    return {
      kind: 'warning' as const,
      title: pickVariant(copy.titles, `${seed}:att:${g}`),
      body: pickVariant(copy.bodies, `${seed}:attb:${g}`),
      action: pickVariant(copy.actions, `${seed}:atta:${g}`),
    };
  });

  // Нераспознанные компоненты: предпочитаем фактический список (rating ===
  // 'unknown'), а счётчик дополняем оценкой по analysisConfidence.
  const unknownNames = analysis.ingredients
    .filter((i) => i.rating === 'unknown')
    .map((i) => i.name);
  const confidenceUnknown = analysis.analysisConfidence
    ? Math.round(
        analysis.ingredients.length * (1 - Math.min(100, analysis.analysisConfidence.score) / 100),
      )
    : 0;
  const unknownCount = unknownNames.length > 0 ? unknownNames.length : confidenceUnknown;
  if (unknownCount > 0) {
    attention.push({
      kind: 'info',
      title: fill(
        pickVariant(UNK_L.titles, `${seed}:unk`),
        { count: unknownCount },
      ),
      body: pickVariant(UNK_L.bodies, `${seed}:unkb`),
      action: UNK_L.action,
      expandable: unknownNames,
    });
  }
  if (attention.length === 0) {
    attention.push({
      kind: 'info',
      title: pickVariant(CLEAN_L, `${seed}:clean`),
      body: '',
    });
  }

  // ── Rationale («Из чего сложилась оценка») ──
  const rationale: NarrativeRationaleRow[] = [];

  if (userGoal && dominant) {
    const goalScore = Math.min(10, 4 + dominant.strength * 2);
    rationale.push({
      id: 'goal',
      title: L ? 'Match with your goal' : 'Соответствие вашей цели',
      score: goalScore,
      subline: L
        ? `Dominant axis “${axisLabel}” — strength ${dominant.strength}/3`
        : `Доминирует ось «${axisLabel}» — сила ${dominant.strength}/3`,
      contributors: (dominant.contributors ?? []).slice(0, 4),
    });
  } else if (analysis.skinTypeFit) {
    const fit = analysis.skinTypeFit;
    const key =
      profile.skinType === 'dry'
        ? 'dry'
        : profile.skinType === 'oily'
          ? 'oily'
          : profile.skinType === 'sensitive'
            ? 'sensitive'
            : null;
    const scoreEntry = key ? fit[key] : null;
    const avg =
      Math.round(
        ((RATING_SCORE[fit.oily.rating] +
          RATING_SCORE[fit.dry.rating] +
          RATING_SCORE[fit.sensitive.rating] +
          RATING_SCORE[fit.acne.rating]) /
          4) *
          10,
      ) / 10;
    rationale.push({
      id: 'skin',
      title: L ? 'Match with your skin type' : 'Соответствие типу кожи',
      score: scoreEntry ? RATING_SCORE[scoreEntry.rating] : Math.round(avg),
      subline: scoreEntry
        ? L
          ? `For your skin: ${scoreEntry.rating}`
          : `Для вашей кожи: ${scoreEntry.rating}`
        : L
          ? 'Average compatibility with skin types'
          : 'Средняя совместимость с типами кожи',
      contributors: (scoreEntry?.contributors ?? fit.sensitive.contributors)
        .slice(0, 4)
        .map((c) => c.ingredient),
    });
  }

  if (totalActives > 0) {
    rationale.push({
      id: 'doses',
      title: L ? 'Working concentrations' : 'Рабочие концентрации',
      score: Math.round((workingSignals.length / totalActives) * 10) / 1,
      subline: L
        ? `${workingSignals.length} of ${totalActives} actives in working doses`
        : `${workingSignals.length} из ${totalActives} активов в рабочих дозах`,
      contributors: workingSignals.slice(0, 4).map((s) => s.name),
    });
    const avgEvidence =
      signals.reduce((acc, s) => acc + s.overallEvidenceScore, 0) / signals.length;
    rationale.push({
      id: 'evidence',
      title: L ? 'Evidence behind actives' : 'Доказанность активов',
      score: Math.round(avgEvidence / 3.2),
      subline: L
        ? `Average evidence ${Math.round(avgEvidence)}/32 per base`
        : `Средняя доказательность ${Math.round(avgEvidence)}/32 по базе`,
      contributors: sortedSignals.slice(0, 4).map((s) => s.name),
    });
  }

  rationale.push({
    id: 'transparency',
    title: L ? 'INCI transparency' : 'Прозрачность состава',
    score: Math.round((analysis.analysisConfidence?.score ?? 50) / 10),
    subline:
      unknownCount > 0
        ? L
          ? `${unknownCount} component${unknownCount > 1 ? 's' : ''} without public data`
          : `${unknownCount} ${ruPlural(unknownCount, [
              'компонент',
              'компонента',
              'компонентов',
            ])} без открытых данных`
        : L
          ? 'All components recognized by the base'
          : 'Все компоненты опознаны базой',
    contributors: [],
  });

  // ── Personal strip ──
  const pregnancyUnsafe = issues.includes('pregnancy') || analysis.pregnancySafety === 'unsafe';
  const pregnancyUnknown = !pregnancyUnsafe && analysis.pregnancySafety === 'unknown';
  const sensitiveIssue = issues.some((g) => ['fragrance', 'irritant', 'drying', 'alcohol'].includes(g));
  const personal = {
    goal: userGoal ?? (L ? BASIC_CARE_CAP_EN : axisLabel),
    goalTone: (userGoal ? 'accent' : 'normal') as 'normal' | 'accent',
    // v2: честный статус беременности — unsafe/unknown больше не маскируются под «Безопасно».
    pregnancy: pregnancyUnsafe
      ? L
        ? 'Stop-list'
        : 'Стоп-лист'
      : pregnancyUnknown
        ? L
          ? 'No data'
          : 'Нет данных'
        : L
          ? 'Safe'
          : 'Безопасно',
    pregnancyTone: (pregnancyUnsafe ? 'danger' : pregnancyUnknown ? 'unknown' : 'ok') as
      | 'ok'
      | 'nuance'
      | 'danger'
      | 'unknown',
    sensitive: sensitiveIssue ? (L ? '1 nuance' : '1 нюанс') : L ? 'Safe' : 'Безопасно',
    sensitiveTone: (sensitiveIssue ? 'nuance' : 'ok') as 'ok' | 'nuance',
  };

  // ── Routine ─
  const hasRetinoid = nameHas(analysis.ingredients, RE_RETINOID);
  const hasAcid = nameHas(analysis.ingredients, RE_ACID);
  const isPm = config.phase === 'pm' || hasRetinoid || hasAcid;
  const stepLineBase = fill(
    pickVariant(STEPS_L[config.family], `${seed}:step:${config.family}`),
    { step: config.step },
  );
  const categoryNote = pickVariant(catCopy.routineNotes, `${seed}:catnote:${config.id}`);
  const stepLine = isPm
    ? `${stepLineBase} ${categoryNote} ${pickVariant(PM_L, `${seed}:pmnote`)}`
    : `${stepLineBase} ${categoryNote}`;

  const chipState: Record<string, boolean> = {
    retinol: hasRetinoid,
    vitamin_c: nameHas(analysis.ingredients, RE_VITC),
    acids: hasAcid,
    peptides: nameHas(analysis.ingredients, RE_PEPTIDE),
    niacinamide: nameHas(analysis.ingredients, RE_NIACIN),
    ceramides: nameHas(analysis.ingredients, RE_CERAMIDE),
  };
  const compatible = CHIP_KEYS.filter((key) => {
    if (chipState[key]) return false;
    if (key === 'retinol' && hasAcid) return false;
    if (key === 'acids' && hasRetinoid) return false;
    return true;
  })
    .slice(0, 4)
    .map((key) => (L ? COMPATIBLE_CHIPS_EN[key] : CHIP_RU[key]));

  let bagNote: string;
  let bagNoteTone: 'ok' | 'warn' = 'ok';
  const bagItems = bag ?? profile.cosmeticBag ?? [];
  if (bagItems.length === 0) {
    bagNote = pickVariant(BAG_L.empty, `${seed}:bagEmpty`);
  } else {
    const pseudo: CosmeticBagItem = {
      id: 'narrative-current',
      name: 'Это средство',
      productType: 'other',
      ingredients: analysis.ingredients,
      rawComposition: analysis.rawComposition,
      addedAt: new Date().toISOString(),
      timeOfDay: 'both',
    };
    const inline = analyzeRoutineInline([pseudo, ...bagItems]);
    const hasConflict = inline.conflicts.some((c) => c.products.includes(pseudo.name));
    if (hasConflict) {
      bagNoteTone = 'warn';
      bagNote = pickVariant(BAG_L.warn, `${seed}:bagWarn`);
    } else {
      bagNote = pickVariant(BAG_L.ok, `${seed}:bagOk`);
    }
  }

  return {
    band,
    config,
    title,
    subtitle,
    headline,
    paragraph,
    personal,
    rationale,
    promisesIntro,
    promises,
    activesSummary,
    actives,
    attention,
    routine: { stepLine, compatible, bagNote, bagNoteTone },
    unknownCount,
  };
}
