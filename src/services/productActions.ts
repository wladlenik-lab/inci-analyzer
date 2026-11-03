/**
 * productActions.ts
 *
 * Single source of truth for "what does this product do" — the functional
 * action axes shown as the goal badge and the product-profile strength bars.
 *
 * Previously this logic was duplicated in reportBuilder.ts and
 * ProductAnalyzerRouter.ts with diverging axis keys (router used `barrier` /
 * `sun_protection` while the DB functions are `barrier_repair` /
 * `uv_protection`), which silently dropped those axes on the specialized path.
 * Centralising it here removes that drift and makes the dominant-action choice
 * deterministic (continuous weight + explicit tie-break) instead of depending
 * on the order of `db.functions`.
 */

import { ActiveEvidenceSignal, Ingredient, ProductAction, ProductActionAxis } from '../types';
import { IngredientDBEntry } from '../data/ingredientsDatabase';
import { isKnownUvFilter } from './uvAnalysis';
import { normalizeIngredientFunctions } from '../data/ingestRegistry';

/** Unified ingredient-name cleaner (used for DB-map lookups). */
export function cleanIngredientName(name: string): string {
  return name
    .replace(/\([^)]*\)/g, '')
    .replace(/\d+[.,]?\d*\s*%/g, '')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Maps a raw DB function name to its canonical action axis.
 * Skincare functions normalise onto the `ProductActionAxis` enum;
 * hair functions keep their own identifier (rendered with a fallback icon).
 */
const FUNCTION_TO_AXIS: Record<string, string> = {
  // Skin
  hydration: 'hydration',
  humectant: 'hydration',
  moisturizing: 'hydration',
  emollient: 'barrier',
  barrier_repair: 'barrier',
  antioxidant: 'antioxidant',
  soothing: 'soothing',
  anti_inflammatory: 'soothing',
  brightening: 'brightening',
  exfoliation: 'exfoliation',
  anti_aging: 'anti_aging',
  sebum_control: 'sebum_control',
  pore_care: 'sebum_control',
  uv_protection: 'sun_protection',
  anti_acne: 'anti_acne',
  antimicrobial: 'anti_acne',
  // Hair — словарь hairFunctions из data/hair-ingredient-enrichment.json.
  // Без этих маппингов волосные функции вроде 'antidandruff'/'hold'/'styling'
  // молча терялись и ось не возникала: анти-перхоть шампунь не показывал
  // «контроль перхоти», стайлинг — «фиксацию». Ключи — только волос-специфичные
  // (не пересекаются с кожными функциями), поэтому лицо не затрагивается.
  cleansing: 'cleansing',
  clarifying: 'cleansing',
  conditioning: 'conditioning',
  detangling: 'conditioning',
  penetrating_oil: 'conditioning',
  smoothing: 'smoothing',
  strengthening: 'strengthening',
  bond_repair: 'strengthening',
  dandruff_control: 'dandruff_control',
  antidandruff: 'dandruff_control',
  antifungal: 'dandruff_control',
  scalp_soothing: 'scalp_soothing',
  scalp_care: 'scalp_soothing',
  anti_irritant: 'soothing',
  film_forming: 'film_forming',
  heat_protection: 'film_forming',
  sealing_oil: 'film_forming',
  hold: 'hold',
  styling: 'hold',
  hair_fixing: 'hold',
  volume: 'volume',
  growth_stimulation: 'growth',
  dht_blocking: 'growth',
  color_protection: 'antioxidant',
  uv_filter: 'sun_protection',
};

