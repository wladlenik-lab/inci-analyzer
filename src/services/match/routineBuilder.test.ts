/**
 * routineBuilder.test.ts — pure routine-pick assembly + Match→Cosmetic-Bag bridge.
 *
 * Проверяет честность рутины: утренний и вечерний актив-шаги НЕ схлопываются,
 * незакрытый обязательный актив попадает в unmet, слот eye_cream не заполняется
 * обычным кремом, а recommendForSlot делит критерий активов с наставником.
 */
import { describe, expect, it } from 'vitest';
import { buildIndexes } from './productDb';
import {
  rankForStep,
  matchProductType,
  matchShelfForProductType,
  phaseToTimeOfDay,
  recommendForSlot,
  toBagItem,
} from './routineBuilder';
import type { MatchDb } from './productDb';
import type { MatchProduct, MatchProfileContext } from './types';
import type { ProductType } from '../../types';
import { faceFixture, MATCH_NOW } from '../../test/matchFixtures';
import { DEFAULT_FACE_INTENT, FACE_GOALS } from './faceTypes';
const options = {
  now: MATCH_NOW,
  faceIntent: { ...DEFAULT_FACE_INTENT, reactive: 'no' as const, activeConfirmed: true },
};

const profile: MatchProfileContext = {
  pregnancy: false,
  sensitivity: 'low',
  strictMode: false,
  concerns: [],
  allergies: [],
};

function prod(over: Partial<MatchProduct>): MatchProduct {
  return {
    i: 't:x',
    b: 'TestLab',
    n: 'Product',
    c: ['serum'],
    ci: [],
    tr: [],
    t: 1,
    img: '',
    q: 80,
    pop: 60,
    src: 'seed',
    ...over,
  };
}

const db: MatchDb = buildIndexes(
  [
    prod({ i: 't:clean', c: ['cleanser'], n: 'Gentle Cleanser', ci: ['aqua', 'glycerin'] }),
    prod({ i: 't:bha-clean', c: ['cleanser'], n: 'BHA Cleanser', ci: ['aqua', 'salicylic acid'] }),
    prod({ i: 't:vitc', c: ['serum'], n: 'Vitamin C Serum', ci: ['aqua', 'ascorbic acid'] }),
    prod({ i: 't:retinol', c: ['serum'], n: 'Retinol Serum', ci: ['aqua', 'retinol'] }),
    prod({ i: 't:niac', c: ['serum'], n: 'Niacinamide Serum', ci: ['aqua', 'niacinamide'] }),
    prod({ i: 't:cream', c: ['cream'], n: 'Barrier Cream', ci: ['aqua', 'ceramide np'] }),
    prod({ i: 't:eye', c: ['cream'], eye: 1, n: 'Eye Contour Cream', ci: ['aqua', 'peptide'] }),
    prod({ i: 't:spf', c: ['spf'], n: 'Daily SPF', ci: ['aqua', 'zinc oxide'], spf: 50 }),
    prod({
      i: 't:shamp',
      c: ['hair'],
      hc: 'shampoo',
      n: 'ZPT Shampoo',
      ci: ['aqua', 'zinc pyrithione'],
    }),
  ].map((p) => (p.c.includes('hair') ? p : faceFixture(p, {}, [...FACE_GOALS]))),
);

describe('matchProductType', () => {
  it('maps hair products by sub-type, falling back to other', () => {
    expect(matchProductType(prod({ c: ['hair'], hc: 'shampoo' }))).toBe('shampoo');
    expect(matchProductType(prod({ c: ['hair'] }))).toBe('other');
  });
  it('prefers the highest-priority face category', () => {
    expect(matchProductType(prod({ c: ['spf', 'cream'] }))).toBe('spf');
    expect(matchProductType(prod({ c: ['serum'] }))).toBe('serum');
  });
  it('types an eye-flagged cream as eye_cream, but a plain cream stays cream', () => {
    expect(matchProductType(prod({ c: ['cream'], eye: 1, n: 'Eye Contour Cream' }))).toBe(
      'eye_cream',
    );
    expect(matchProductType(prod({ c: ['cream'], n: 'Daily Moisturizer' }))).toBe('cream');
  });
  it('types dedicated peeling gels, gommages, peeling solutions and enzyme powders as exfoliant without hijacking cleansers, toners, pads or sheet masks', () => {
    expect(matchProductType(prod({ c: ['mask', 'cleanser'], n: 'DIVE IN Peeling Gel' }))).toBe(
      'exfoliant',
    );
    expect(matchProductType(prod({ c: ['mask'], n: 'Low pH Goodnight Soft Peeling Gel' }))).toBe(
      'exfoliant',
    );
    expect(
      matchProductType(prod({ c: ['mask'], n: 'Пилинг-скатка Renew glow skin peeling THE U' })),
    ).toBe('exfoliant');
    expect(matchProductType(prod({ c: ['mask'], n: 'AHA 30% + BHA 2% Peeling Solution' }))).toBe(
      'exfoliant',
    );
    expect(matchProductType(prod({ c: ['mask'], n: 'Purifying Enzyme Powder Peeling' }))).toBe(
      'exfoliant',
    );
    expect(matchProductType(prod({ c: ['serum'], n: "Gommage visage Booster d'éclat" }))).toBe(
      'exfoliant',
    );
    // Negative guards: combined or non-exfoliant formats keep their primary step
    expect(
      matchProductType(prod({ c: ['mask', 'cleanser'], n: 'Anti Pickel Peeling Cleanser' })),
    ).toBe('cleanser');
    expect(
      matchProductType(
        prod({ c: ['mask', 'cleanser'], n: 'Birch Juice Moisturizing Peeling Cleansing Oil' }),
      ),
    ).toBe('cleanser');
    expect(
      matchProductType(prod({ c: ['mask', 'toner'], n: '5% Pure Glycolic Acid Peeling Toner' })),
    ).toBe('toner');
    expect(matchProductType(prod({ c: ['pads'], n: 'Heartleaf BHA Peeling Pad' }))).toBe('pads');
    expect(matchProductType(prod({ c: ['mask'], n: 'AHA Peeling Tuchmaske' }))).toBe('mask');
    expect(matchProductType(prod({ c: ['exfoliant'], n: 'Peeling gruboziarnisty' }))).toBe(
      'exfoliant',
    );
    expect(matchProductType(prod({ c: ['exfoliant', 'serum'], n: 'Пилинг-сыворотка' }))).toBe(
      'exfoliant',
    );
    expect(matchShelfForProductType('exfoliant')).toEqual({ cat: 'exfoliant' });
  });
});

