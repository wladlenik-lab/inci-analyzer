import { describe, it, expect } from 'vitest';
import type { AnalysisResult, Ingredient, UserProfile } from '../../types';
import { buildNarrative, getNarrativeBand, pickVariant, fill } from '.';
import type { FormulaCharacter, NarrativeBand } from './types';
import { ALL_CATEGORY_IDS } from './categoryConfig';
import { HERO_HEADLINES, HERO_PARAGRAPHS } from './pools/hero';
import { EFFECT_SUMMARY } from './pools/effectSummary';
import { EFFECT_SUMMARY_EN } from './pools/effectSummaryEn';
import { ACTIVE_GLOSS } from './pools/activeGloss';
import { ACTIVE_GLOSS_EN } from './pools/activeGlossEn';

function makeIngredient(
  name: string,
  position: number,
  rating: Ingredient['rating'] = 'good',
): Ingredient {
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
        {
          axis: 'hydration',
          labelRu: 'Увлажнение',
          strength: 2,
          weight: 3,
          contributors: ['Glycerin'],
        },
        {
          axis: 'brightening',
          labelRu: 'Осветление',
          strength: 1,
          weight: 1.5,
          contributors: ['Niacinamide'],
        },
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
          model.effectSummary,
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
          expect(s).not.toMatch(
            /\{(goal|axis|nuance|activesLine|step|count|contributors|nounLower|surfaceNom|surfaceDat|surfaceGen)\}/,
          );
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

  it('hides the unknown-data card when every ingredient is recognized, even at low analysisConfidence', () => {
    const analysis = makeAnalysis('serum', 8);
    // Every ingredient resolves, but the confidence score stays low — this used to
    // fabricate a banner with an empty "Посмотреть список".
    analysis.ingredients = analysis.ingredients.map((i) => ({ ...i, rating: 'good' as const }));
    analysis.analysisConfidence = { level: 'low', source: 'database', score: 40 };
    const model = buildNarrative(analysis, PROFILE, []);
    expect(model.unknownCount).toBe(0);
    expect(model.attention.some((a) => a.expandable)).toBe(false);
    const transparency = model.rationale.find((r) => r.id === 'transparency');
    expect(transparency?.subline).toBe('Все компоненты опознаны базой');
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
      {
        axis: 'cleansing' as any,
        labelRu: 'Очищение (волосы)',
        strength: 2,
        weight: 3,
        contributors: ['Aqua'],
      },
    ];
    const model = buildNarrative(analysis, PROFILE, []);
    expect(model.title).toBe('Очищение');
  });

  it('не показывает обещание «очищение» на leave-on сыворотке, но показывает на умывалке', () => {
    const cleansing = {
      axis: 'cleansing' as any,
      labelRu: 'Очищение',
      strength: 3 as const,
      weight: 4,
      contributors: ['XANTHAN GUM'],
    };
    const hydration = {
      axis: 'hydration' as any,
      labelRu: 'Увлажнение',
      strength: 3 as const,
      weight: 4,
      contributors: ['GLYCERIN'],
    };
    // Сыворотка: ось cleansing (от загустителя) не должна порождать «Очищение».
    // Маркер покрывает все evidence-варианты копира оси cleansing (confirmed /
    // likely / weak), в т.ч. «Моющая база…», «…после умывания».
    const cleansingMarker = /очищени|умывани|городскую|Моющая/i;
    const serum = makeAnalysis('serum', 7);
    serum.productProfile!.actions = [hydration, cleansing];
    const serumModel = buildNarrative(serum, PROFILE, []);
    expect(serumModel.promises.some((p) => cleansingMarker.test(`${p.title} ${p.body}`))).toBe(
      false,
    );

    // Умывалка: cleansing — по назначению, обещание остаётся.
    const cleanser = makeAnalysis('cleanser', 8);
    cleanser.productProfile!.actions = [cleansing, hydration];
    const cleanserModel = buildNarrative(cleanser, PROFILE, []);
    expect(cleanserModel.promises.some((p) => cleansingMarker.test(`${p.title} ${p.body}`))).toBe(
      true,
    );
  });

  it('is deterministic across calls', () => {
    const a = buildNarrative(makeAnalysis('shampoo', 5), PROFILE, []);
    const b = buildNarrative(makeAnalysis('shampoo', 5), PROFILE, []);
    expect(a.headline).toBe(b.headline);
    expect(a.paragraph).toBe(b.paragraph);
    expect(a.effectSummary).toBe(b.effectSummary);
    expect(a.actives.map((x) => x.gloss).join('|')).toBe(b.actives.map((x) => x.gloss).join('|'));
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
      model.effectSummary,
      model.activesSummary,
      model.personal.pregnancy,
      model.routine?.stepLine ?? '',
      ...model.promises.flatMap((p) => [p.title, p.body]),
      ...model.rationale.flatMap((r) => [r.title, r.subline]),
    ];
    for (const s of strings) {
      expect(s.length).toBeGreaterThan(0);
      // Ни одного нераскрытого слота и ни одной кириллицы в EN-режиме.
      expect(s).not.toMatch(
        /\{(goal|axis|nuance|activesLine|step|count|contributors|nounLower|surfaceNom|surfaceDat|surfaceGen)\}/,
      );
      expect(s).not.toMatch(/[Ѐ-ӿ]/);
    }
    expect(model.routine?.compatible.every((c) => !/[\u0400-\u04FF]/.test(c))).toBe(true);
  });
});

