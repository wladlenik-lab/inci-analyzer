import { describe, expect, it } from 'vitest';
import { faceFixture, MATCH_NOW, MATCH_SOURCE } from '../../test/matchFixtures';
import { DEFAULT_FACE_INTENT, FACE_GOALS, type FaceIntent, type CuratedCatalog } from './faceTypes';
import {
  rankFaceProducts,
  popularityPoints,
  faceIntentFromProfile,
  pricePer100,
} from './faceRanking';
import { compileCuratedCatalog, resolveCatalogSources } from './curatedCatalog';
import { toBagItem, recommendForSlot } from './routineBuilder';
import { buildIndexes } from './productDb';
import sourceCatalog from '../../../data/match-curated-products.json';
import baseline from '../../../data/match-ranking-baseline.json';
import type { MatchProfileContext } from './types';

const profile: MatchProfileContext = {
  pregnancy: false,
  sensitivity: 'low',
  strictMode: false,
  allergies: [],
};
const ready: FaceIntent = { ...DEFAULT_FACE_INTENT, reactive: 'no', activeConfirmed: true };
const rank = (
  products: ReturnType<typeof faceFixture>[],
  intent = DEFAULT_FACE_INTENT,
  context = profile,
) => rankFaceProducts(products, intent, context, MATCH_NOW);
const catalog = compileCuratedCatalog(resolveCatalogSources(sourceCatalog) as CuratedCatalog);

