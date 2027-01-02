/**
 * scheduleEngine.ts — детерминированный движок «Косметичка-наставник».
 *
 * buildRoutinePlan(input) собирает из СОБСТВЕННЫХ средств пользователя:
 *  - AM/PM-слоты по целям карточки (getGoalSlots из goalSynergy);
 *  - недельную частотную матрицу (ретиноиды PM ≤3 р/нед, кислоты/энзимы
 *    2–3 р/нед и не в один вечер с ретинолом, витамин C утром, дни
 *    восстановления при высокой чувствительности);
 *  - разбор конфликтов (портированы из routineProfileAnalysis.CONFLICT_PAIRS),
 *    беременности и UV (входной параметр, weatherService не вызывается).
 *
 * Функция чистая: одинаковый вход → одинаковый выход.
 */

import type {
  ActiveRequirementMode,
  CosmeticBagItem,
  CosmeticGoal,
  ProductType,
} from '../../types';
import { getGoalSlots, validateGoalCombo, type GoalSlot } from '../../data/goalSynergy';
import { classifyBag, EXFOLIANT_TAGS, PREGNANCY_UNSAFE_TAGS } from './ingredientTags';
import { classifyProductPregnancySafety } from '../pregnancySafety';
import { resolveIngredientsByNamesSync } from '../ingredientDbService';
import { normalizeIngredientName } from '../../data/ingestRegistry';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { RETINOID_PATTERNS, namesRetinoid } from '../retinoids';
import { checkSpfGuard } from './spfGuard';
import { evaluateAllergySafety, findAllergyMatches } from '../allergenSafety';
import type {
  ActiveTag,
  PlanMessage,
  PlanSlot,
  RoutinePlan,
  RoutinePlanInput,
  SlotEdit,
  SlotReason,
  WeeklyDayPlan,
} from './types';

export const MENTOR_I18N = 'cosmeticBag.mentor';

/** i18n-ключи дней недели (переиспользуем существующие cosmeticBag.day*). */
export const DAY_KEYS = [
  'cosmeticBag.dayMon',
  'cosmeticBag.dayTue',
  'cosmeticBag.dayWed',
  'cosmeticBag.dayThu',
  'cosmeticBag.dayFri',
  'cosmeticBag.daySat',
  'cosmeticBag.daySun',
] as const;

export type EveningKind = WeeklyDayPlan['eveningKind'];

/** Типы продуктов, участвующие в уходе за лицом (волосы — вне плана). */
const FACE_TYPES = new Set<ProductType>([
  'cleanser',
  'toner',
  'serum',
  'cream',
  'mask',
  'spf',
  'eye_cream',
  'essence',
  'ampoule',
  'exfoliant',
  'retinol',
  'spot_treatment',
  'face_oil',
  'pads',
  'other',
]);

/** Словарь GOAL_PLANS-активов → теги движка. */
const ACTIVE_NAME_TO_TAG: Record<string, ActiveTag> = {
  'ascorbic acid': 'vitamin_c',
  'vitamin c': 'vitamin_c',
  retinol: 'retinoid',
  tretinoin: 'retinoid',
  adapalene: 'retinoid',
  'salicylic acid': 'bha',
  'azelaic acid': 'azelaic',
  niacinamide: 'niacinamide',
  'hyaluronic acid': 'hyaluronic',
  panthenol: 'panthenol',
  arbutin: 'arbutin',
  'tranexamic acid': 'tranexamic',
  peptide: 'peptide',
  ceramide: 'ceramide',
  cholesterol: 'cholesterol',
  zinc: 'zinc',
  madecassoside: 'centella',
  centella: 'centella',
};

/**
 * Активы, которые этому человеку искать не советуем: нежелательные при беременности и
 * те, на которые у него аллергия. Цель карточки о них не знает.
 */
export function unwantedTags(
  pregnancy: boolean,
  allergies: readonly string[] | undefined,
): ReadonlySet<ActiveTag> {
  const tags = new Set<ActiveTag>(pregnancy ? PREGNANCY_UNSAFE_TAGS : []);
  for (const { ingredient } of findAllergyMatches(Object.keys(ACTIVE_NAME_TO_TAG), [
    ...(allergies ?? []),
  ]))
    tags.add(ACTIVE_NAME_TO_TAG[ingredient]);
  return tags;
}

/** Активы, допустимые ежедневно (в неконтрольные дни). */
const DAILY_SAFE_TAGS: ReadonlySet<ActiveTag> = new Set<ActiveTag>(['niacinamide', 'tea_tree']);

/** Порядок типов внутри фазы (меньше = раньше). */
const TYPE_RANK: Record<string, number> = {
  cleansing_oil: 0,
  cleanser: 1,
  toner: 2,
  essence: 3,
  ampoule: 4,
  serum: 5,
  exfoliant: 5,
  pads: 5,
  retinol: 6,
  spot_treatment: 6,
  eye_cream: 7,
  cream: 8,
  face_oil: 9,
  mask: 10,
  spf: 11,
};

/** Ранги синтетических типов по фазам. */
function slotRank(slotType: string, phase: 'am' | 'pm'): number {
  if (phase === 'am' && slotType === 'spf') return 9;
  return TYPE_RANK[slotType] ?? 99;
}

interface EngineSlot {
  slotKey: string;
  timeOfDay: 'am' | 'pm';
  productType: ProductType;
  wantedTags: ActiveTag[];
  activeMode: ActiveRequirementMode;
  goals: CosmeticGoal[];
  required: boolean;
  /** Слот принимает любой тип продукта (например, pm:exfoliant). */
  flexibleType: boolean;
  /** Создан по инвентарю, а не по целям (не порождает missingSlot). */
  synthetic: boolean;
  rank: number;
  /** Стабильный порядковый номер создания — для детерминированной сортировки. */
  createdIdx: number;
}