describe('effect summary — зона × характер формулы', () => {
  const setVerdicts = (a: AnalysisResult, verdict: string) => {
    for (const s of a.concentrationAnalysis?.activeSignals ?? []) {
      s.verdict = verdict as typeof s.verdict;
    }
  };

  const makeMarketing = (score: number) => {
    const a = makeAnalysis('serum', score);
    setVerdicts(a, 'below_likely_threshold');
    a.marketingIngredients = ['Aloe Barbadensis Leaf Juice'];
    return a;
  };
  const makeBasic = (score: number) => {
    const a = makeAnalysis('serum', score);
    if (a.concentrationAnalysis) a.concentrationAnalysis.activeSignals = [];
    a.marketingIngredients = [];
    return a;
  };
  const makePartial = (score: number) => {
    const a = makeAnalysis('serum', score);
    const second = a.concentrationAnalysis?.activeSignals?.[1];
    if (second) second.verdict = 'below_likely_threshold';
    return a;
  };

  const NO_UNFILLED =
    /\{(goal|axis|nuance|activesLine|contributors|nounLower|surfaceNom|surfaceDat|surfaceGen)\}/;

  it('marketing character always carries a minimal-effect qualifier', () => {
    for (const score of [7, 5, 2]) {
      const summary = buildNarrative(makeMarketing(score), PROFILE, []).effectSummary;
      expect(summary).toMatch(/минимальн|фон|слаб|не стоит ждать/i);
      expect(summary).not.toMatch(NO_UNFILLED);
    }
  });

  it('basic character explains the base-is-the-role situation', () => {
    for (const score of [9, 6, 3]) {
      const summary = buildNarrative(makeBasic(score), PROFILE, []).effectSummary;
      expect(summary).toMatch(/баз|фон|свою роль|не нужны/i);
      expect(summary).not.toMatch(NO_UNFILLED);
    }
  });

  it('poor band never promises a positive outcome', () => {
    const variants = [
      buildNarrative(makeAnalysis('serum', 2), PROFILE, []).effectSummary,
      buildNarrative(makeMarketing(2), PROFILE, []).effectSummary,
      buildNarrative(makeBasic(2), PROFILE, []).effectSummary,
      buildNarrative(makePartial(2), PROFILE, []).effectSummary,
    ];
    for (const summary of variants) {
      expect(summary).toMatch(/сухост|раздраж|риск|спорн|вред|агрессив|ничего|пустой/i);
    }
  });

  it('excellent × working names a concrete effect with a time horizon', () => {
    const summary = buildNarrative(makeAnalysis('serum', 9), PROFILE, []).effectSummary;
    expect(summary).toMatch(/недел/i);
  });

  it('partial character separates working and marketing parts', () => {
    const summary = buildNarrative(makePartial(5), PROFILE, []).effectSummary;
    expect(summary.length).toBeGreaterThan(0);
    expect(summary).not.toMatch(NO_UNFILLED);
  });

  it('RU/EN summary pools are structurally parallel (16 cells × 3 variants)', () => {
    const bands: NarrativeBand[] = ['excellent', 'good', 'mixed', 'poor'];
    const chars: FormulaCharacter[] = ['marketing', 'basic', 'partial', 'working'];
    for (const band of bands) {
      for (const ch of chars) {
        expect(EFFECT_SUMMARY[band][ch]).toHaveLength(3);
        expect(EFFECT_SUMMARY_EN[band][ch]).toHaveLength(3);
      }
    }
  });
});

