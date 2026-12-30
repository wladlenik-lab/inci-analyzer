import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { analyzeProductLocally } from '../localAnalysisService';
import { ensureCosingLoaded } from '../cosingLoader';
import type { AnalysisResult, UserProfile } from '../../types';
import type { MatchProduct } from '../match/types';
import { evaluateContextLenses } from './contextLens';
import { evaluatePersonalFit, ingredientMarks } from './personalFit';

const profile = (patch: Partial<UserProfile> = {}): UserProfile => ({
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'light',
  personalized: true,
  ...patch,
});

const analyze = (inci: string, type = 'serum'): Promise<AnalysisResult> =>
  analyzeProductLocally(inci, type as never, 'Тест', profile());

const PEACH =
  'Glycerin, Niacinamide, Butylene Glycol, Water, 1,2-Hexanediol, Sodium Hyaluronate, Salvia Hispanica Seed Oil, Centella Asiatica Extract, Betaine Salicylate, Hydrogenated Lecithin, Panthenol, Ceramide NP, Xanthan Gum, Parfum';

describe('evaluatePersonalFit', () => {
  let peach: AnalysisResult;
  beforeAll(async () => {
    await ensureCosingLoaded();
    peach = await analyze(PEACH);
  }, 60_000);

  const ids = (patch: Partial<UserProfile>, analysis = peach) =>
    evaluatePersonalFit(analysis, profile(patch), 'ru').reasons.map((r) => `${r.id}:${r.verdict}`);

  it('аллерген из профиля перевешивает высокий балл состава', () => {
    expect(peach.overallScore).toBeGreaterThanOrEqual(8);
    const fit = evaluatePersonalFit(peach, profile({ allergies: ['отдушка'] }), 'ru');
    expect(fit.status).toBe('avoid');
    expect(fit.reasons[0]).toMatchObject({ id: 'allergy', title: 'Отдушка: ваш аллерген' });
    expect(ingredientMarks(fit).get('parfum')).toBe('allergen');
  });

  it.each(['Fragrance', 'parfum', 'Отдушки', 'отдушка'])('узнаёт отдушку как «%s»', (name) => {
    expect(evaluatePersonalFit(peach, profile({ allergies: [name] }), 'ru').status).toBe('avoid');
  });

  it('одно и то же средство: жирной коже — да, чувствительной — нет', () => {
    const fit = (patch: Partial<UserProfile>) =>
      evaluatePersonalFit(peach, profile(patch), 'ru').status;
    expect(fit({ skinType: 'oily', concerns: ['acne'] })).toBe('good');
    expect(fit({ skinType: 'sensitive' })).toBe('avoid');
  });

  it('причины идут от мешающих к полезным', () => {
    expect(ids({ skinType: 'dry', sensitivity: 'high', concerns: ['acne'] })).toEqual([
      'rosacea:avoid',
      'dry:caution',
      'acne:good',
    ]);
  });

  it('масло чиа — не эфирное масло', async () => {
    const chia = await analyze('Aqua, Glycerin, Salvia Hispanica Seed Oil, Panthenol, Xanthan Gum');
    expect(evaluateContextLenses(chia, ['rosacea'], 'ru').items[0].flaggedIngredients).toEqual([]);
    const sage = await analyze('Aqua, Glycerin, Salvia Officinalis Oil, Panthenol, Xanthan Gum');
    expect(evaluateContextLenses(sage, ['rosacea'], 'ru').items[0].flaggedIngredients).toHaveLength(
      1,
    );
  });

  it('пустой профиль не выдаёт ответ за готовый, а запрет виден всем', async () => {
    const blank = profile({ personalized: false });
    expect(evaluatePersonalFit(peach, blank, 'ru')).toMatchObject({
      status: 'unknown',
      unknownBecause: 'profile',
    });
    const banned = await analyze('Aqua, Glycerin, Hydroquinone, Panthenol, Xanthan Gum');
    expect(evaluatePersonalFit(banned, blank, 'ru').status).toBe('avoid');
  });

  it('нормальная кожа без жалоб — это ответ, а не пустой профиль', () => {
    expect(evaluatePersonalFit(peach, profile(), 'ru')).toMatchObject({
      status: 'good',
      reasons: [{ id: 'normal' }],
    });
  });

  it('неполный список состава не даёт аллергику твёрдого «да»', async () => {
    const mild = await analyze('Aqua, Glycerin, Panthenol, Sodium Hyaluronate, Xanthan Gum');
    const allergic = profile({ allergies: ['linalool'] });
    expect(evaluatePersonalFit(mild, allergic, 'ru', true).status).toBe('good');
    expect(evaluatePersonalFit(mild, allergic, 'ru', false)).toMatchObject({
      status: 'caution',
      reasons: [{ id: 'incomplete' }],
    });
  });

  it('незнакомый аллерген просит проверить этикетку, а не молчит', () => {
    const fit = evaluatePersonalFit(peach, profile({ allergies: ['бабушкина мазь'] }), 'ru');
    expect(fit).toMatchObject({ status: 'caution', reasons: [{ id: 'allergy-unclear' }] });
  });

  it('у шампуня спрашивает про волосы, а не про кожу лица', async () => {
    const shampoo = await analyze(
      'Aqua, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Glycerin, Sodium Chloride, Parfum',
      'shampoo',
    );
    expect(ids({ skinType: 'dry', concerns: ['acne'] }, shampoo)).toEqual([]);
    expect(evaluatePersonalFit(shampoo, profile({ skinType: 'dry' }), 'ru').unknownBecause).toBe(
      'profile',
    );
    expect(ids({ colorTreated: true }, shampoo)[0]).toMatch(/^color:(?:caution|avoid)$/);
    // Кудрявый метод — выбор человека: сульфат не повод для «лучше не брать».
    expect(ids({ hairType: 'curly' }, shampoo)).toEqual(['cgm:caution']);
  });

  it('на живом каталоге тексты целые, а аллерген никогда не проходит', async () => {
    const catalog = JSON.parse(
      readFileSync('src/data/products-compiled.json', 'utf8'),
    ) as MatchProduct[];
    const sample = catalog.filter((_, index) => index % 40 === 0);
    const people = [
      profile({ skinType: 'dry', sensitivity: 'high', concerns: ['acne'], allergies: ['parfum'] }),
      profile({
        skinType: 'combination',
        pregnancy: true,
        ...{ scalpType: 'oily', colorTreated: true, hairType: 'curly', hairConcerns: ['dryness'] },
      } as Partial<UserProfile>),
    ];
    for (const product of sample) {
      const type = product.c.includes('hair') ? 'shampoo' : 'serum';
      const analysis = await analyze(product.ci.join(', '), type);
      for (const person of people)
        for (const language of ['ru', 'en'] as const) {
          const fit = evaluatePersonalFit(analysis, person, language);
          for (const { title, text } of fit.reasons) {
            expect(`${title} ${text}`).not.toMatch(/undefined|null|: ?\.|\(\)|: ,/);
            expect(text.trim()).toMatch(/\.$/);
            if (language === 'en') expect(`${title} ${text}`).not.toMatch(/[а-я]/i);
          }
          if (person === people[0] && product.ci.includes('parfum'))
            expect(fit.status, product.n).toBe('avoid');
        }
    }
  }, 60_000);
});
