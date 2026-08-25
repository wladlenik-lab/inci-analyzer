/**
 * Spirit AI — end-to-end tests with REAL data (no mocks).
 * Exercises COSING + knowledge overlay + classifier + extractor + builder
 * against the canonical user questions.
 */
import { describe, it, expect } from 'vitest';
import { askSpirit } from './spiritService';

const profile: any = {
  skinType: 'combination',
  concerns: ['hydration'],
  pregnancy: false,
  sensitivity: 'medium',
  strictMode: false,
  language: 'ru',
};

describe('Spirit E2E (real data)', () => {
  const cases: Array<[string, (a: string) => boolean]> = [
    // vitamin C must resolve despite the single-letter token
    ['что такое витамин с', (a) => /витамин c|ascorbic/i.test(a)],
    // how-to guide for retinol introduction
    [
      'как правильно начать пользоваться ретинолом чтобы не сжечь кожу',
      (a) => /ретинол/i.test(a) && /недел/i.test(a),
    ],
    // curated comparison, no IUPAC synonym leakage
    [
      'для чего салициловая кислота а для чего миндальная, в чем их различие',
      (a) => /Салициловая/i.test(a) && /Миндальная/i.test(a) && !/Benzoic/i.test(a),
    ],
    // goal-oriented routine building
    ['собери мне уход на увлажнение', (a) => /увлажн/i.test(a) && /Утро/.test(a)],
    ['анти-эйдж рутина', (a) => /SPF/.test(a) && /ретинол|retinol/i.test(a)],
    ['рутина для чувствительной кожи с акне', (a) => /чувствител/i.test(a)],
    // combine with class-matrix verdict
    ['можно ли сочетать ретинол и витамин с', (a) => /время суток|через день|утром/i.test(a)],
    // RU multi-word ingredient
    ['что такое гиалуроновая кислота', (a) => /hyaluronic/i.test(a)],
  ];

  for (const [q, check] of cases) {
    it(`answers: "${q}"`, async () => {
      const r = await askSpirit(q, profile);
      expect(r.source).toBe('local-expert');
      expect(check(r.answer)).toBe(true);
    }, 30000);
  }

  it('follow-up inherits ingredient from history', async () => {
    const history: any[] = [
      { id: 'u1', role: 'user', content: 'что такое ретинол?', createdAt: '' },
      { id: 'a1', role: 'assistant', content: 'Retinol info...', createdAt: '' },
    ];
    const r = await askSpirit('а он безопасен при беременности?', profile, history);
    expect(/ретинол|retinol/i.test(r.answer)).toBe(true);
    expect(r.answer).toMatch(/беремен/i);
  }, 30000);

  it('answers in English for EN questions', async () => {
    const r = await askSpirit('what is niacinamide?', { ...profile, language: 'en' as const });
    expect(r.answer.length).toBeGreaterThan(50);
  }, 30000);
});