/** Смываемое касается кожи минуты: неполный список беременной здесь не помеха. */
const RINSE_OFF = new Set<ProductType>([
  'cleanser',
  'shampoo',
  'conditioner',
  'hair_mask',
  'scalp_scrub',
]);

interface InternalContext {
  warnings: PlanMessage[];
  tips: PlanMessage[];
  tagsByItem: Map<string, ActiveTag[]>;
  candidates: CosmeticBagItem[];
  excluded: Map<string, string>; // itemId → причина (i18n-ключ)
  overrides: Record<string, string>;
  sensitivity: 'low' | 'medium' | 'high';
}

// ---------------------------------------------------------------------------
// Недельная матрица: какие вечера под какие активы
// ---------------------------------------------------------------------------

/**
 * Тип каждого из 7 вечеров (Пн..Вс).
 * - Ретиноиды: ≤3 вечеров/нед; при sensitivity=high — лесенка (2 вечера).
 * - Эксфолианты: 2–3 р/нед и НИКОГДА в один вечер с ретинолом.
 * - При sensitivity=high — на 1–2 дня больше восстановления.
 *
 * Инвентарная-aware ротация (фидбек 11.08.2026): вечера ретинола/кислот
 * появляются ТОЛЬКО если такой продукт реально есть в косметичке; иначе
 * день получает «hero»-тип по владеемым активам (осветление/увлажнение),
 * чтобы подписи недели соответствовали содержимому ухода.
 */
export function getWeekNightKinds(
  sensitivity: 'low' | 'medium' | 'high',
  owned?: ReadonlySet<NightCategory>,
): EveningKind[] {
  const base: EveningKind[] =
    sensitivity === 'high'
      ? // Пн/Чт — ретинол (лесенка), Вт/Сб — кислоты/энзимы, Ср/Вс — восстановление
        ['retinoid', 'exfoliant', 'rest', 'retinoid', 'support', 'exfoliant', 'rest']
      : // Пн/Ср/Пт — ретинол, Вт/Чт/Сб — кислоты/энзимы, Вс — восстановление
        ['retinoid', 'exfoliant', 'retinoid', 'exfoliant', 'retinoid', 'exfoliant', 'rest'];

  if (!owned) return base;

  const hero: EveningKind = owned.has('brightening')
    ? 'brightening'
    : owned.has('hydrating')
      ? 'hydrating'
      : owned.has('retinoid')
        ? 'retinoid'
        : 'support';

  return base.map((kind) => {
    if (kind === 'retinoid' && !owned.has('retinoid')) return hero;
    if (kind === 'exfoliant' && !owned.has('exfoliant')) {
      // Не складываем ретинол на каждый вечер, если hero — ретинол.
      return hero === 'retinoid' ? 'support' : hero;
    }
    return kind;
  });
}

// ---------------------------------------------------------------------------
// Подготовка кандидатов
// ---------------------------------------------------------------------------

function timeOfDayFits(item: CosmeticBagItem, phase: 'am' | 'pm'): boolean {
  return item.timeOfDay === phase || item.timeOfDay === 'both';
}

function prepareCandidates(
  input: RoutinePlanInput,
  tagsByItem: Map<string, ActiveTag[]>,
  ingredientDb: Map<string, IngredientDBEntry>,
): InternalContext {
  const ctx: InternalContext = {
    warnings: [],
    tips: [],
    tagsByItem,
    candidates: [],
    excluded: new Map(),
    overrides: input.overrides ?? {},
    sensitivity: input.profile.sensitivity,
  };

  const allergies = input.profile.allergies ?? [];

  for (const item of input.bag) {
    if (item.archived || item.isPlaceholder) continue;
    // Проверяем всё, что лежит на полке, и волосы тоже: шампунь с аллергеном не безопаснее
    // крема. В лицевые слоты волосы не попадают, это решается ниже.
    const tags = tagsByItem.get(item.id) ?? [];

    // Беременность: вне плана всё, что карточка средства называет нежелательным. Теги
    // активов знают ретиноиды, гидрохинон, BHA и BPO, остальное (лилиал, формальдегид-
    // доноры) находит тот же справочник, по которому отвечает карточка.
    if (input.profile.pregnancy) {
      const unsafe: string[] = tags.filter((t) => PREGNANCY_UNSAFE_TAGS.includes(t));
      if (unsafe.length === 0 && namesRetinoid(item.name)) unsafe.push('retinoid');
      if (unsafe.length === 0)
        unsafe.push(
          ...classifyProductPregnancySafety(
            item.ingredients ?? [],
            ingredientDb,
            normalizeIngredientName,
          ).unsafe,
        );
      if (unsafe.length > 0) {
        ctx.excluded.set(item.id, `${MENTOR_I18N}.pregnancyExcluded`);
        ctx.warnings.push({
          key: `${MENTOR_I18N}.pregnancyExcluded`,
          params: { product: item.name, itemId: item.id, actives: unsafe.join(', ') },
          severity: 'critical',
        });
        continue;
      }
    }

    // Средство ушло из каталога, а сохранённый список неполный (см. bagCatalog.ts).
    // Сказать аллергику или беременной, что всё чисто, по такому списку нельзя.
    const cannotVouch =
      item.compositionComplete === false &&
      (allergies.length > 0 ||
        (input.profile.pregnancy === true && !RINSE_OFF.has(item.productType)));

    // Аллергии профиля.
    const allergySafety = evaluateAllergySafety(
      (item.ingredients ?? []).map((ing) => ing.name),
      allergies,
    );
    if (allergySafety.status === 'match') {
      ctx.excluded.set(item.id, `${MENTOR_I18N}.allergyExcluded`);
      ctx.warnings.push({
        key: `${MENTOR_I18N}.allergyExcluded`,
        params: {
          product: item.name,
          itemId: item.id,
          ingredient: allergySafety.match.ingredient,
          allergy: allergySafety.match.allergy,
        },
        severity: 'critical',
      });
      continue;
    }
    if (allergySafety.status === 'unknown') {
      const key = `${MENTOR_I18N}.allergyUnknownExcluded`;
      ctx.excluded.set(item.id, key);
      ctx.warnings.push({
        key,
        params: { product: item.name, itemId: item.id, allergy: allergySafety.allergy ?? '' },
        severity: 'warning',
      });
      continue;
    }

    if (cannotVouch) {
      const key = `${MENTOR_I18N}.goneExcluded`;
      ctx.excluded.set(item.id, key);
      ctx.warnings.push({
        key,
        params: { product: item.name, itemId: item.id },
        severity: 'warning',
      });
      continue;
    }

    if (FACE_TYPES.has(item.productType)) ctx.candidates.push(item);
  }

  return ctx;
}

