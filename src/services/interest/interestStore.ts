/**
 * Память интересов: что человеку показали и что он с этим сделал.
 *
 * Нужна, чтобы подборки не стояли на месте. Живёт только на устройстве и своя у
 * каждого аккаунта: на сервер уходит лишь обезличенный счётчик карточек
 * (productEngagementService), а не то, кто что смотрел.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** topics — компоненты и марки, которые искали или о которых читали: `search|a:panthenol`. */
export type InterestKind = 'products' | 'articles' | 'topics';
export type InterestEvent = 'shown' | 'opened' | 'liked' | 'unliked' | 'added' | 'hidden' | 'back';

export interface Trace {
  shown: number;
  opened: number;
  /** Отложил, положил в уход — сильнее простого просмотра. */
  liked: number;
  hidden?: boolean;
  /** Сколько статьи прочитано, 0..1. */
  read?: number;
  /** Последнее событие и последний показ, секунды. */
  at: number;
  shownAt?: number;
}

export type Traces = Record<string, Trace>;
type Memory = Record<InterestKind, Traces>;

interface InterestState extends Memory {
  owner: string;
  byOwner: Record<string, Memory>;
  note: (kind: InterestKind, id: string, event: InterestEvent) => void;
  noteRead: (id: string, part: number) => void;
  setOwner: (ownerId?: string | null) => void;
  clear: () => void;
}

const GUEST = 'guest';
const KEPT = 1500;
const empty = (): Memory => ({ products: {}, articles: {}, topics: {} });
const nowSeconds = (): number => Math.floor(Date.now() / 1000);

const NEW_TRACE: Trace = { shown: 0, opened: 0, liked: 0, at: 0 };

function apply(trace: Trace, event: InterestEvent, at: number): Trace {
  const next = { ...trace, at };
  switch (event) {
    case 'shown':
      return { ...next, shown: trace.shown + 1, shownAt: at };
    case 'opened':
      return { ...next, opened: trace.opened + 1 };
    case 'liked':
      return { ...next, liked: trace.liked + 1, hidden: undefined };
    case 'added':
      return { ...next, liked: trace.liked + 2, hidden: undefined };
    case 'unliked':
      return { ...next, liked: Math.max(0, trace.liked - 1) };
    case 'hidden':
      return { ...next, hidden: true };
    case 'back':
      return { ...next, hidden: undefined };
  }
}

/** Место в хранилище не бесконечно: остаются последние события. */
function trim(traces: Traces): Traces {
  const ids = Object.keys(traces);
  if (ids.length <= KEPT) return traces;
  return Object.fromEntries(
    ids
      .sort((a, b) => traces[b].at - traces[a].at)
      .slice(0, KEPT)
      .map((id) => [id, traces[id]]),
  );
}

const write = (state: InterestState, kind: InterestKind, traces: Traces) => {
  const memory: Memory = {
    products: state.products,
    articles: state.articles,
    topics: state.topics,
    [kind]: trim(traces),
  };
  return { ...memory, byOwner: { ...state.byOwner, [state.owner]: memory } };
};

export const useInterest = create<InterestState>()(
  persist(
    (set) => ({
      ...empty(),
      owner: GUEST,
      byOwner: {},
      note: (kind, id, event) =>
        set((state) => {
          if (!id) return state;
          const trace = state[kind][id] ?? NEW_TRACE;
          return write(state, kind, {
            ...state[kind],
            [id]: apply(trace, event, nowSeconds()),
          });
        }),
      noteRead: (id, part) =>
        set((state) => {
          const trace = state.articles[id] ?? NEW_TRACE;
          const read = Math.min(1, Math.max(trace.read ?? 0, part));
          if (read === trace.read) return state;
          return write(state, 'articles', {
            ...state.articles,
            [id]: { ...trace, read, at: nowSeconds() },
          });
        }),
      setOwner: (ownerId) =>
        set((state) => {
          const owner = ownerId?.trim() || GUEST;
          return { owner, ...empty(), ...state.byOwner[owner] };
        }),
      clear: () => set({ ...empty(), byOwner: {} }),
    }),
    {
      name: 'inci-interest-v1',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ owner, products, articles, topics, byOwner }) => ({
        owner,
        products,
        articles,
        topics,
        byOwner,
      }),
    },
  ),
);
