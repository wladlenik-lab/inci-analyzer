import { useMemo } from 'react';
import type { CosmeticBagItem } from '../types';
import { careDay, dateKey, heldBack, weekIndex, type Phase } from '../services/care/careDay';
import { useCareLog } from '../services/care/careLog';
import { useAppStore } from '../store';
import { useRoutinePlan } from './useRoutinePlan';

export interface PhaseSummary {
  steps: CosmeticBagItem[];
  done: number;
}

/** Утро и вечер сегодняшнего дня — те же шаги, что в разделе «Мой уход». */
export function useCareSummary(): Record<Phase, PhaseSummary> & { empty: boolean } {
  const { plan } = useRoutinePlan(null, { withUv: false });
  const items = useAppStore((s) => s.cosmeticBag);
  const goals = useAppStore(
    (s) => s.scenarios.find((card) => card.id === s.activeScenarioId)?.goals,
  );
  const days = useCareLog((s) => s.days);

  return useMemo(() => {
    const now = new Date();
    const log = days[dateKey(now)];
    const held = heldBack(plan, items);
    const summary = (phase: Phase): PhaseSummary => {
      const { steps } = careDay({
        plan,
        items,
        goals: goals ?? [],
        dayIdx: weekIndex(now),
        phase,
        held,
      });
      const marked = new Set(log?.[phase]);
      return { steps, done: steps.filter(({ id }) => marked.has(id)).length };
    };
    return {
      am: summary('am'),
      pm: summary('pm'),
      empty: !items.some((item) => !item.archived && !item.isPlaceholder),
    };
  }, [plan, items, goals, days]);
}