// ---------------------------------------------------------------------------
// Слоты
// ---------------------------------------------------------------------------

function expandGoalSlots(goals: CosmeticGoal[]): EngineSlot[] {
  const { required, optional } = getGoalSlots(goals);
  const merged: GoalSlot[] = [...required, ...optional];
  const slots: EngineSlot[] = [];
  let createdIdx = 0;

  for (const gs of merged) {
    const mappedTags: ActiveTag[] = [];
    for (const active of gs.actives) {
      const tag = ACTIVE_NAME_TO_TAG[active.toLowerCase()];
      if (tag && !mappedTags.includes(tag)) mappedTags.push(tag);
    }

    // Keep the legacy key of the first active for stored manual overrides.
    // The remaining tags stay in the same slot and are evaluated by activeMode.
    slots.push({
      slotKey: mappedTags[0]
        ? `${gs.timeOfDay}:${gs.productType}:${mappedTags[0]}`
        : `${gs.timeOfDay}:${gs.productType}`,
      timeOfDay: gs.timeOfDay,
      productType: gs.productType,
      wantedTags: mappedTags,
      activeMode: gs.activeMode,
      goals: [...gs.goals],
      required: gs.required,
      flexibleType: false,
      synthetic: false,
      rank: slotRank(gs.productType, gs.timeOfDay),
      createdIdx: createdIdx++,
    });
  }

  return slots;
}

/** Без них ухода нет: умывание нужно и тому, кому нельзя салициловую кислоту. */
const BASIC_TYPES = new Set<ProductType>(['cleanser', 'cream', 'spf']);

/**
 * Беременной с целью «от морщин» план не советует докупить ретинол. Шаг, которому кроме
 * запретного просить нечего, больше не обязателен: своё средство на нём стоять может,
 * а покупать «просто сыворотку» незачем.
 */
function dropUnwantedActives(slots: EngineSlot[], profile: RoutinePlanInput['profile']): void {
  const unwanted = unwantedTags(profile.pregnancy, profile.allergies);
  if (unwanted.size === 0) return;
  for (const slot of slots) {
    const allowed = slot.wantedTags.filter((tag) => !unwanted.has(tag));
    if (allowed.length === slot.wantedTags.length) continue;
    slot.wantedTags = allowed;
    if (allowed.length === 0 && !BASIC_TYPES.has(slot.productType)) slot.required = false;
  }
}

/** Применяет пользовательские правки слотов (тип продукта / желаемые активы). */
function applySlotEdits(slots: EngineSlot[], edits: Record<string, SlotEdit>): void {
  for (const slot of slots) {
    const edit = edits[slot.slotKey];
    if (!edit) continue;
    if (edit.productType) {
      slot.productType = edit.productType;
      slot.rank = slotRank(edit.productType, slot.timeOfDay);
      slot.flexibleType = true;
    }
    if (edit.wantedTags) {
      slot.wantedTags = [...edit.wantedTags];
    }
  }
}

/** Синтетические слоты по инвентарю: гидрофильное масло + эксфолиант. */
function addSyntheticPmSlots(slots: EngineSlot[], ctx: InternalContext): void {
  let createdIdx = 1000;

  const hasCleansingOil = ctx.candidates.some((i) =>
    (ctx.tagsByItem.get(i.id) ?? []).includes('cleansing_oil'),
  );
  if (hasCleansingOil) {
    slots.push({
      slotKey: 'pm:cleansing_oil',
      timeOfDay: 'pm',
      productType: 'cleanser',
      wantedTags: ['cleansing_oil'],
      activeMode: 'anyOf',
      goals: [],
      required: false,
      flexibleType: false,
      synthetic: true,
      rank: slotRank('cleansing_oil', 'pm'),
      createdIdx: createdIdx++,
    });
  }

  const hasExfoliant = ctx.candidates.some((i) =>
    (ctx.tagsByItem.get(i.id) ?? []).some((t) => EXFOLIANT_TAGS.includes(t)),
  );
  if (hasExfoliant) {
    slots.push({
      slotKey: 'pm:exfoliant',
      timeOfDay: 'pm',
      productType: 'serum',
      wantedTags: [...EXFOLIANT_TAGS],
      activeMode: 'anyOf',
      goals: [],
      required: false,
      flexibleType: true,
      synthetic: true,
      rank: slotRank('exfoliant', 'pm'),
      createdIdx: createdIdx++,
    });
  }

  if (ctx.candidates.some((item) => item.productType === 'spot_treatment')) {
    slots.push({
      slotKey: 'pm:spot_treatment',
      timeOfDay: 'pm',
      productType: 'spot_treatment',
      wantedTags: [],
      activeMode: 'anyOf',
      goals: [],
      required: false,
      flexibleType: false,
      synthetic: true,
      rank: slotRank('spot_treatment', 'pm'),
      createdIdx: createdIdx++,
    });
  }

  if (ctx.candidates.some((item) => item.productType === 'face_oil')) {
    slots.push({
      slotKey: 'pm:face_oil',
      timeOfDay: 'pm',
      productType: 'face_oil',
      wantedTags: [],
      activeMode: 'anyOf',
      goals: [],
      required: false,
      flexibleType: false,
      synthetic: true,
      rank: slotRank('face_oil', 'pm'),
      createdIdx: createdIdx++,
    });
  }
}