/** Russian label per canonical axis. */
const AXIS_LABEL_RU: Record<string, string> = {
  hydration: 'Увлажнение',
  barrier: 'Восстановление барьера',
  antioxidant: 'Антиоксидантная защита',
  soothing: 'Успокоение',
  brightening: 'Осветление',
  exfoliation: 'Отшелушивание',
  anti_aging: 'Анти-эйдж',
  sebum_control: 'Контроль жирности',
  sun_protection: 'Солнцезащита',
  anti_acne: 'Против акне',
  cleansing: 'Очищение',
  conditioning: 'Кондиционирование',
  smoothing: 'Разглаживание',
  strengthening: 'Укрепление',
  dandruff_control: 'Против перхоти',
  scalp_soothing: 'Успокоение кожи головы',
  film_forming: 'Защитная пленка',
  hold: 'Фиксация',
  volume: 'Объем',
  growth: 'Стимуляция роста',
};

/**
 * Deterministic tie-break priority for equal-weight axes.
 * Earlier = wins. Defining/treatment axes rank above generic hydration so a
 * vitamin-C serum surfaces "Осветление" rather than an arbitrary tied axis.
 */
const AXIS_PRIORITY: string[] = [
  'sun_protection',
  'anti_acne',
  'exfoliation',
  'brightening',
  'anti_aging',
  'soothing',
  'sebum_control',
  'barrier',
  'antioxidant',
  'hydration',
  // hair
  'growth',
  'dandruff_control',
  'strengthening',
  'smoothing',
  'conditioning',
  'scalp_soothing',
  'volume',
  'hold',
  'film_forming',
  'cleansing',
];

function priorityIndex(axis: string): number {
  const idx = AXIS_PRIORITY.indexOf(axis);
  return idx === -1 ? AXIS_PRIORITY.length : idx;
}

function positionWeight(position: number): number {
  if (position === 0) return 4.5; // Base/Solvent (usually Water)
  if (position < 3) return 3.5;
  if (position < 6) return 2.5;
  if (position < 10) return 1.5;
  return 0.5;
}

function strengthBucket(weight: number): ProductAction['strength'] {
  if (weight >= 4.5) return 3;
  if (weight >= 2.5) return 2;
  if (weight >= 1.0) return 1;
  return 0;
}

/** Sorts actions by continuous weight desc, with a deterministic tie-break. */
export function sortActions(actions: ProductAction[]): ProductAction[] {
  return [...actions].sort((a, b) => {
    const wa = a.weight ?? a.strength;
    const wb = b.weight ?? b.strength;
    if (wb !== wa) return wb - wa;
    const pa = priorityIndex(a.axis);
    const pb = priorityIndex(b.axis);
    if (pa !== pb) return pa - pb;
    return a.axis.localeCompare(b.axis);
  });
}

/** Returns the dominant (most prominent) action, or null. */
export function getDominantAction(actions: ProductAction[]): ProductAction | null {
  const meaningful = actions.filter((a) => a.strength > 0);
  const pool = meaningful.length > 0 ? meaningful : actions;
  if (pool.length === 0) return null;
  return sortActions(pool)[0];
}

/**
 * UI fallback for low-signal but explicit evidence.
 * If an axis has a positive continuous weight but did not clear the coarse
 * strength bucket threshold yet, still render it as a weak signal instead of
 * hiding it completely.
 */
export function getActionDisplayStrength(
  action: Pick<ProductAction, 'strength' | 'weight'>,
): ProductAction['strength'] {
  if (action.strength > 0) return action.strength;
  return (action.weight ?? 0) > 0 ? 1 : 0;
}

function roundMetricScore(score: number): number {
  return Math.round(score * 10) / 10;
}

function weightToMetricScore(weight: number): number {
  const clamped = Math.max(0, Math.min(weight, 4));
  if (clamped <= 0.8) {
    return roundMetricScore((clamped / 0.8) * 3.3);
  }
  if (clamped <= 2) {
    return roundMetricScore(3.3 + ((clamped - 0.8) / 1.2) * 3.4);
  }
  return roundMetricScore(6.7 + ((clamped - 2) / 2) * 3.3);
}

/**
 * Converts continuous action weight into the 0..10 Smart Metrics score.
 * Preserves existing bucket anchors:
 * - 0.8 weight => ~3.3/10
 * - 2.0 weight => ~6.7/10
 * - 4.0 weight => 10/10
 */
