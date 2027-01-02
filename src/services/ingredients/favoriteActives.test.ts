import { beforeEach, describe, expect, it } from 'vitest';
import { favoritesIn, useFavoriteActives } from './favoriteActives';
import { isActiveCard, listIngredientCards } from './ingredientCards';

const store = () => useFavoriteActives.getState();

describe('избранные активы', () => {
  beforeEach(() => {
    store().setOwner(null);
    store().clear();
  });

  it('сердечко ставится и снимается, новое стоит первым', async () => {
    const cards = await listIngredientCards('ru');
    const [one, two] = cards.filter(isActiveCard);
    store().toggle(one);
    store().toggle(two);
    expect(store().list.map(({ id }) => id)).toEqual([two.id, one.id]);
    store().toggle(one);
    expect(store().list.map(({ id }) => id)).toEqual([two.id]);
  }, 30_000);

  it('консервант в избранное не попадает, даже если о нём попросить', async () => {
    const cards = await listIngredientCards('ru');
    const preservative = cards.find(({ id }) => id === 'phenoxyethanol')!;
    expect(preservative).toBeTruthy();
    store().toggle(preservative);
    expect(store().list).toEqual([]);
  }, 30_000);

  it('средство находится по любому написанию актива', () => {
    const mine = [
      { id: 'sodium hyaluronate', names: ['sodium hyaluronate', 'hyaluronic acid'], addedAt: 1 },
    ];
    expect(favoritesIn({ ci: ['aqua', 'hyaluronic acid'] }, mine)).toHaveLength(1);
    expect(favoritesIn({ ci: ['aqua', 'glycerin'] }, mine)).toEqual([]);
  });

  it('у каждого аккаунта свой список', async () => {
    const [card] = (await listIngredientCards('ru')).filter(isActiveCard);
    store().toggle(card);
    store().setOwner('другой');
    expect(store().list).toEqual([]);
    store().setOwner(null);
    expect(store().list).toHaveLength(1);
  }, 30_000);
});
