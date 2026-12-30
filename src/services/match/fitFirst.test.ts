import { beforeAll, describe, expect, it } from 'vitest';
import type { CosmeticGoal, UserProfile } from '../../types';
import { buildRoutineDraft } from './routineProducts';
import { faceIntentFromProfile } from './faceRanking';
import { CHECKED_TOP, isAdvisable, isUnsuitable, suitableFirst, suitableRoutine } from './fitFirst';
import { loadProductDb, type MatchDb } from './productDb';
import { profilePicks } from './profilePicks';
import { toMatchProfileContext } from './profileContext';
import { rankedTop } from './rankedTops';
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
  it('в ленте «Для вашей кожи» и в топах', async () => {
    const picks = (await profilePicks(db, profile)).map(({ product }) => product);
    expect(picks.length).toBeGreaterThan(0);
    const top = await rankedTop(
      db.products,
      { category: 'cream', properties: [], active: 'any', limit: 8 },
      profile,
    );
    for (const product of [...picks, ...top!.entries.map((entry) => entry.product)])
      expect(await isUnsuitable(product, profile), product.n).toBe(false);
  });

  it.each([['hydration'], ['antiaging'], ['acne']] as CosmeticGoal[][])(
    'в сборке ухода: %s',
    async (goal) => {
      const build = buildRoutineDraft(db, [goal], toMatchProfileContext(profile), {
        faceIntent: faceIntentFromProfile(profile),
        includeOptional: false,
      });
      const { picks, unmet } = await suitableRoutine(build, db, profile);
      expect(picks.some(({ product }) => product)).toBe(true);
      for (const { product, alternates, required, productType } of picks) {
        if (!product && required) expect(unmet).toContain(productType);
        for (const item of [product, ...alternates])
          if (item)
            expect(await isAdvisable(item, profile), `${productType}: ${item.n}`).toBe(true);
      }
    },
  );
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
