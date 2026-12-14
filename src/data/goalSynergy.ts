import { ActiveRequirementMode, CosmeticGoal, ProductType } from '../types';
import { GOAL_PLANS } from './wizardData';

/**
 * Декларативная база знаний по целям ухода («Косметичка-наставник»).
 * Никаких React-импортов: только данные, i18n-ключи и чистые функции.
 */

export type SynergyLevel = 'synergy' | 'neutral' | 'caution' | 'blocked';

/** Главное правило против «каши» в рутине: максимум 2 цели на карточку. */
export const MAX_GOALS_PER_CARD = 2;

export const ALL_GOALS: CosmeticGoal[] = [
  'brightening',
  'antiaging',
  'hydration',
  'acne',
  'pore_minimizing',
  'barrier_repair',
  'even_tone',
  'soothing',
  'firming',
];

/**
 * Цели, чьи планы сильно опираются на эксфолиирующие/кератолитические активы
 * (BHA/AHA, витамин C, ретиноиды). Три и больше таких целей одновременно —
 * гарантированная перегрузка кожи.
 */
export const EXFOLIANT_DRIVEN_GOALS: CosmeticGoal[] = [
  'acne',
  'brightening',
  'even_tone',
  'pore_minimizing',
];

export const I18N_PREFIX = 'cosmeticBag.goalCombos';

// ---------------------------------------------------------------------------
// GOAL_INFO — описание каждой цели для новичка
// ---------------------------------------------------------------------------

export interface GoalInfoEntry {
  /** i18n-ключ: описание цели для новичка */
  descriptionKey: string;
  /** i18n-ключ: что даёт цель */
  benefitsKey: string;
  /** Типичные активы (переиспользуется словарь GOAL_PLANS) */
  actives: string[];
}

function collectPlanActives(goal: CosmeticGoal): string[] {
  const plan = GOAL_PLANS[goal];
  const set = new Set<string>();
  [...plan.am, ...plan.pm].forEach((step) => {
    step.actives?.forEach((a) => set.add(a));
  });
  return Array.from(set);
}

export const GOAL_INFO: Record<CosmeticGoal, GoalInfoEntry> = Object.fromEntries(
  ALL_GOALS.map((goal) => [
    goal,
    {
      descriptionKey: `${I18N_PREFIX}.goals.${goal}.description`,
      benefitsKey: `${I18N_PREFIX}.goals.${goal}.benefits`,
      actives: collectPlanActives(goal),
    },
  ]),
) as Record<CosmeticGoal, GoalInfoEntry>;

// ---------------------------------------------------------------------------
// SYNERGY_MATRIX — попарная совместимость целей
// ---------------------------------------------------------------------------

export interface SynergyEntry {
  level: SynergyLevel;
  /** i18n-ключ объяснения для пользователя */
  reasonKey: string;
}

/** Канонический ключ пары: цели по алфавиту через «+» */
export function getPairKey(a: CosmeticGoal, b: CosmeticGoal): string {
  return [a, b].sort().join('+');
}

