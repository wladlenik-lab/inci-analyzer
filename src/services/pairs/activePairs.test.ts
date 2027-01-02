import { beforeAll, describe, expect, it } from 'vitest';
import { translations } from '../../i18n';
import { listIngredientCards } from '../ingredients/ingredientCards';
import type { IngredientCard } from '../ingredients/types';
import { pairable, pairOf, POPULAR } from './activePairs';

describe('что с чем', () => {
  let byId: Map<string, IngredientCard>;
  let active: IngredientCard[];
  beforeAll(async () => {
    active = pairable(await listIngredientCards('ru'));
    byId = new Map(active.map((card) => [card.id, card]));
  }, 30_000);
  const pair = (a: string, b: string) => pairOf(byId.get(a)!, byId.get(b)!);

  it('каждый актив из быстрых кнопок есть в справочнике', () => {
    expect(POPULAR.filter((id) => !byId.has(id))).toEqual([]);
  });

  it('консерванты и загустители в выбор не попадают', () => {
    for (const id of ['phenoxyethanol', 'carbomer', 'xanthan gum', 'aqua'])
      expect(byId.has(id), id).toBe(false);
  });

  it('ретинол и кислота идут по разным вечерам', () => {
    expect(pair('retinol', 'glycolic acid')).toMatchObject({
      verdict: 'apart',
      split: { kind: 'evenings' },
    });
  });

  it('витамин C утром, ретинол вечером, в каком порядке ни спроси', () => {
    const split = { kind: 'day', am: 'ascorbic acid', pm: 'retinol' };
    expect(pair('retinol', 'ascorbic acid').split).toEqual(split);
    expect(pair('ascorbic acid', 'retinol').split).toEqual(split);
  });

  it('ниацинамид усиливает ретинол и наносится раньше', () => {
    expect(pair('retinol', 'niacinamide')).toMatchObject({
      verdict: 'boost',
      first: 'niacinamide',
    });
  });

  it('про незнакомую пару отвечает спокойно, а не пугает', () => {
    expect(pair('acetyl hexapeptide-8', 'niacinamide').verdict).toBe('ok');
  });

  it('у каждого ответа есть текст на двух языках', () => {
    const keys = new Set<string>();
    for (const a of active) for (const b of active) keys.add(pairOf(a, b).why);
    for (const lang of ['ru', 'en'] as const) {
      const why = (translations[lang] as unknown as { pairs: { why: Record<string, string> } })
        .pairs.why;
      expect([...keys].filter((key) => !why[key])).toEqual([]);
    }
  });
});