describe('phaseToTimeOfDay', () => {
  it('preserves the routine phase instead of flattening to both', () => {
    expect(phaseToTimeOfDay(['am'])).toBe('am');
    expect(phaseToTimeOfDay(['pm'])).toBe('pm');
    expect(phaseToTimeOfDay(['am', 'pm'])).toBe('both');
    expect(phaseToTimeOfDay([])).toBe('both');
  });
});

describe('toBagItem', () => {
  it('produces a catalog-backed CosmeticBagItem with positioned ingredients', () => {
    const item = toBagItem(prod({ i: 't:vitc', ci: ['aqua', 'ascorbic acid'] }), 'serum', 'pm');
    expect(item.isFromCatalog).toBe(true);
    expect(item.catalogProductId).toBe('t:vitc');
    expect(item.productType).toBe('serum');
    expect(item.rawComposition).toBe('Aqua, Ascorbic acid');
    expect(item.ingredients.map((i) => i.position)).toEqual([0, 1]);
  });

  it('flags catalog composition as NOT a verified full label', () => {
    const item = toBagItem(prod({ i: 't:vitc', ci: ['aqua', 'ascorbic acid'] }), 'serum', 'pm');
    expect(item.compositionComplete).toBe(false);
  });
});

describe('rankForStep — шаг закрывает только то, что ему подходит', () => {
  const rank = (
    from: MatchDb,
    type: ProductType,
    actives: string[] = [],
    person = profile,
    mode: 'anyOf' | 'allOf' = 'anyOf',
  ) => rankForStep(from, type, actives, person, options, [], mode).map(({ i }) => i);

  it('крем для глаз — только средство для глаз, обычный крем им не становится', () => {
    expect(rank(db, 'eye_cream')).toEqual(['t:eye']);
    expect(rank(buildIndexes(db.products.filter((p) => p.i !== 't:eye')), 'eye_cream')).toEqual([]);
  });

  it('нет средства с нужным активом — ответ пустой, а не что попало', () => {
    expect(rank(db, 'serum', ['retinol', 'tretinoin'])).toEqual(['t:retinol']);
    const without = buildIndexes(db.products.filter((p) => p.i !== 't:retinol'));
    expect(rank(without, 'serum', ['retinol', 'tretinoin'])).toEqual([]);
  });

  it('аллерген не проходит', () => {
    const allergic = { ...profile, allergies: ['Niacinamide'] };
    expect(rank(db, 'serum', ['niacinamide'], allergic)).toEqual([]);
  });

  it('«любой из» хватает одного актива, «все» требуют всех', () => {
    expect(rank(db, 'serum', ['niacinamide', 'arbutin'])).toEqual(['t:niac']);
    const two = buildIndexes([
      faceFixture(prod({ i: 't:only-ha', ci: ['aqua', 'hyaluronic acid'] })),
      faceFixture(prod({ i: 't:ha-b5', ci: ['aqua', 'hyaluronic acid', 'panthenol'] })),
    ]);
    expect(rank(two, 'serum', ['hyaluronic acid', 'panthenol'], profile, 'allOf')).toEqual([
      't:ha-b5',
    ]);
  });
});

describe('recommendForSlot — shares the mentor active semantics', () => {
  it('filters by the slot wanted active tag', () => {
    const retinoid = recommendForSlot(db, 'serum', ['retinoid'], profile, options);
    expect(retinoid.map((p) => p.i)).toContain('t:retinol');
    expect(retinoid.some((p) => p.i === 't:vitc')).toBe(false);

    const niac = recommendForSlot(db, 'serum', ['niacinamide'], profile, options);
    expect(niac[0]?.i).toBe('t:niac');
  });

  it('returns all candidates when the slot has no active requirement', () => {
    const all = recommendForSlot(db, 'serum', [], profile, options);
    expect(all.map((p) => p.i).sort()).toEqual(['t:niac', 't:retinol', 't:vitc']);
  });

  it('respects allergies', () => {
    const allergic = recommendForSlot(db, 'serum', ['niacinamide'], {
      ...profile,
      allergies: ['Niacinamide'],
    });
    expect(allergic.some((p) => p.i === 't:niac')).toBe(false);
  });

  it('only recommends eye-area products for an eye_cream slot', () => {
    const recs = recommendForSlot(db, 'eye_cream', [], profile, options);
    expect(recs.map((p) => p.i)).toEqual(['t:eye']);
  });
});
