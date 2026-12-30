/**
 * Отметки «сделано» и подтверждённые этикетки. Хранятся только на этом устройстве:
 * для облака понадобилась бы своя таблица.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { CosmeticBagItem } from '../../types';
import type { Phase } from './careDay';

type DayLog = Partial<Record<Phase, string[]>>;

interface OwnerLog {
  days: Record<string, DayLog>;
  /** id средства → что человек проверил и не нашёл на этикетке. */
  checkedLabels: Record<string, string[]>;
}

interface CareLogState extends OwnerLog {
  owner: string;
  /** У каждого аккаунта свой журнал: следующий вошедший чужих отметок не видит. */
  byOwner: Record<string, OwnerLog>;
  toggleStep: (day: string, phase: Phase, itemId: string) => void;
  confirmLabel: (itemId: string, checked: string[]) => void;
  setOwner: (ownerId?: string | null) => void;
  clear: () => void;
}

const GUEST = 'guest';
const EMPTY: OwnerLog = { days: {}, checkedLabels: {} };
const KEPT_DAYS = 60;

const lastDays = (days: Record<string, DayLog>): Record<string, DayLog> =>
  Object.fromEntries(
    Object.entries(days)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, KEPT_DAYS),
  );

const change = (state: CareLogState, next: Partial<OwnerLog>) => {
  const log = { days: state.days, checkedLabels: state.checkedLabels, ...next };
  return { ...log, byOwner: { ...state.byOwner, [state.owner]: log } };
};

export const useCareLog = create<CareLogState>()(
  persist(
    (set) => ({
      ...EMPTY,
      owner: GUEST,
      byOwner: {},
      toggleStep: (day, phase, itemId) =>
        set((state) => {
          const done = state.days[day]?.[phase] ?? [];
          const next = done.includes(itemId)
            ? done.filter((id) => id !== itemId)
            : [...done, itemId];
          return change(state, {
            days: lastDays({ ...state.days, [day]: { ...state.days[day], [phase]: next } }),
          });
        }),
      confirmLabel: (itemId, checked) =>
        set((state) =>
          change(state, { checkedLabels: { ...state.checkedLabels, [itemId]: [...checked] } }),
        ),
      setOwner: (ownerId) =>
        set((state) => {
          const owner = ownerId?.trim() || GUEST;
          return { owner, ...EMPTY, ...state.byOwner[owner] };
        }),
      clear: () => set({ ...EMPTY, byOwner: {} }),
    }),
    {
      name: 'inci-care-log',
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

/** Отметка о том, что на этикетке искали и ретиноиды. */
const RETINOIDS_CHECKED = '#retinoids';

/** С чем нужно сверить этикетку этому человеку. */
export const labelChecks = (
  allergies: readonly string[] | undefined,
  pregnancy: boolean,
): string[] => (pregnancy ? [...(allergies ?? []), RETINOIDS_CHECKED] : [...(allergies ?? [])]);

/**
 * Этикетку сверяли с тем, что было важно тогда. Появилась новая аллергия — подтверждение
 * больше ничего не значит, и средство снова ждёт проверки.
 */
export function withCheckedLabels(
  items: CosmeticBagItem[],
  checkedLabels: Record<string, string[]>,
  /** Что проверить нужно сейчас, см. `labelChecks`. */
  needed: readonly string[],
): CosmeticBagItem[] {
  if (needed.length === 0) return items;
  return items.map((item) => {
    const checked = checkedLabels[item.id];
    return item.compositionComplete === false &&
      checked &&
      needed.every((name) => checked.includes(name))
      ? { ...item, compositionComplete: true }
      : item;
  });
}
