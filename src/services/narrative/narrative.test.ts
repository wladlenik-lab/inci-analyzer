import { describe, it, expect } from 'vitest';
import type { AnalysisResult, Ingredient, UserProfile } from '../../types';
import { buildNarrative, getNarrativeBand, pickVariant, fill } from '.';
import { ALL_CATEGORY_IDS } from './categoryConfig';
import { HERO_HEADLINES, HERO_PARAGRAPHS } from './pools/hero';

function makeIngredient(name: string, position: number, rating: Ingredient['rating'] = 'good'): Ingredient {
  return {
    name,
    rating,
    functions: [],
    concentration: '',
    isMarketing: false,
    position,
  };
}

function makeAnalysis(productType: string, overallScore: number): AnalysisResult {
  return {
    id: `test-${productType}-${overallScore}`,
    date: '2026-01-01T00:00:00.000Z',
    productType,
    productTypeRu: 'Тест',
    rawComposition: 'Aqua, Glycerin, Niacinamide',
    overallScore,
    algorithmVerdict: 'Хороший продукт',
    ingredients: [
      makeIngredient('Aqua', 1),
      makeIngredient('Glycerin', 2),
      makeIngredient('Niacinamide', 3, 'unknown'),
    ],
    scales: [],
    comedogenic: [],
    warnings: [],
    conflicts: [],
    synergies: [],
    hasMarketingDoses: false,
    marketingIngredients: [],
    marketingDoseCount: 0,
    productProfile: {
      archetype: 'test',
      archetypeLabelRu: 'Тест',
      oneLiner: 'Тестовая формула',
      actions: [
        { axis: 'hydration', labelRu: 'Увлажнение', strength: 2, weight: 3, contributors: ['Glycerin'] },
        { axis: 'brightening', labelRu: 'Осветление', strength: 1, weight: 1.5, contributors: ['Niacinamide'] },
      ],
      flags: [{ code: 'FRAGRANCE_HIGH', labelRu: 'Отдушка высоко в составе', tone: 'warning' }],
      bestFor: [],
      avoidIf: [],
      concentrationConfidence: 0.5,
    },
    concentrationAnalysis: {
      detected: [],
      keyActives: [],
      confidenceScore: 0.6,
      activeSignals: [
        {
          name: 'Niacinamide',
          concentrationLabel: '2%',
          source: 'declared_by_brand',
          confidence: 'high',
          verdict: 'above_effective_threshold',
          note: '',
          minEffectivePct: 2,
          estimatedPctValue: 2,
          overallEvidenceScore: 24,
          categoryRelevanceScore: 0.9,
          concentrationEvidenceScore: 1,
          functionalEvidenceScore: 0.8,
          prominenceScore: 0.9,
          confidenceComponentScore: 1,
          role: 'core',
          tier: 'high',
          lowDoseActive: false,
          dbBacked: true,
          whyIncluded: 'test',
        },
        {
          name: 'Glycerin',
          concentrationLabel: '~5%',
          source: 'inci_position_estimate',
          confidence: 'medium',
          verdict: 'possible_working_range',
          note: '',
          minEffectivePct: null,
          estimatedPctValue: 5,
          overallEvidenceScore: 15,
          categoryRelevanceScore: 0.7,
          concentrationEvidenceScore: 0.7,
          functionalEvidenceScore: 0.8,
          prominenceScore: 0.6,
          confidenceComponentScore: 0.6,
          role: 'supportive',
          tier: 'medium',
          lowDoseActive: false,
          dbBacked: true,
          whyIncluded: 'test',
        },
      ],
    },
    analysisConfidence: { level: 'medium', source: 'database', score: 66 },
    comedogenicIndex: 0,
    comedogenicRisk: 'none',
    scoreExplanation: 'Тестовое объяснение оценки.',
  } as AnalysisResult;
}

const PROFILE = {
  skinType: 'dry',
  sensitivity: 'medium',
  concerns: ['hydration'],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: false,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'light',
} as UserProfile;

