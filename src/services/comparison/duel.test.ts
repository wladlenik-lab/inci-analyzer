import { beforeAll, describe, expect, it } from 'vitest';
import type { ProductType, UserProfile } from '../../types';
import { listIngredientCards } from '../ingredients/ingredientCards';
import type { IngredientCard } from '../ingredients/types';
import { analyzeProductLocally } from '../localAnalysisService';
import { buildDuel, shortName, togetherOf, type DuelSide } from './duel';

const calm = {
  language: 'ru',
  personalized: true,
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
} as unknown as UserProfile;

const BASE = 'Aqua, Glycerin, Butylene Glycol, 1,2-Hexanediol, Xanthan Gum, Carbomer';

async function side(
  id: string,
  inci: string,
  type: ProductType = 'serum',
  profile = calm,
): Promise<DuelSide> {
  return {
    id,
    name: id,
    analysis: await analyzeProductLocally(inci, type, type, profile, id),
  };
}

describe('дуэль двух средств', () => {
  let cards: IngredientCard[];
  beforeAll(async () => {
    cards = await listIngredientCards('ru');
  }, 30_000);

  it('аллергия решает раньше всего остального', async () => {
    const profile = { ...calm, allergies: ['Отдушка'] };
    const strong = await side(
      'с отдушкой',
      'Aqua, Niacinamide, Panthenol, Ceramide NP, Sodium Hyaluronate, Parfum',
      'serum',
      profile,
    );
    const plain = await side('простая', BASE, 'serum', profile);
    const duel = buildDuel(strong, plain, profile, cards);
    expect(duel).toMatchObject({ outcome: 'winner', winner: 'b' });
    expect(duel.reasons[0]).toEqual({ kind: 'fit' });
  });

  it('цель из анкеты перевешивает, и причина названа', async () => {
    const profile = { ...calm, concerns: ['acne'] } as UserProfile;
    const bha = await side('bha', `${BASE}, Salicylic Acid, Niacinamide, Zinc PCA`);
    const plain = await side('простая', `${BASE}, Panthenol`);
    const duel = buildDuel(plain, bha, profile, cards);
    expect(duel.winner).toBe('b');
    expect(duel.reasons.map(({ kind }) => kind)).toContain('goals');
    expect(duel.goals[0].mine).toBe(true);
  });

  it('одинаковый состав не превращается в победу одного', async () => {
    const duel = buildDuel(await side('раз', BASE), await side('два', BASE), calm, cards);
    expect(duel).toMatchObject({ outcome: 'same', winner: null, reasons: [], overlap: 100 });
  });

  it('умывалку и сыворотку не сталкивает', async () => {
    const wash = await side('гель', 'Aqua, Coco-Glucoside, Glycerin, Citric Acid', 'cleanser');
    const serum = await side('сыворотка', `${BASE}, Niacinamide`);
    expect(buildDuel(wash, serum, calm, cards)).toMatchObject({
      outcome: 'different',
      winner: null,
    });
  });

  it('активы делятся на общие и свои', async () => {
    const a = await side('a', `${BASE}, Niacinamide, Retinol`);
    const b = await side('b', `${BASE}, Niacinamide, Panthenol`);
    const { shared, only } = buildDuel(a, b, calm, cards);
    expect(shared.map(({ id }) => id)).toContain('niacinamide');
    expect(only.a.map(({ id }) => id)).toContain('retinol');
    expect(only.b.map(({ id }) => id)).toContain('panthenol');
  });

  it('вместе: две кислоты, два ретиноида и их пара не в один вечер', () => {
    expect(togetherOf(['aha'], ['bha'])).toBe('acids');
    expect(togetherOf(['retinoid'], ['retinoid'])).toBe('retinoids');
    expect(togetherOf(['retinoid'], ['aha'])).toBe('apart');
    expect(togetherOf(['benzoyl_peroxide'], ['retinoid'])).toBe('apart');
    expect(togetherOf(['niacinamide'], ['retinoid'])).toBe('fine');
  });

  it('у одной марки подписью служит название, у разных марка', () => {
    const of = (name: string, brand: string) => ({ name, brand }) as DuelSide;
    expect(shortName(of('Крем', 'CeraVe'), of('Гель', 'COSRX'))).toBe('CeraVe');
    expect(shortName(of('Крем', 'CeraVe'), of('Гель', 'CeraVe'))).toBe('Крем');
  });
});
