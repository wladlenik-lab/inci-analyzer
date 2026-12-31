import { useEffect, useState } from 'react';
import { useAppStore } from '../store';
import type { GoalResult } from '../services/match/goalEngine';
import { needsFitCheck, suitableFirst } from '../services/match/fitFirst';

/**
 * Выдача, в которой неподходящие человеку средства опущены. Пока верх списка сверяется,
 * `checking` просит подождать: карточки, которые прыгают под пальцем, хуже паузы.
 */
export function useSuitableFirst(results: GoalResult[]): { list: GoalResult[]; checking: boolean } {
  const profile = useAppStore((s) => s.profile);
  const needed = Boolean(profile) && needsFitCheck(profile) && results.length > 1;
  const [ready, setReady] = useState<{ from: GoalResult[]; list: GoalResult[] } | null>(null);

  useEffect(() => {
    if (!needed) return;
    let alive = true;
    suitableFirst(results, (result) => result.product, profile)
      .then((list) => alive && setReady({ from: results, list }))
      .catch(() => alive && setReady({ from: results, list: results }));
    return () => {
      alive = false;
    };
  }, [needed, results, profile]);

  if (!needed) return { list: results, checking: false };
  return ready?.from === results
    ? { list: ready.list, checking: false }
    : { list: results, checking: true };
}
