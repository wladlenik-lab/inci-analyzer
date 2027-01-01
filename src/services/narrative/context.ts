/**
 * narrative/context.ts — сборка NarrativeModel из AnalysisResult + profile + bag.
 *
 * Ничего не пересчитывает: только собирает уже посчитанные сигналы в
 * человеческую подачу. Выбор вариантов детерминирован по составу: один и тот же
 * INCI и тип дают один и тот же текст и при повторном разборе, и при открытии
 * из истории (раньше seed был analysis.id, и пересчёт менял формулировки).
 */
import type { AnalysisResult, CosmeticBagItem, DoseWarning, UserProfile } from '../../types';
import { getDominantAction, sortActions } from '../productActions';
import { isAuxiliaryIngredient } from '../auxiliaryIngredients';
import { isKnownUvFilter } from '../uvAnalysis';
import { analyzeRoutineInline } from '../localAnalysisService';
import { reconcileClaim } from '../claimReconciliation';
import { detectHighDoseWarnings } from '../highDoseService';
import { detectSensitiveSkinIrritantConflict } from '../profileContextAnalysis';
import { detectRetinoidSystem } from '../scoring/functionalGroups';
import { getNarrativeBand } from './bands';
import { getCategoryConfig } from './categoryConfig';
import { fill, pickVariant, stableHash } from './pick';
import { ruCountForm } from '../../utils/ruCount';
import type {
  ActiveBadge,
  CategoryNarrativeConfig,
  FormulaCharacter,
  NarrativeActiveRow,
  NarrativeAttentionCard,
  NarrativeModel,
  NarrativePromise,
  NarrativeRationaleRow,
  NarrativeSurface,
  PromiseEvidence,
} from './types';
import { HERO_HEADLINES, HERO_PARAGRAPHS } from './pools/hero';
import {
  GENERIC_PROMISE,
  NEGATIVE_PROMISES,
  NEGATIVE_PROMISES_BY_SURFACE,
  PROMISES,
} from './pools/promises';
import { EFFECT_SUMMARY } from './pools/effectSummary';
import { EFFECT_SUMMARY_EN } from './pools/effectSummaryEn';
import { ACTIVE_COMMENTS, BADGE_LABELS } from './pools/actives';
import {
  ATTENTION_CLEAN,
  ATTENTION_GROUPS,
  ATTENTION_GROUPS_BY_SURFACE,
  UNKNOWN_DATA_COPY,
} from './pools/attention';
import {
  BAG_NOTES,
  EMPTY_STATES,
  ROUTE_PM_NOTE,
  ROUTE_PM_NOTE_HAIR,
  ROUTE_PM_NOTE_HAIR_RINSE,
  ROUTE_STEP_LINES,
  ROUTE_STEP_LINES_SEAL,
} from './pools/routine';
import { HERO_HEADLINES_EN, HERO_PARAGRAPHS_EN } from './pools/heroEn';
import {
  GENERIC_PROMISE_EN,
  NEGATIVE_PROMISES_EN,
  NEGATIVE_PROMISES_BY_SURFACE_EN,
  PROMISES_EN,
} from './pools/promisesEn';
import { ACTIVE_COMMENTS_EN, BADGE_LABELS_EN } from './pools/activesEn';
import {
  ATTENTION_CLEAN_EN,
  ATTENTION_GROUPS_EN,
  ATTENTION_GROUPS_BY_SURFACE_EN,
  UNKNOWN_DATA_COPY_EN,
} from './pools/attentionEn';
import {
  BAG_NOTES_EN,
  COMPATIBLE_CHIPS_EN,
  EMPTY_STATES_EN,
  ROUTE_PM_NOTE_EN,
  ROUTE_PM_NOTE_HAIR_EN,
  ROUTE_PM_NOTE_HAIR_RINSE_EN,
  ROUTE_STEP_LINES_EN,
  ROUTE_STEP_LINES_SEAL_EN,
} from './pools/routineEn';
import {
  AXIS_LABEL_EN,
  CATEGORY_COPY_EN,
  CATEGORY_NOUN_EN,
  FALLBACK_NOUN_EN,
} from './categoryCopyEn';
import { resolveActiveGloss } from './gloss';
import { normalizeIngredientName } from '../../data/ingestRegistry';
import { resolveIngredientsByNamesSync } from '../ingredientDbService';
import { hiddenFiltersText } from '../scoring/hiddenFilters';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';

// ─── Вспомогательные словари ────────────────────────────────────────────────

type Gender = 'm' | 'f' | 'n' | 'pl';

/**
 * Заглавная первого символа без изменения остальных: «УФ-защита» остаётся
 * «УФ-защита», «очищение» становится «Очищение». Используется там, где строка
 * — подписной лейбл, а не фрагмент предложения.
 */
export function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Пул строки «куда поставить в рутину».
 *
 * Для замыкающего слоя кожи берётся отдельный набор: `cream`, `eye_cream` и
 * `face_oil` делят семейство `treat` с сывороткой, а её текст советует
 * «ставить перед кремом» — то есть крем получает приказ встать перед самим
 * собой (поймано прокликом 15.10.2026 на CeraVe Moisturizing Cream, шаг 4).
 */
function stepPool(
  config: CategoryNarrativeConfig,
  surface: NarrativeSurface,
  en: boolean,
): string[] {
  const isClosingLayer =
    config.family === 'treat' && config.step >= 4 && !config.rinseOff && surface === 'skin';
  if (isClosingLayer) return en ? ROUTE_STEP_LINES_SEAL_EN : ROUTE_STEP_LINES_SEAL;
  return (en ? ROUTE_STEP_LINES_EN : ROUTE_STEP_LINES)[config.family];
}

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
  barrier: {
    m: 'Восстанавливающий',
    f: 'Восстанавливающая',
    n: 'Восстанавливающее',
    pl: 'Восстанавливающие',
  },
  antioxidant: {
    m: 'Антиоксидантный',
    f: 'Антиоксидантная',
    n: 'Антиоксидантное',
    pl: 'Антиоксидантные',
  },
  soothing: { m: 'Успокаивающий', f: 'Успокаивающая', n: 'Успокаивающее', pl: 'Успокаивающие' },
  brightening: { m: 'Осветляющий', f: 'Осветляющая', n: 'Осветляющее', pl: 'Осветляющие' },
  exfoliation: {
    m: 'Отшелушивающий',
    f: 'Отшелушивающая',
    n: 'Отшелушивающее',
    pl: 'Отшелушивающие',
  },
  anti_aging: {
    m: 'Антивозрастной',
    f: 'Антивозрастная',
    n: 'Антивозрастное',
    pl: 'Антивозрастные',
  },
  sebum_control: {
    m: 'Себорегулирующий',
    f: 'Себорегулирующая',
    n: 'Себорегулирующее',
    pl: 'Себорегулирующие',
  },
  sun_protection: {
    m: 'Солнцезащитный',
    f: 'Солнцезащитная',
    n: 'Солнцезащитное',
    pl: 'Солнцезащитные',
  },
  anti_acne: {
    m: 'Противовоспалительный',
    f: 'Противовоспалительная',
    n: 'Противовоспалительное',
    pl: 'Противовоспалительные',
  },
  cleansing: { m: 'Очищающий', f: 'Очищающая', n: 'Очищающее', pl: 'Очищающие' },
  conditioning: {
    m: 'Кондиционирующий',
    f: 'Кондиционирующая',
    n: 'Кондиционирующее',
    pl: 'Кондиционирующие',
  },
  smoothing: {
    m: 'Разглаживающий',
    f: 'Разглаживающая',
    n: 'Разглаживающее',
    pl: 'Разглаживающие',
  },
  strengthening: { m: 'Укрепляющий', f: 'Укрепляющая', n: 'Укрепляющее', pl: 'Укрепляющие' },
  dandruff_control: {
    m: 'Противоперхотный',
    f: 'Противоперхотная',
    n: 'Противоперхотное',
    pl: 'Противоперхотные',
  },
  scalp_soothing: {
    m: 'Успокаивающий',
    f: 'Успокаивающая',
    n: 'Успокаивающее',
    pl: 'Успокаивающие',
  },
  film_forming: { m: 'Защитный', f: 'Защитная', n: 'Защитное', pl: 'Защитные' },
  volume: { m: 'Объёмный', f: 'Объёмная', n: 'Объёмное', pl: 'Объёмные' },
  // Title-only оси для волос (приходят из размерностей анализатора, не из функций).
  growth: {
    m: 'Стимулирующий рост',
    f: 'Стимулирующая рост',
    n: 'Стимулирующее рост',
    pl: 'Стимулирующие рост',
  },
  hold: { m: 'Фиксирующий', f: 'Фиксирующая', n: 'Фиксирующее', pl: 'Фиксирующие' },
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

