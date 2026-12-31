import { useCallback, useEffect, useMemo, useState } from 'react';
import type { UserProfile } from '../types';
import { needsFitCheck, suitableSteps } from '../services/match/fitFirst';
import type { MatchDb } from '../services/match/productDb';
import type { ResolvedStep, RoutineSelection } from '../services/match/routineProducts';

type State = 'checking' | 'ready' | 'failed';

/**
 * Шаги ухода, которые можно показать и записать. Проверка идёт после любого действия:
 * сборки, «Пересобрать», замены, просьбы к шагу. Пока она идёт, на экране прежние шаги.
 */
export function useSuitableSteps(
  raw: ResolvedStep[],
  selection: RoutineSelection,
  db: MatchDb | null,
  profile: UserProfile,
): { steps: ResolvedStep[]; state: State; retry: () => void } {
  const needed = needsFitCheck(profile);
  const [checked, setChecked] = useState<{ from: ResolvedStep[]; steps: ResolvedStep[] } | null>(
    null,
  );
  const [failed, setFailed] = useState<ResolvedStep[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setFailed(null);
    setAttempt((n) => n + 1);
  }, []);
  // Подбор закрыли: шаги прошлой цели не должны мелькнуть в следующем.
  if (raw.length === 0 && checked) setChecked(null);

  useEffect(() => {
    if (!needed || !db || raw.length === 0) return;
    let alive = true;
    suitableSteps(raw, selection, db, profile).then(
      (steps) => alive && setChecked({ from: raw, steps }),
      () => alive && setFailed(raw),
    );
    return () => {
      alive = false;
    };
  }, [needed, raw, selection, db, profile, attempt]);

  const steps = useMemo(() => {
    if (!needed) return raw;
    // Галочка отвечает сразу, не дожидаясь проверки.
    return (checked?.steps ?? []).map((step) => ({
      ...step,
      included: Boolean(step.product && !selection.excluded.includes(step.product.i)),
    }));
  }, [needed, raw, checked, selection.excluded]);

  if (!needed || raw.length === 0) return { steps, state: 'ready', retry };
  if (failed === raw) return { steps: [], state: 'failed', retry };
  return { steps, state: checked ? 'ready' : 'checking', retry };
}
