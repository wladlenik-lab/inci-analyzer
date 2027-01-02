import { useMemo } from 'react';
import type { CosmeticBagItem } from '../types';
import {
  careDay,
  dateKey,
  heldBack,
  streakOf,
  weekDates,
  weekIndex,
  type Phase,
} from '../services/care/careDay';
import { useCareLog } from '../services/care/careLog';
import { useAppStore } from '../store';
import { useRoutinePlan } from './useRoutinePlan';

export interface PhaseSummary {
  steps: CosmeticBagItem[];
  /** id отмеченных сегодня шагов. */
  marked: ReadonlySet<string>;
  done: number;
}

export interface CareSummary extends Record<Phase, PhaseSummary> {
  empty: boolean;
  /** Понедельник–воскресенье: был ли в этот день уход. */
  week: boolean[];
  /** Дней подряд, считая сегодня или вчера. */
  streak: number;
}

/** Утро и вечер сегодняшнего дня — те же шаги, что в разделе «Мой уход». */
export function useCareSummary(): CareSummary {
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
      return { steps, marked, done: steps.filter(({ id }) => marked.has(id)).length };
    };
    const known = new Set(items.map(({ id }) => id));
    const cared = (key: string) =>
      [...(days[key]?.am ?? []), ...(days[key]?.pm ?? [])].some((id) => known.has(id));
    return {
      am: summary('am'),
      pm: summary('pm'),
      empty: !items.some((item) => !item.archived && !item.isPlaceholder),
      week: weekDates(now).map((date) => cared(dateKey(date))),
      streak: streakOf(now, cared),
    };
  }, [plan, items, goals, days]);
}
