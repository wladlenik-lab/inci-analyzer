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
  buildRoutinePicks,
  matchProductType,
  matchShelfForProductType,
  phaseToTimeOfDay,
  recommendForSlot,
  toBagItem,
  type RoutineBuildResult,
} from './routineBuilder';
import type { MatchDb } from './productDb';
import type { MatchProduct, MatchProfileContext } from './types';
import type { CosmeticGoal } from '../../types';
import { faceFixture, MATCH_NOW } from '../../test/matchFixtures';
import { DEFAULT_FACE_INTENT, FACE_GOALS } from './faceTypes';
const options = {
  now: MATCH_NOW,
  includeOptional: true,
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

function pickFor(res: RoutineBuildResult, type: string, phase?: 'am' | 'pm') {
  return res.picks.find(
    (p) => p.productType === type && (phase === undefined || p.phases.includes(phase)),
  );
}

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

describe('buildRoutinePicks — per-phase active requirements are preserved', () => {
  const antiaging: CosmeticGoal[] = ['antiaging'];

  it('keeps AM vitamin-C and PM retinoid serums as distinct picks', () => {
    const res = buildRoutinePicks(db, antiaging, profile, options);
    const am = pickFor(res, 'serum', 'am');
    const pm = pickFor(res, 'serum', 'pm');
    expect(am).toBeTruthy();
    expect(pm).toBeTruthy();
    expect(am!.product?.i).toBe('t:vitc');
    expect(pm!.product?.i).toBe('t:retinol');
    // Разные продукты — вечерний ретиноид не «проглатывается» утренним витамином C.
    expect(am!.product?.i).not.toBe(pm!.product?.i);
  });

  it('does not reuse the same product across two steps', () => {
    const res = buildRoutinePicks(db, antiaging, profile, options);
    const ids = res.picks.map((p) => p.product?.i).filter(Boolean) as string[];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('collapses base steps (no actives) into one pick spanning AM+PM', () => {
    const res = buildRoutinePicks(db, ['hydration'], profile, options);
    const cleansers = res.picks.filter((p) => p.productType === 'cleanser');
    expect(cleansers).toHaveLength(1);
    expect(cleansers[0].phases.sort()).toEqual(['am', 'pm']);
  });

  it('fills eye_cream only with an eye-flagged product, never a general cream', () => {
    const res = buildRoutinePicks(db, antiaging, profile, options);
    const eye = pickFor(res, 'eye_cream');
    expect(eye).toBeTruthy();
    expect(eye!.product?.i).toBe('t:eye');
    expect(eye!.product?.i).not.toBe('t:cream');
  });

  it('leaves eye_cream unfilled when no eye-area product exists (no relabeling)', () => {
    const noEye = buildIndexes(db.products.filter((p) => p.i !== 't:eye'));
    const res = buildRoutinePicks(noEye, antiaging, profile, options);
    const eye = pickFor(res, 'eye_cream');
    expect(eye).toBeTruthy();
    expect(eye!.product).toBeNull();
  });

  it('reports a required active step as unmet when nothing matches (no wrong fill)', () => {
    // Убираем ретиноидную сыворотку → вечерний anti-aging serum нечем закрыть.
    const noRetinoid = buildIndexes(db.products.filter((p) => p.i !== 't:retinol'));
    const res = buildRoutinePicks(noRetinoid, antiaging, profile, options);
    const pm = pickFor(res, 'serum', 'pm');
    expect(pm!.product).toBeNull();
    expect(res.unmet).toContain('serum');
    // Утренний витамин C при этом остаётся закрытым своим продуктом.
    expect(pickFor(res, 'serum', 'am')!.product?.i).toBe('t:vitc');
  });

  it('hard-excludes an allergen and surfaces the step as unmet', () => {
    const only = buildIndexes([prod({ i: 't:niac2', c: ['serum'], ci: ['aqua', 'niacinamide'] })]);
    const res = buildRoutinePicks(only, ['acne'], { ...profile, allergies: ['Niacinamide'] });
    const serum = res.picks.find((p) => p.productType === 'serum');
    expect(serum?.product).toBeNull();
    expect(res.unmet).toContain('serum');
  });

  it('accepts one anyOf alternative without requiring every listed active', () => {
    const onlyNiacinamide = buildIndexes([
      faceFixture(prod({ i: 't:only-nia', c: ['serum'], ci: ['aqua', 'niacinamide'] })),
    ]);
    const res = buildRoutinePicks(onlyNiacinamide, ['brightening'], profile, options);
    expect(pickFor(res, 'serum', 'pm')?.product?.i).toBe('t:only-nia');
  });

  it('does not fill an allOf combination with only one required active', () => {
    const onlyHyaluronic = buildIndexes([
      faceFixture(prod({ i: 't:only-ha', c: ['serum'], ci: ['aqua', 'hyaluronic acid'] })),
    ]);
    const incomplete = buildRoutinePicks(onlyHyaluronic, ['hydration'], profile, options);
    expect(pickFor(incomplete, 'serum', 'am')?.product).toBeNull();

    const completeDb = buildIndexes([
      faceFixture(
        prod({
          i: 't:ha-b5',
          c: ['serum'],
          ci: ['aqua', 'hyaluronic acid', 'panthenol'],
        }),
      ),
    ]);
    const complete = buildRoutinePicks(completeDb, ['hydration'], profile, options);
    expect(pickFor(complete, 'serum', 'am')?.product?.i).toBe('t:ha-b5');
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

/**
 * Живой каталог, а не фикстуры: именно на нём рутина молчала.
 *
 * До 07.10.2026 лицевой шаг искал средства только среди курастных карточек
 * (`p.face`) и требовал точного совпадения цели с `face.support`. Замер:
 * при любой из 9 целей закрывалось 3 шага из 5–6, шаг «сыворотка» не
 * закрывался НИ ПРИ ОДНОЙ цели, «крем для глаз» — никогда. Человек видел
 * «не найдено» при 1423 карточках в базе.
 */
import { readFileSync } from 'node:fs';
import { normalizeProductCategories } from './productsCompile';
import { mergeCuratedProducts } from './curatedCatalog';

const live = JSON.parse(readFileSync('src/data/products-compiled.json', 'utf8')) as MatchProduct[];
const liveCurated = JSON.parse(
  readFileSync('src/data/match-curated-compiled.json', 'utf8'),
) as MatchProduct[];
const liveDb = buildIndexes(
  mergeCuratedProducts(live, liveCurated).map(normalizeProductCategories),
);

const ALL_GOALS: CosmeticGoal[] = [
  'hydration',
  'acne',
  'brightening',
  'antiaging',
  'barrier_repair',
  'soothing',
  'even_tone',
  'pore_minimizing',
  'firming',
];

describe('buildRoutinePicks — живой каталог (регрессия пустой рутины)', () => {
  it('каталог достаточно большой, чтобы тест что-то значил', () => {
    expect(liveDb.products.length).toBeGreaterThan(1000);
    // Пул курастных карточек заведомо меньше числа шагов — иначе тест ниже
    // не доказывал бы, что поиск идёт по всему каталогу.
    expect(liveDb.products.filter((p) => p.face).length).toBeLessThan(20);
  });

  it('шаг «сыворотка» закрывается при каждой цели', () => {
    const emptySerum: string[] = [];
    for (const goal of ALL_GOALS) {
      const res = buildRoutinePicks(liveDb, [goal], profile);
      const serumSteps = res.picks.filter((p) => p.productType === 'serum');
      expect(serumSteps.length, `цель ${goal}: шагов сыворотки нет вовсе`).toBeGreaterThan(0);
      if (!serumSteps.some((s) => s.product)) emptySerum.push(goal);
    }
    expect(emptySerum, `цели без сыворотки: ${emptySerum.join(', ')}`).toEqual([]);
  });

  it('ни одна цель не оставляет обязательный шаг пустым при полном каталоге', () => {
    const unmetByGoal = new Map<string, string[]>();
    for (const goal of ALL_GOALS) {
      const res = buildRoutinePicks(liveDb, [goal], profile);
      const filled = res.picks.filter((p) => p.product).length;
      // Раньше было ровно 3 на каждой цели; теперь — весь список шагов.
      if (res.unmet.length > 0) unmetByGoal.set(goal, res.unmet);
      expect(filled, `цель ${goal}: закрыто ${filled} из ${res.picks.length}`).toBe(
        res.picks.length,
      );
    }
    expect([...unmetByGoal.entries()], 'unmet-шаги').toEqual([]);
  });

  it('подбор косметички предлагает альтернативы, а не единственную карточку', () => {
    // Смысл whole-catalog поиска: у шага есть чем заменить первый ответ.
    const res = buildRoutinePicks(liveDb, ['hydration'], profile, {
      ...options,
      alternateLimit: 5,
    });
    const serum = res.picks.find((p) => p.productType === 'serum');
    expect(serum?.alternates.length).toBeGreaterThan(0);
  });
});