describe('bands', () => {
  it('maps 10-point scores to 4 bands', () => {
    expect(getNarrativeBand(10)).toBe('excellent');
    expect(getNarrativeBand(8)).toBe('excellent');
    expect(getNarrativeBand(7)).toBe('good');
    expect(getNarrativeBand(6)).toBe('good');
    expect(getNarrativeBand(5)).toBe('mixed');
    expect(getNarrativeBand(4)).toBe('mixed');
    expect(getNarrativeBand(3)).toBe('poor');
    expect(getNarrativeBand(0)).toBe('poor');
  });
});

describe('pick', () => {
  it('is deterministic for the same seed', () => {
    const pool = ['a', 'b', 'c', 'd'];
    expect(pickVariant(pool, 'seed-1')).toBe(pickVariant(pool, 'seed-1'));
  });

  it('fills slots and leaves unknown slots untouched', () => {
    expect(fill('Цель — {goal}. {unknown}', { goal: 'увлажнение' })).toBe(
      'Цель — увлажнение. {unknown}',
    );
  });
});

describe('hero copy volume', () => {
  it('has at least 20 headline variants', () => {
    const total = Object.values(HERO_HEADLINES).reduce((acc, p) => acc + p.length, 0);
    expect(total).toBeGreaterThanOrEqual(20);
  });

  it('has at least 40 paragraph variants', () => {
    const total = Object.values(HERO_PARAGRAPHS).reduce(
      (acc, fam) => acc + Object.values(fam).reduce((a, p) => a + p.length, 0),
      0,
    );
    expect(total).toBeGreaterThanOrEqual(40);
  });
});

describe('buildNarrative smoke — 23 категории × 4 бенда', () => {
  const categories = [...ALL_CATEGORY_IDS, 'other'];
  const scores = [9, 7, 5, 2];

  for (const category of categories) {
    for (const score of scores) {
      it(`renders complete narrative for ${category} @${score}`, () => {
        const model = buildNarrative(makeAnalysis(category, score), PROFILE, []);

        const strings = [
          model.title,
          model.subtitle,
          model.headline,
          model.paragraph,
          model.promisesIntro,
          model.activesSummary,
          model.personal.goal,
          model.personal.pregnancy,
          model.personal.sensitive,
          ...(model.routine ? [model.routine.stepLine, model.routine.bagNote] : []),
          ...model.promises.flatMap((p) => [p.title, p.body]),
          ...model.actives.flatMap((a) => [a.name, a.badgeLabel, a.comment]),
          ...model.attention.flatMap((a) => [a.title, a.body]),
          ...model.rationale.flatMap((r) => [r.title, r.subline]),
        ];

        for (const s of strings) {
          expect(s.length).toBeGreaterThan(0);
          expect(s).not.toMatch(/\{(goal|axis|nuance|activesLine|step|count|contributors)\}/);
        }
        expect(model.band).toBe(getNarrativeBand(score));
        expect(model.config.id).toBe(category === 'other' ? 'other' : category);

        // Категорийная индивидуальность: нюанс звучит в hero, категорийный
        // совет — в рутине, для каждой категории и каждого бенда.
        expect(model.paragraph).toContain(model.config.nuance.slice(0, 12));
        expect(
          model.config.routineNotes.some((n) => model.routine!.stepLine.includes(n.slice(0, 12))),
        ).toBe(true);
      });
    }
  }
});

