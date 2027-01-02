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
import { labelChecks, useCareLog, withCheckedLabels } from '../services/care/careLog';
import { ensureCosingLoaded, isCosingLoaded } from '../services/cosingLoader';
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
  dayEdits?: Record<
    number,
    { eveningKind?: 'retinoid' | 'exfoliant' | 'support' | 'rest' | 'brightening' | 'hydrating' }
  >;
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
        i.compositionComplete === false ? 'partial' : '',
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
  const dayEditsFingerprint = Object.keys(input.dayEdits ?? {})
    .sort((a, b) => Number(a) - Number(b))
    .map((k) => `${k}=${(input.dayEdits ?? {})[Number(k)]?.eveningKind ?? ''}`)
    .join('|');

  return [
    itemFingerprints,
    [...input.goals].sort().join(','),
    overridesFingerprint,
    dismissedFingerprint,
    slotEditsFingerprint,
    dayEditsFingerprint,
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
export function getRoutinePlanCached(
  keyInput: PlanCacheKeyInput,
  uv: UvInput | null,
  baseReady = isCosingLoaded(),
): RoutinePlan {
  // План, собранный до загрузки справочника, знает не все запреты: в кэше он отдельный.
  const key = `${computePlanCacheKey(keyInput)}#${baseReady ? 'db' : 'no-db'}`;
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
    dayEdits: keyInput.dayEdits,
  });

  return putPlanIntoCache(key, plan);
}

const EMPTY_GOALS: CosmeticGoal[] = [];
const EMPTY_OVERRIDES: Record<string, string> = {};
const EMPTY_ALLERGIES: string[] = [];

/** Сколько максимум показываем «Уточняем UV-индекс…» (см. эффект ниже). */
const UV_HINT_DEADLINE_MS = 8000;

export interface UseRoutinePlanResult {
  plan: RoutinePlan;
  /** true, пока UV-индекс ещё грузится (план уже доступен с uv=null). */
  uvLoading: boolean;
  uv: UvInput | null;
}

/**
 * План рутины для карточки. cardId = null/undefined → активная карточка.
 * `withUv: false` — без погоды: островок на главной не должен при каждом запуске
 * спрашивать разрешение на геопозицию.
 */
export function useRoutinePlan(
  cardId?: string | null,
  { withUv = true }: { withUv?: boolean } = {},
): UseRoutinePlanResult {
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
  const [uvLoading, setUvLoading] = useState(withUv);
  const [baseReady, setBaseReady] = useState(isCosingLoaded);

  useEffect(() => {
    if (baseReady) return;
    let alive = true;
    ensureCosingLoaded().then(
      () => alive && setBaseReady(true),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [baseReady]);

  useEffect(() => {
    if (!withUv) return;
    let isMounted = true;
    // Жёсткий потолок ожидания. Геолокация (до 8 с) и погодный запрос (до 6 с)
    // идут последовательно, поэтому без потолка подсказка «Уточняем UV-индекс…»
    // висела бы до ~14 с, а на сети без доступа к api.open-meteo.com — и того
    // дольше. План уже доступен с uv=null, так что ждать дольше смысла нет;
    // если значение придёт позже, оно просто уточнит план.
    const deadline = setTimeout(() => {
      if (!isMounted) return;
      setUvLoading(false);
    }, UV_HINT_DEADLINE_MS);

    getUvIndex()
      .then((res) => {
        if (!isMounted) return;
        clearTimeout(deadline);
        setUv(res ? { value: res.value, estimated: res.estimated } : null);
        setUvLoading(false);
      })
      .catch(() => {
        if (!isMounted) return;
        clearTimeout(deadline);
        setUv(null);
        setUvLoading(false);
      });
    return () => {
      isMounted = false;
      clearTimeout(deadline);
    };
  }, [withUv]);

  const card = useMemo(() => {
    const id = cardId ?? activeScenarioId;
    return scenarios.find((s) => s.id === id) ?? null;
  }, [scenarios, cardId, activeScenarioId]);

  const goals = card?.goals ?? EMPTY_GOALS;
  const overrides = card?.manualOverrides ?? EMPTY_OVERRIDES;
  const dismissedSlotKeys = card?.dismissedSlotKeys;
  const slotEdits = card?.slotEdits;
  const dayEdits = card?.dayEdits;
  const safeAllergies = allergies ?? EMPTY_ALLERGIES;
  const checkedLabels = useCareLog((s) => s.checkedLabels);
  const items = useMemo(
    () =>
      withCheckedLabels(
        card ? card.items : cosmeticBag,
        checkedLabels,
        labelChecks(safeAllergies, pregnancy),
      ),
    [card, cosmeticBag, checkedLabels, safeAllergies, pregnancy],
  );

  const plan = useMemo(() => {
    return getRoutinePlanCached(
      {
        items,
        goals,
        overrides,
        dismissedSlotKeys,
        slotEdits,
        dayEdits,
        pregnancy,
        sensitivity,
        skinType,
        allergies: safeAllergies,
        uvValue: uv ? uv.value : null,
        uvEstimated: uv ? uv.estimated : false,
      },
      uv,
      baseReady,
    );
  }, [
    items,
    goals,
    overrides,
    dismissedSlotKeys,
    slotEdits,
    dayEdits,
    pregnancy,
    sensitivity,
    skinType,
    safeAllergies,
    uv,
    baseReady,
  ]);

  return { plan, uvLoading, uv };
}