/** Поддерживающие слоты для ежедневных активов, не закрытых целями. */
function addSupportSlots(
  slots: EngineSlot[],
  assignedItemIds: Set<string>,
  ctx: InternalContext,
  amHasVitaminC: () => boolean,
): void {
  let createdIdx = 2000;
  for (const item of ctx.candidates) {
    if (assignedItemIds.has(item.id)) continue;
    const tags = ctx.tagsByItem.get(item.id) ?? [];
    const dailyTag = tags.find((t) => DAILY_SAFE_TAGS.has(t));
    if (!dailyTag) continue;
    if (!timeOfDayFits(item, 'pm') && !timeOfDayFits(item, 'am')) continue;
    const coveredByGoal = slots.some(
      (slot) =>
        !slot.synthetic &&
        slot.wantedTags.includes(dailyTag) &&
        timeOfDayFits(item, slot.timeOfDay),
    );
    if (coveredByGoal) continue;

    // Витамин C предпочтительно утром; ниацинамид с ним в один слот не ставим.
    let phase: 'am' | 'pm' = 'pm';
    if (item.timeOfDay === 'am') {
      phase = 'am';
      if (dailyTag === 'niacinamide' && amHasVitaminC()) {
        ctx.warnings.push({
          key: `${MENTOR_I18N}.conflictVitCNiacinamide`,
          params: { product: item.name },
          severity: 'warning',
        });
      }
    }

    slots.push({
      slotKey: `${phase}:serum:${dailyTag}:${item.id}`,
      timeOfDay: phase,
      productType: item.productType,
      wantedTags: [dailyTag],
      activeMode: 'anyOf',
      goals: [],
      required: false,
      flexibleType: true,
      synthetic: true,
      rank: slotRank('serum', phase),
      createdIdx: createdIdx++,
    });
  }
}

// ---------------------------------------------------------------------------
// Матчинг средств
// ---------------------------------------------------------------------------

function scoreCandidate(
  item: CosmeticBagItem,
  slot: EngineSlot,
  ctx: InternalContext,
  hasExfoliantSlot: boolean,
  hasCleansingOilSlot: boolean,
): number | null {
  if (!timeOfDayFits(item, slot.timeOfDay)) return null;
  const tags = ctx.tagsByItem.get(item.id) ?? [];
  let score = 0;

  if (slot.wantedTags.length > 0) {
    const overlap = slot.wantedTags.filter((t) => tags.includes(t)).length;
    const satisfied =
      slot.activeMode === 'allOf' ? overlap === slot.wantedTags.length : overlap > 0;
    // flexibleType changes only the accepted product form, never its active evidence.
    if (!satisfied) return null;
    score += overlap * 3;
  }

  if (item.productType === slot.productType) {
    score += slot.wantedTags.length > 0 ? 1 : 4;
  } else if (slot.wantedTags.length === 0) {
    // Типовой слот без активов требует совпадения типа.
    return null;
  }

  // Анти-смещение: эксфолианты и гидрофильное масло не должны занимать
  // «обычные» слоты очищения, для них есть свои слоты.
  if (slot.slotKey === `${slot.timeOfDay}:cleanser`) {
    if (hasExfoliantSlot && tags.some((t) => EXFOLIANT_TAGS.includes(t))) score -= 5;
    if (hasCleansingOilSlot && tags.includes('cleansing_oil')) score -= 5;
  }

  return score;
}