describe('buildNarrative situational logic', () => {
  it('surfaces fragrance flag as attention card with action', () => {
    const model = buildNarrative(makeAnalysis('toner', 8), PROFILE, []);
    const fragrance = model.attention.find((a) => /отдуш|ароматиз/i.test(a.title));
    expect(fragrance).toBeTruthy();
    expect(fragrance?.action).toBeTruthy();
  });

  it('unknown-data info card lists actually unrecognized ingredients', () => {
    const model = buildNarrative(makeAnalysis('serum', 8), PROFILE, []);
    expect(model.unknownCount).toBe(1);
    const card = model.attention.find((a) => a.expandable && a.expandable.length > 0);
    expect(card?.expandable).toEqual(['Niacinamide']);
  });

  it('retinol product drops acids/retinol from compatible chips and goes PM', () => {
    const analysis = makeAnalysis('serum', 8);
    analysis.ingredients = [
      makeIngredient('Aqua', 1),
      { ...makeIngredient('Retinol', 2), isMarketing: false },
    ];
    const model = buildNarrative(analysis, PROFILE, []);
    expect(model.routine?.compatible).not.toContain('Ретинол');
    expect(model.routine?.compatible).not.toContain('Кислоты');
    expect(model.routine?.stepLine).toMatch(/вечер|PM|SPF/i);
  });

  it('same-family categories stay individual (shampoo vs hair_mask, conditioner vs hair_mask)', () => {
    const shampoo = buildNarrative(makeAnalysis('shampoo', 7), PROFILE, []);
    const hairMask = buildNarrative(makeAnalysis('hair_mask', 7), PROFILE, []);
    const conditioner = buildNarrative(makeAnalysis('conditioner', 7), PROFILE, []);

    expect(shampoo.title).not.toBe(hairMask.title);
    expect(shampoo.routine!.stepLine).not.toBe(hairMask.routine!.stepLine);
    expect(conditioner.routine!.stepLine).not.toBe(hairMask.routine!.stepLine);
    // Поверхности разные: скальп vs волосы — заголовки обещаний не совпадают.
    expect(shampoo.promises[0]?.title).not.toBe(conditioner.promises[0]?.title);
  });

  it('avoids tautology titles for cleanser with cleansing axis', () => {
    const analysis = makeAnalysis('cleanser', 8);
    analysis.productProfile!.actions = [
      { axis: 'cleansing' as any, labelRu: 'Очищение (волосы)', strength: 2, weight: 3, contributors: ['Aqua'] },
    ];
    const model = buildNarrative(analysis, PROFILE, []);
    expect(model.title).toBe('Очищение');
  });

  it('is deterministic across calls', () => {
    const a = buildNarrative(makeAnalysis('shampoo', 5), PROFILE, []);
    const b = buildNarrative(makeAnalysis('shampoo', 5), PROFILE, []);
    expect(a.headline).toBe(b.headline);
    expect(a.paragraph).toBe(b.paragraph);
  });

  it('pregnancy strip is honest: unknown and unsafe are not masked as safe', () => {
    const a = makeAnalysis('toner', 8);
    a.pregnancySafety = 'unknown';
    expect(buildNarrative(a, PROFILE, []).personal.pregnancy).toBe('Нет данных');

    const b = makeAnalysis('toner', 8);
    b.pregnancySafety = 'unsafe';
    expect(buildNarrative(b, PROFILE, []).personal.pregnancy).toBe('Стоп-лист');

    const c = makeAnalysis('toner', 8);
    c.pregnancySafety = 'safe';
    expect(buildNarrative(c, PROFILE, []).personal.pregnancy).toBe('Безопасно');
  });

  it('renders a fully English narrative for en profiles', () => {
    const enProfile = { ...PROFILE, language: 'en' as const };
    const model = buildNarrative(makeAnalysis('toner', 8), enProfile, []);

    const strings = [
      model.title,
      model.subtitle,
      model.headline,
      model.paragraph,
      model.promisesIntro,
      model.activesSummary,
      model.personal.pregnancy,
      model.routine?.stepLine ?? '',
      ...model.promises.flatMap((p) => [p.title, p.body]),
      ...model.rationale.flatMap((r) => [r.title, r.subline]),
    ];
    for (const s of strings) {
      expect(s.length).toBeGreaterThan(0);
      // Ни одного нераскрытого слота и ни одной кириллицы в EN-режиме.
      expect(s).not.toMatch(/\{(goal|axis|nuance|activesLine|step|count)\}/);
      expect(s).not.toMatch(/[\u0400-\u04FF]/);
    }
    expect(model.routine?.compatible.every((c) => !/[\u0400-\u04FF]/.test(c))).toBe(true);
  });
});
