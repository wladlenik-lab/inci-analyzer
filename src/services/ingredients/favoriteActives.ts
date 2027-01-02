/**
 * Избранные активы: сердечко на карточке компонента. По ним фильтруют подбор, топы,
 * «Хочу» и полку, и они же ведут подборку «Для вас». Консерванты и загустители сюда
 * не попадают: сердечко есть только у компонентов, которые что-то делают с кожей.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { MatchProduct } from '../match/types';
import { isKeyActive } from './ingredientCards';
import type { IngredientCard } from './types';

export interface FavoriteActive {
  /** Ключ карточки, он же INCI-имя. */
  id: string;
  /** Все написания на этикетках: гиалуронат натрия бывает под десятью именами. */
  names: string[];
  addedAt: number;
}

interface FavoriteActivesState {
  owner: string;
  byOwner: Record<string, FavoriteActive[]>;
  list: FavoriteActive[];
  toggle: (card: IngredientCard) => void;
  setOwner: (ownerId?: string | null) => void;
  clear: () => void;
}

const GUEST = 'guest';

export const useFavoriteActives = create<FavoriteActivesState>()(
  persist(
    (set) => ({
      owner: GUEST,
      byOwner: {},
      list: [],
      toggle: (card) =>
        set((state) => {
          const there = state.list.some(({ id }) => id === card.id);
          if (!there && !isKeyActive(card)) return state;
          const list = there
            ? state.list.filter(({ id }) => id !== card.id)
            : [{ id: card.id, names: card.names, addedAt: Date.now() }, ...state.list];
          return { list, byOwner: { ...state.byOwner, [state.owner]: list } };
        }),
      setOwner: (ownerId) =>
        set((state) => {
          const owner = ownerId?.trim() || GUEST;
          return { owner, list: state.byOwner[owner] ?? [] };
        }),
      clear: () => set({ list: [], byOwner: {} }),
    }),
    {
      name: 'inci-favorite-actives',
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

/** Какие избранные активы есть в средстве. */
export const favoritesIn = (
  product: Pick<MatchProduct, 'ci'>,
  favorites: readonly FavoriteActive[],
): FavoriteActive[] =>
  favorites.filter(({ names }) => product.ci.some((name) => names.includes(name)));
