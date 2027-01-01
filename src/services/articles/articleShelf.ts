/** Сохранённые статьи и заметки к ним. Лежат на устройстве, у каждого аккаунта свои. */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface Shelf {
  /** id статьи → когда сохранили, секунды. */
  saved: Record<string, number>;
  notes: Record<string, string>;
}

interface ShelfState extends Shelf {
  owner: string;
  byOwner: Record<string, Shelf>;
  toggle: (id: string) => boolean;
  setNote: (id: string, text: string) => void;
  setOwner: (ownerId?: string | null) => void;
  clear: () => void;
}

const GUEST = 'guest';
export const NOTE_LIMIT = 1000;
const empty = (): Shelf => ({ saved: {}, notes: {} });

const without = <T>(map: Record<string, T>, id: string): Record<string, T> => {
  const next = { ...map };
  delete next[id];
  return next;
};

export const useArticleShelf = create<ShelfState>()(
  persist(
    (set, get) => {
      const change = (patch: Partial<Shelf>) =>
        set((state) => {
          const shelf = { saved: state.saved, notes: state.notes, ...patch };
          return { ...shelf, byOwner: { ...state.byOwner, [state.owner]: shelf } };
        });
      return {
        ...empty(),
        owner: GUEST,
        byOwner: {},
        toggle: (id) => {
          const { saved } = get();
          const on = !(id in saved);
          change({
            saved: on ? { ...saved, [id]: Math.floor(Date.now() / 1000) } : without(saved, id),
          });
          return on;
        },
        setNote: (id, text) => {
          const note = text.trim().slice(0, NOTE_LIMIT);
          const { notes, saved } = get();
          change({
            notes: note ? { ...notes, [id]: note } : without(notes, id),
            // Заметка без статьи потерялась бы: пометили — значит, сохранили.
            ...(note && !(id in saved)
              ? { saved: { ...saved, [id]: Math.floor(Date.now() / 1000) } }
              : {}),
          });
        },
        setOwner: (ownerId) =>
          set((state) => {
            const owner = ownerId?.trim() || GUEST;
            return { owner, ...empty(), ...state.byOwner[owner] };
          }),
        clear: () => set({ ...empty(), byOwner: {} }),
      };
    },
    {
      name: 'inci-articles-v1',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ owner, saved, notes, byOwner }) => ({ owner, saved, notes, byOwner }),
    },
  ),
);
