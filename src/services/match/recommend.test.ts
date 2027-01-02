import { beforeAll, describe, expect, it } from 'vitest';
import type { CosmeticBagItem, UserProfile } from '../../types';
import type { Trace, Traces } from '../interest/interestStore';
import { requestGlance } from '../productGlance';
import { GOOD_SCORE } from './fitFirst';
import { loadProductDb, type MatchDb } from './productDb';
import { personalOrder, recommend, type ProductPick, type RecommendInput } from './recommend';

const profile = {
  language: 'ru',
  personalized: true,
  skinType: 'combination',
  sensitivity: 'low',
  concerns: ['hydration'],
  allergies: [],
  pregnancy: false,
} as unknown as UserProfile;

const NOW = new Date('2027-01-05T12:00:00Z');
const seconds = NOW.getTime() / 1000;
const trace = (patch: Partial<Trace>): Trace => ({
  shown: 0,
  opened: 0,
  liked: 0,
  at: seconds - 3600,
  ...patch,
});

describe('recommend', () => {
  let db: MatchDb;
  beforeAll(async () => {
    db = await loadProductDb();
  });
  const run = (patch: Partial<RecommendInput> = {}): Promise<ProductPick[]> =>
    recommend({ db, profile, traces: {}, bag: [], seed: 'a', now: NOW, limit: 8, ...patch });
  const ids = (picks: ProductPick[]) => picks.map(({ product }) => product.i);

  it('каждый заход приносит другую подборку, а одна и та же не прыгает', async () => {
    const first = ids(await run());
    expect(first).toHaveLength(8);
    expect(ids(await run())).toEqual(first);

    const traces: Traces = Object.fromEntries(
      first.map((id) => [id, trace({ shown: 1, shownAt: seconds - 600 })]),
    );
    const second = ids(await run({ traces, seed: 'b' }));
    expect(second.filter((id) => first.includes(id)).length).toBeLessThanOrEqual(1);
  });

  it('за двадцать заходов показывает больше сотни разных средств', async () => {
    const traces: Traces = {};
    const seen = new Set<string>();
    for (let visit = 0; visit < 20; visit++) {
      const now = new Date(NOW.getTime() + visit * 12 * 3_600_000);
      for (const id of ids(await run({ traces, seed: `v${visit}`, now }))) {
        seen.add(id);
        const at = now.getTime() / 1000;
        traces[id] = { ...trace({ shown: (traces[id]?.shown ?? 0) + 1, shownAt: at }), at };
      }
    }
    expect(seen.size).toBeGreaterThan(100);
  });

  it('в одной подборке марки не повторяются, категорий несколько', async () => {
    const picks = await run();
    expect(new Set(picks.map(({ product }) => product.b.toLowerCase())).size).toBe(picks.length);
    expect(new Set(picks.map(({ category }) => category)).size).toBeGreaterThanOrEqual(4);
  });

  it('интерес к компоненту поднимает средства с ним и объясняется словами', async () => {
    const liked = db.products
      .filter((p) => p.hero?.includes('niacinamide') && p.c.includes('serum'))
      .slice(0, 6);
    const traces: Traces = Object.fromEntries(
      liked.map((p) => [p.i, trace({ opened: 2, liked: 1, shown: 1, shownAt: seconds - 3600 })]),
    );
    const share = (picks: ProductPick[]) =>
      picks.filter(({ product }) => product.hero?.includes('niacinamide')).length;
    const seeds = ['a', 'b', 'c', 'd'];
    let before = 0;
    let after = 0;
    const reasons = new Set<string>();
    for (const seed of seeds) {
      before += share(await run({ seed }));
      const picks = await run({ seed, traces });
      after += share(picks);
      picks.forEach(({ reason }) => reasons.add(reason.kind));
    }
    expect(after).toBeGreaterThan(before);
    expect(reasons).toContain('taste');
  });

  it('поиск поднимает средства с компонентом и называется причиной', async () => {
    const signals = [
      {
        features: ['a:panthenol'],
        weight: 2.4,
        at: seconds - 60,
        source: 'search' as const,
      },
    ];
    const share = (picks: ProductPick[]) =>
      picks.filter(({ product }) => product.hero?.includes('panthenol')).length;
    const [before, after] = [await run(), await run({ signals })];
    expect(share(after)).toBeGreaterThan(share(before));
    expect(after.map(({ reason }) => reason)).toContainEqual({
      kind: 'taste',
      active: 'panthenol',
      source: 'search',
    });
    // Одна и та же причина не повторяется на всех карточках подряд.
    const told = after.map(({ reason }) => JSON.stringify(reason));
    expect(told.filter((reason) => reason === told[0]).length).toBeLessThan(after.length);
  });

  it('советует только то, что подходит без оговорок и с хорошим баллом', async () => {
    for (const patch of [{}, { skinType: 'oily', concerns: ['acne'] }, { pregnancy: true }]) {
      const person = { ...profile, ...patch } as UserProfile;
      const picks = await run({ profile: person, spare: 4 });
      expect(picks.length).toBeGreaterThanOrEqual(8);
      for (const { product } of picks) {
        const glance = await requestGlance({ catalogId: product.i }, person);
        expect(glance?.fit).toBe('good');
        expect(glance!.score).toBeGreaterThanOrEqual(GOOD_SCORE);
      }
    }
  });

  it('скрытое и уже купленное не возвращается', async () => {
    const [a, b] = ids(await run());
    const bag = [
      { id: '1', name: 'x', productType: 'serum', catalogProductId: b, timeOfDay: 'am' },
    ] as unknown as CosmeticBagItem[];
    const next = ids(await run({ traces: { [a]: trace({ hidden: true }) }, bag }));
    expect(next).not.toContain(a);
    expect(next).not.toContain(b);
  });

  it('замечает, чего нет в уходе, но пустую косметичку пробелом не считает', async () => {
    expect((await run()).some(({ reason }) => reason.kind === 'gap')).toBe(false);
    const bag = ['cleanser', 'cream'].map((productType) => ({
      id: productType,
      name: productType,
      productType,
      timeOfDay: 'both',
    })) as unknown as CosmeticBagItem[];
    const gaps = (await run({ bag })).filter(({ reason }) => reason.kind === 'gap');
    expect(gaps.length).toBeGreaterThan(0);
    expect(gaps.every(({ category }) => category === 'spf')).toBe(true);
  });

  it('порядок выдачи меняется под человека, скрытое уходит вниз', () => {
    const [known, other] = db.products;
    const order = personalOrder(db, { [known.i]: trace({ hidden: true }) }, NOW);
    expect(order.weight(known)).toBeLessThan(order.weight(other));
  });
});