// Для волос «core» — это часто функциональная база (ПАВ, силиконы, жирные
// спирты, полимеры фиксации), а не косметологический «актив». Поэтому
// «Основной актив» → «Ключевой компонент» (точнее и для шампуня, и для сыворотки).
const ROLE_RU_HAIR: Record<string, string> = {
  core: 'Ключевой компонент',
  supportive: 'Поддержка',
  weak: 'Слабый сигнал',
  trace: 'Следовой',
};

const ROLE_EN_HAIR: Record<string, string> = {
  core: 'Key component',
  supportive: 'Support',
  weak: 'Weak signal',
  trace: 'Trace',
};

/** Поверхностные слоты для ситуативных summary: им./дат./род. падеж. */
const SURFACE_SLOTS_RU: Record<
  NarrativeSurface,
  { surfaceNom: string; surfaceDat: string; surfaceGen: string }
> = {
  skin: { surfaceNom: 'кожа', surfaceDat: 'коже', surfaceGen: 'кожи' },
  hair: { surfaceNom: 'волосы', surfaceDat: 'волосам', surfaceGen: 'волос' },
  scalp: { surfaceNom: 'кожа головы', surfaceDat: 'коже головы', surfaceGen: 'кожи головы' },
};

/** EN-зеркало: падежей нет, один и тот же noun во всех позициях. */
const SURFACE_SLOTS_EN: Record<
  NarrativeSurface,
  { surfaceNom: string; surfaceDat: string; surfaceGen: string }
> = {
  skin: { surfaceNom: 'skin', surfaceDat: 'skin', surfaceGen: 'skin' },
  hair: { surfaceNom: 'hair', surfaceDat: 'hair', surfaceGen: 'hair' },
  scalp: { surfaceNom: 'scalp', surfaceDat: 'scalp', surfaceGen: 'scalp' },
};

/** Характер формулы: подтип внутри зоны оценки (банд × характер = матрица copy). */
function getFormulaCharacter(
  signalsCount: number,
  workingCount: number,
  marketingCount: number,
): FormulaCharacter {
  if (signalsCount === 0 && marketingCount === 0) return 'basic';
  if (workingCount === 0) return 'marketing';
  if (workingCount === signalsCount) return 'working';
  return 'partial';
}

/** Универсальная база (вода) не должна позорить блок активов строкой «Маркетинг». */
const MARKETING_ROW_SKIP = new Set(['aqua', 'water', 'eau']);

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
  // Title-only hair axes (come from analyzer dimensions, not from functions).
  growth: 'Growth-stimulating',
  hold: 'Strong-hold',
};

/**
 * Размерности специализированных волосных анализаторов → ось нарратива.
 * Используется только для заголовка/подзаголовка волос, чтобы цель продукта
 * бралась из hair-анализатора (рост/ремонт/фиксация/UV…), а не из общей кожной оси.
 */
const HAIR_DIMENSION_TO_AXIS: Record<string, string> = {
  growth_stimulation: 'growth',
  hold: 'hold',
  scalp_health: 'scalp_soothing',
  scalp: 'scalp_soothing',
  scalp_soothing: 'scalp_soothing',
  soothing: 'soothing',
  hair_strength: 'strengthening',
  repair: 'strengthening',
  strengthening: 'strengthening',
  antioxidant_protection: 'antioxidant',
  antioxidant_boost: 'antioxidant',
  hydration: 'hydration',
  moisture: 'hydration',
  moisturizing: 'hydration',
  moisture_retention: 'hydration',
  nourishment: 'hydration',
  penetration: 'hydration',
  conditioning: 'conditioning',
  detangling: 'conditioning',
  cg_friendly: 'conditioning',
  // Новые строки шкал (после синхронизации манифеста): силиконовый баланс
  // кондиционера и антиоксидантная защита масла.
  silicone_balance: 'conditioning',
  uv_antioxidant: 'antioxidant',
  lightweight: 'conditioning',
  smoothing: 'smoothing',
  anti_frizz: 'smoothing',
  frizz_control: 'smoothing',
  texture: 'smoothing',
  shine: 'smoothing',
  sealing: 'film_forming',
  film_forming: 'film_forming',
  protection: 'film_forming',
  heat_protection: 'film_forming',
  humidity_resistance: 'film_forming',
  water_resistance: 'film_forming',
  volume: 'volume',
  surfactants: 'cleansing',
  cleansing: 'cleansing',
  exfoliation: 'exfoliation',
  dandruff_control: 'dandruff_control',
  antimicrobial: 'dandruff_control',
  uv_protection: 'sun_protection',
  color_protection: 'sun_protection',
  sebum_control: 'sebum_control',
};

/**
 * Оси-цели, однозначно относящиеся к коже головы. Если у волосного продукта
 * (surface='hair') доминирует такая цель, поверхность переключается на 'scalp',
 * чтобы обещания/слоты были про кожу головы, а не про длину (сыворотка для роста).
 */
const SCALP_PURPOSE_AXES = new Set(['growth', 'scalp_soothing', 'dandruff_control']);

