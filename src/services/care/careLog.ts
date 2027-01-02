/** Отметки «сделано». Хранятся только на этом устройстве: для облака нужна своя таблица. */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Phase } from './careDay';

type DayLog = Partial<Record<Phase, string[]>>;

interface OwnerLog {
  days: Record<string, DayLog>;
}

interface CareLogState extends OwnerLog {
  owner: string;
  /** У каждого аккаунта свой журнал: следующий вошедший чужих отметок не видит. */
  byOwner: Record<string, OwnerLog>;
  toggleStep: (day: string, phase: Phase, itemId: string) => void;
  setOwner: (ownerId?: string | null) => void;
  clear: () => void;
}

const GUEST = 'guest';
const EMPTY: OwnerLog = { days: {} };
const KEPT_DAYS = 60;

const lastDays = (days: Record<string, DayLog>): Record<string, DayLog> =>
  Object.fromEntries(
    Object.entries(days)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, KEPT_DAYS),
  );

const change = (state: CareLogState, next: Partial<OwnerLog>) => {
  const log = { days: state.days, ...next };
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
