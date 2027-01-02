import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CosmeticBagItem, CosmeticGoal, ProductType } from '../types';
import { useInterest } from '../services/interest/interestStore';
import { interestSignals } from '../services/match/interestSignals';
import type { MatchDb } from '../services/match/productDb';
import { catalogActives } from '../services/match/recommend';
import type { RoutinePickOptions } from '../services/match/routineBuilder';
import {
  fillShelf,
  planRoutine,
  type PlanRow,
  type ShelfPhase,
  type ShelfPicks,
  type ShelfSpec,
} from '../services/match/routineShelves';
import type { MatchProduct } from '../services/match/types';
import { glanceProfileKey } from '../services/productGlance';
import { useAppStore } from '../store';
import { keepFilled } from '../utils/keepFilled';

/** Открыли средство и вернулись — ленты и выбор те же. Через полчаса собираем новые. */
const KEEP_MS = 30 * 60_000;

interface Session {
  key: string;
  at: number;
  shelves: Map<string, ShelfPicks & { given: Map<string, MatchProduct> }>;
  /** Ушли с экрана и вернулись посреди сборки: ждём начатое, а не считаем заново. */
  filling: Map<string, Promise<void>>;
  chosen: Record<string, MatchProduct>;
  scroll: number;
}

let session: Session | null = null;
let round = 0;

const openSession = (key: string): Session => {
  if (!session || session.key !== key || Date.now() - session.at > KEEP_MS)
    session = {
      key,
      at: Date.now(),
      shelves: new Map(),
      filling: new Map(),
      chosen: {},
      scroll: 0,
    };
  return session;
};

export const routineSession = {
  get scroll(): number {
    return session?.scroll ?? 0;
  },
  set scroll(top: number) {
    if (session) session.scroll = top;
  },
  reset(): void {
    session = null;
  },
};

export interface RoutinePicked {
  product: MatchProduct;
  type: ProductType;
  phases: ('am' | 'pm')[];
}

const idOf = (product: MatchProduct): string => product.i;

export type RoutineShelvesState = ReturnType<typeof useRoutineShelves>;

/** Ленты шагов заполняются по очереди: так одно средство не встаёт на два шага. */
export function useRoutineShelves(
  db: MatchDb | null,
  goals: CosmeticGoal[],
  /** Всё, что уже есть у человека, по всем наборам. */
  owned: readonly CosmeticBagItem[],
  options?: RoutinePickOptions,
) {
  const profile = useAppStore((s) => s.profile);
  const traces = useInterest((s) => s.products);
  const key = JSON.stringify([[...goals].sort(), glanceProfileKey(profile), options ?? null]);
  const current = openSession(key);
  const [, redraw] = useState(0);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const plan = useMemo(
    () => planRoutine(goals, profile),
    [key], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const specs = useMemo(
    () =>
      (['am', 'pm', 'weekly'] as ShelfPhase[]).flatMap((phase) =>
        plan[phase].flatMap((row) => (row.kind === 'shelf' ? [row.spec] : [])),
      ),
    [plan],
  );

  const ownedIds = useMemo(
    () => new Set(owned.flatMap((item) => item.catalogProductId ?? [])),
    [owned],
  );
  const latest = useRef({ goals, profile, options, ownedIds });
  latest.current = { goals, profile, options, ownedIds };

  const fill = useCallback(
    async (into: Session, spec: ShelfSpec) => {
      if (!db) return;
      const elsewhere = [...into.shelves].flatMap(([, { slots, spare }]) => [...slots, ...spare]);
      const picks = await fillShelf(spec, {
        db,
        goals: latest.current.goals,
        profile: latest.current.profile,
        options: latest.current.options,
        traces: useInterest.getState().products,
        signals: interestSignals(catalogActives(db)),
        seed: `${Date.now()}:${round++}`,
        now: new Date(),
        exclude: new Set([...latest.current.ownedIds, ...elsewhere.map(idOf)]),
      });
      // Выбранное остаётся первым, даже если ленту попросили обновить.
      const kept = into.chosen[spec.id];
      into.shelves.set(spec.id, {
        ...picks,
        slots: kept ? [kept, ...picks.slots] : picks.slots,
        given: new Map(),
      });
    },
    [db],
  );

  useEffect(() => {
    if (!db || goals.length === 0) return;
    let alive = true;
    setFailed(false);
    void (async () => {
      const into = openSession(key);
      for (const spec of specs) {
        if (into.shelves.has(spec.id)) continue;
        const pending = into.filling.get(spec.id) ?? fill(into, spec);
        into.filling.set(spec.id, pending);
        await pending.finally(() => into.filling.delete(spec.id));
        if (!alive) return;
        redraw((n) => n + 1);
      }
    })().catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [db, key, specs, fill, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const [refreshing, setRefreshing] = useState<string | null>(null);
  const refresh = (spec: ShelfSpec) => {
    setRefreshing(spec.id);
    fill(current, spec)
      .catch(() => setFailed(true))
      .finally(() => setRefreshing(null));
  };

  const choose = (spec: ShelfSpec, product: MatchProduct) => {
    const { [spec.id]: before, ...rest } = current.chosen;
    current.chosen = before?.i === product.i ? rest : { ...rest, [spec.id]: product };
    redraw((n) => n + 1);
  };

  const clearChosen = () => {
    current.chosen = {};
    redraw((n) => n + 1);
  };

  /** null — лента ещё собирается. */
  const productsOf = (spec: ShelfSpec): MatchProduct[] | null => {
    const shelf = current.shelves.get(spec.id);
    if (!shelf) return null;
    const isGone = (product: MatchProduct) =>
      current.chosen[spec.id]?.i !== product.i &&
      (Boolean(traces[product.i]?.hidden) || ownedIds.has(product.i));
    return keepFilled(shelf.slots, shelf.spare, idOf, isGone, shelf.given);
  };

  const picked: RoutinePicked[] = specs.flatMap(({ id, type, phases }) => {
    const product = current.chosen[id];
    return product ? [{ product, type, phases }] : [];
  });

  return {
    plan: plan as Record<ShelfPhase, PlanRow[]>,
    productsOf,
    exactness: (spec: ShelfSpec) => current.shelves.get(spec.id)?.exact ?? 'all',
    /** Чем человек уже закрывает этот шаг. */
    ownedFor: (spec: ShelfSpec) =>
      owned.filter(
        (item) => !item.archived && !item.isPlaceholder && item.productType === spec.type,
      ),
    chosen: current.chosen,
    choose,
    clearChosen,
    picked,
    refresh,
    refreshing,
    failed,
    retry: () => setAttempt((n) => n + 1),
    ready: specs.every(({ id }) => current.shelves.has(id)),
  };
}
