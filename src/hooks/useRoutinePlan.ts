/**
 * useRoutinePlan — UI-хук движка «Косметичка-наставник».
 *
 * Берёт карточку (сценарий), её items/goals/manualOverrides из стора,
 * запрашивает UV-индекс через weatherService (кэш уже внутри него) и
 * вызывает чистый buildRoutinePlan. Результат кэшируется в module-level
 * Map по контент-хэшу входа (~8 записей), чтобы перерисовки и повторные
 * вызовы не гоняли classifyBag/resolveIngredientsByNamesSync заново.
 */

import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store';
import { buildRoutinePlan } from '../services/routine';
import type { RoutinePlan, SlotEdit, UvInput } from '../services/routine';
import { getUvIndex } from '../services/hair/weatherService';
import type { CosmeticBagItem, CosmeticGoal, UserProfile } from '../types';

/** Максимальный размер кэша планов. */
export const MAX_PLAN_CACHE_SIZE = 8;

/** Module-level кэш: контент-хэш → готовый план. */
export const routinePlanCache = new Map<string, RoutinePlan>();

export function clearRoutinePlanCache(): void {
  routinePlanCache.clear();
}

export interface PlanCacheKeyInput {
  items: CosmeticBagItem[];
  goals: CosmeticGoal[];
  overrides: Record<string, string>;
  pregnancy: boolean;
  sensitivity: UserProfile['sensitivity'];
  skinType: UserProfile['skinType'];
  allergies: string[];
  /** Бакетизируется в low/high (порог SPF-стража 2), чтобы микро-колебания UV не сбивали кэш. */
  uvValue: number | null;
  uvEstimated: boolean;
  dismissedSlotKeys?: string[];
  slotEdits?: Record<string, SlotEdit>;
}

/**
 * UV-бакет для ключа кэша: вместо Math.round (округление пересекает порог
 * решения SPF-стража 1.6/2.4 — разные значения давали один ключ).
 */
function uvBucket(uvValue: number | null): string {
  if (uvValue === null) return 'uv-null';
  return uvValue <= 2 ? 'uv-low' : 'uv-high';
}

/**
 * Детерминированный контент-хэш входа buildRoutinePlan.
 * Поля «обновления» элемента: addedAt/timeOfDay/archived/position/expiryDate.
 * Контентные поля (name/productType/ingredients/rawComposition) обязаны быть
 * в хэше: иначе редактирование состава отдаёт stale-план из модульного кэша.
 */
export function computePlanCacheKey(input: PlanCacheKeyInput): string {
  const itemFingerprints = input.items
    .map((i) =>
      [
        i.id,
        i.name,
        i.productType,
        i.addedAt ?? '',
        i.timeOfDay,
        i.archived ? 1 : 0,
        i.isPlaceholder ? 1 : 0,
        i.position ?? '',
        i.expiryDate ?? '',
        i.rawComposition ?? '',
        (i.ingredients ?? [])
          .map((ing) => ing.name)
          .sort()
          .join(','),
      ].join('~'),
    )
    .sort()
    .join('|');

  const overridesFingerprint = Object.keys(input.overrides)
    .sort()
    .map((k) => `${k}=${input.overrides[k]}`)
    .join('|');

  const dismissedFingerprint = [...(input.dismissedSlotKeys ?? [])].sort().join(',');
  const slotEditsFingerprint = Object.keys(input.slotEdits ?? {})
    .sort()
    .map((k) => {
      const e = (input.slotEdits ?? {})[k];
      return `${k}>${e.productType ?? ''}:${(e.wantedTags ?? []).join('.')}`;
    })
    .join('|');

  return [
    itemFingerprints,
    [...input.goals].sort().join(','),
    overridesFingerprint,
    dismissedFingerprint,
    slotEditsFingerprint,
    input.pregnancy ? 'p1' : 'p0',
    input.sensitivity,
    input.skinType,
    [...(input.allergies ?? [])].sort().join(','),
    uvBucket(input.uvValue),
    input.uvEstimated ? 'est1' : 'est0',
  ].join('#');
}