export const SYNERGY_MATRIX: Record<string, SynergyEntry> = {
  // --- acne ---------------------------------------------------------------
  'acne+antiaging': {
    level: 'caution',
    reasonKey: `${I18N_PREFIX}.pairs.acneAntiaging`,
  },
  'acne+barrier_repair': {
    level: 'caution',
    reasonKey: `${I18N_PREFIX}.pairs.acneBarrierRepair`,
  },
  'acne+brightening': {
    level: 'neutral',
    reasonKey: `${I18N_PREFIX}.pairs.acneBrightening`,
  },
  'acne+even_tone': {
    level: 'caution',
    reasonKey: `${I18N_PREFIX}.pairs.acneEvenTone`,
  },
  'acne+hydration': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.acneHydration`,
  },
  'acne+pore_minimizing': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.acnePoreMinimizing`,
  },
  'acne+soothing': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.acneSoothing`,
  },
  // --- antiaging ----------------------------------------------------------
  'antiaging+barrier_repair': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.antiagingBarrierRepair`,
  },
  'antiaging+brightening': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.antiagingBrightening`,
  },
  'antiaging+even_tone': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.antiagingEvenTone`,
  },
  'antiaging+firming': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.antiagingFirming`,
  },
  'antiaging+hydration': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.antiagingHydration`,
  },
  'antiaging+pore_minimizing': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.antiagingPoreMinimizing`,
  },
  'antiaging+soothing': {
    level: 'caution',
    reasonKey: `${I18N_PREFIX}.pairs.antiagingSoothing`,
  },
  // --- barrier_repair -------------------------------------------------------
  'barrier_repair+brightening': {
    level: 'caution',
    reasonKey: `${I18N_PREFIX}.pairs.barrierRepairBrightening`,
  },
  'barrier_repair+even_tone': {
    level: 'caution',
    reasonKey: `${I18N_PREFIX}.pairs.barrierRepairEvenTone`,
  },
  'barrier_repair+hydration': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.barrierRepairHydration`,
  },
  'barrier_repair+pore_minimizing': {
    level: 'caution',
    reasonKey: `${I18N_PREFIX}.pairs.barrierRepairPoreMinimizing`,
  },
  'barrier_repair+soothing': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.barrierRepairSoothing`,
  },
  // --- brightening ----------------------------------------------------------
  'brightening+even_tone': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.brighteningEvenTone`,
  },
  'brightening+hydration': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.brighteningHydration`,
  },
  'brightening+pore_minimizing': {
    level: 'caution',
    reasonKey: `${I18N_PREFIX}.pairs.brighteningPoreMinimizing`,
  },
  'brightening+soothing': {
    level: 'caution',
    reasonKey: `${I18N_PREFIX}.pairs.brighteningSoothing`,
  },
  // --- even_tone ------------------------------------------------------------
  'even_tone+hydration': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.evenToneHydration`,
  },
  'even_tone+pore_minimizing': {
    level: 'caution',
    reasonKey: `${I18N_PREFIX}.pairs.evenTonePoreMinimizing`,
  },
  'even_tone+soothing': {
    level: 'caution',
    reasonKey: `${I18N_PREFIX}.pairs.evenToneSoothing`,
  },
  // --- firming ---------------------------------------------------------------
  'firming+hydration': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.firmingHydration`,
  },
  'firming+pore_minimizing': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.firmingPoreMinimizing`,
  },
  // --- hydration --------------------------------------------------------------
  'hydration+soothing': {
    level: 'synergy',
    reasonKey: `${I18N_PREFIX}.pairs.hydrationSoothing`,
  },
  // --- pore_minimizing ----------------------------------------------------------
  'pore_minimizing+soothing': {
    level: 'caution',
    reasonKey: `${I18N_PREFIX}.pairs.poreMinimizingSoothing`,
  },
};

/**
 * Совместимость двух целей. Пары, не описанные в матрице, считаются neutral.
 */
export function getGoalCompatibility(a: CosmeticGoal, b: CosmeticGoal): SynergyEntry {
  return (
    SYNERGY_MATRIX[getPairKey(a, b)] ?? {
      level: 'neutral',
      reasonKey: `${I18N_PREFIX}.reasonOk`,
    }
  );
}

// ---------------------------------------------------------------------------
// RECOMMENDED_COMBOS — готовые комбо для новичков
// ---------------------------------------------------------------------------

export interface RecommendedCombo {
  id: string;
  goals: [CosmeticGoal, CosmeticGoal];
  titleKey: string;
  descriptionKey: string;
  /** Секция в мастере: база / анти-эйдж градация / профессиональные схемы. */
  group?: 'base' | 'antiage' | 'pro';
}