export function getActionMetricScore(
  action: Pick<ProductAction, 'strength' | 'weight'> | undefined,
): number {
  if (!action) return 0;
  if ((action.weight ?? 0) > 0) {
    return weightToMetricScore(action.weight ?? 0);
  }
  return roundMetricScore((getActionDisplayStrength(action) / 3) * 10);
}

const POTENT_ACTIVES = [
  // Anti-aging & Exfoliants
  'retinol',
  'retinal',
  'retinyl',
  'bakuchiol',
  'adenosine',
  'hydrolyzed sponge',
  'bha',
  'salicylic acid',
  'salicylate',
  'glycolic acid',
  'lactic acid',
  'mandelic acid',
  'gluconolactone',
  'capryloyl salicylic acid',
  'hydrolyzed elastin',
  // Barrier Repair
  'ceramide',
  'phytosphingosine',
  // Soothing & Healing
  'centella',
  'madecassoside',
  'asiaticoside',
  'asiatic acid',
  'madecassic acid',
  'allantoin',
  'bisabolol',
  'panthenol',
  // Brightening
  'tranexamic acid',
  'arbutin',
  'kojic acid',
  'ascorbic',
  'niacinamide',
  'glutathione',
  'azelaic',
  // Antioxidants
  'ferulic acid',
  'resveratrol',
  'ubiquinone',
  'astaxanthin',
  'tocopherol',
  // Anti-acne
  'zinc pca',
  'tea tree',
  'benzoyl peroxide',
  'sulfur',
];

function isPotentActive(name: string, category?: string): boolean {
  const lower = name.toLowerCase();
  if (category === 'peptide') return true;
  return POTENT_ACTIVES.some((p) => lower.includes(p));
}

function isTreatmentAxis(axis: string): boolean {
  return ['anti_aging', 'brightening', 'anti_acne', 'exfoliation', 'sun_protection'].includes(axis);
}

/** Функции, которые создают ось сами по себе, без active-сигнала. */
const FUNCTIONAL_ACTION_FUNCTIONS = new Set([
  'cleansing',
  'hold',
  'styling',
  'conditioning',
  'film_forming',
  'uv_protection',
]);

/**
 * Доля полного веса, которую многоосевой ингредиент отдаёт вторичным осям
 * (главная ось получает 100%).
 */
const SECONDARY_AXIS_SHARE = 0.4;

/**
 * Бонус оси за бренд-заявленную рабочую дозу: declared_by_brand +
 * above_effective_threshold — самое сильное доказательство того, что ось
 * является ОПРЕДЕЛЯЮЩЕЙ для продукта (напр. центелла 30 000 ppm → soothing
 * должен доминировать над фоновой гидратацией глицерина).
 */
const DECLARED_WORKING_DOSE_AXIS_BOOST = 1.5;

function buildSignalActionWeight(
  signal: ActiveEvidenceSignal,
  axis: string,
  category?: string,
): number {
  const roleWeight =
    signal.role === 'core'
      ? 3.2
      : signal.role === 'supportive'
        ? 2.1
        : signal.role === 'weak'
          ? 1.1
          : 0.45;
  const verdictBonus =
    signal.verdict === 'above_effective_threshold'
      ? 0.6
      : signal.verdict === 'possible_working_range'
        ? 0.25
        : 0;
  const confidenceBonus =
    signal.confidence === 'high' ? 0.2 : signal.confidence === 'medium' ? 0.08 : 0;
  const potencyBonus =
    isTreatmentAxis(axis) && (category === 'peptide' || category === 'active') ? 0.25 : 0;

  let weight = roleWeight + verdictBonus + confidenceBonus + potencyBonus;

  if (signal.verdict === 'below_likely_threshold' && signal.source !== 'declared_by_brand') {
    weight *= 0.72;
  }
  if (signal.role === 'trace' && !signal.dbBacked) {
    weight *= 0.75;
  }

  return Math.max(0.2, Math.min(weight, 4.2));
}

