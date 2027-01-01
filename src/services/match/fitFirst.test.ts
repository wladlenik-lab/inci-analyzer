import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { CosmeticGoal, UserProfile } from '../../types';
import * as local from '../localAnalysisService';
import { heldBack } from '../care/careDay';
import { buildRoutinePlan } from '../routine';
import { matchProductType, toBagItem, type RoutineBuildResult } from './routineBuilder';
import type { MatchProduct } from './types';
import {
  applySwap,
  buildRoutineDraft,
  emptySelection,
  rebuildSteps,
  resolveSteps,
  setStepQuery,
  stepKeyOf,
  toggleExcluded,
  type ResolvedStep,
  type RoutineSelection,
} from './routineProducts';
import { faceIntentFromProfile } from './faceRanking';
import { CHECKED_TOP, isAdvisable, isUnsuitable, suitableFirst, suitableSteps } from './fitFirst';
import { loadProductDb, type MatchDb } from './productDb';
import { toMatchProfileContext } from './profileContext';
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

  /** Всё, что человек увидит и сможет положить в уход на этом шаге. */
  const expectSuitable = async (steps: ResolvedStep[]) => {
    for (const { product, candidates, key } of steps)
      for (const item of [product, ...candidates])
        if (item) expect(await isAdvisable(item, profile), `${key}: ${item.n}`).toBe(true);
    expectAccepted(steps.flatMap(({ product, candidates }) => (product ? candidates : [])));
    const ids = steps.flatMap(({ product, query }) => (product && !query ? product.i : []));
    expect(new Set(ids).size, 'одно средство на двух шагах').toBe(ids.length);
  };

  it.each([
    ['hydration'],
    ['antiaging'],
    ['acne'],
    ['pore_minimizing'],
    ['brightening'],
  ] as CosmeticGoal[][])(
    'в сборке ухода, после «Пересобрать» и по просьбе к шагу: %s',
    async (goal) => {
      const context = toMatchProfileContext(profile);
      const opts = { faceIntent: faceIntentFromProfile(profile), includeOptional: false };
      const show = (build: RoutineBuildResult, sel: RoutineSelection) =>
        suitableSteps(resolveSteps(build, sel, db, [goal], context, opts), sel, db, profile);

      const build = buildRoutineDraft(db, [goal], context, opts);
      const first = await show(build, emptySelection());
      expect(first.some(({ product }) => product)).toBe(true);
      await expectSuitable(first);

      const keys = first.map(({ key }) => key);
      for (const again of [keys, ...keys.map((key) => [key])]) {
        const next = rebuildSteps(db, [goal], context, opts, build, emptySelection(), again);
        await expectSuitable(await show(next.build, next.selection));
      }
      for (const key of keys)
        for (const words of ["от L'Oreal", 'от The Ordinary'])
          await expectSuitable(await show(build, setStepQuery(emptySelection(), key, words)));
    },
  );
});

describe('шаг, на который ничего не подошло', () => {
  const profile = { ...base, personalized: false, pregnancy: true, concerns: [] } as UserProfile;
  const goal: CosmeticGoal[] = ['antiaging'];
  const context = toMatchProfileContext(profile);
  const opts = { includeOptional: false };
  /** Черновик, в котором на вечернюю сыворотку нашлось только средство с ретинолом. */
  const onlyRetinol = () => {
    const build = buildRoutineDraft(db, goal, context, opts);
    const bad = db.products.find(({ n, c }) => c.includes('serum') && /retinol/i.test(n))!;
    const at = build.picks.findIndex(
      ({ productType, phases }) => productType === 'serum' && phases.includes('pm'),
    );
    const picks = build.picks.map((pick, i) =>
      i === at ? { ...pick, product: bad, alternates: [] } : pick,
    );
    return { build: { ...build, picks }, key: stepKeyOf(picks[at]) };
  };
  const show = (build: RoutineBuildResult, sel: RoutineSelection) =>
    suitableSteps(resolveSteps(build, sel, db, goal, context, opts), sel, db, profile);

  it('встаёт запасное; замену на соседнее человек не теряет', async () => {
    const { build, key } = onlyRetinol();
    const step = (await show(build, emptySelection())).find((entry) => entry.key === key)!;
    expect(await isAdvisable(step.product!, profile)).toBe(true);
    const other = step.candidates.find(({ i }) => i !== step.product!.i)!;
    const swapped = await show(build, applySwap(emptySelection(), key, other.i));
    expect(swapped.find((entry) => entry.key === key)!.product!.i).toBe(other.i);
  });

  it('снятая с запасного средства галочка переживает пересборку соседнего шага', async () => {
    const { build, key } = onlyRetinol();
    const steps = await show(build, emptySelection());
    const spare = steps.find((entry) => entry.key === key)!.product!;
    const other = steps.find((entry) => entry.key !== key)!;
    const off = toggleExcluded(emptySelection(), spare.i);
    const { selection } = rebuildSteps(db, goal, context, opts, build, off, [other.key], steps);
    expect(selection.excluded).toEqual([spare.i]);
  });

  it.each([
    ['acne', 'cleanser', 'от COSRX', /cosrx/i],
    ['antiaging', 'serum', 'от CeraVe', /cerave/i],
  ] as Array<[CosmeticGoal, string, string, RegExp]>)(
    'просьба назвать марку находит подходящее: %s, %s, %s',
    async (wanted, type, words, brand) => {
      const build = buildRoutineDraft(db, [wanted], context, opts);
      const pick = build.picks.filter(({ productType }) => productType === type).at(-1)!;
      const sel = setStepQuery(emptySelection(), stepKeyOf(pick), words);
      const raw = resolveSteps(build, sel, db, [wanted], context, opts);
      const step = (await suitableSteps(raw, sel, db, profile)).find(
        ({ key }) => key === stepKeyOf(pick),
      )!;
      expect(step.product?.b).toMatch(brand);
    },
  );

  it('по просьбе нашлось только неподходящее: шаг пустой и говорит почему', async () => {
    const steps = resolveSteps(
      buildRoutineDraft(db, goal, context, opts),
      emptySelection(),
      db,
      goal,
      context,
      opts,
    );
    const bad = db.products.find(({ n }) => /retinol/i.test(n))!;
    const asked = { ...steps[0], product: bad, candidates: [bad], query: 'ретинол' };
    const [step] = await suitableSteps([asked], emptySelection(), db, profile);
    expect(step).toMatchObject({ product: null, candidates: [], noneFits: true });
  });

  it('сбой проверки не выдаёт себя за «ничего не подошло»', async () => {
    const broken = vi.spyOn(local, 'analyzeProductLocally').mockRejectedValue(new Error('сеть'));
    const nobody = { ...profile, allergies: ['Ланолин'] } as UserProfile;
    const steps = resolveSteps(
      buildRoutineDraft(db, goal, context, opts),
      emptySelection(),
      db,
      goal,
      context,
      opts,
    );
    await expect(suitableSteps(steps, emptySelection(), db, nobody)).rejects.toThrow();
    broken.mockRestore();
  });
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
