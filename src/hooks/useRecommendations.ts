import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadProductDb, type MatchDb } from '../services/match/productDb';
import { catalogActives, recommend, type ProductPick } from '../services/match/recommend';
import { interestSignals } from '../services/match/interestSignals';
import { glanceProfileKey } from '../services/productGlance';
import { useInterest } from '../services/interest/interestStore';
import { useAppStore } from '../store';
import { keepFilled } from '../utils/keepFilled';

/**
 * Сколько подборка держится. Открыл средство и вернулся — список тот же; зашёл
 * через четверть часа — уже другой.
 */
const KEEP_MS = 10 * 60_000;
/** Запас под дизлайки; меньше порога — догружаем, пока человек листает. */
const SPARE = 8;
const LOW = 3;

interface Batch {
  slots: ProductPick[];
  spare: ProductPick[];
  given: Map<string, ProductPick>;
  at: number;
  key: string;
}

const idOf = ({ product }: ProductPick): string => product.i;

let batch: Batch | null = null;
let round = 0;

export function resetRecommendations(): void {
  batch = null;
}

export function useRecommendations(limit: number) {
  const profile = useAppStore((s) => s.profile);
  const bag = useAppStore((s) => s.cosmeticBag);
  const traces = useInterest((s) => s.products);
  const key = useMemo(() => glanceProfileKey(profile), [profile]);
  const isFresh = () => batch !== null && batch.key === key && Date.now() - batch.at < KEEP_MS;

  const [shown, setShown] = useState<Batch | null>(() => (isFresh() ? batch : null));
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const db = useRef<MatchDb | null>(null);
  const latest = useRef({ profile, bag });
  latest.current = { profile, bag };

  const ask = useCallback(async (count: number, spare: number, exclude: readonly ProductPick[]) => {
    db.current ??= await loadProductDb();
    return recommend({
      db: db.current,
      ...latest.current,
      traces: useInterest.getState().products,
      signals: interestSignals(catalogActives(db.current)),
      seed: `${Date.now()}:${round++}`,
      now: new Date(),
      limit: count,
      spare,
      exclude: new Set(exclude.map(idOf)),
    });
  }, []);

  const load = useCallback(async () => {
    const before = batch ? [...batch.slots, ...batch.given.values()] : [];
    const picks = await ask(limit, SPARE, before);
    batch = {
      slots: picks.slice(0, limit),
      spare: picks.slice(limit),
      given: new Map(),
      at: Date.now(),
      key,
    };
    return batch;
  }, [ask, limit, key]);

  useEffect(() => {
    if (isFresh()) {
      setShown(batch);
      return;
    }
    let alive = true;
    setFailed(false);
    // Сначала экран, потом подсчёт: лента не задерживает первый показ.
    const timer = setTimeout(() => {
      load()
        .then((next) => alive && setShown(next))
        .catch(() => alive && setFailed(true));
    }, 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [key, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(() => {
    setRefreshing(true);
    setFailed(false);
    load()
      .then(setShown)
      .catch(() => setFailed(true))
      .finally(() => setRefreshing(false));
  }, [load]);

  const picks = useMemo(() => {
    if (!shown) return null;
    const owned = new Set(bag.map((item) => item.catalogProductId));
    return keepFilled(
      shown.slots,
      shown.spare,
      idOf,
      ({ product }) => Boolean(traces[product.i]?.hidden) || owned.has(product.i),
      shown.given,
    );
  }, [shown, traces, bag]);

  const left = shown ? shown.spare.length - shown.given.size : SPARE;
  const topUp = useRef<Batch | null>(null);
  useEffect(() => {
    if (!shown || left >= LOW || topUp.current === shown) return;
    topUp.current = shown;
    ask(SPARE, 0, [...shown.slots, ...shown.spare])
      .then((more) => {
        // Каталог кончился: повторять тот же вопрос незачем, `topUp` так и останется.
        if (more.length === 0) return;
        const next = { ...shown, spare: [...shown.spare, ...more] };
        if (batch === shown) batch = next;
        setShown((current) => (current === shown ? next : current));
      })
      .catch(() => {
        topUp.current = null;
      });
  }, [shown, left, ask]);

  return { picks, failed, refreshing, refresh };
}