export const RECOMMENDED_COMBOS: RecommendedCombo[] = [
  {
    id: 'first-care',
    goals: ['hydration', 'barrier_repair'],
    titleKey: `${I18N_PREFIX}.combos.firstCare.title`,
    descriptionKey: `${I18N_PREFIX}.combos.firstCare.description`,
  },
  {
    id: 'antiage-start',
    goals: ['antiaging', 'hydration'],
    titleKey: `${I18N_PREFIX}.combos.antiageStart.title`,
    descriptionKey: `${I18N_PREFIX}.combos.antiageStart.description`,
    group: 'antiage',
  },
  {
    id: 'clear-skin',
    goals: ['acne', 'soothing'],
    titleKey: `${I18N_PREFIX}.combos.clearSkin.title`,
    descriptionKey: `${I18N_PREFIX}.combos.clearSkin.description`,
  },
  {
    id: 'even-tone-glow',
    goals: ['even_tone', 'hydration'],
    titleKey: `${I18N_PREFIX}.combos.evenToneGlow.title`,
    descriptionKey: `${I18N_PREFIX}.combos.evenToneGlow.description`,
  },
  {
    id: 'barrier-soothe',
    goals: ['barrier_repair', 'soothing'],
    titleKey: `${I18N_PREFIX}.combos.barrierSoothe.title`,
    descriptionKey: `${I18N_PREFIX}.combos.barrierSoothe.description`,
  },
  {
    id: 'glow-hydra',
    goals: ['brightening', 'hydration'],
    titleKey: `${I18N_PREFIX}.combos.glowHydra.title`,
    descriptionKey: `${I18N_PREFIX}.combos.glowHydra.description`,
  },
  {
    id: 'lift-firm',
    goals: ['antiaging', 'firming'],
    titleKey: `${I18N_PREFIX}.combos.liftFirm.title`,
    descriptionKey: `${I18N_PREFIX}.combos.liftFirm.description`,
    group: 'antiage',
  },
  {
    id: 'clear-pores',
    goals: ['acne', 'pore_minimizing'],
    titleKey: `${I18N_PREFIX}.combos.clearPores.title`,
    descriptionKey: `${I18N_PREFIX}.combos.clearPores.description`,
  },
  {
    id: 'age-tone',
    goals: ['antiaging', 'even_tone'],
    titleKey: `${I18N_PREFIX}.combos.ageTone.title`,
    descriptionKey: `${I18N_PREFIX}.combos.ageTone.description`,
  },
  {
    id: 'calm-hydra',
    goals: ['hydration', 'soothing'],
    titleKey: `${I18N_PREFIX}.combos.calmHydra.title`,
    descriptionKey: `${I18N_PREFIX}.combos.calmHydra.description`,
  },
  {
    id: 'bright-tone',
    goals: ['brightening', 'even_tone'],
    titleKey: `${I18N_PREFIX}.combos.brightTone.title`,
    descriptionKey: `${I18N_PREFIX}.combos.brightTone.description`,
  },
  /* ── Анти-эйдж градация: медиум и про ─────────────────────────────── */
  {
    id: 'antiage-medium',
    goals: ['antiaging', 'firming'],
    titleKey: `${I18N_PREFIX}.combos.antiageMedium.title`,
    descriptionKey: `${I18N_PREFIX}.combos.antiageMedium.description`,
    group: 'antiage',
  },
  {
    id: 'antiage-pro',
    goals: ['antiaging', 'firming'],
    titleKey: `${I18N_PREFIX}.combos.antiagePro.title`,
    descriptionKey: `${I18N_PREFIX}.combos.antiagePro.description`,
    group: 'antiage',
  },
  /* ── Профессиональные схемы ───────────────────────────────────────── */
  {
    id: 'skin-cycling',
    goals: ['antiaging', 'pore_minimizing'],
    titleKey: `${I18N_PREFIX}.combos.skinCycling.title`,
    descriptionKey: `${I18N_PREFIX}.combos.skinCycling.description`,
    group: 'pro',
  },
  {
    id: 'adult-acne',
    goals: ['acne', 'antiaging'],
    titleKey: `${I18N_PREFIX}.combos.adultAcne.title`,
    descriptionKey: `${I18N_PREFIX}.combos.adultAcne.description`,
    group: 'pro',
  },
  {
    id: 'pigment-pro',
    goals: ['even_tone', 'brightening'],
    titleKey: `${I18N_PREFIX}.combos.pigmentPro.title`,
    descriptionKey: `${I18N_PREFIX}.combos.pigmentPro.description`,
    group: 'pro',
  },
  {
    id: 'rosacea',
    goals: ['soothing', 'even_tone'],
    titleKey: `${I18N_PREFIX}.combos.rosacea.title`,
    descriptionKey: `${I18N_PREFIX}.combos.rosacea.description`,
    group: 'pro',
  },
  {
    id: 'pregnancy',
    goals: ['barrier_repair', 'soothing'],
    titleKey: `${I18N_PREFIX}.combos.pregnancy.title`,
    descriptionKey: `${I18N_PREFIX}.combos.pregnancy.description`,
    group: 'base',
  },
];

