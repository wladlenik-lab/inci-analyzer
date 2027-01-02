/**
 * Что делать сегодня утром и вечером: из плана движка и полки человека получаются
 * шаги дня, отложенные средства с причиной и то, чего не хватает.
 */
import type { CosmeticBagItem, CosmeticGoal } from '../../types';
import type { PlanMessage, PlanSlot, RoutinePlan } from '../routine';
import { compareByLadder, isHairType, isOccasionalType } from '../../data/goalSynergy';

export type Phase = 'am' | 'pm';

/** Понедельник — 0, как в недельном плане движка. */
export const weekIndex = (date: Date): number => (date.getDay() + 6) % 7;

/** Дата по часам человека: `toISOString` после полуночи дал бы вчерашний день. */
export const dateKey = (date: Date): string =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

/** Семь дат текущей недели с понедельника. */
export function weekDates(today: Date): Date[] {
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  monday.setDate(monday.getDate() - weekIndex(today));
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    return day;
  });
}

/** Дней подряд с уходом. Сегодня ещё не отметили — серия не сгорела, считаем со вчера. */
export function streakOf(now: Date, cared: (key: string) => boolean): number {
  const day = new Date(now);
  if (!cared(dateKey(day))) day.setDate(day.getDate() - 1);
  let count = 0;
  while (count < 60 && cared(dateKey(day))) {
    count++;
    day.setDate(day.getDate() - 1);
  }
  return count;
}

export type HeldReason = 'allergen' | 'entry' | 'pregnancy' | 'gone';

export interface HeldBack {
  item: CosmeticBagItem;
  why: HeldReason;
  message: PlanMessage;
}

const HELD_KEYS: Record<string, HeldReason> = {
  allergyExcluded: 'allergen',
  allergyUnknownExcluded: 'entry',
  goneExcluded: 'gone',
  pregnancyExcluded: 'pregnancy',
};
const heldReason = (message: PlanMessage): HeldReason | undefined =>
  HELD_KEYS[message.key.split('.').pop() ?? ''];

const isRare = (type: CosmeticBagItem['productType']): boolean =>
  isOccasionalType(type) || type === 'hair_mask' || type === 'scalp_scrub';

const inPhase = (item: CosmeticBagItem, phase: Phase): boolean =>
  item.timeOfDay === phase || item.timeOfDay === 'both';

const isUsed = (item: CosmeticBagItem): boolean => !item.archived && !item.isPlaceholder;

/** Средства, которые движок не поставил ради безопасности. */
export function heldBack(plan: RoutinePlan, items: CosmeticBagItem[]): HeldBack[] {
  const waiting = items.filter((item) => isUsed(item) && item.timeOfDay !== 'shelf');
  return plan.warnings.flatMap((message) => {
    const why = heldReason(message);
    if (!why) return [];
    // По id, а не по названию: на полке бывают два крема с одинаковым именем.
    const at = waiting.findIndex((item) => item.id === message.params?.itemId);
    return at < 0 ? [] : [{ item: waiting.splice(at, 1)[0], why, message }];
  });
}

/** id всего, что движок отложил, в том числе лежащего «на полке» без времени. */
export const heldIds = (plan: RoutinePlan): Set<string> =>
  new Set(
    plan.warnings.flatMap((message) =>
      heldReason(message) && message.params?.itemId ? [String(message.params.itemId)] : [],
    ),
  );

/** Замечания движка, кроме отложенных средств: о них экран говорит отдельно. */
export const otherNotes = (plan: RoutinePlan): PlanMessage[] =>
  plan.warnings.filter((message) => !heldReason(message));

export interface CareDay {
  /** Шаги в порядке нанесения, волосы — после лица. */
  steps: CosmeticBagItem[];
  /** Маски и скрабы: их не делают каждый день. */
  occasional: CosmeticBagItem[];
  /** Назначены на это время, но под выбранную цель движок их не взял. */
  extra: CosmeticBagItem[];
}

export function careDay({
  plan,
  items,
  goals,
  dayIdx,
  phase,
  held,
}: {
  plan: RoutinePlan;
  items: CosmeticBagItem[];
  goals: readonly CosmeticGoal[];
  dayIdx: number;
  phase: Phase;
  held: HeldBack[];
}): CareDay {
  const blocked = new Set(held.map(({ item }) => item.id));
  const mine = items
    .filter((item) => isUsed(item) && inPhase(item, phase) && !blocked.has(item.id))
    .sort((a, b) => compareByLadder(a.productType, b.productType));
  const daily = mine.filter((item) => !isRare(item.productType));
  const rare = mine.filter((item) => isRare(item.productType));
  const hair = daily.filter((item) => isHairType(item.productType));
  const face = daily.filter((item) => !isHairType(item.productType));
  if (goals.length === 0) return { steps: [...face, ...hair], occasional: rare, extra: [] };

  const byId = new Map(items.map((item) => [item.id, item]));
  // Крем движок может поставить на место сыворотки, и тонер оказался бы после него:
  // порядок нанесения берём по типу средства.
  const planned = (plan.weekly[dayIdx]?.[phase] ?? [])
    .flatMap((id) => byId.get(id) ?? [])
    .filter(({ id }) => !blocked.has(id))
    .sort((a, b) => compareByLadder(a.productType, b.productType));
  // Ретинол по расписанию стоит не каждый вечер: в другие дни он не «лишний».
  const anyDay = new Set(plan.weekly.flatMap((day) => day[phase]));
  return {
    steps: [...planned, ...hair],
    occasional: rare.filter((item) => !anyDay.has(item.id)),
    extra: face.filter((item) => !anyDay.has(item.id)),
  };
}

/** Чего не хватает. То, что лежит на полке и ждёт уточнения аллергии, докупать не нужно. */
export function careGaps(plan: RoutinePlan, phase: Phase, held: HeldBack[]): PlanSlot[] {
  const waiting = new Set(
    held.filter(({ why }) => why === 'entry').map(({ item }) => item.productType),
  );
  const placed = new Set(plan[phase].flatMap((slot) => slot.item?.productType ?? []));
  return plan[phase].filter(({ missingSlot }) => {
    if (!missingSlot || waiting.has(missingSlot.type)) return false;
    // Просто «крем» не нужен тому, у кого крем уже стоит на другом шаге.
    return missingSlot.wantedActives.length > 0 || !placed.has(missingSlot.type);
  });
}

export type UvLevel = 'low' | 'moderate' | 'high' | 'veryHigh' | 'extreme';

/** Ступени УФ-индекса ВОЗ. */
export function uvLevel(value: number): UvLevel {
  const uv = Math.round(value);
  if (uv < 3) return 'low';
  if (uv < 6) return 'moderate';
  if (uv < 8) return 'high';
  return uv < 11 ? 'veryHigh' : 'extreme';
}