describe('face ranking invariants', () => {
  it('ignores prestige, q/pop proxies, INCI length and ingredient position', () => {
    const one = faceFixture({ i: 'a', ci: ['glycerin'], q: 1, pop: 0, t: 0 });
    const soup = faceFixture({
      i: 'b',
      ci: ['aqua', 'glycerin', ...Array(50).fill('niacinamide')],
      q: 100,
      pop: 100,
      t: 3,
    });
    const r = rank([soup, one]).eligible;
    expect(r[0].product.i).toBe('a');
    expect(r[0].score).toBe(r[1].score);
  });
  it('does not put a popular supporting or irrelevant formula in the main list', () => {
    const popular = faceFixture({ i: 'popular' });
    popular.face!.support[0].level = 'supporting';
    popular.face!.offers[0].bestseller = { value: 'Hit', source: MATCH_SOURCE };
    const r = rank([popular, faceFixture({ i: 'direct' })]);
    expect(r.eligible.map((x) => x.product.i)).toEqual(['direct']);
    expect(r.supporting.map((x) => x.product.i)).toEqual(['popular']);
  });
  it('requires a full verified formula and correct product role', () => {
    expect(
      rank([faceFixture({}, { complete: false }), faceFixture({ i: 'cleanser', c: ['cleanser'] })])
        .eligible,
    ).toEqual([]);
  });
  it('applies allergy exclusions in both languages and to raw unknown ingredient names', () => {
    const p = faceFixture({ ci: ['aqua', 'parfum', 'lanolin'] });
    for (const allergy of ['Fragrance', 'отдушка', 'ланолин'])
      expect(rank([p], ready, { ...profile, allergies: [allergy] }).eligible).toEqual([]);
    p.face!.rawInci.push('Unresolved special extract');
    expect(
      rank([p], ready, { ...profile, allergies: ['Unresolved special extract'] }).eligible,
    ).toEqual([]);
  });
  it('excludes unknown Cyrillic allergies instead of claiming compatibility', () => {
    expect(
      rank([faceFixture()], ready, { ...profile, allergies: ['непонятный аллерген'] }).eligible,
    ).toEqual([]);
  });
  it('retinoids cannot bypass confirmation or pregnancy via a bad active-level label', () => {
    const retinol = faceFixture({ ci: ['retinol'] });
    expect(rank([retinol]).eligible).toEqual([]);
    expect(rank([retinol], ready).eligible).toHaveLength(1);
    expect(rank([retinol], ready, { ...profile, pregnancy: true }).eligible).toEqual([]);
    expect(rank([retinol], { ...ready, reactive: 'unknown' }).eligible).toEqual([]);
  });
  it('reactive skin does not receive targeted actives through confirmation', () => {
    const targeted = faceFixture({}, { activeLevel: 'targeted' });
    expect(rank([targeted], ready, { ...profile, sensitivity: 'high' }).eligible).toEqual([]);
    expect(rank([targeted], { ...ready, reactive: 'yes' }).eligible).toEqual([]);
  });
  it('never infers safety from unfilled profile defaults', () => {
    expect(
      faceIntentFromProfile({
        personalized: false,
        concerns: ['acne'],
        sensitivity: 'low',
        skinType: 'oily',
      }),
    ).toMatchObject({
      goal: 'basic',
      comfort: 'unknown',
      reactive: 'unknown',
      activeConfirmed: false,
    });
    expect(faceIntentFromProfile({ personalized: true, concerns: ['acne'] }).goal).toBe(
      'breakouts',
    );
  });
  it('respects the budget and never treats a conditional discount as the public price', () => {
    const p = faceFixture();
    expect(rank([p], { ...ready, budget: 1499 }).eligible).toEqual([]);
    p.face!.offers[0].conditions = 'Membership required';
    expect(rank([p]).checkOffers).toHaveLength(1);
  });
  it('selects a real affordable package from selected retailers', () => {
    const p = faceFixture();
    p.face!.offers.push({
      ...p.face!.offers[0],
      retailer: 'goldapple',
      sku: 'ga',
      url: 'https://goldapple.ru/test-product',
      price: { value: 1200, source: { ...MATCH_SOURCE, url: 'https://goldapple.ru/test-product' } },
    });
    expect(rank([p], { ...ready, retailers: ['holyshop'] }).eligible[0].face!.offer!.retailer).toBe(
      'holyshop',
    );
    expect(rank([p], { ...ready, budget: 1300 }).eligible[0].face!.offer!.retailer).toBe(
      'goldapple',
    );
    expect(rank([p], { ...ready, retailers: ['cremshop'] }).eligible).toEqual([]);
  });
  /**
   * Протухшая цена — пометка на карточке, а не исключение. Семидневный
   * коридор свежести раньше обесценивал весь раздел: пока курастные даты не
   * перепроверены руками, подбор и рутина обязаны показывать средство и
   * честно писать, что цену мы видели давно (`FaceEvidence` → stale).
   */
  it('stale price still recommends (marked), while no-stock and no-price do not', () => {
    const p = faceFixture();
    const stale = rankFaceProducts([p], ready, profile, MATCH_NOW + 8 * 86400000);
    expect(stale.eligible.map((x) => x.product.i)).toEqual([p.i]);
    expect(stale.checkOffers).toEqual([]);
    // Та же цена в бюджете остаётся основанием и для бюджета, и для ценности.
    expect(stale.eligible[0].face!.offer!.price!.value).toBeGreaterThan(0);

    const outOfStock = faceFixture();
    outOfStock.face!.offers[0].stock!.value = 'out_of_stock';
    expect(rank([outOfStock]).eligible).toEqual([]);

    const noPrice = faceFixture();
    delete noPrice.face!.offers[0].price;
    expect(rank([noPrice]).checkOffers).toHaveLength(1);
  });
  it('does not convert ml to g for value comparison', () => {
    const ml = faceFixture({ i: 'ml' });
    const grams = faceFixture({ i: 'grams' });
    grams.face!.offers[0].package.unit = 'g';
    grams.face!.offers[0].price!.value = 10;
    const r = rank([ml, grams]).eligible;
    expect(r.find((x) => x.product.i === 'ml')!.face!.components.value).toBe(15);
    expect(pricePer100(ml.face!.offers[0])).toBe(3000);
  });
  it('adjusts tiny review samples, caps volume, and removes stale popularity', () => {
    const o = faceFixture().face!.offers[0];
    o.rating = { value: { value: 5, scale: 5, count: 3, scope: 'variant' }, source: MATCH_SOURCE };
    const tiny = popularityPoints(o, MATCH_NOW);
    o.rating.value = { value: 4.8, scale: 5, count: 5000, scope: 'variant' };
    const large = popularityPoints(o, MATCH_NOW);
    expect(large).toBeGreaterThan(tiny);
    o.rating.value.count = 500000;
    expect(popularityPoints(o, MATCH_NOW)).toBe(large);
    expect(popularityPoints(o, MATCH_NOW + 91 * 86400000)).toBe(0);
    o.rating.value.scope = 'product-family';
    expect(popularityPoints(o, MATCH_NOW)).toBeLessThan(large);
  });
  it('gives a suitable verified bestseller a meaningful ordering advantage', () => {
    const hit = faceFixture({ i: 'z-hit' });
    hit.face!.offers[0].bestseller = { value: 'Hit', source: MATCH_SOURCE };
    expect(rank([faceFixture({ i: 'a-other' }), hit]).eligible[0].product.i).toBe('z-hit');
  });
  it('never lists the same product twice across the three baskets', () => {
    const p = faceFixture({ i: 'main' });
    p.face!.offers[0].bestseller = { value: 'Hit', source: MATCH_SOURCE };
    const cheap = faceFixture({ i: 'cheap' });
    cheap.face!.offers[0].price!.value = 1400;
    const r = rank([p, cheap]);
    const all = [...r.eligible, ...r.supporting, ...r.checkOffers].map((x) => x.product.i);
    expect(new Set(all).size).toBe(all.length);
    expect(r.eligible.map((x) => x.product.i)).toEqual(['main', 'cheap']);
  });
  it('preserves full raw formula, duplicate positions and provenance in the bag', () => {
    const p = faceFixture({}, { rawInci: ['Water', 'Unknown Extract', 'Water'] });
    const bag = toBagItem(p, 'cream', 'pm');
    expect(bag.ingredients.map((i) => i.name)).toEqual(['Water', 'Unknown Extract', 'Water']);
    expect(bag.compositionComplete).toBe(true);
    expect(bag.catalogFormula?.version).toBe('test-v1');
  });
  it('uses the same purchase gates for routine slots — and a stale price is not one', () => {
    const p = faceFixture();
    expect(
      recommendForSlot(buildIndexes([p]), 'cream', [], profile, { now: MATCH_NOW }),
    ).toHaveLength(1);
    // Рутина обязана находить средства и через неделю после проверки цены:
    // раньше именно это делало разделы «Подобрать» и «Собрать рутину» пустыми.
    expect(
      recommendForSlot(buildIndexes([p]), 'cream', [], profile, { now: MATCH_NOW + 8 * 86400000 }),
    ).toHaveLength(1);
    const gone = faceFixture();
    gone.face!.offers[0].stock!.value = 'out_of_stock';
    expect(recommendForSlot(buildIndexes([gone]), 'cream', [], profile)).toEqual([]);
  });
});