/** Секции мини-экскурса, которые есть у каждой карточки рекомендаций. */
export const COMBO_GUIDE_SECTIONS = ['about', 'buy', 'combine', 'amPm'] as const;

// ---------------------------------------------------------------------------
// Валидация комбинации целей
// ---------------------------------------------------------------------------

export interface GoalComboValidation {
  valid: boolean;
  level: SynergyLevel;
  reasonKey: string;
}

export function validateGoalCombo(goals: CosmeticGoal[]): GoalComboValidation {
  if (goals.length === 0) {
    return { valid: false, level: 'blocked', reasonKey: `${I18N_PREFIX}.errorEmpty` };
  }

  const unique = new Set(goals);
  if (unique.size !== goals.length) {
    return { valid: false, level: 'blocked', reasonKey: `${I18N_PREFIX}.errorDuplicate` };
  }

  // Три и более эксфолиант-зависимых целей = гарантированная перегрузка.
  const exfoliantCount = goals.filter((g) => EXFOLIANT_DRIVEN_GOALS.includes(g)).length;
  if (exfoliantCount >= 3) {
    return { valid: false, level: 'blocked', reasonKey: `${I18N_PREFIX}.exfoliantOverload` };
  }

  // Главное правило против «каши»: максимум 2 цели на карточку.
  if (goals.length > MAX_GOALS_PER_CARD) {
    return { valid: false, level: 'blocked', reasonKey: `${I18N_PREFIX}.errorMaxGoals` };
  }

  if (goals.length === 1) {
    return { valid: true, level: 'neutral', reasonKey: `${I18N_PREFIX}.reasonOk` };
  }

  const entry = getGoalCompatibility(goals[0], goals[1]);
  return {
    valid: entry.level !== 'blocked',
    level: entry.level,
    reasonKey: entry.reasonKey,
  };
}

// ---------------------------------------------------------------------------
// Слоты рутины для выбранных целей (на базе GOAL_PLANS)
// ---------------------------------------------------------------------------

/** Базовые шаги, без которых рутина нежизнеспособна. */
const CORE_TYPES: ProductType[] = ['cleanser', 'serum', 'cream', 'spf'];

/**
 * Порядок отображения слотов (от очищения к SPF). Маски — не в ежедневной
 * лестнице. Кислоты стоят сразу за тоником (их наносят на сухую кожу после
 * тонера), ретиноид и точечное средство — за сывороткой, масло — поверх крема
 * как запирающий слой.
 */
export const TYPE_ORDER: ProductType[] = [
  'cleanser',
  'toner',
  'essence',
  'exfoliant',
  'serum',
  'ampoule',
  'retinol',
  'spot_treatment',
  'eye_cream',
  'cream',
  'face_oil',
  'spf',
];

/** «Доп. средства»: маски и разовые процедуры — вне ежедневной лестницы и календаря. */
export const OCCASIONAL_TYPES: ProductType[] = ['mask'];
export const isOccasionalType = (t: ProductType): boolean => OCCASIONAL_TYPES.includes(t);
export const isHairType = (t: ProductType): boolean => HAIR_TYPE_ORDER.includes(t);

/** Волосяные средства — отдельная группа после лицевых. */
export const HAIR_TYPE_ORDER: ProductType[] = [
  'shampoo',
  'conditioner',
  'scalp_scrub',
  'hair_mask',
  'scalp_care',
  'leave_in',
  'hair_oil',
  'hair_serum',
  'hair_spf',
  'styling',
];

/**
 * Ранг типа в «лестнице ухода»: лицевые средства 0..8 (очищение → SPF),
 * затем пэды и «другое», волосяные — последней группой.
 */
export function ladderRank(type: ProductType): number {
  const faceIdx = TYPE_ORDER.indexOf(type);
  if (faceIdx !== -1) return faceIdx;
  if (type === 'pads') return TYPE_ORDER.length;
  if (type === 'other') return TYPE_ORDER.length + 1;
  if (OCCASIONAL_TYPES.includes(type)) return TYPE_ORDER.length + 2;
  const hairIdx = HAIR_TYPE_ORDER.indexOf(type);
  return hairIdx !== -1 ? 100 + hairIdx : 200;
}

