import { useEffect, useState } from 'react';
import { useAppStore } from '../store';
import type { GoalResult } from '../services/match/goalEngine';
import { advisableOnly, needsFitCheck } from '../services/match/fitFirst';

const NONE: GoalResult[] = [];

/**
 * «Вам может подойти», «похожие», «в пару»: только средства, которые этому человеку
 * подходят. Пока проверяем или проверить не вышло, блока просто нет.
 */
export function useAdvisable(results: GoalResult[], limit: number): GoalResult[] {
  const profile = useAppStore((s) => s.profile);
  const needed = Boolean(profile) && needsFitCheck(profile) && results.length > 0;
  const [ready, setReady] = useState<{ from: GoalResult[]; list: GoalResult[] } | null>(null);

  useEffect(() => {
    if (!needed) return;
    let alive = true;
    advisableOnly(results, (result) => result.product, profile, limit).then(
      (list) => alive && setReady({ from: results, list }),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [needed, results, profile, limit]);

  if (!needed) return results.length > limit ? results.slice(0, limit) : results;
  return ready?.from === results ? ready.list : NONE;
}