function putPlanIntoCache(key: string, plan: RoutinePlan): RoutinePlan {
  // Обновляем позицию (MRU): delete + set в конце итерационного порядка.
  routinePlanCache.delete(key);
  routinePlanCache.set(key, plan);
  while (routinePlanCache.size > MAX_PLAN_CACHE_SIZE) {
    const oldest = routinePlanCache.keys().next().value;
    if (oldest === undefined) break;
    routinePlanCache.delete(oldest);
  }
  return plan;
}

/** Сборка плана с кэшем по контент-хэшу (используется хуком и доступна тестам). */
export function getRoutinePlanCached(keyInput: PlanCacheKeyInput, uv: UvInput | null): RoutinePlan {
  const key = computePlanCacheKey(keyInput);
  const hit = routinePlanCache.get(key);
  if (hit) {
    // Поднимаем в конец MRU-очереди.
    routinePlanCache.delete(key);
    routinePlanCache.set(key, hit);
    return hit;
  }

  const plan = buildRoutinePlan({
    goals: keyInput.goals,
    bag: keyInput.items,
    profile: {
      pregnancy: keyInput.pregnancy,
      sensitivity: keyInput.sensitivity,
      skinType: keyInput.skinType,
      allergies: keyInput.allergies,
    },
    uv,
    overrides: keyInput.overrides,
    dismissedSlotKeys: keyInput.dismissedSlotKeys,
    slotEdits: keyInput.slotEdits,
  });

  return putPlanIntoCache(key, plan);
}

const EMPTY_GOALS: CosmeticGoal[] = [];
const EMPTY_OVERRIDES: Record<string, string> = {};
const EMPTY_ALLERGIES: string[] = [];

export interface UseRoutinePlanResult {
  plan: RoutinePlan;
  /** true, пока UV-индекс ещё грузится (план уже доступен с uv=null). */
  uvLoading: boolean;
  uv: UvInput | null;
}

/**
 * План рутины для карточки. cardId = null/undefined → активная карточка.
 */
export function useRoutinePlan(cardId?: string | null): UseRoutinePlanResult {
  const { scenarios, activeScenarioId, cosmeticBag, pregnancy, sensitivity, skinType, allergies } =
    useAppStore(
      useShallow((s) => ({
        scenarios: s.scenarios,
        activeScenarioId: s.activeScenarioId,
        cosmeticBag: s.cosmeticBag,
        pregnancy: s.profile.pregnancy,
        sensitivity: s.profile.sensitivity,
        skinType: s.profile.skinType,
        allergies: s.profile.allergies,
      })),
    );

  const [uv, setUv] = useState<UvInput | null>(null);
  const [uvLoading, setUvLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    getUvIndex()
      .then((res) => {
        if (!isMounted) return;
        setUv(res ? { value: res.value, estimated: res.estimated } : null);
        setUvLoading(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setUv(null);
        setUvLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const card = useMemo(() => {
    const id = cardId ?? activeScenarioId;
    return scenarios.find((s) => s.id === id) ?? null;
  }, [scenarios, cardId, activeScenarioId]);

  const items = card ? card.items : cosmeticBag;
  const goals = card?.goals ?? EMPTY_GOALS;
  const overrides = card?.manualOverrides ?? EMPTY_OVERRIDES;
  const dismissedSlotKeys = card?.dismissedSlotKeys;
  const slotEdits = card?.slotEdits;
  const safeAllergies = allergies ?? EMPTY_ALLERGIES;

  const plan = useMemo(() => {
    return getRoutinePlanCached(
      {
        items,
        goals,
        overrides,
        dismissedSlotKeys,
        slotEdits,
        pregnancy,
        sensitivity,
        skinType,
        allergies: safeAllergies,
        uvValue: uv ? uv.value : null,
        uvEstimated: uv ? uv.estimated : false,
      },
      uv,
    );
  }, [
    items,
    goals,
    overrides,
    dismissedSlotKeys,
    slotEdits,
    pregnancy,
    sensitivity,
    skinType,
    safeAllergies,
    uv,
  ]);

  return { plan, uvLoading, uv };
}
