import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { CosmeticGoal, UserProfile } from '../../types';
import * as local from '../localAnalysisService';
import { heldBack } from '../care/careDay';
import { buildRoutinePlan } from '../routine';
import { matchProductType, toBagItem } from './routineBuilder';
import type { MatchProduct } from './types';
import { CHECKED_TOP, isGoodPick, isUnsuitable, suitableFirst } from './fitFirst';
import { fillShelf, planRoutine } from './routineShelves';
import { loadProductDb, type MatchDb } from './productDb';
import { rankedTop } from './rankedTops';
import { recommend } from './recommend';
import { requestGlance } from '../productGlance';

const base = {
  language: 'ru',
  personalized: true,
  skinType: 'combination',
  sensitivity: 'medium',
  concerns: ['pores', 'dryness'],
  allergies: [],
  pregnancy: false,
} as unknown as UserProfile;
const people: Array<[string, UserProfile]> = [
  ['комбинированная', base],
  [
    'чувствительная',
    { ...base, skinType: 'sensitive', sensitivity: 'high', concerns: ['redness'] },
  ],
  ['беременность', { ...base, pregnancy: true, concerns: ['aging'] }],
  ['аллергия', { ...base, allergies: ['Отдушка'] }],
];

let db: MatchDb;
beforeAll(async () => {
  db = await loadProductDb();
});

describe.each(people)('приложение не советует неподходящее: %s', (_, profile) => {
  it('в ленте «Для вас» и в топах', async () => {
    const picks = (
      await recommend({ db, profile, traces: {}, bag: [], seed: 'x', now: new Date(), limit: 12 })
    ).map(({ product }) => product);
    expect(picks.length).toBeGreaterThan(0);
    const top = await rankedTop(
      db.products,
      { category: 'cream', properties: [], active: 'any', limit: 8 },
      profile,
    );
    const advised = [...picks, ...top!.entries.map((entry) => entry.product)];
    for (const product of advised)
      expect(await isUnsuitable(product, profile), product.n).toBe(false);
    expectAccepted(advised);
  });

  /** План дня не должен отложить как опасное то, что приложение само посоветовало. */
  const expectAccepted = (products: MatchProduct[]) => {
    const bag = products.map((product) => toBagItem(product, matchProductType(product), 'both'));
    const { pregnancy, sensitivity, skinType, allergies } = profile;
    const plan = buildRoutinePlan({
      goals: [],
      bag,
      profile: { pregnancy, sensitivity, skinType, allergies },
      uv: null,
    });
    const refused = heldBack(plan, bag).filter(({ why }) => why === 'pregnancy');
    expect(refused.map(({ item, message }) => `${item.name}: ${message.params?.actives}`)).toEqual(
      [],
    );
  };

  it('в лентах ухода целиком', async () => {
    // Вместе эти цели просят все рискованные активы: ретинол, витамин C, кислоты.
    const goals: CosmeticGoal[] = ['antiaging', 'acne'];
    const plan = planRoutine(goals, profile);
    const shown: MatchProduct[] = [];
    for (const { kind, spec } of [...plan.am, ...plan.pm, ...plan.weekly]) {
      if (kind === 'same') continue;
      const { slots, spare } = await fillShelf(spec, {
        db,
        goals,
        profile,
        traces: {},
        signals: [],
        seed: 'a',
        now: new Date(),
        exclude: new Set(shown.map(({ i }) => i)),
      });
      expect(slots.length, spec.id).toBeGreaterThan(0);
      shown.push(...slots, ...spare);
    }
    for (const product of shown) expect(await isGoodPick(product, profile), product.n).toBe(true);
    expect(new Set(shown.map(({ i }) => i)).size, 'одно средство на двух шагах').toBe(shown.length);
    expectAccepted(shown);
  });
});

it('сбой проверки не выдаёт себя за «ничего не подошло»', async () => {
  const broken = vi.spyOn(local, 'analyzeProductLocally').mockRejectedValue(new Error('сеть'));
  const profile = { ...base, allergies: ['Ланолин'] } as UserProfile;
  const [{ spec }] = planRoutine(['hydration'], profile).am;
  await expect(
    fillShelf(spec, {
      db,
      goals: ['hydration'],
      profile,
      traces: {},
      signals: [],
      seed: '',
      now: new Date(),
      exclude: new Set(),
    }),
  ).rejects.toThrow();
  broken.mockRestore();
});

describe('порядок списка', () => {
  it('неподходящие опускаются, ничего не теряется, остальные на своих местах', async () => {
    const list = db.byCategory.get('cream')!.slice(0, CHECKED_TOP + 5);
    const sorted = await suitableFirst(list, (product) => product, base);
    expect(new Set(sorted)).toEqual(new Set(list));
    const flags = await Promise.all(
      sorted.slice(0, CHECKED_TOP).map((product) => isUnsuitable(product, base)),
    );
    expect(flags).toEqual([...flags].sort((a, b) => Number(a) - Number(b)));
    const good = list
      .slice(0, CHECKED_TOP)
      .filter((product) => sorted.indexOf(product) < flags.indexOf(true));
    expect(sorted.slice(0, good.length)).toEqual(good);
    expect(sorted.slice(CHECKED_TOP)).toEqual(list.slice(CHECKED_TOP));
  });

  it('без анкеты список не трогаем', async () => {
    const list = db.byCategory.get('cream')!.slice(0, 5);
    expect(await suitableFirst(list, (p) => p, { ...base, personalized: false })).toBe(list);
  });

  it('балл в топе не растёт сверху вниз', async () => {
    const { entries } = (await rankedTop(
      db.products,
      { category: 'serum', properties: [], active: 'any', limit: 15 },
      base,
    ))!;
    const scores = [];
    for (const { product } of entries)
      scores.push((await requestGlance({ catalogId: product.i }, base))!.score!);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(entries.map(({ rank }) => rank)).toEqual(entries.map((__, i) => i + 1));
  });
});
