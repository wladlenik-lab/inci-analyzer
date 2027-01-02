import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MatchDb } from '../services/match/productDb';
import { loadProductDb } from '../services/match/productDb';
import { recommend, type ProductPick } from '../services/match/recommend';
import { useInterest } from '../services/interest/interestStore';
import { useAppStore } from '../store';

/**
 * Сколько подборка держится. Открыл средство и вернулся — список тот же; зашёл
 * через четверть часа — уже другой.
 */
const KEEP_MS = 10 * 60_000;

interface Batch {
  picks: ProductPick[];
  at: number;
  key: string;
}

/** По месту показа: на главной и в «Подборе» ленты разные и не повторяют друг друга. */
const batches = new Map<string, Batch>();
let round = 0;

export function resetRecommendations(): void {
  batches.clear();
}

export function useRecommendations(place: string, limit: number) {
  const profile = useAppStore((s) => s.profile);
  const bag = useAppStore((s) => s.cosmeticBag);
  const hidden = useInterest((s) => s.products);
  const key = useMemo(
    () =>
      JSON.stringify([
        profile.skinType,
        profile.sensitivity,
        profile.concerns,
        profile.hairConcerns,
        profile.scalpType,
        profile.allergies,
        profile.pregnancy,
        profile.personalized,
      ]),
    [profile],
  );
  const fresh = (batch: Batch | undefined): batch is Batch =>
    !!batch && batch.key === key && Date.now() - batch.at < KEEP_MS;

  const [picks, setPicks] = useState<ProductPick[] | null>(() => {
    const known = batches.get(place);
    return fresh(known) ? known.picks : null;
  });
  const [failed, setFailed] = useState(false);
  const db = useRef<MatchDb | null>(null);
  const latest = useRef({ profile, bag });
  latest.current = { profile, bag };

  const load = useCallback(async () => {
    db.current ??= await loadProductDb();
    const shown = new Set(
      [...batches.values()].flatMap((batch) => batch.picks.map((p) => p.product.i)),
    );
    const next = await recommend({
      db: db.current,
      ...latest.current,
      traces: useInterest.getState().products,
      seed: `${Date.now()}:${round++}`,
      now: new Date(),
      limit,
      exclude: shown,
    });
    batches.set(place, { picks: next, at: Date.now(), key });
    return next;
  }, [place, limit, key]);

  useEffect(() => {
    const known = batches.get(place);
    if (fresh(known)) {
      setPicks(known.picks);
      return;
    }
    let alive = true;
    setFailed(false);
    // Сначала экран, потом подсчёт: лента не задерживает первый показ.
    const timer = setTimeout(() => {
      load()
        .then((next) => alive && setPicks(next))
        .catch(() => alive && setFailed(true));
    }, 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [place, key, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(() => {
    setRefreshing(true);
    setFailed(false);
    load()
      .then(setPicks)
      .catch(() => setFailed(true))
      .finally(() => setRefreshing(false));
  }, [load]);

  // «Не моё» и «уже в уходе» исчезают сразу, не дожидаясь новой подборки.
  const visible = useMemo(() => {
    if (!picks) return null;
    const owned = new Set(bag.map((item) => item.catalogProductId));
    return picks.filter(({ product }) => !hidden[product.i]?.hidden && !owned.has(product.i));
  }, [picks, hidden, bag]);

  return { picks: visible, failed, refreshing, refresh };
}