/**
 * Computes the weighted functional action axes for a product.
 * Accumulates by canonical axis (so related functions like `pore_care` and
 * `sebum_control` merge), then returns actions sorted deterministically.
 */
export function computeProductActions(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  cleanFn: (name: string) => string = cleanIngredientName,
  isHairProduct: boolean = false,
  activeSignals?: ActiveEvidenceSignal[],
): ProductAction[] {
  const axisMap: Record<string, { contributors: Set<string>; weight: number }> = {};
  const signalMap = new Map((activeSignals || []).map((signal) => [cleanFn(signal.name), signal]));
  const useSignalDrivenWeights = signalMap.size > 0;

  for (const ing of ingredients) {
    const cleanName = cleanFn(ing.name);
    // Вода — растворитель, а не эмолент: COSING ошибочно числит её
    // emollient/solvent, и после маппинга emollient→barrier вода давала
    // главную ось «Восстановление барьера» (K18, сыворотки).
    if (cleanName === 'water' || cleanName === 'aqua' || cleanName === 'mineral water') continue;
    const db = dbMap.get(cleanName);
    const signal = signalMap.get(cleanName);

    // Ф5: в signal-driven режиме пропускаем ингредиенты без сигнала, НО
    // оставляем известные UV-фильтры и potent-активы: иначе фильтр/ретинол/
    // кислота без записи в БД/без declared-дозы обнуляет соответствующую ось.
    // Для волос дополнительно НЕ пропускаем ингредиенты с hairFunctions:
    // функциональная база (полимеры фиксации, силиконы, катионные ПАВ) не
    // является «активом» в косметологическом смысле, но именно она определяет
    // действие продукта (фиксация/кондиционирование/плёнка/перхоть).
    const isHairFunctional = isHairProduct && (db?.hairFunctions?.length ?? 0) > 0;
    /**
     * Функциональные агенты (ПАВ, плёнкообразователи, кондиционеры) — не
     * «активы по позиции», но именно они создают ось. В signal-driven режиме
     * без этого пропуска мицеллярная вода теряла «Очищение»: PEG-6 не имел
     * active-сигнала, и весь ингредиент выкидывался из расчёта осей.
     */
    const isFunctionalAgent = (db?.functions ?? []).some((fn) =>
      FUNCTIONAL_ACTION_FUNCTIONS.has(fn.toLowerCase()),
    );
    if (
      useSignalDrivenWeights &&
      !signal &&
      !isKnownUvFilter(ing.name) &&
      !isPotentActive(db?.name || ing.name, db?.category) &&
      !isHairFunctional &&
      !isFunctionalAgent
    ) {
      continue;
    }

    // Get functions from DB: only include hairFunctions if it's a hair product.
    // Для волос hairFunctions идут ПЕРЕД обычными: определяющая волосная
    // функция (antidandruff/hold/conditioning) становится главной осью с полным
    // весом, а общая (напр. sebum_control у цинк-пиритиона) — вторичной. Иначе
    // анти-перхотный агент отдавал полный вес себум-оси, а dandruff_control — 0.4.
    let fns: string[] = [];
    if (db) {
      fns = isHairProduct
        ? normalizeIngredientFunctions([...(db.hairFunctions || []), ...(db.functions || [])])
        : normalizeIngredientFunctions([...(db.functions || [])]);
    }

    // Fallback: manually inject 'uv_protection' for known UV filters
    // even if they are not in the database or missing the function
    if (isKnownUvFilter(ing.name) && !fns.includes('uv_protection')) {
      fns.push('uv_protection');
    }

    if (fns.length === 0) continue;

    const axes = Array.from(
      new Set(fns.map((fn) => FUNCTION_TO_AXIS[fn]).filter((axis): axis is string => !!axis)),
    );

    if (axes.length === 0) continue;

    const w = positionWeight(ing.position);

    // Bonus weight for explicit concentration.
    // Применяется в обеих ветках (и position-driven, и signal-driven):
    // явно заявленный брендом % / ppm — прямое доказательство, и signal-ветка
    // не должна его терять.
    let concentrationBonus = 0;
    if (ing.concentration) {
      const lowerConc = ing.concentration.toLowerCase();
      if (lowerConc.includes('%')) {
        const val = parseFloat(lowerConc);
        if (!isNaN(val)) {
          // If > 1%, it's definitely significant
          if (val >= 5) concentrationBonus = 2.5;
          else if (val >= 1) concentrationBonus = 1.5;
          else if (val >= 0.1) concentrationBonus = 0.5;
        }
      } else if (lowerConc.includes('ppm')) {
        const val = parseFloat(lowerConc.replace(/,/g, ''));
        if (!isNaN(val)) {
          // 10,000 ppm = 1%
          if (val >= 50000) concentrationBonus = 2.5;
          else if (val >= 10000) concentrationBonus = 1.5;
          else if (val >= 1000) concentrationBonus = 0.5;
        }
      }
    }

    for (let axisIdx = 0; axisIdx < axes.length; axisIdx++) {
      const axis = axes[axisIdx];
      if (!axisMap[axis]) axisMap[axis] = { contributors: new Set(), weight: 0 };

      let actualWeight: number;
      if (useSignalDrivenWeights && signal) {
        actualWeight = buildSignalActionWeight(signal, axis, db?.category) + concentrationBonus;
        if (
          signal.source === 'declared_by_brand' &&
          signal.verdict === 'above_effective_threshold'
        ) {
          actualWeight += DECLARED_WORKING_DOSE_AXIS_BOOST;
        }
        /**
         * Лечебная ось не должна проигрывать увлажнителям только из-за позиции:
         * кислотный тонер (Some By Mi AHA-BHA-PHA) показывал топ «увлажнение»,
         * а «отшелушивание» не попадало даже в пятёрку. Потентный актив
         * (кислота/ретинол/ниацинамид) получает пол по роли; trace/weak — ниже.
         */
        if (isTreatmentAxis(axis) && isPotentActive(db?.name || ing.name, db?.category)) {
          const floor = signal.role === 'trace' ? 1.2 : signal.role === 'weak' ? 2 : 3.2;
          actualWeight = Math.max(actualWeight, floor);
        }
      } else {
        // Bonus weight for UV filters since they are critical and often in later positions
        actualWeight = w + concentrationBonus;
        if (axis === 'sun_protection') {
          actualWeight = Math.max(actualWeight, 1.5); // Minimum 1.5 weight for any UV filter
        } else if (isPotentActive(db?.name || ing.name, db?.category)) {
          actualWeight = Math.max(actualWeight, 1.2); // Minimum 1.2 weight for potent actives
        }
      }

      // Multifunctional ingredient should not fully duplicate its full weight into every axis.
      // Главная ось (первая по порядку FUNCTION_TO_AXIS из functions ингредиента)
      // получает полный вес; вторичные оси — уменьшенную долю, чтобы
      // 3-осевая центелла не размывала свой soothing-вклад до трети.
      const distributedWeight = axisIdx === 0 ? actualWeight : actualWeight * SECONDARY_AXIS_SHARE;

      axisMap[axis].weight += distributedWeight;
      axisMap[axis].contributors.add(db?.name || ing.name);
    }
  }

  const actions: ProductAction[] = Object.entries(axisMap).map(([axis, data]) => ({
    axis: axis as ProductActionAxis,
    labelRu: AXIS_LABEL_RU[axis] || axis,
    strength: strengthBucket(data.weight),
    weight: Math.round(data.weight * 10) / 10,
    contributors: Array.from(data.contributors),
  }));

  return sortActions(actions);
}