/** Стабильный компаратор авто-сортировки косметички по лестнице ухода. */
export function compareByLadder(a: ProductType, b: ProductType): number {
  return ladderRank(a) - ladderRank(b);
}

export interface GoalSlot {
  timeOfDay: 'am' | 'pm';
  productType: ProductType;
  /** Обязательный слот (базовый шаг) или опциональный */
  required: boolean;
  /** Сигнатуры активов, закрывающих слот */
  actives: string[];
  /** Whether one alternative is enough or every active is required. */
  activeMode: ActiveRequirementMode;
  /** Цели, которым нужен этот слот */
  goals: CosmeticGoal[];
}

export interface GoalSlots {
  required: GoalSlot[];
  optional: GoalSlot[];
}

/**
 * Объединяет требуемые/опциональные слоты из GOAL_PLANS для выбранных целей.
 * Одинаковые шаги (например, SPF для двух целей) схлопываются в один слот.
 */
export function getGoalSlots(goals: CosmeticGoal[]): GoalSlots {
  const map = new Map<string, GoalSlot>();

  for (const goal of goals) {
    const plan = GOAL_PLANS[goal];
    // Защита от неизвестной цели (данные из серверного JSONB routine_cards
    // могут содержать цели из будущих версий) — без TypeError.
    if (!plan) continue;
    (['am', 'pm'] as const).forEach((timeOfDay) => {
      plan[timeOfDay].forEach((step) => {
        const key = `${timeOfDay}:${step.type}`;
        const stepMode = step.activeMode ?? 'anyOf';
        const existing = map.get(key);
        if (existing) {
          existing.required = existing.required || CORE_TYPES.includes(step.type);
          // A merged slot never becomes stricter merely because another goal
          // shares the same product type.
          existing.activeMode =
            existing.activeMode === 'allOf' && stepMode === 'allOf' ? 'allOf' : 'anyOf';
          step.actives?.forEach((a) => {
            if (!existing.actives.includes(a)) existing.actives.push(a);
          });
          if (!existing.goals.includes(goal)) existing.goals.push(goal);
        } else {
          map.set(key, {
            timeOfDay,
            productType: step.type,
            required: CORE_TYPES.includes(step.type),
            actives: step.actives ? [...step.actives] : [],
            activeMode: stepMode,
            goals: [goal],
          });
        }
      });
    });
  }

  const sortByOrder = (a: GoalSlot, b: GoalSlot) => {
    const ia = TYPE_ORDER.indexOf(a.productType);
    const ib = TYPE_ORDER.indexOf(b.productType);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  };

  const all = Array.from(map.values());
  return {
    required: all.filter((s) => s.required).sort(sortByOrder),
    optional: all.filter((s) => !s.required).sort(sortByOrder),
  };
}

// ---------------------------------------------------------------------------
// Полный список i18n-ключей базы знаний (для проверок паритета)
// ---------------------------------------------------------------------------

export function getAllGoalComboI18nKeys(): string[] {
  const keys: string[] = [
    `${I18N_PREFIX}.title`,
    `${I18N_PREFIX}.selectHint`,
    `${I18N_PREFIX}.maxGoals`,
    `${I18N_PREFIX}.levels.synergy`,
    `${I18N_PREFIX}.levels.neutral`,
    `${I18N_PREFIX}.levels.caution`,
    `${I18N_PREFIX}.levels.blocked`,
    `${I18N_PREFIX}.reasonOk`,
    `${I18N_PREFIX}.errorEmpty`,
    `${I18N_PREFIX}.errorDuplicate`,
    `${I18N_PREFIX}.errorMaxGoals`,
    `${I18N_PREFIX}.exfoliantOverload`,
  ];

  ALL_GOALS.forEach((goal) => {
    keys.push(GOAL_INFO[goal].descriptionKey, GOAL_INFO[goal].benefitsKey);
  });

  Object.values(SYNERGY_MATRIX).forEach((entry) => keys.push(entry.reasonKey));

  RECOMMENDED_COMBOS.forEach((combo) => {
    keys.push(combo.titleKey, combo.descriptionKey);
    const base = combo.titleKey.slice(0, -'.title'.length);
    COMBO_GUIDE_SECTIONS.forEach((section) => keys.push(`${base}.guide.${section}`));
  });

  return keys;
}
