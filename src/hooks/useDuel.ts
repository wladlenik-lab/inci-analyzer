import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { buildDuel, type Duel, type DuelSide, type SideKey } from '../services/comparison/duel';
import { loadDuelSide, sideOfAnalysis } from '../services/comparison/duelSide';
import { listIngredientCards } from '../services/ingredients/ingredientCards';
import type { IngredientCard } from '../services/ingredients/types';
import { useAppStore } from '../store';
import type { AnalysisResult } from '../types';

type Sides = Record<SideKey, DuelSide | null>;

/**
 * Выбранная пара живёт в адресе: «назад», перезагрузка и пересланная ссылка возвращают
 * то же сравнение. Разбор, которого ещё нет в истории, приходит в состоянии перехода.
 */
export function useDuel() {
  const profile = useAppStore((s) => s.profile);
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const ids = { a: params.get('a'), b: params.get('b') };
  const catalogFirst = params.get('src') === 'match';
  const given = location.state as { analysisA?: AnalysisResult; analysisB?: AnalysisResult } | null;

  const [sides, setSides] = useState<Sides>(() => ({
    a: given?.analysisA ? sideOfAnalysis(given.analysisA) : null,
    b: given?.analysisB ? sideOfAnalysis(given.analysisB) : null,
  }));
  const [loading, setLoading] = useState<Record<SideKey, boolean>>({
    a: Boolean(ids.a) && !sides.a,
    b: Boolean(ids.b) && !sides.b,
  });
  const [cards, setCards] = useState<IngredientCard[] | null>(null);

  const lang = profile.language === 'en' ? 'en' : 'ru';
  useEffect(() => {
    let alive = true;
    listIngredientCards(lang).then(
      (list) => alive && setCards(list),
      () => alive && setCards([]),
    );
    return () => {
      alive = false;
    };
  }, [lang]);

  const loadSide = (key: SideKey, id: string | null) => {
    if (!id || sides[key]?.id === id) return;
    let alive = true;
    setLoading((now) => ({ ...now, [key]: true }));
    loadDuelSide(id, profile, catalogFirst)
      .catch(() => null)
      .then((side) => {
        if (!alive) return;
        setSides((now) => ({ ...now, [key]: side }));
        setLoading((now) => ({ ...now, [key]: false }));
      });
    return () => {
      alive = false;
    };
  };
  useEffect(() => loadSide('a', ids.a), [ids.a]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => loadSide('b', ids.b), [ids.b]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = useCallback(
    (key: SideKey, id: string) =>
      setParams(
        (now) => {
          const next = new URLSearchParams(now);
          next.set(key, id);
          return next;
        },
        { replace: true, state: location.state },
      ),
    [setParams, location.state],
  );

  const { a, b } = sides;
  const duel: Duel | null = useMemo(
    () => (a && b && cards ? buildDuel(a, b, profile, cards) : null),
    [a, b, cards, profile],
  );
  return { sides, loading, duel, choose };
}
