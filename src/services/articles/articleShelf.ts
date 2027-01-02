/** Сохранённые статьи. Лежат на устройстве, у каждого аккаунта свои. */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface Shelf {
  /** id статьи → когда сохранили, секунды. */
  saved: Record<string, number>;
}

interface ShelfState extends Shelf {
  owner: string;
  byOwner: Record<string, Shelf>;
  toggle: (id: string) => boolean;
  setOwner: (ownerId?: string | null) => void;
  clear: () => void;
}

const GUEST = 'guest';
const empty = (): Shelf => ({ saved: {} });

const without = <T>(map: Record<string, T>, id: string): Record<string, T> => {
  const next = { ...map };
  delete next[id];
  return next;
};

export const useArticleShelf = create<ShelfState>()(
  persist(
    (set, get) => ({
      ...empty(),
      owner: GUEST,
      byOwner: {},
      toggle: (id) => {
        const { saved } = get();
        const on = !(id in saved);
        const shelf: Shelf = {
          saved: on ? { ...saved, [id]: Math.floor(Date.now() / 1000) } : without(saved, id),
        };
        set((state) => ({ ...shelf, byOwner: { ...state.byOwner, [state.owner]: shelf } }));
        return on;
      },
      setOwner: (ownerId) =>
        set((state) => {
          const owner = ownerId?.trim() || GUEST;
          return { owner, saved: state.byOwner[owner]?.saved ?? {} };
        }),
      clear: () => set({ ...empty(), byOwner: {} }),
    }),
    {
      name: 'inci-articles-v1',
      version: 2,
      // В первой версии рядом с закладками лежали заметки.
      migrate: (stored) => {
        const { owner, saved, byOwner } = stored as Pick<ShelfState, 'owner' | 'saved' | 'byOwner'>;
        const shelves = Object.entries(byOwner ?? {}).map(
          ([id, shelf]) => [id, { saved: shelf.saved ?? {} }] as const,
        );
        return { owner, saved: saved ?? {}, byOwner: Object.fromEntries(shelves) };
      },
      storage: createJSONStorage(() => localStorage),
      partialize: ({ owner, saved, byOwner }) => ({ owner, saved, byOwner }),
    },
  ),
);