/** Подписи осей для подзаголовка волос (RU/EN), т.к. labelRu оси — из productActions. */
const HAIR_AXIS_LABEL: Record<string, { ru: string; en: string }> = {
  growth: { ru: 'стимуляция роста', en: 'growth stimulation' },
  hold: { ru: 'фиксация', en: 'hold' },
  strengthening: { ru: 'укрепление', en: 'strengthening' },
  conditioning: { ru: 'кондиционирование', en: 'conditioning' },
  hydration: { ru: 'увлажнение', en: 'hydration' },
  smoothing: { ru: 'разглаживание', en: 'smoothing' },
  film_forming: { ru: 'защитная плёнка', en: 'film protection' },
  volume: { ru: 'объём', en: 'volume' },
  antioxidant: { ru: 'антиоксидантная защита', en: 'antioxidant protection' },
  cleansing: { ru: 'очищение', en: 'cleansing' },
  soothing: { ru: 'успокоение', en: 'soothing' },
  scalp_soothing: { ru: 'успокоение кожи головы', en: 'scalp soothing' },
  dandruff_control: { ru: 'контроль перхоти', en: 'dandruff control' },
  sun_protection: { ru: 'UV-защита', en: 'UV protection' },
  exfoliation: { ru: 'отшелушивание', en: 'exfoliation' },
  sebum_control: { ru: 'контроль жирности', en: 'sebum control' },
  barrier: { ru: 'восстановление', en: 'repair' },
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

// Склонение существительных при числительном — общий хелпер из utils/ruCount,
// алиас сохранён, чтобы не дублировать правило и не трогать все места вызова.
const ruPlural = ruCountForm;

/**
 * Глаголы-сказуемые в пулах обещаний/эффектов стоят во множественном числе
 * («{contributors} удерживают…»). Когда актив ровно один, сказуемое обязано
 * быть в единственном, иначе пользователь читает «NIACINAMIDE работают с тоном»
 * и «PANTHENOL снижают реактивность». Подменяем только ПЕРВОЕ вхождение — оно
 * стоит сразу после подставленных {contributors} и относится к ним; для
 * английского (EN-шаблоны) русские глаголы не матчатся, поэтому no-op.
 */
const PLURAL_VERB_SINGULAR: Record<string, string> = {
  удерживают: 'удерживает',
  дают: 'даёт',
  присутствуют: 'присутствует',
  работают: 'работает',
  поддерживают: 'поддерживает',
  выравнивают: 'выравнивает',
  нейтрализуют: 'нейтрализует',
  защищают: 'защищает',
  снижают: 'снижает',
  обновляют: 'обновляет',
  стимулируют: 'стимулирует',
  регулируют: 'регулирует',
  закрывают: 'закрывает',
  убирают: 'убирает',
  снимают: 'снимает',
  растворяют: 'растворяет',
  укрепляют: 'укрепляет',
  образуют: 'образует',
  приподнимают: 'приподнимает',
};
const CONTRIBUTOR_VERB_RE = new RegExp(Object.keys(PLURAL_VERB_SINGULAR).join('|'));
function conjugateContributorVerb(body: string, contributorCount: number): string {
  if (contributorCount !== 1) return body;
  return body.replace(CONTRIBUTOR_VERB_RE, (m) => PLURAL_VERB_SINGULAR[m] ?? m);
}

/**
 * Lowercase для отображения, но косметические аббревиатуры остаются читаемыми
 * (SPF/UV/CG/DHT, pH). Иначе «SPF для волос» превращается в «spf для волос»,
 * а «UV-защита» — в «uv-защита».
 */
function lowerKeepAcronyms(s: string): string {
  return s
    .toLowerCase()
    .replace(/\b(spf|uv|cg|dht)\b/g, (m) => m.toUpperCase())
    .replace(/\bph\b/g, 'pH');
}

// ─── Классификация флагов по группам ────────────────────────────────────────

const NEGATIVE_PROMISE_GROUPS = ['drying', 'irritant', 'alcohol', 'comedogenic', 'ph'];

function classifyIssue(text: string): string | null {
  const t = text.toLowerCase();
  // запрет проверяется первым: «запрещённое вещество» не должно свернуться в
  // «раздражитель» или «pregnancy» только потому, что в строке есть ещё слово
  if (/(prohibit|запрещ|annex ii)/.test(t)) return 'prohibited';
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

/**
 * Названия ингредиентов, из-за которых группа вообще появилась.
 *
 * Проклик 15.10.2026: карточка с бейджем «РИСК» стояла без единого имени —
 * человек видел предупреждение и не понимал, чего именно избегать в составе.
 * Список берётся из тех же структурированных фактов разбора и из того же
 * классификатора, который породил группу, поэтому карточка не может назвать
 * то, из-за чего её не показывала.
 */
const FRAGRANCE_INCI_RE = /\b(?:parfum|fragrance|perfume)\b|^aroma$/i;

const ESSENTIAL_OIL_INCI_PATTERNS: readonly RegExp[] = [
  /\blavandula\b.*\boil\b/i,
  /\blavender oil\b/i,
  /\bmentha piperita\b.*\boil\b/i,
  /\bpeppermint oil\b/i,
  /\beucalyptus\b.*\boil\b/i,
  /\bcitrus\s+(?:limon|aurantium|paradisi|sinensis|bergamia|nobilis|grandis)\b.*\boil\b/i,
  /\brosmarinus officinalis\b.*\boil\b/i,
  /\brosemary oil\b/i,
  /\bpelargonium\b.*\boil\b/i,
  /\bcananga odorata\b.*\boil\b/i,
  /\bcymbopogon\b.*\boil\b/i,
  /\bmelaleuca alternifolia\b.*\boil\b/i,
  /\btea tree oil\b/i,
  /\bessential oil\b/i,
];

const VASODILATOR_IRRITANT_INCI_RE = /\b(?:menthol|camphor)\b/i;

const EU_ALLERGEN_INCI_RE =
  /\b(?:limonene|linalool|citronellol|geraniol|citral|eugenol|coumarin|hexyl cinnamal|benzyl salicylate|alpha-isomethyl ionone|cinnamal|farnesol)\b/i;

function groupIngredientNames(analysis: AnalysisResult, group: string): string[] {
  let names: string[];
  switch (group) {
    case 'comedogenic':
      // Источника два, и оба настоящие: роутер кладёт `comedogenicAnalysis`,
      // локальный разбор — плоский массив `comedogenic` (строки вида
      // {name, rating}). Брать что-то одно означало бы оставить карточку
      // безымянной на половине пути.
      names = [
        ...(analysis.comedogenicAnalysis?.flaggedIngredients ?? []).map((f) => f.name),
        ...(analysis.comedogenic ?? []).filter((c) => c.rating >= 4).map((c) => c.name),
      ];
      break;
    case 'fungal':
      names = (analysis.fungalAcne?.flaggedIngredients ?? []).map((f) => f.name);
      break;
    case 'allergen':
      names = [
        ...(analysis.allergens ?? []),
        ...analysis.ingredients
          .filter((i) => EU_ALLERGEN_INCI_RE.test(normalizeIngredientName(i.name)))
          .map((i) => i.name),
      ];
      break;
    case 'prohibited':
      names = analysis.prohibited ?? [];
      break;
    default: {
      names = [];
      for (const i of analysis.ingredients) {
        if (
          group === 'irritant' &&
          VASODILATOR_IRRITANT_INCI_RE.test(normalizeIngredientName(i.name))
        ) {
          names.push(i.name);
          continue;
        }
        if (i.rating !== 'warning' && i.rating !== 'bad') continue;
        const g = classifyIssue(
          `${i.name} ${i.functions.join(' ')} ${(i.functionsEn ?? []).join(' ')}`,
        );
        if (g === group) names.push(i.name);
      }
    }
  }
  return [...new Set(names)].map((n) => n.trim()).filter(Boolean);
}

const LEAVE_ON_STRONG_BHA_RE =
  /\b(?:salicylic acid|betaine salicylate|capryloyl salicylic acid)\b/i;
const LEAVE_ON_STRONG_AHA_RE = /\b(?:glycolic acid|lactic acid|mandelic acid)\b/i;

function collectIssueGroups(
  analysis: AnalysisResult,
  surface: NarrativeSurface,
  rinseOff = false,
  profile?: UserProfile,
): string[] {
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
  // Прямая проверка состава на отдушки, эфирные масла, ментол/камфору и
  // EU-аллергены: держит плитку «Чувств. кожа» и attention-карточки в синхроне
  // с минусом «Отдушки и аллергены» из productTheses (даже если анализатор не
  // выставил FRAGRANCE_HIGH или оставил PARFUM с рейтингом good).
  for (const ing of analysis.ingredients ?? []) {
    const norm = normalizeIngredientName(ing.name);
    if (!norm) continue;
    if (FRAGRANCE_INCI_RE.test(norm) || ESSENTIAL_OIL_INCI_PATTERNS.some((re) => re.test(norm))) {
      groups.add('fragrance');
    } else if (VASODILATOR_IRRITANT_INCI_RE.test(norm)) {
      groups.add('irritant');
    } else if (EU_ALLERGEN_INCI_RE.test(norm)) {
      groups.add('allergen');
    }
  }
  // R3: несмываемые сильные эксфолианты (BHA / топ-6 AHA) и ретиноиды — реальные
  // факторы чувствительности кожи; они обязаны отражаться в «ЧУВСТВ. КОЖА».
  if (surface === 'skin' && !rinseOff) {
    const ingredients = analysis.ingredients ?? [];
    const retinoid = detectRetinoidSystem(ingredients);
    if (retinoid.trueRetinoids.length > 0) {
      groups.add('retinoid');
    }
    const hasLeaveOnStrongAcid = ingredients.some((ing, idx) => {
      const norm = normalizeIngredientName(ing.name);
      if (!norm) return false;
      if (LEAVE_ON_STRONG_BHA_RE.test(norm)) return true;
      return idx <= 5 && LEAVE_ON_STRONG_AHA_RE.test(norm);
    });
    if (hasLeaveOnStrongAcid) {
      groups.add('strong_acid');
    }
  }
  if (
    profile &&
    (profile.sensitivity === 'high' || profile.skinType === 'sensitive') &&
    detectSensitiveSkinIrritantConflict(
      analysis.ingredients ?? [],
      analysis.productType,
      analysis.productName,
      analysis.concentrationAnalysis?.activeSignals,
    ).hasConflict
  ) {
    if (!groups.has('retinoid') && !groups.has('alcohol') && !groups.has('irritant')) {
      groups.add('strong_acid');
    }
  }
  if (analysis.endocrine?.hasDisruptors) groups.add('endocrine');
  // EU-аллергены: структурированный факт анализа, а не разбор строки. Релевантны
  // любой поверхности — несмываемые средства для волос тоже контактируют с кожей
  // головы, поэтому ниже фильтром по поверхности группа не выбрасывается.
  if (analysis.allergens && analysis.allergens.length > 0) groups.add('allergen');
  /**
   * Запрещённые по Annex II — тоже структурированный факт разбора, а не разбор
   * строки: группа обязана появиться на любой поверхности (запрещённое вещество
   * в шампуне — не «менее запрещено», чем в креме).
   */
  if (analysis.prohibited && analysis.prohibited.length > 0) groups.add('prohibited');
  if (analysis.fungalAcne && !analysis.fungalAcne.isSafe) groups.add('fungal');
  const comedo = analysis.comedogenicAnalysis;
  if (comedo && ['moderate', 'high', 'very_high'].includes(comedo.riskLevel)) {
    groups.add('comedogenic');
  }
  // Комедогенность и грибковое акне — кожные (лицо) концепции: на волосах/
  // коже головы их текст и данные нерелевантны, поэтому не показываем их там.
  const result = [...groups];
  return surface === 'skin' ? result : result.filter((g) => g !== 'comedogenic' && g !== 'fungal');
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

/**
 * Карточка «высокая доза» для секции «На что обратить внимание».
 * Локализуется здесь, т.к. attention-карточки — это готовые строки.
 */
function buildDoseAttentionCard(w: DoseWarning, L: boolean): NarrativeAttentionCard {
  const dose = w.assertive
    ? `${w.estimatedPct}%`
    : L
      ? `~${w.estimatedPct}% (by position)`
      : `~${w.estimatedPct}% (по позиции)`;
  const title = L
    ? `${w.ingredient} ${dose} — above the comfort threshold`
    : `${w.ingredient} ${dose} — выше комфортного порога`;
  const reaction = L ? w.reactionEn : w.reactionRu;
  const body = L
    ? `At this level ${reaction}. Reference threshold: ${w.cautionPct}%.`
    : `При таком уровне ${reaction}. Ориентировочный порог: ${w.cautionPct}%.`;
  const action = L
    ? 'Introduce gradually, patch-test first, and reduce frequency if redness appears.'
    : 'Вводите постепенно, сделайте патч-тест и снизьте частоту при покраснении.';
  return { kind: 'warning', title, body, action };
}

// ─── Сборка модели ──────────────────────────────────────────────────────────

/**
 * Нижняя граница подписи дозы: «10-30%» → 10, «<0.1%» → 0, «0.3-1%» → 0.3.
 * Нужна, чтобы бейдж не называл «следовой» долю, которая по списку занимает
 * десятки процентов (проклик 24.10.2026: «Следовая доля · 10-30%» в коре ивы).
 */
function doseLabelFloor(label: string): number {
  const text = (label ?? '').trim();
  if (!text || text.startsWith('<')) return 0;
  const match = text.match(/(\d+(?:[.,]\d+)?)/);
  return match ? Number.parseFloat(match[1].replace(',', '.')) : 0;
}

export function buildNarrative(
  analysis: AnalysisResult,
  profile: UserProfile,
  bag?: CosmeticBagItem[],
): NarrativeModel {
  // Сид текста — факты формулы, а не id конкретного разбора. Иначе повторный
  // разбор того же INCI подбирал другие синонимы (расхождение 24.10.2026:
  // 2525 и 2575 символов на одном и том же тонере).
  const seed = `${analysis.productType}:${stableHash(analysis.rawComposition || 'narrative')}`;
  const categoryFit = analysis.categoryFit;
  const categoryMismatch = categoryFit?.status === 'mismatch';
  const hasProfileSensitiveConflict =
    (profile.sensitivity === 'high' || profile.skinType === 'sensitive') &&
    detectSensitiveSkinIrritantConflict(
      analysis.ingredients ?? [],
      analysis.productType,
      analysis.productName,
      analysis.concentrationAnalysis?.activeSignals,
    ).hasConflict;
  let band =
    categoryFit?.hardVerdictOverride === 'poor' ? 'poor' : getNarrativeBand(analysis.overallScore);
  if (hasProfileSensitiveConflict && (band === 'excellent' || band === 'good')) {
    band = 'mixed';
  }
  const config = getCategoryConfig(analysis.productType);
  const configSurface: NarrativeSurface = config.surface;
  const L = profile.language === 'en';

  // ENG-01: факты, которые запрещают хвалебный hero. Запрещённое Annex II
  // вещество и нераспознанный состав не могут получать «Хорошая формула».
  const prohibitedList = [
    ...new Set([
      ...(analysis.prohibited ?? []),
      ...analysis.ingredients.filter((i) => i.prohibited === true).map((i) => i.name),
    ]),
  ];
  const hasProhibited = prohibitedList.length > 0;
  const recognizedCount = analysis.ingredients.filter((i) => i.rating !== 'unknown').length;
  const recognitionRate =
    analysis.ingredients.length > 0 ? recognizedCount / analysis.ingredients.length : 0;
  // ENG-03: при распознавании < 50% числовой балл — гадание; hero обязан
  // сказать «оценить нельзя», а не хвалить формулу.
  const noFilters = hiddenFiltersText(analysis, L);
  const lowRecognition =
    noFilters !== null || (analysis.ingredients.length > 0 && recognitionRate < 0.5);

  // Волосы/скальп: цель продукта берём из доминирующей размерности
  // специализированного анализатора (рост/ремонт/фиксация/UV…), а не из общей
  // кожной оси productActions — иначе «сыворотка для роста» становится
  // «Осветляющей» из-за ниацинамида в составе.
  const topHairDimension =
    configSurface !== 'skin'
      ? [...(analysis.scales ?? [])]
          // safety/overall — сервисные шкалы, а не ось действия формулы:
          // без исключения волосная ось всегда выходила бы «безопасностью».
          .filter((s) => s.id !== 'overall' && s.id !== 'safety')
          .sort((a, b) => b.score - a.score)[0]
      : undefined;
  const hairAxis = topHairDimension ? HAIR_DIMENSION_TO_AXIS[topHairDimension.id] : undefined;
  // Purpose-aware поверхность: волосный продукт со скальп-целью (рост/успокоение
  // скальпа/перхоть) рассказывает про кожу головы, а не про длину.
  const surface: NarrativeSurface =
    configSurface === 'hair' && hairAxis && SCALP_PURPOSE_AXES.has(hairAxis)
      ? 'scalp'
      : configSurface;

  // Языковой выбор пулов (EN — зеркальные копии той же формы/длины).
  const HEADLINES = L ? HERO_HEADLINES_EN : HERO_HEADLINES;
  const PARAGRAPHS = L ? HERO_PARAGRAPHS_EN : HERO_PARAGRAPHS;
  const PROMISES_L = L ? PROMISES_EN : PROMISES;
  const GENERIC_L = L ? GENERIC_PROMISE_EN : GENERIC_PROMISE;
  const NEG_L = L ? NEGATIVE_PROMISES_EN : NEGATIVE_PROMISES;
  const NEG_BY_SURFACE = L ? NEGATIVE_PROMISES_BY_SURFACE_EN : NEGATIVE_PROMISES_BY_SURFACE;
  const COMMENTS_L = L ? ACTIVE_COMMENTS_EN : ACTIVE_COMMENTS;
  const BADGES_L = L ? BADGE_LABELS_EN : BADGE_LABELS;
  const ATT_L = L ? ATTENTION_GROUPS_EN : ATTENTION_GROUPS;
  const ATT_BY_SURFACE = L ? ATTENTION_GROUPS_BY_SURFACE_EN : ATTENTION_GROUPS_BY_SURFACE;
  const UNK_L = L ? UNKNOWN_DATA_COPY_EN : UNKNOWN_DATA_COPY;
  const CLEAN_L = L ? ATTENTION_CLEAN_EN : ATTENTION_CLEAN;
  // Для волосных семейств вечернее примечание не должно содержать кожное
  // «утром обязателен SPF» — у волос свой контекст (см. ROUTE_PM_NOTE_HAIR).
  // Определяем по поверхности (а не по family), чтобы любой волосный/скальп
  // продукт получал волосное примечание даже при нестандартном family.
  const isHairFamily = surface !== 'skin';
  const PM_L = isHairFamily
    ? config.rinseOff
      ? L
        ? ROUTE_PM_NOTE_HAIR_RINSE_EN
        : ROUTE_PM_NOTE_HAIR_RINSE
      : L
        ? ROUTE_PM_NOTE_HAIR_EN
        : ROUTE_PM_NOTE_HAIR
    : L
      ? ROUTE_PM_NOTE_EN
      : ROUTE_PM_NOTE;
  const BAG_L = L ? BAG_NOTES_EN : BAG_NOTES;
  const EMPTY_L = L ? EMPTY_STATES_EN : EMPTY_STATES;
  const catCopy = L
    ? (CATEGORY_COPY_EN[config.id] ?? {
        nuance: config.nuance,
        routineNotes: config.routineNotes,
      })
    : { nuance: config.nuance, routineNotes: config.routineNotes };

  const rawActions = analysis.productProfile?.actions ?? [];
  // На коже «очищение» — назначение только средств для умывания. Иначе
  // эмульгаторы/загустители с COSING-функцией 'cleansing' (ксантан, isoceteth-20)
  // заводят ложное обещание «Мягкое очищение без скрипа» на несмываемой
  // сыворотке/креме. Отсекаем ось на источнике — тогда её нет ни в promises
  // (включая GENERIC-fallback ниже), ни в заголовке.
  const actions =
    surface === 'skin' && config.id !== 'cleanser'
      ? rawActions.filter((a) => (a.axis as string) !== 'cleansing')
      : rawActions;
  // Волосы/скальп: исключаем оси, у которых нет копира под текущую поверхность.
  // Иначе заголовок и «обещания» откатываются на кожный текст — «Осветляющая
  // сыворотка для волос», «Барьер восстановится» на шампуне. Для кожи берём все оси.
  const axisFitsSurface = (axis: string): boolean =>
    surface === 'skin' || !!PROMISES_L[axis]?.[surface];
  const surfaceActions = actions.filter((a) => axisFitsSurface(a.axis));
  const rawDominant = getDominantAction(surfaceActions);
  // R3: для universal/other или точечного средства с противовоспалительной /
  // себорегулирующей / отшелушивающей активностью (напр. Effaclar Duo+M)
  // приоритезируем целевое действие над общим «Увлажнением».
  const TREATMENT_OVER_HYDRATION_PRIORITY = ['anti_acne', 'sebum_control', 'exfoliation'] as const;
  const treatmentOverride =
    surface === 'skin' &&
    (config.id === 'other' || config.id === 'spot_treatment') &&
    rawDominant?.axis === 'hydration'
      ? TREATMENT_OVER_HYDRATION_PRIORITY.map((ax) =>
          surfaceActions.find((a) => a.axis === ax && (a.strength >= 1 || (a.weight ?? 0) > 0)),
        ).find(Boolean)
      : undefined;
  const dominant = treatmentOverride ?? rawDominant;
  const allSignals = analysis.concentrationAnalysis?.activeSignals ?? [];
  const workingSignalsAll = allSignals.filter(
    (s) => s.verdict === 'above_effective_threshold' || s.verdict === 'possible_working_range',
  );
  const marketingList = analysis.marketingIngredients ?? [];
  // БД-справочник по всем именам раздела нужен дважды: для глоссов и чтобы не
  // выдавать технологические компоненты за «активы в рабочих дозах» (соль в
  // шампуне, загустители). Считаем один раз на весь блок.
  const glossNames = [...allSignals.map((s) => s.name), ...marketingList];
  const glossDb: Map<string, IngredientDBEntry> =
    glossNames.length > 0 ? resolveIngredientsByNamesSync(glossNames) : new Map();
  const dbFor = (name: string) => glossDb.get(normalizeIngredientName(name));
  // ENG-09: силиконы на волосах — рабочий кондиционер, на коже — база.
  const auxOpts = { hairContext: surface !== 'skin' };
  const signals = allSignals.filter((s) => !isAuxiliaryIngredient(dbFor(s.name), auxOpts));
  const workingSignals = workingSignalsAll.filter(
    (s) => !isAuxiliaryIngredient(dbFor(s.name), auxOpts),
  );
  const character = getFormulaCharacter(
    signals.length,
    workingSignals.length,
    marketingList.length,
  );

  // ── Заявлено vs фактически + высокие дозы ──
  // Используем сохранённый (обогащённый dbMap) claimCheck, но пересчитываем, если
  // пользователь сменил заявленное назначение чипом или поле пустое (офлайн-разбор).
  const claimCheck =
    analysis.claimCheck &&
    (!analysis.declaredClaim || analysis.claimCheck.claimedAxis === analysis.declaredClaim)
      ? analysis.claimCheck
      : reconcileClaim(analysis);
  const doseWarnings = analysis.doseWarnings ?? detectHighDoseWarnings(analysis);

  // ── Заголовок и подзаголовок ──
  const nounEn = CATEGORY_NOUN_EN[config.id] ?? FALLBACK_NOUN_EN;
  // Fallback-существительное «Средство» — средний род; неизвестные id берут его.
  const gender = CATEGORY_GENDER[config.id] ?? 'n';
  // Цель продукта (hairAxis) уже вычислена выше вместе с purpose-aware surface.
  const titleAxis = hairAxis ?? dominant?.axis;
  const adjective = L
    ? titleAxis
      ? AXIS_ADJECTIVE_EN[titleAxis]
      : undefined
    : titleAxis
      ? AXIS_ADJECTIVE[titleAxis]?.[gender]
      : undefined;
  // Защита от тавтологий вида «Очищающее очищение», «Кондиционирующий кондиционер».
  const tautology =
    (config.id === 'cleanser' && titleAxis === 'cleansing') ||
    (config.id === 'conditioner' && titleAxis === 'conditioning');
  const title =
    !categoryMismatch && adjective && !tautology
      ? L
        ? `${adjective} ${lowerKeepAcronyms(nounEn)}`
        : `${adjective} ${lowerKeepAcronyms(config.noun)}`
      : L
        ? nounEn
        : config.noun;
  // «Очищение (волосы)» — хвост для волос не должен торчать в face-категориях.
  const axisLabel = hairAxis
    ? ((L ? HAIR_AXIS_LABEL[hairAxis]?.en : HAIR_AXIS_LABEL[hairAxis]?.ru) ??
      (L ? 'basic care' : 'базовый уход'))
    : L
      ? dominant
        ? (AXIS_LABEL_EN[dominant.axis] ?? 'basic care')
        : 'basic care'
      : (dominant?.labelRu ?? '').replace(' (волосы)', '') || 'базовый уход';
  const subtitle = L
    ? `${nounEn} · ${lowerKeepAcronyms(axisLabel)}`
    : `${config.noun} · ${lowerKeepAcronyms(axisLabel)}`;

  // ── Слот назначения ──
  // Называем назначение ФОРМУЛЫ, а не «вашу цель» из профиля: разбор не должен
  // зависеть от того, заполнена анкета (цели используются в «Мэтче» и рутине).
  const goal = lowerKeepAcronyms(axisLabel);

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
    nounLower: config.nounLower,
    ...(L ? SURFACE_SLOTS_EN[surface] : SURFACE_SLOTS_RU[surface]),
  };

  // ── Hero ─
  /**
   * Заявленное назначение не подтверждено составом: «Смело в рутину» рядом с
   * карточкой «Заявлено одно — по составу другое» — противоречие в одном
   * экране (проклик 24.10.2026, COSRX AHA/BHA). Балл уже ограничен потолком
   * claimCap; hero обязан назвать причину, а не хвалить формулу без оговорки.
   *
   * ENG-01: «Хорошая формула — слабое обещание» ЗАПРЕЩЕНО перекрывать
   * запрещённое Annex II вещество, низкое распознавание и бенд 'poor':
   * именно так крем с гидрохиноном/лиалем/ZPT и 0%-распознанный русский
   * INCI получали похвалу в главном блоке экрана.
   */
  const claimUnsupported =
    claimCheck != null &&
    claimCheck.verdict !== 'confirmed' &&
    !hasProhibited &&
    !lowRecognition &&
    !categoryMismatch &&
    band !== 'poor';
  const headline = hasProhibited
    ? L
      ? 'Contains an EU-banned substance'
      : 'В составе запрещённое в ЕС вещество'
    : lowRecognition
      ? (noFilters?.title ??
        (L
          ? 'Too few recognized ingredients to score'
          : 'Слишком мало распознанных ингредиентов для оценки'))
      : categoryMismatch && categoryFit
        ? L
          ? categoryFit.titleEn
          : categoryFit.titleRu
        : claimUnsupported
          ? L
            ? 'A good formula with a weak claim'
            : 'Хорошая формула — слабое обещание'
          : pickVariant(HEADLINES[band], `${seed}:headline:${band}`);
  // Диагноз в hero-абзаце обязан следовать из фактов, а не из генератора чисел.
  // «Главная проблема — дозы» честно только тогда, когда рабочих доз меньшинство;
  // «формула собрана вокруг маркетинга» — когда рабочих активов нет либо в
  // составе есть маркетинговые компоненты. Без этого фильтра проклик 16.10.2026
  // показал про один и тот же состав два разных диагноза: вердикт «количества не
  // убеждают» рядом со строкой «4 актива в рабочих дозах». Детерминизм сохранён:
  // кандидатов отсекает факт, seed остаётся тем же.
  const heroPool = PARAGRAPHS[band][config.family];
  const dosesAreTheGap = signals.length > 0 && workingSignals.length * 2 <= signals.length;
  const marketingIsBase = workingSignals.length === 0 || marketingList.length > 0;
  const heroCandidates =
    band === 'mixed' && config.family === 'treat' && heroPool.length >= 3
      ? [dosesAreTheGap ? heroPool[0] : marketingIsBase ? heroPool[1] : heroPool[2]]
      : heroPool;
  const paragraphTemplate = pickVariant(heroCandidates, `${seed}:para:${band}:${config.family}`);
  let paragraph = fill(paragraphTemplate, slots);
  // ENG-01: запрет и нераспознанный состав говорят сами за себя — хвалебный
  // шаблон заменяется полностью, категорийный нюанс к ним не дописывается.
  if (hasProhibited) {
    paragraph = L
      ? `This formula contains ${prohibitedList.join(', ')} — banned in EU cosmetics (COSING Annex II). Do not use this product; check where it was purchased.`
      : `В составе есть ${prohibitedList.join(', ')} — вещества, запрещённые в косметике ЕС (COSING Annex II). Не используйте средство и проверьте, где оно куплено.`;
  } else if (noFilters) {
    paragraph = noFilters.body;
  } else if (lowRecognition) {
    paragraph = L
      ? `Only ${recognizedCount} of ${analysis.ingredients.length} ingredients were recognized, so a numeric score would be guesswork and we withhold it. Check the spelling of the names or the source of this ingredient list.`
      : `Распознано только ${recognizedCount} из ${analysis.ingredients.length} компонентов, поэтому числовой балл был бы гаданием — мы его не показываем. Проверьте написание названий или источник состава.`;
  } else if (categoryMismatch && categoryFit) {
    paragraph = L ? categoryFit.explanationEn : categoryFit.explanationRu;
  } else if (claimUnsupported) {
    // Неподтверждённое обещание заменяет хвалебный шаблон, а не дописывается к
    // нему: «уверенное да» + «не подтверждено» в одном абзаце — то же
    // противоречие, что мы убирали в заголовке.
    const weak = claimCheck!.verdict === 'weak_dose';
    paragraph = L
      ? weak
        ? `The formula is well-built, but the effect behind “${claimCheck!.claimedLabelEn}” will be weaker than claimed: the actives sit in sub-working doses.`
        : `The formula is well-built, but it will not deliver “${claimCheck!.claimedLabelEn}”: the actives behind that claim sit in sub-working doses.`
      : weak
        ? `Формула собрана аккуратно, но эффект «${claimCheck!.claimedLabelRu}» будет слабее обещанного: активы стоят в субрабочих дозах.`
        : `Формула собрана аккуратно, но «${claimCheck!.claimedLabelRu}» она не даст: активы под это обещание стоят в субрабочих дозах.`;
  }
  // Категорийный нюанс должен звучать в каждом hero: если шаблон не содержит
  // слота {nuance}, добавляем его отдельным предложением. К запретному и
  // нераспознанному составу нюанс не примешивается — он размывает стоп-сигнал.
  if (
    !hasProhibited &&
    !lowRecognition &&
    !categoryMismatch &&
    (claimUnsupported || !paragraphTemplate.includes('{nuance}'))
  ) {
    paragraph = `${paragraph} ${catCopy.nuance}`;
  }

  // ── Проблемные группы → негативные promise / attention ──
  const issues = collectIssueGroups(analysis, surface, config.rinseOff, profile);
  const negGroups = issues.filter((g) => NEGATIVE_PROMISE_GROUPS.includes(g)).slice(0, 2);
  const warnGroups = issues.filter((g) => !NEGATIVE_PROMISE_GROUPS.includes(g)).slice(0, 3);

  // ── Promises ──
  // Берём оси, подходящие поверхности; если таких нет — GENERIC-копир
  // (surface-нейтральный), но НИКОГДА не кожный текст на волосах/скальпе.
  /**
   * Запрещённые по Annex II вещества не могут стоять в основании обещания.
   * Живой прогон 19.10.2026 показал противоречие: экран выдавал «Тон ровнее,
   * пост-акне уходит быстрее — ПОДТВЕРЖДЕНО · HYDROQUINONE, NIACINAMIDE» рядом с
   * карточкой «это запрещено в ЕС, не используйте средство». Обещание от этого
   * не становится правдой.
   */
  const bannedForPromises = new Set(
    (analysis.prohibited ?? [])
      .map((n) => n.toLowerCase())
      .concat(
        analysis.ingredients.filter((i) => i.prohibited === true).map((i) => i.name.toLowerCase()),
      ),
  );
  const promiseSource = surfaceActions.length > 0 ? surfaceActions : actions;
  const promises: NarrativePromise[] = [];
  for (const action of hasProhibited || lowRecognition
    ? []
    : sortActions(promiseSource).slice(0, 3)) {
    if (action.strength < 1) continue;
    const contributors = (action.contributors ?? []).filter(
      (c) => !bannedForPromises.has(c.toLowerCase()),
    );
    // Ось держалась только на запрещённом веществе — обещания не бывает: без
    // этого фильтра «осветление» от гидрохинона осталось бы «подтверждённым».
    if (contributors.length === 0) continue;
    const contributorSignal = signals.find((s) =>
      contributors.some((c) => c.toLowerCase().includes(s.name.toLowerCase().slice(0, 6))),
    );
    const evidence: PromiseEvidence =
      contributorSignal?.verdict === 'above_effective_threshold'
        ? 'confirmed'
        : contributorSignal?.verdict === 'possible_working_range' || action.strength >= 2
          ? 'likely'
          : 'weak';
    const copy = PROMISES_L[action.axis]?.[surface] ?? GENERIC_L;
    const entry = copy[evidence];
    promises.push({
      title: pickVariant(entry.titles, `${seed}:promise:${action.axis}:${evidence}`),
      body: conjugateContributorVerb(
        fill(entry.body, { contributors: contributors.slice(0, 3).join(', ') }),
        Math.min(contributors.length, 3),
      ),
      evidence,
      ingredients: contributors.slice(0, 3),
      negative: false,
    });
    if (promises.length >= 3) break;
  }
  for (const g of negGroups) {
    const copy = NEG_BY_SURFACE[surface]?.[g] ?? NEG_L[g];
    promises.push({
      title: pickVariant(copy.titles, `${seed}:neg:${g}`),
      body: pickVariant(copy.bodies, `${seed}:negb:${g}`),
      evidence: 'likely',
      // Прежний пустой массив делал карточку «РИСК» безымянной.
      ingredients: groupIngredientNames(analysis, g).slice(0, 3),
      negative: true,
    });
  }

  // ── Ситуативное summary «что это сделает с кожей/волосами» ──
  // Зона × характер формулы; вариант детерминирован по seed, как весь нарратив.
  const summaryContributors = (workingSignals.length > 0 ? workingSignals : signals)
    .slice(0, 3)
    .map((s) => s.name);
  const effectContributors =
    summaryContributors.length > 0 ? summaryContributors : marketingList.slice(0, 2);
  const generatedEffectSummary = conjugateContributorVerb(
    fill(
      pickVariant(
        (L ? EFFECT_SUMMARY_EN : EFFECT_SUMMARY)[band][character],
        `${seed}:effect:${band}:${character}`,
      ),
      {
        ...slots,
        contributors: effectContributors.join(', '),
      },
    ),
    effectContributors.length,
  );
  const effectSummary = hasProhibited
    ? L
      ? `The formula contains EU-banned ingredients: ${prohibitedList.join(', ')}. Do not use it.`
      : `В составе есть вещества, запрещённые в ЕС: ${prohibitedList.join(', ')}. Не используйте средство.`
    : lowRecognition
      ? (noFilters?.body ??
        (L
          ? `Only ${recognizedCount} of ${analysis.ingredients.length} ingredients were recognized. Their effects cannot represent the whole formula.`
          : `Распознано только ${recognizedCount} из ${analysis.ingredients.length} компонентов. Их эффекты не описывают формулу целиком.`))
      : generatedEffectSummary;

  // ── Активы и дозы ──
  const sortedSignals = [...signals].sort(
    (a, b) => b.overallEvidenceScore - a.overallEvidenceScore,
  );
  // Глоссы «что это и зачем»: БД уже порезолвлена выше (см. glossDb).
  // Один и тот же ингредиент звучит по-разному на лице и на волосах: глосс
  // «для лица комедогенно» на скрабе для кожи головы — чужая поверхность.
  const glossFor = (name: string) => {
    const gloss = resolveActiveGloss(name, L ? 'en' : 'ru', dbFor(name));
    if (!gloss) return '';
    if (surface !== 'skin' && /для лица|кож[аи] лица|\bface\b/i.test(gloss)) return '';
    if (surface === 'skin' && /волос|кожи головы|scalp|hair\b/i.test(gloss)) return '';
    return gloss;
  };
  const actives: NarrativeActiveRow[] = sortedSignals.slice(0, 4).map((s) => {
    // Признанный UV-фильтр — функциональный актив (SPF/UV-защита), а не
    // «маркетинг/следовой»: у фильтров нет minEffectivePct, поэтому без этой
    // поправки они получали badge 'trace' и комментарий «Маркетинговая доля».
    // Но и «рабочая доза» была бы нечестной: по списку INCI мы не измеряли ни
    // концентрацию, ни фактический SPF/UVA. Отдельный бейдж 'uv_filter'
    // подтверждает функцию, не утверждая проверенную дозу/эффект.
    const isUvFilter = isKnownUvFilter(s.name);
    const badge: ActiveBadge =
      s.verdict === 'above_effective_threshold'
        ? 'working'
        : s.verdict === 'possible_working_range'
          ? 'likely'
          : isUvFilter
            ? 'uv_filter'
            : s.verdict === 'insufficient_data' && doseLabelFloor(s.concentrationLabel) >= 1
              ? 'unrated'
              : 'trace';
    const pool = COMMENTS_L[badge][config.rinseOff ? 'rinseOff' : 'leaveOn'];
    // UV-фильтр — функциональное ядро SPF/UV-защиты: роль не должна оставаться
    // «слабый/следовой сигнал», иначе строка противоречит назначению ингредиента.
    const effectiveRole = isUvFilter && (s.role === 'weak' || s.role === 'trace') ? 'core' : s.role;
    const roleLabel =
      surface === 'skin'
        ? (L ? ROLE_EN : ROLE_RU)[effectiveRole]
        : (L ? ROLE_EN_HAIR : ROLE_RU_HAIR)[effectiveRole];
    return {
      name: s.name,
      meta: `${roleLabel} · ${s.concentrationLabel}`,
      badge,
      badgeLabel: BADGES_L[badge],
      gloss: glossFor(s.name),
      comment: pickVariant(pool, `${seed}:active:${s.name}:${badge}`),
    };
  });
  for (const m of marketingList) {
    if (MARKETING_ROW_SKIP.has(normalizeIngredientName(m))) continue;
    if (actives.length >= 5) break;
    if (actives.some((a) => a.name.toLowerCase() === m.toLowerCase())) continue;
    actives.push({
      name: m,
      meta: L ? 'End of list' : 'Конец списка',
      badge: 'marketing',
      badgeLabel: BADGES_L.marketing,
      gloss: glossFor(m),
      comment: pickVariant(
        COMMENTS_L.marketing[config.rinseOff ? 'rinseOff' : 'leaveOn'],
        `${seed}:mkt:${m}`,
      ),
    });
  }

  const totalActives = signals.length;
  const supportedActivesSummary =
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
  const activesSummary = hasProhibited
    ? L
      ? 'This product contains an EU-banned ingredient. Do not use it.'
      : 'В составе есть вещество, запрещённое в ЕС. Не используйте средство.'
    : lowRecognition
      ? (noFilters?.body ??
        (L
          ? `Only ${recognizedCount} of ${analysis.ingredients.length} ingredients were recognized. An active summary would be incomplete.`
          : `Распознано только ${recognizedCount} из ${analysis.ingredients.length} компонентов. Сводка активов была бы неполной.`))
      : supportedActivesSummary;

  // ── Attention ──
  // Карточки несоответствия категории, региональных ограничений, высоких доз
  // и экологических REACH-ограничений (без ярлыка «контрафакт»).
  const categoryFitCard: NarrativeAttentionCard[] =
    categoryFit && categoryFit.status !== 'fit' && !hasProhibited && !lowRecognition
      ? [
          {
            kind: 'warning',
            title: L ? categoryFit.titleEn : categoryFit.titleRu,
            body: L ? categoryFit.explanationEn : categoryFit.explanationRu,
          },
        ]
      : [];

  const regionalItems = analysis.regionalBanned ?? [];
  const regionalCard: NarrativeAttentionCard[] =
    regionalItems.length > 0
      ? [
          {
            kind: 'warning',
            title: L
              ? 'EU regional restriction / legacy formula'
              : 'Ограничено в ЕС (региональный или устаревший состав)',
            body:
              regionalItems.length === 1
                ? `${regionalItems[0].name}: ${L ? regionalItems[0].reasonEn : regionalItems[0].reasonRu}`
                : `${regionalItems.map((r) => r.name).join(', ')} — ${L ? regionalItems[0].reasonEn : regionalItems[0].reasonRu}`,
            expandable: regionalItems.map((r) => r.name),
          },
        ]
      : [];

  const ecoItems = analysis.ecoRestricted ?? [];
  const ecoCard: NarrativeAttentionCard[] =
    ecoItems.length > 0
      ? [
          {
            kind: 'info',
            title: L
              ? 'EU environmental restriction (REACH) — safe for skin'
              : 'Экологическое ограничение ЕС (REACH) — безопасно для кожи',
            body:
              ecoItems.length === 1
                ? `${ecoItems[0].name}: ${L ? ecoItems[0].reasonEn : ecoItems[0].reasonRu}`
                : `${ecoItems.map((r) => r.name).join(', ')} — ${L ? ecoItems[0].reasonEn : ecoItems[0].reasonRu}`,
            expandable: ecoItems.map((r) => r.name),
          },
        ]
      : [];

  // Карточки высоких доз идут первыми: это самое практичное предупреждение.
  const doseCards = doseWarnings.map((w) => buildDoseAttentionCard(w, L));
  const attention: NarrativeAttentionCard[] = [
    ...categoryFitCard,
    ...regionalCard,
    ...doseCards,
    ...warnGroups.map((g) => {
      const copy = ATT_BY_SURFACE[surface]?.[g] ?? ATT_L[g];
      if (!copy) {
        if (g === 'strong_acid') {
          return {
            kind: 'warning' as const,
            title: L ? 'Active exfoliating acids' : 'Активные кислоты в составе',
            body: L
              ? 'Leave-on exfoliating acids (BHA/AHA) can sting or irritate sensitive skin, especially at higher strengths.'
              : 'Кислоты (BHA/AHA), которые остаются на коже, могут вызывать пощипывание и раздражение на чувствительной коже.',
            action: L
              ? 'Introduce gradually and wear SPF in the morning'
              : 'Вводите постепенно и используйте SPF утром',
          };
        }
        return {
          kind: 'warning' as const,
          title: L
            ? 'Retinoid: gradual introduction & SPF required'
            : 'Ретиноид: нужно постепенное введение и SPF',
          body: L
            ? 'Retinoids increase photosensitivity, can cause dryness or peeling during adaptation, and are not recommended during pregnancy.'
            : 'Ретиноиды повышают чувствительность к солнцу, могут вызывать сухость и шелушение на этапе адаптации и противопоказаны при беременности.',
          action: L
            ? 'Use in the evening 2–3 times a week at first and wear SPF in the morning'
            : 'Вводите вечером 2–3 раза в неделю и используйте SPF утром',
        };
      }
      return {
        kind: 'warning' as const,
        title: pickVariant(copy.titles, `${seed}:att:${g}`),
        body: pickVariant(copy.bodies, `${seed}:attb:${g}`),
        action: pickVariant(copy.actions, `${seed}:atta:${g}`),
        /**
         * Про запрещённое вещество карточка обязана назвать позиции: совет
         * «не используйте средство» без имени нельзя ни проверить, ни применить.
         * Остальные warn-группы не трогаем: там имена и так видны в списке
         * ингредиентов, а новая раскрывашка меняла бы уже проверенный экран.
         */
        expandable: g === 'prohibited' ? groupIngredientNames(analysis, g) : undefined,
      };
    }),
    ...ecoCard,
  ];

  // Нераспознанные компоненты: показываем карточку и «без открытых данных»
  // только по ФАКТИЧЕСКИ нераспознанным (rating === 'unknown') позициям.
  // Оценка через analysisConfidence здесь не используется: она порождает
  // «призрачную» карточку с пустым списком, когда все компоненты разобраны.
  const unknownNames = analysis.ingredients
    .filter((i) => i.rating === 'unknown')
    .map((i) => i.name);
  const unknownCount = unknownNames.length;
  if (unknownCount > 0) {
    // Склоняем числительное: «1 компонент», «2 компонента», «5 компонентов»
    // (и EN «1 component» / «N components») — иначе «1 компонентов».
    const unknownCountWord = L
      ? unknownCount === 1
        ? 'component'
        : 'components'
      : ruPlural(unknownCount, ['компонент', 'компонента', 'компонентов']);
    attention.push({
      kind: 'info',
      title: fill(pickVariant(UNK_L.titles, `${seed}:unk`), {
        count: unknownCount,
        countWord: unknownCountWord,
      }),
      body: pickVariant(UNK_L.bodies, `${seed}:unkb`),
      action: UNK_L.action,
      expandable: unknownNames,
    });
  }
  if (attention.length === 0) {
    // ENG-05: «Без красных флагов — редкая находка» ЗАПРЕЩЕНО при негативных
    // группах и бенде 'poor': SLS/SLES/MCI/MI-шампунь на 3/10 получал похвалу
    // рядом с красным баллом. Негативные группы поднимаем в attention.
    for (const g of negGroups) {
      const copy = ATT_BY_SURFACE[surface]?.[g] ?? ATT_L[g];
      if (!copy) continue;
      attention.push({
        kind: 'warning',
        title: pickVariant(copy.titles, `${seed}:attneg:${g}`),
        body: pickVariant(copy.bodies, `${seed}:attnegb:${g}`),
        action: pickVariant(copy.actions, `${seed}:attnega:${g}`),
      });
    }
    if (attention.length === 0 && (negGroups.length > 0 || band === 'poor')) {
      attention.push({
        kind: 'warning',
        title: L ? 'Review the formula before use' : 'Изучите состав перед использованием',
        body: L
          ? 'The formula has risk signals or a low overall score. Review the ingredient list and the score breakdown before use.'
          : 'В формуле есть сигналы риска или низкий итоговый балл. Перед использованием изучите список ингредиентов и разбор оценки.',
        action: L ? 'Review the ingredient list' : 'Изучите список ингредиентов',
      });
    }
    if (attention.length === 0 && negGroups.length === 0 && band !== 'poor') {
      if (nameHas(analysis.ingredients, RE_RETINOID)) {
        attention.push({
          kind: 'warning',
          title: L
            ? 'Retinoid: gradual introduction & SPF required'
            : 'Ретиноид: нужно постепенное введение и SPF',
          body: L
            ? 'Retinoids increase photosensitivity, can cause dryness or peeling during adaptation, and are not recommended during pregnancy.'
            : 'Ретиноиды повышают чувствительность к солнцу, могут вызывать сухость и шелушение на этапе адаптации и противопоказаны при беременности.',
          action: L
            ? 'Use in the evening 2–3 times a week at first and wear SPF in the morning'
            : 'Вводите вечером 2–3 раза в неделю и используйте SPF утром',
        });
      } else {
        attention.push({
          kind: 'info',
          title: pickVariant(CLEAN_L, `${seed}:clean`),
          body: '',
        });
      }
    }
  }

  // ── Rationale («Из чего сложилась оценка») ──
  // Это профиль СРЕДСТВА. Профиль пользователя здесь не участвует: тип кожи,
  // тип волос и цели из анкеты не могут менять ни балл, ни формулировки —
  // иначе один и тот же INCI даёт разный разбор («4 из 10» вместо «7 из 10»),
  // а пользователь без анкеты получает выдуманный «ваш тип». Персонализация
  // живёт в «Мэтче», подборе рутины и косметичке.
  const rationale: NarrativeRationaleRow[] = [];

  const FIT_RATING_RU: Record<string, string> = {
    excellent: 'отлично',
    good: 'хорошо',
    neutral: 'нейтрально',
    poor: 'скорее нет',
    avoid: 'не подойдёт',
  };
  const FIT_RATING_EN: Record<string, string> = {
    excellent: 'excellent',
    good: 'good',
    neutral: 'neutral',
    poor: 'rather not',
    avoid: 'not suitable',
  };
  const FIT_VALUE_RU = (v: number) =>
    v > 0 ? 'подходит' : v < 0 ? 'с осторожностью' : 'нейтрально';
  const FIT_VALUE_EN = (v: number) => (v > 0 ? 'suits' : v < 0 ? 'use with caution' : 'neutral');

  if (dominant) {
    rationale.push({
      id: 'purpose',
      title: L ? 'Dominant action' : 'Доминирующее действие',
      score: Math.min(10, 4 + dominant.strength * 2),
      subline: L
        ? `Formula axis “${axisLabel}” — strength ${dominant.strength}/3`
        : `Ось формулы «${axisLabel}» — сила ${dominant.strength}/3`,
      contributors: (dominant.contributors ?? []).slice(0, 4),
    });
  }

  if (surface !== 'skin') {
    // Волосы/скальп: совместимость формулы с типами волос (-1..+1 по каждому).
    const fit = analysis.hairTypeFit;
    if (fit) {
      const rows: Array<[string, string, number]> = [
        [L ? 'straight' : 'Прямые', L ? 'straight' : 'прямые', fit.straight],
        [L ? 'wavy' : 'Волнистые', L ? 'wavy' : 'волнистые', fit.wavy],
        [L ? 'curly' : 'Кудрявые', L ? 'curly' : 'кудрявые', fit.curly],
        [L ? 'coily' : 'Спиральные', L ? 'coily' : 'спиральные', fit.coily],
      ];
      const score = Math.round(
        rows.reduce((a, r) => a + (r[2] > 0 ? 8 : r[2] < 0 ? 3 : 5), 0) / rows.length,
      );
      rationale.push({
        id: 'hair_fit',
        title: L ? 'Who it suits by hair type' : 'Кому подойдёт по типу волос',
        score,
        subline: rows
          .map(([, label, value]) =>
            L ? `${label}: ${FIT_VALUE_EN(value)}` : `${label}: ${FIT_VALUE_RU(value)}`,
          )
          .join(' · '),
        contributors: [],
      });
    }
  } else if (analysis.skinTypeFit) {
    const fit = analysis.skinTypeFit;
    const rows: Array<[string, string, 'excellent' | 'good' | 'neutral' | 'poor' | 'avoid']> = [
      [L ? 'oily' : 'Жирная', L ? 'oily' : 'жирная', fit.oily.rating],
      [L ? 'dry' : 'Сухая', L ? 'dry' : 'сухая', fit.dry.rating],
      [
        L ? 'sensitive' : 'Чувствительная',
        L ? 'sensitive' : 'чувствительная',
        fit.sensitive.rating,
      ],
      [L ? 'acne-prone' : 'Проблемная', L ? 'acne-prone' : 'проблемная', fit.acne.rating],
    ];
    const score = Math.round(
      rows.reduce((a, [, , rating]) => a + (RATING_SCORE[rating] ?? 5), 0) / rows.length,
    );
    const best = [...rows].sort((a, b) => (RATING_SCORE[b[2]] ?? 0) - (RATING_SCORE[a[2]] ?? 0))[0];
    const bestScore =
      fit[best[1] === 'acne-prone' ? 'acne' : (best[1] as 'oily' | 'dry' | 'sensitive')];
    rationale.push({
      id: 'skin_fit',
      title: L ? 'Who it suits by skin type' : 'Кому подойдёт по типу кожи',
      score,
      subline: rows
        .map(([, label, rating]) =>
          L ? `${label}: ${FIT_RATING_EN[rating]}` : `${label}: ${FIT_RATING_RU[rating]}`,
        )
        .join(' · '),
      contributors: (bestScore?.contributors ?? []).slice(0, 4).map((c) => c.ingredient),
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
      contributors: workingSignals.map((s) => s.name),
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
  /**
   * Статус беременности берём из структурированного факта анализа, а не из
   * текста предупреждений. До 24.10.2026 любое предупреждение со словом
   * «беременность» (включая «нет данных по компонентам») давало группу
   * `pregnancy`, и чип показывал «Стоп-лист» на увлажняющем тонере из воды и
   * пантенола. «Нет данных» — это `unknown`, а не запрет.
   * Для старых анализов без поля оставляем текстовый сигнал, но трактуем его
   * как «нет данных», а не как запрет.
   */
  const pregnancyUnsafe = analysis.pregnancySafety === 'unsafe';
  const pregnancyCaution =
    !pregnancyUnsafe && (analysis.pregnancyCautionIngredients?.length ?? 0) > 0;
  const pregnancyUnknown =
    !pregnancyUnsafe && !pregnancyCaution && analysis.pregnancySafety !== 'safe';
  /**
   * Тайл «чувствительная кожа» обязан считать ровно те группы, о которых этот же
   * экран говорит ниже. EU-аллергены в списке не лежали, и проклик 16.10.2026
   * показал «Безопасно» рядом с карточкой «Аллергены из EU-списка … самая частая
   * причина контактных реакций». Число нюансов стало фактическим, а не «1»:
   * отдушка высоко в составе + аллергены — это два основания, а не одно.
   */
  const SENSITIVE_GROUPS = [
    'fragrance',
    'irritant',
    'drying',
    'alcohol',
    'allergen',
    'strong_acid',
    'retinoid',
  ];
  const sensitiveCount = issues.filter((g) => SENSITIVE_GROUPS.includes(g)).length;
  const personal = {
    // Полоса «ЦЕЛЬ» — это подписной лейбл, а не середина фразы. Словари осей
    // дают разный регистр (`productActions` — «Очищение», `HAIR_AXIS_LABEL` и
    // `ingredientLabels` — «очищение»), и в одном экране крем читался как
    // «Восстановление барьера», а шампунь как «очищение» (проклик 15.10.2026).
    // Выравниваем на месте вывода, не переписывая словарь под каждое значение.
    goal: capitalizeFirst(axisLabel),
    // Назначение средства больше не подсвечивается как персональное: оно всегда
    // про формулу, поэтому тон нейтральный при любом профиле.
    goalTone: 'normal' as 'normal' | 'accent',
    // v2: честный статус беременности — unsafe/unknown больше не маскируются под «Безопасно».
    pregnancy: pregnancyUnsafe
      ? L
        ? 'Stop-list'
        : 'Стоп-лист'
      : pregnancyCaution
        ? L
          ? 'Caution'
          : 'Осторожно'
        : pregnancyUnknown
          ? L
            ? 'No data'
            : 'Нет данных'
          : L
            ? 'No restrictions'
            : 'Без ограничений',
    pregnancyTone: (pregnancyUnsafe
      ? 'danger'
      : pregnancyCaution
        ? 'nuance'
        : pregnancyUnknown
          ? 'unknown'
          : 'ok') as 'ok' | 'nuance' | 'danger' | 'unknown',
    sensitive:
      analysis.ingredients.length === 0
        ? L
          ? 'No data'
          : 'Нет данных'
        : sensitiveCount > 0
          ? L
            ? `${sensitiveCount} nuance${sensitiveCount > 1 ? 's' : ''}`
            : `${sensitiveCount} ${ruPlural(sensitiveCount, ['нюанс', 'нюанса', 'нюансов'])}`
          : L
            ? 'Suitable'
            : 'Подходит',
    sensitiveTone: (analysis.ingredients.length === 0
      ? 'unknown'
      : sensitiveCount > 0
        ? 'nuance'
        : 'ok') as 'ok' | 'nuance' | 'unknown',
  };

  // ── Routine ─
  const hasRetinoid = nameHas(analysis.ingredients, RE_RETINOID);
  const hasAcid = nameHas(analysis.ingredients, RE_ACID);
  const isPm = config.phase === 'pm' || hasRetinoid || hasAcid;
  const stepLineBase = fill(
    pickVariant(stepPool(config, surface, L), `${seed}:step:${config.family}`),
    {
      step: config.step,
    },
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
    effectSummary,
    promises,
    activesSummary,
    actives,
    attention,
    routine: { stepLine, compatible, bagNote, bagNoteTone },
    unknownCount,
    claimCheck,
    doseWarnings,
  };
}
