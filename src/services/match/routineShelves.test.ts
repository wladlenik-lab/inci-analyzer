import { beforeAll, describe, expect, it } from 'vitest';
import { ALL_GOALS } from '../../data/goalSynergy';
import type { CosmeticGoal, UserProfile } from '../../types';
import type { Traces } from '../interest/interestStore';
import { loadProductDb, type MatchDb } from './productDb';
import { fillShelf, planRoutine, SHELF_SIZE, type ShelfContext } from './routineShelves';

const person = {
  language: 'ru',
  personalized: true,
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
} as unknown as UserProfile;

const rows = (goals: CosmeticGoal[], profile: UserProfile = person) => {
  const { am, pm, weekly } = planRoutine(goals, profile);
  return [...am, ...pm, ...weekly].map(({ kind, spec }) => `${kind}:${spec.id}`);
};

describe('план утра и вечера', () => {
  it('базовые средства выбирают один раз, вечер начинается со снятия SPF', () => {
    const { am, pm } = planRoutine(['hydration'], person);
    const cleanser = am.find(({ spec }) => spec.type === 'cleanser')!;
    expect(cleanser.spec.phases).toEqual(['am', 'pm']);
    expect(pm[0].spec.id).toBe('pm:remover');
    expect(pm.find(({ kind }) => kind === 'same')?.spec).toBe(cleanser.spec);
  });

  it('витамин C утром и ретинол вечером — две разные ленты', () => {
    expect(rows(['antiaging'])).toEqual(
      expect.arrayContaining(['shelf:am:serum', 'shelf:pm:serum']),
    );
  });

  it('беременной ретинол не ищем', () => {
    const { pm } = planRoutine(['antiaging'], { ...person, pregnancy: true });
    for (const { spec } of pm) expect(spec.actives.join()).not.toMatch(/retin/);
  });

  it.each(ALL_GOALS)('%s: есть очищение, крем и SPF, шаги не двоятся', (goal) => {
    const plan = rows([goal]);
    expect(plan).toEqual(
      expect.arrayContaining(['shelf:am:cleanser', 'shelf:am:cream', 'shelf:am:spf']),
    );
    expect(new Set(plan).size).toBe(plan.length);
  });
});

describe('ленты из живого каталога', () => {
  let db: MatchDb;
  beforeAll(async () => {
    db = await loadProductDb();
  });
  const specs = (goals: CosmeticGoal[], profile = person) =>
    Object.values(planRoutine(goals, profile))
      .flat()
      .flatMap(({ kind, spec }) => (kind === 'shelf' ? [spec] : []));
  const fill = (index: number, patch: Partial<ShelfContext> = {}) => {
    const goals = patch.goals ?? ['hydration'];
    return fillShelf(specs(goals, patch.profile)[index], {
      db,
      goals,
      profile: person,
      traces: {},
      signals: [],
      seed: 'a',
      now: new Date('2027-01-05T12:00:00Z'),
      exclude: new Set(),
      ...patch,
    });
  };
  const ids = ({ slots }: { slots: { i: string }[] }) => slots.map(({ i }) => i);

  it('полная лента, в ней не больше двух средств одной марки', async () => {
    const { slots, spare } = await fill(0);
    expect(slots).toHaveLength(SHELF_SIZE);
    expect(spare.length).toBeGreaterThan(0);
    const brands = slots.map(({ b }) => b.toLowerCase());
    for (const brand of brands)
      expect(brands.filter((other) => other === brand).length).toBeLessThanOrEqual(2);
  });

  it('следующий заход показывает другое, а скрытое и своё не возвращается', async () => {
    const first = ids(await fill(0));
    const at = Date.parse('2027-01-05T11:00:00Z') / 1000;
    const traces: Traces = Object.fromEntries(
      first.map((id) => [id, { shown: 2, opened: 0, liked: 0, at, shownAt: at }]),
    );
    const second = ids(await fill(0, { traces, seed: 'b' }));
    expect(second.filter((id) => first.includes(id)).length).toBeLessThan(4);

    const [hidden, own] = first;
    const third = ids(
      await fill(0, {
        traces: { [hidden]: { shown: 0, opened: 0, liked: 0, at, hidden: true } },
        exclude: new Set([own]),
      }),
    );
    expect(third).not.toContain(hidden);
    expect(third).not.toContain(own);
  });

  it('смыть макияж — масла и мицеллярка, утром их нет; в шаге «крем» нет санскринов', async () => {
    const all = specs(['antiaging']);
    const at = (id: string) => all.findIndex((spec) => spec.id === id);
    const names = async (id: string) =>
      (await fill(at(id), { goals: ['antiaging'] })).slots.map(({ n }) => n);
    const remover = /oil|balm|butter|milk|water|sherbet|micell|remov|масло|мицелл|бальзам/i;
    for (const name of await names('pm:remover')) expect(name).toMatch(remover);
    for (const name of await names('am:cleanser'))
      expect(name).not.toMatch(/micell|cleansing oil/i);
    const creams = (await fill(at('am:cream'), { goals: ['antiaging'] })).slots;
    for (const { c, n } of creams) expect(c, n).not.toContain('spf');
  });

  it('подходящих с нужным активом нет — добирает хорошими и признаётся в этом', async () => {
    const all = specs(['antiaging']);
    const tender = { ...person, skinType: 'dry', sensitivity: 'high' } as UserProfile;
    const { slots, exact } = await fill(
      all.findIndex(({ id }) => id === 'pm:serum'),
      { goals: ['antiaging'], profile: tender },
    );
    expect(exact).not.toBe('all');
    expect(slots.length).toBeGreaterThan(6);
  });
});