describe('effect summary pools — аудит всех 96 вариантов', () => {
  const bands: NarrativeBand[] = ['excellent', 'good', 'mixed', 'poor'];
  const chars: FormulaCharacter[] = ['marketing', 'basic', 'partial', 'working'];
  const SAMPLE_SLOTS = {
    goal: 'увлажнение',
    axis: 'Увлажнение',
    activesLine: '1 актив в рабочей дозе',
    nuance: 'Нюанс.',
    nounLower: 'сыворотка',
    surfaceNom: 'кожа',
    surfaceDat: 'коже',
    surfaceGen: 'кожи',
    contributors: 'Niacinamide',
  };

  const variantsOf = (pool: typeof EFFECT_SUMMARY) =>
    bands.flatMap((band) =>
      chars.flatMap((ch) => pool[band][ch].map((template) => ({ band, ch, template }))),
    );

  it('every template fills cleanly — no unknown or misspelled slots', () => {
    for (const pool of [EFFECT_SUMMARY, EFFECT_SUMMARY_EN]) {
      for (const { band, ch, template } of variantsOf(pool)) {
        expect(fill(template, SAMPLE_SLOTS), `${band}×${ch}: ${template}`).not.toMatch(
          /\{[a-zA-Z_]+\}/,
        );
      }
    }
  });

  it('every marketing variant carries the minimal-effect qualifier (RU + EN)', () => {
    for (const { band, template } of variantsOf(EFFECT_SUMMARY).filter(
      (v) => v.ch === 'marketing',
    )) {
      expect(template, `RU ${band}`).toMatch(/минимальн|фон|слаб|не стоит ждать/i);
    }
    for (const { band, template } of variantsOf(EFFECT_SUMMARY_EN).filter(
      (v) => v.ch === 'marketing',
    )) {
      expect(template, `EN ${band}`).toMatch(/minimal|background/i);
    }
  });

  it('every poor variant names a risk and never promises a positive outcome', () => {
    for (const { ch, template } of variantsOf(EFFECT_SUMMARY).filter((v) => v.band === 'poor')) {
      expect(template, `RU ${ch}`).toMatch(
        /сухост|раздраж|риск|спорн|вред|агрессив|ничего|пустой/i,
      );
    }
    for (const { ch, template } of variantsOf(EFFECT_SUMMARY_EN).filter((v) => v.band === 'poor')) {
      expect(template, `EN ${ch}`).toMatch(
        /risk|irritat|dry|harm|questionable|aggressive|empty|nothing/i,
      );
    }
  });

  it('every basic variant explains the base-is-the-role situation', () => {
    for (const { ch, template } of variantsOf(EFFECT_SUMMARY).filter((v) => v.ch === 'basic')) {
      expect(template, `RU ${ch}`).toMatch(/баз|фон|свою роль|не нужны/i);
    }
    for (const { ch, template } of variantsOf(EFFECT_SUMMARY_EN).filter((v) => v.ch === 'basic')) {
      expect(template, `EN ${ch}`).toMatch(/base|background|role/i);
    }
  });

  it('excellent × working always names a time horizon', () => {
    for (const { template } of variantsOf(EFFECT_SUMMARY).filter(
      (v) => v.band === 'excellent' && v.ch === 'working',
    )) {
      expect(template).toMatch(/недел/i);
    }
    for (const { template } of variantsOf(EFFECT_SUMMARY_EN).filter(
      (v) => v.band === 'excellent' && v.ch === 'working',
    )) {
      expect(template).toMatch(/week/i);
    }
  });
});

describe('actives glosses — «что это и зачем»', () => {
  it('known actives get curated RU glosses', () => {
    const model = buildNarrative(makeAnalysis('serum', 8), PROFILE, []);
    const niacin = model.actives.find((a) => a.name === 'Niacinamide');
    expect(niacin?.gloss).toContain('Витамин B3');
    const glycerin = model.actives.find((a) => a.name === 'Glycerin');
    expect(glycerin?.gloss).toContain('Глицерин');
  });

  it('EN glosses contain no Cyrillic', () => {
    const enProfile = { ...PROFILE, language: 'en' as const };
    const model = buildNarrative(makeAnalysis('serum', 8), enProfile, []);
    expect(model.effectSummary).not.toMatch(/[\u0400-\u04FF]/);
    for (const a of model.actives) {
      expect(a.gloss).not.toMatch(/[\u0400-\u04FF]/);
    }
  });

  it('gloss pools are parallel (same regexes, same length)', () => {
    expect(ACTIVE_GLOSS_EN).toHaveLength(ACTIVE_GLOSS.length);
    ACTIVE_GLOSS.forEach(([re], i) => {
      expect(ACTIVE_GLOSS_EN[i][0].source).toBe(re.source);
    });
  });

  it('water-like names never appear as marketing rows', () => {
    const a = makeAnalysis('serum', 5);
    if (a.concentrationAnalysis) a.concentrationAnalysis.activeSignals = [];
    a.marketingIngredients = ['Aqua', 'Aloe Barbadensis Leaf Juice'];
    const model = buildNarrative(a, PROFILE, []);
    expect(model.actives.some((x) => x.name === 'Aqua')).toBe(false);
    expect(model.actives.some((x) => x.name === 'Aloe Barbadensis Leaf Juice')).toBe(true);
  });
});

describe('unknown-count pluralization', () => {
  it('RU: карточка «N компонент…» согласована (не «1 компонентов»)', () => {
    // makeAnalysis даёт ровно 1 компонент с rating 'unknown' → count = 1.
    const m = buildNarrative(makeAnalysis('serum', 8), PROFILE, []);
    const title = m.attention.map((a) => a.title).join('|');
    // Допустимы: корректные формы склонения или бесколичественный вариант.
    expect(title).toMatch(
      /(\b1 компонент\b|\b[234] компонента\b|\b(0|[5-9]|\d{2,}) компонентов\b|Не все компоненты)/,
    );
    expect(title).not.toContain('1 компонентов');
  });
});