describe('source-checked benchmark — eight goals across three budgets', () => {
  it('has a captured 24-case pre-change baseline', () => {
    expect(baseline).toHaveLength(24);
  });
  for (const goal of FACE_GOALS)
    for (const budget of [1500, 3000, 5000]) {
      it(`${goal} / ${budget} RUB: only directly supported, affordable, compatible formulas`, () => {
        const intent = { ...ready, goal, budget };
        const ranked = rankFaceProducts(catalog, intent, profile, MATCH_NOW);
        for (const result of ranked.eligible.slice(0, 3)) {
          expect(
            result.product.face!.support.some((s) => s.goal === goal && s.level === 'direct'),
          ).toBe(true);
          expect(result.face!.offer!.price!.value).toBeLessThanOrEqual(budget);
          expect(result.product.face!.formulaSource.url).toMatch(/^https:\/\//);
        }
        if (['basic', 'dryness'].includes(goal))
          expect(ranked.eligible.length).toBeGreaterThanOrEqual(budget === 1500 ? 1 : 2);
        if (['sun', 'marks'].includes(goal) && budget >= 3000)
          expect(ranked.eligible.slice(0, 3).length).toBeGreaterThanOrEqual(2);
        // Sparse categories stay explicitly empty; no irrelevant products are used to meet a quota.
        if (goal === 'lines' && budget < 2250) expect(ranked.eligible).toHaveLength(0);
      });
    }
});