/** Детерминированный порядок кандидатов: position → addedAt → id. */
function sortCandidatesDeterministically(items: CosmeticBagItem[]): CosmeticBagItem[] {
  return [...items].sort((a, b) => {
    const pa = a.position ?? 999;
    const pb = b.position ?? 999;
    if (pa !== pb) return pa - pb;
    if (a.addedAt !== b.addedAt) return a.addedAt < b.addedAt ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

function pickBest(
  slot: EngineSlot,
  used: Set<string>,
  ctx: InternalContext,
  hasExfoliantSlot: boolean,
  hasCleansingOilSlot: boolean,
): CosmeticBagItem | null {
  let best: CosmeticBagItem | null = null;
  let bestScore = -Infinity;

  for (const item of sortCandidatesDeterministically(ctx.candidates)) {
    if (used.has(item.id)) continue;
    const score = scoreCandidate(item, slot, ctx, hasExfoliantSlot, hasCleansingOilSlot);
    if (score === null) continue;
    // Кандидаты уже отсортированы детерминированно — берём первый максимум.
    if (score > bestScore) {
      best = item;
      bestScore = score;
    }
  }

  return best;
}

function resolveOverride(
  slot: EngineSlot,
  ctx: InternalContext,
  used: Set<string>,
): CosmeticBagItem | null {
  const itemId = ctx.overrides[slot.slotKey];
  if (!itemId) return null;
  const item = ctx.candidates.find((i) => i.id === itemId);
  // Override игнорируется (с warning), если средство: не найдено среди
  // кандидатов, не подходит фазе по timeOfDay или уже занято другим слотом.
  // Тихое принятие дублировало бы средство в am/pm и weekly.
  if (!item || !timeOfDayFits(item, slot.timeOfDay) || used.has(item.id)) {
    ctx.warnings.push({
      key: `${MENTOR_I18N}.overrideIgnored`,
      params: { slot: slot.slotKey },
      severity: 'warning',
    });
    return null;
  }
  return item;
}

// ---------------------------------------------------------------------------
// Сборка фазы (AM или PM)
// ---------------------------------------------------------------------------

function buildPhaseSlots(
  phase: 'am' | 'pm',
  allSlots: EngineSlot[],
  ctx: InternalContext,
  bagHasExfoliant: boolean,
  bagHasCleansingOil: boolean,
): PlanSlot[] {
  const phaseSlots = allSlots
    .filter((s) => s.timeOfDay === phase)
    .sort((a, b) => a.rank - b.rank || a.createdIdx - b.createdIdx);

  // Анти-смещение считается по всей косметичке, а не по слотам фазы:
  // эксфолиант/масло не должны занимать обычный cleanser-слот ни в AM, ни в PM.
  const hasExfoliantSlot = bagHasExfoliant;
  const hasCleansingOilSlot = bagHasCleansingOil;
  const used = new Set<string>();
  const assigned: Array<{ slot: EngineSlot; item: CosmeticBagItem | null; overridden: boolean }> =
    [];

  // Pass 1: активные/специальные слоты (с wantedTags) — им нужнее дефицитные средства.
  const activeSlots = phaseSlots.filter((s) => s.wantedTags.length > 0);
  const typeSlots = phaseSlots.filter((s) => s.wantedTags.length === 0);

  for (const slot of activeSlots) {
    const overriddenItem = resolveOverride(slot, ctx, used);
    let item = overriddenItem;
    if (!item) {
      item = pickBest(slot, used, ctx, hasExfoliantSlot, hasCleansingOilSlot);
    }
    if (item) used.add(item.id);
    assigned.push({ slot, item, overridden: Boolean(overriddenItem) });
  }

  for (const slot of typeSlots) {
    const overriddenItem = resolveOverride(slot, ctx, used);
    let item = overriddenItem;
    if (!item) {
      item = pickBest(slot, used, ctx, hasExfoliantSlot, hasCleansingOilSlot);
    }
    if (item) used.add(item.id);
    assigned.push({ slot, item, overridden: Boolean(overriddenItem) });
  }

  const frequency = computeFrequencyHints(ctx.sensitivity);

  return assigned
    .sort((a, b) => a.slot.rank - b.slot.rank || a.slot.createdIdx - b.slot.createdIdx)
    .map((entry, idx) => toPlanSlot(entry.slot, entry.item, entry.overridden, idx, ctx, frequency));
}

function computeFrequencyHints(sensitivity: 'low' | 'medium' | 'high'): Record<string, number> {
  const kinds = getWeekNightKinds(sensitivity);
  return {
    retinoid: kinds.filter((k) => k === 'retinoid').length,
    exfoliant: kinds.filter((k) => k === 'exfoliant').length,
    support: kinds.filter((k) => k !== 'rest').length,
  };
}

function toPlanSlot(
  slot: EngineSlot,
  item: CosmeticBagItem | null,
  overridden: boolean,
  order: number,
  ctx: InternalContext,
  frequency: Record<string, number>,
): PlanSlot {
  const reasons: SlotReason[] = [];

  if (item) {
    const tags = ctx.tagsByItem.get(item.id) ?? [];
    if (overridden) {
      reasons.push({ key: `${MENTOR_I18N}.reasonOverride`, params: { product: item.name } });
    } else if (slot.goals.length > 0) {
      reasons.push({
        key: `${MENTOR_I18N}.reasonChosen`,
        params: { product: item.name, goals: slot.goals.join(', ') },
      });
    } else {
      // No named goals for this step — avoid rendering "закрывает цели: ." with an
      // empty list; fall back to a generic "covers this step" reason.
      reasons.push({
        key: `${MENTOR_I18N}.reasonChosenStep`,
        params: { product: item.name },
      });
    }
    const matchedTag = slot.wantedTags.find((t) => tags.includes(t));
    if (matchedTag) {
      reasons.push({
        key: `${MENTOR_I18N}.reasonActive`,
        params: { product: item.name, active: matchedTag },
      });
    }
    // Ключ слота хранит исходный актив цели, а стоять на нём может и обычная сыворотка.
    const freqKey =
      slot.slotKey.includes(':retinoid') && tags.includes('retinoid')
        ? 'retinoid'
        : slot.slotKey === 'pm:exfoliant' || slot.wantedTags.some((t) => EXFOLIANT_TAGS.includes(t))
          ? 'exfoliant'
          : DAILY_SAFE_TAGS.has(slot.wantedTags[0] ?? '')
            ? 'support'
            : null;
    if (freqKey) {
      reasons.push({
        key: `${MENTOR_I18N}.reasonFrequency`,
        params: { product: item.name, timesPerWeek: frequency[freqKey] },
      });
    }

    return { slotKey: slot.slotKey, order, item, reasons, tags };
  }

  // Средство не найдено — «что докупить»: только для несинтетических слотов,
  // которые обязательны либо требуют конкретный актив.
  const shouldEmitMissing = !slot.synthetic && (slot.required || slot.wantedTags.length > 0);
  const missingSlot = shouldEmitMissing
    ? {
        type: slot.productType,
        wantedActives: [...slot.wantedTags],
        activeMode: slot.activeMode,
      }
    : undefined;
  if (missingSlot) {
    reasons.push(
      slot.wantedTags.length > 0
        ? {
            key: `${MENTOR_I18N}.reasonMissing`,
            params: { type: slot.productType, actives: slot.wantedTags.join(', ') },
          }
        : { key: `${MENTOR_I18N}.reasonMissingPlain`, params: { type: slot.productType } },
    );
  }

  return { slotKey: slot.slotKey, order, missingSlot, reasons, tags: [...slot.wantedTags] };
}

// ---------------------------------------------------------------------------
// Недельная матрица
// ---------------------------------------------------------------------------

type NightCategory =
  | 'retinoid'
  | 'exfoliant'
  | 'peptide'
  | 'copper'
  | 'support'
  | 'daily'
  | 'base'
  | 'brightening'
  | 'hydrating'
  | 'spot';

/** Осветляющие активы — для персонального «вечера осветления». */
const BRIGHTENING_TAGS: ReadonlyArray<ActiveTag> = [
  'vitamin_c',
  'niacinamide',
  'azelaic',
  'arbutin',
  'tranexamic',
];

/** Увлажняющие/успокаивающие активы — для «увлажняющего вечера». */
const HYDRATING_TAGS: ReadonlyArray<ActiveTag> = [
  'hyaluronic',
  'panthenol',
  'centella',
  'ceramide',
  'hydrating_toner',
];

function categorizePmItem(tags: ActiveTag[]): NightCategory {
  if (tags.includes('benzoyl_peroxide')) return 'spot';
  if (tags.includes('retinoid')) return 'retinoid';
  if (tags.some((t) => EXFOLIANT_TAGS.includes(t))) return 'exfoliant';
  if (tags.some((t) => BRIGHTENING_TAGS.includes(t))) return 'brightening';
  if (tags.some((t) => HYDRATING_TAGS.includes(t))) return 'hydrating';
  if (tags.includes('copper')) return 'copper';
  if (tags.includes('peptide')) return 'peptide';
  if (tags.some((t) => DAILY_SAFE_TAGS.has(t))) return 'support';
  return 'daily';
}

const NIGHT_ALLOW: Record<EveningKind, NightCategory[]> = {
  retinoid: ['retinoid', 'support', 'peptide', 'daily', 'brightening'],
  exfoliant: ['exfoliant', 'support', 'daily', 'brightening'],
  support: ['support', 'peptide', 'copper', 'daily', 'brightening', 'hydrating', 'spot'],
  rest: [],
  brightening: ['brightening', 'hydrating', 'support', 'peptide', 'daily', 'spot'],
  hydrating: ['hydrating', 'support', 'peptide', 'daily', 'spot'],
};

const NIGHT_NOTE_KEY: Record<EveningKind, string> = {
  retinoid: `${MENTOR_I18N}.noteRetinoidNight`,
  exfoliant: `${MENTOR_I18N}.noteExfoliantNight`,
  support: `${MENTOR_I18N}.noteSupportNight`,
  rest: `${MENTOR_I18N}.restDayNote`,
  brightening: `${MENTOR_I18N}.noteBrighteningNight`,
  hydrating: `${MENTOR_I18N}.noteHydratingNight`,
};

/** Категории вечеров, которые реально присутствуют в косметичке (по тегам). */
/**
 * Чем вечера действительно заняты. Ретинол, который человек держит на утро или которого
 * нет в плане цели, вечер не называет: «Вечер ретинола» без ретинола — обман.
 */
function ownedNightCategories(pmSlots: PlanSlot[], ctx: InternalContext): Set<NightCategory> {
  const owned = new Set<NightCategory>();
  for (const { item } of pmSlots) {
    if (item) owned.add(categorizePmItem(ctx.tagsByItem.get(item.id) ?? []));
  }
  return owned;
}

function buildWeekly(
  amSlots: PlanSlot[],
  pmSlots: PlanSlot[],
  ctx: InternalContext,
  dayEdits?: RoutinePlanInput['dayEdits'],
): WeeklyDayPlan[] {
  const kinds = getWeekNightKinds(ctx.sensitivity, ownedNightCategories(pmSlots, ctx));

  // AM-база: каждый день одинаковая (витамин C предпочтительно утром).
  const amIds = amSlots.filter((s) => s.item).map((s) => s.item!.id);

  // PM: базовые шаги + активы по категориям.
  const pmBase: string[] = [];
  const pmActives: Array<{ id: string; category: NightCategory }> = [];
  let creamId: string | null = null;
  let faceOilId: string | null = null;

  // Категоризация идёт ПО ТЕГАМ средства, а не по ключу слота: эксфолиант
  // в toner-слоте всё равно остаётся эксфолиантом и не попадает в ретиноловые
  // вечера; к «базе» относятся только нейтральные категории.
  // brightening — актив (не бывает в дни восстановления); hydrating — мягкая
  // база (гиалуронка/пантенол уместны каждый вечер).
  const CONTROLLED: NightCategory[] = [
    'retinoid',
    'exfoliant',
    'peptide',
    'copper',
    'support',
    'brightening',
    'spot',
  ];

  for (const slot of pmSlots) {
    if (!slot.item) continue;
    const tags = ctx.tagsByItem.get(slot.item.id) ?? [];
    if (slot.slotKey === 'pm:cream') {
      creamId = slot.item.id;
      continue;
    }
    if (slot.slotKey === 'pm:face_oil') {
      faceOilId = slot.item.id;
      continue;
    }
    const category = categorizePmItem(tags);
    if (CONTROLLED.includes(category)) {
      pmActives.push({ id: slot.item.id, category });
    } else {
      pmBase.push(slot.item.id);
    }
  }

  return kinds.map((generatedKind, idx) => {
    // Ручная правка вечера имеет приоритет над генератором — и ОБЯЗАНА
    // пересчитать активы под новую тему, иначе заголовок говорит «Вечер
    // ретинола», а шаги/заметка остаются от кислотного вечера (рассинхрон,
    // который давал «0 шагов» на ретиноловом вечере с кислотой в базе).
    const kind = dayEdits?.[idx]?.eveningKind ?? generatedKind;
    const allowed = NIGHT_ALLOW[kind];
    // День восстановления: активный слот пуст — только базовые шаги.
    const actives =
      kind === 'rest' ? [] : pmActives.filter((a) => allowed.includes(a.category)).map((a) => a.id);

    // База → активы → крем (активы всегда до крема).
    const pm = [...pmBase, ...actives];
    if (creamId) pm.push(creamId);
    if (faceOilId) pm.push(faceOilId);

    return {
      dayKey: DAY_KEYS[idx],
      am: [...amIds],
      pm,
      eveningKind: kind,
      restDay: kind === 'rest',
      note: { key: NIGHT_NOTE_KEY[kind], severity: 'info' as const },
    };
  });
}

/** Валидация конфликтов на готовой матрице (последняя линия защиты). */
function validateWeeklyConflicts(weekly: WeeklyDayPlan[], ctx: InternalContext): void {
  for (const day of weekly) {
    const tags = day.pm.flatMap((id) => ctx.tagsByItem.get(id) ?? []);
    const has = (t: ActiveTag) => tags.includes(t);

    if (has('retinoid') && tags.some((t) => EXFOLIANT_TAGS.includes(t))) {
      ctx.warnings.push({ key: `${MENTOR_I18N}.conflictRetinoidExfoliant`, severity: 'warning' });
    }
    if (has('peptide') && tags.some((t) => EXFOLIANT_TAGS.includes(t))) {
      ctx.warnings.push({ key: `${MENTOR_I18N}.conflictPeptideExfoliant`, severity: 'warning' });
    }
    if (has('copper') && has('vitamin_c')) {
      ctx.warnings.push({ key: `${MENTOR_I18N}.conflictCopperVitC`, severity: 'warning' });
    }
    if (has('benzoyl_peroxide') && has('retinoid')) {
      ctx.warnings.push({ key: `${MENTOR_I18N}.conflictBpoRetinoid`, severity: 'critical' });
    }
  }

  // Витамин C + ниацинамид в одной фазе (AM).
  for (const day of weekly) {
    const amTags = day.am.flatMap((id) => ctx.tagsByItem.get(id) ?? []);
    if (amTags.includes('vitamin_c') && amTags.includes('niacinamide')) {
      ctx.warnings.push({ key: `${MENTOR_I18N}.conflictVitCNiacinamide`, severity: 'warning' });
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// Конфликты «цели карточки vs добавленное средство»
// ---------------------------------------------------------------------------

/**
 * Сила ретиноида по концентрации: рецептурные формы (третиноин, адапален)
 * всегда считаем «высокой концентрацией».
 */
function retinoidStrength(item: CosmeticBagItem): number {
  let max = 0;
  for (const ing of item.ingredients ?? []) {
    const name = ing.name.toLowerCase();
    if (!RETINOID_PATTERNS.some((p) => p.test(name))) continue;
    if (/tretinoin|adapalene|tazarotene/.test(name)) return 1;
    const m = String(ing.concentration ?? '').match(/(\d+(?:[.,]\d+)?)/);
    if (m) max = Math.max(max, parseFloat(m[1].replace(',', '.')));
  }
  return max;
}

/**
 * Проверяет косметичку против целей карточки: если пользователь добавил в
 * «успокоение/восстановление барьера» ретиноид или кислоты, наставник
 * предупреждает, что цели разнятся. Высокая концентрация ретиноида — critical.
 */
function addGoalConflictWarnings(
  input: RoutinePlanInput,
  ctx: InternalContext,
  tagsByItem: Map<string, ActiveTag[]>,
): void {
  const hasCalmGoal = input.goals.some((g) => g === 'soothing' || g === 'barrier_repair');
  if (!hasCalmGoal) return;

  for (const item of ctx.candidates) {
    const tags = tagsByItem.get(item.id) ?? [];
    if (tags.includes('retinoid')) {
      ctx.warnings.push({
        key: `${MENTOR_I18N}.goalConflictRetinoid`,
        params: { product: item.name },
        severity: retinoidStrength(item) >= 0.5 ? 'critical' : 'warning',
      });
    } else if (tags.some((t) => EXFOLIANT_TAGS.includes(t))) {
      ctx.warnings.push({
        key: `${MENTOR_I18N}.goalConflictExfoliant`,
        params: { product: item.name },
        severity: 'warning',
      });
    }
  }
}

/** Публичный маппинг имени актива из GOAL_PLANS → тег движка (для UI-экскурса). */
export function tagForActiveName(name: string): ActiveTag | undefined {
  return ACTIVE_NAME_TO_TAG[name.toLowerCase()];
}

// ---------------------------------------------------------------------------
// Главная функция
// ---------------------------------------------------------------------------

export function buildRoutinePlan(input: RoutinePlanInput): RoutinePlan {
  const ingredientDb = resolveIngredientsByNamesSync(
    input.bag.flatMap((item) => (item.ingredients ?? []).map(({ name }) => name)),
  );
  const tagsByItem = classifyBag(input.bag, ingredientDb);
  const ctx = prepareCandidates(input, tagsByItem, ingredientDb);

  // Валидация комбинации целей (не блокирует сборку — UI решает раньше).
  // Пустой набор целей — карточка ещё не настроена, валидировать нечего:
  // экран встретит пользователя интро-блоком, а не предупреждением.
  if (input.goals.length > 0) {
    const goalValidation = validateGoalCombo(input.goals);
    if (!goalValidation.valid) {
      ctx.warnings.push({ key: goalValidation.reasonKey, severity: 'warning' });
    }
  }

  // Конфликты целей карточки с добавленными средствами (ретинол в «успокоении» и т.п.).
  addGoalConflictWarnings(input, ctx, tagsByItem);

  // --- Слоты ---
  let slots = expandGoalSlots(input.goals);
  // Кастомизация шаблона (фидбек 11.08.2026): пользователь может поменять
  // желаемый тип/активы слота или полностью скрыть рекомендацию.
  if (input.slotEdits && Object.keys(input.slotEdits).length > 0) {
    applySlotEdits(slots, input.slotEdits);
  }
  dropUnwantedActives(slots, input.profile);
  if (input.dismissedSlotKeys && input.dismissedSlotKeys.length > 0) {
    const dismissed = new Set(input.dismissedSlotKeys);
    slots = slots.filter((s) => !dismissed.has(s.slotKey));
  }
  addSyntheticPmSlots(slots, ctx);

  const bagHasExfoliant = ctx.candidates.some((i) =>
    (ctx.tagsByItem.get(i.id) ?? []).some((t) => EXFOLIANT_TAGS.includes(t)),
  );
  const bagHasCleansingOil = ctx.candidates.some((i) =>
    (ctx.tagsByItem.get(i.id) ?? []).includes('cleansing_oil'),
  );

  const amSlotsPass1 = buildPhaseSlots('am', slots, ctx, bagHasExfoliant, bagHasCleansingOil);
  const usedIdsSoFar = new Set<string>(amSlotsPass1.filter((s) => s.item).map((s) => s.item!.id));

  // Поддерживающие слоты: ниацинамид/чайное дерево, не закрытые целями.
  const amHasVitaminC = () => amSlotsPass1.some((s) => (s.tags ?? []).includes('vitamin_c'));
  addSupportSlots(slots, usedIdsSoFar, ctx, amHasVitaminC);

  // PM собирается после AM, чтобы учитывать занятые средства при необходимости;
  // однако одно средство МОЖЕТ работать в обеих фазах (гель, тонер, крем).
  const pmSlots = buildPhaseSlots('pm', slots, ctx, bagHasExfoliant, bagHasCleansingOil);
  const amSlots = buildPhaseSlots('am', slots, ctx, bagHasExfoliant, bagHasCleansingOil);

  // --- Недельная матрица ---
  const weekly = buildWeekly(amSlots, pmSlots, ctx, input.dayEdits);
  validateWeeklyConflicts(weekly, ctx);

  // --- SPF-страж (UV — входной параметр) ---
  // Теги берём ТОЛЬКО у активных лицевых кандидатов (ctx.candidates): архивные
  // и волосяные «SPF»-средства из всей сумки не должны закрывать страж.
  const candidateTags = new Map<string, ActiveTag[]>(
    ctx.candidates.map((item) => [item.id, tagsByItem.get(item.id) ?? []]),
  );
  ctx.warnings.push(...checkSpfGuard(candidateTags, input.uv));

  // --- Менторские подсказки ---
  const frequency = computeFrequencyHints(ctx.sensitivity);
  const pmHasRetinoid = pmSlots.some(
    (s) => s.item && (ctx.tagsByItem.get(s.item.id) ?? []).includes('retinoid'),
  );
  const pmHasExfoliant = pmSlots.some(
    (s) => s.item && (ctx.tagsByItem.get(s.item.id) ?? []).some((t) => EXFOLIANT_TAGS.includes(t)),
  );
  const amHasVitC = amSlots.some(
    (s) => s.item && (ctx.tagsByItem.get(s.item.id) ?? []).includes('vitamin_c'),
  );
  const supportScheduled = [...amSlots, ...pmSlots].some(
    (s) => s.item && (ctx.tagsByItem.get(s.item.id) ?? []).some((t) => DAILY_SAFE_TAGS.has(t)),
  );

  if (pmHasRetinoid) {
    ctx.tips.push({
      key: `${MENTOR_I18N}.retinoidLadderTip`,
      params: { timesPerWeek: frequency.retinoid },
      severity: 'info',
    });
  }
  if (pmHasExfoliant) {
    ctx.tips.push({
      key: `${MENTOR_I18N}.exfoliantLimitTip`,
      params: { timesPerWeek: frequency.exfoliant },
      severity: 'info',
    });
  }
  if (amHasVitC) {
    ctx.tips.push({ key: `${MENTOR_I18N}.vitcMorningTip`, severity: 'info' });
  }
  if (supportScheduled) {
    ctx.tips.push({ key: `${MENTOR_I18N}.niacinamideDailyTip`, severity: 'info' });
  }
  if (ctx.sensitivity === 'high') {
    const restCount = weekly.filter((d) => d.restDay).length;
    ctx.tips.push({
      key: `${MENTOR_I18N}.restDayTip`,
      params: { count: restCount },
      severity: 'info',
    });
  }

  // Детерминированный порядок сообщений + dedupe по ключу/параметрам.
  const severityRank: Record<string, number> = { critical: 0, warning: 1, info: 2 };
  const seen = new Set<string>();
  const warnings = ctx.warnings
    .filter((w) => {
      const key = `${w.key}|${JSON.stringify(w.params ?? {})}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

  return {
    am: amSlots,
    pm: pmSlots,
    weekly,
    warnings,
    tips: ctx.tips,
  };
}
