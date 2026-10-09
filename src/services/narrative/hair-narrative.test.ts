import { describe, it, expect } from 'vitest';
import type { AnalysisResult, UserProfile } from '../../types';
import { buildNarrative } from '.';
import { ACTIVE_COMMENTS } from './pools/actives';
import { ACTIVE_COMMENTS_EN } from './pools/activesEn';

/**
 * Парити-тест «волосы ≠ лицо»: фиксирует P0/P1 фиксы, чтобы кожные тексты
 * больше не протекали на волосные продукты (заголовок, обещания, внимание,
 * rationale, PM-примечание рутины).
 */

function makeHairAnalysis(
  productType: string,
  lang: 'ru' | 'en',
  overrides: Partial<AnalysisResult> = {},
): AnalysisResult {
  return {
    id: `hair-${productType}-${lang}`,
    date: '2026-01-01T00:00:00.000Z',
    productType,
    productTypeRu: 'Тест',
    rawComposition: 'Aqua, Glycerin',
    overallScore: 7,
    algorithmVerdict: 'Хороший продукт',
    ingredients: [],
    scales: [],
    comedogenic: [],
    // «sulfat»/«sls» → группа drying; проверяем волосный рефрейм.
    warnings: lang === 'ru' ? ['SLS может сушить волосы'] : ['SLS may dry the hair'],
    conflicts: [],
    synergies: [],
    hasMarketingDoses: false,
    marketingIngredients: [],
    marketingDoseCount: 0,
    productProfile: {
      archetype: 'test',
      archetypeLabelRu: 'Тест',
      oneLiner: 'Тест',
      actions: [
        // Кожная ось без волосного копира — должна быть отфильтрована.
        {
          axis: 'brightening',
          labelRu: 'Осветление',
          strength: 3,
          weight: 9,
          contributors: ['Niacinamide'],
        },
        {
          axis: 'conditioning',
          labelRu: 'Кондиционирование',
          strength: 2,
          weight: 5,
          contributors: ['Dimethicone'],
        },
      ],
      flags: [{ code: 'FRAGRANCE_HIGH', labelRu: 'Отдушка высоко', tone: 'warning' }],
      bestFor: [],
      avoidIf: [],
      concentrationConfidence: 0.5,
    },
    concentrationAnalysis: {
      detected: [],
      keyActives: [],
      confidenceScore: 0.6,
      activeSignals: [],
    },
    analysisConfidence: { level: 'medium', source: 'database', score: 80 },
    comedogenicIndex: 4,
    // Кожные концепции — на волосах должны подавляться.
    comedogenicRisk: 'high',
    scoreExplanation: 'Тест.',
    ...overrides,
  } as unknown as AnalysisResult;
}

function makeProfile(lang: 'ru' | 'en'): UserProfile {
  return {
    skinType: 'normal',
    sensitivity: 'low',
    concerns: [],
    pregnancy: false,
    strictMode: false,
    language: lang,
    theme: 'light',
  } as unknown as UserProfile;
}

const RU_FORBIDDEN = [
  'для жирной кожи',
  'грибковых акне',
  'типу кожи',
  'утром обязателен SPF',
  'осветление пигмента',
  'реактивную кожу',
  'чувствительной коже',
  'забивать поры',
];

const EN_FORBIDDEN = [
  'oily skin',
  'fungal acne',
  'skin type',
  'SPF is mandatory',
  'pigment',
  'reactive skin',
  'clog pores',
];

function allText(m: ReturnType<typeof buildNarrative>): string {
  return [
    m.title,
    m.subtitle,
    m.headline,
    m.paragraph,
    m.effectSummary,
    m.activesSummary,
    ...(m.routine ? [m.routine.stepLine, m.routine.bagNote] : []),
    ...m.promises.flatMap((p) => [p.title, p.body]),
    ...m.attention.flatMap((a) => [a.title, a.body, a.action ?? '']),
    ...m.rationale.flatMap((r) => [r.title, r.subline]),
  ].join('\n');
}

const HAIR_TYPES = [
  'shampoo',
  'conditioner',
  'hair_mask',
  'hair_oil',
  'hair_serum',
  'leave_in',
  'styling',
  'scalp_care',
  'scalp_scrub',
  'hair_spf',
];

describe('hair narrative parity — no skin text leaks (RU)', () => {
  for (const type of HAIR_TYPES) {
    it(`${type}: не содержит кожных формулировок`, () => {
      const m = buildNarrative(makeHairAnalysis(type, 'ru'), makeProfile('ru'), []);
      const text = allText(m).toLowerCase();
      for (const bad of RU_FORBIDDEN) {
        expect(text, `в ${type} найдено «${bad}»`).not.toContain(bad.toLowerCase());
      }
    });
  }

  it('hair_mask (PM): рутина без «утром обязателен SPF»', () => {
    const m = buildNarrative(makeHairAnalysis('hair_mask', 'ru'), makeProfile('ru'), []);
    expect(m.routine?.stepLine ?? '').not.toContain('утром обязателен SPF');
  });

  it('hair: rationale даёт «Кому подойдёт по типу волос», а не тип кожи', () => {
    const m = buildNarrative(
      makeHairAnalysis('hair_oil', 'ru', {
        hairTypeFit: { straight: -1, wavy: 1, curly: 1, coily: 1 },
      }),
      makeProfile('ru'),
      [],
    );
    const titles = m.rationale.map((r) => r.title).join('|');
    expect(titles).toContain('Кому подойдёт по типу волос');
    expect(titles).not.toContain('типу кожи');
  });

  // Честность без анкеты: пустой профиль не должен порождать ни строк про
  // «ваш» тип, ни выдуманной пористости (раньше подставлялась 'medium').
  it('hair: пустой профиль — никаких «ваших» типов и пористости в тексте', () => {
    const m = buildNarrative(
      makeHairAnalysis('conditioner', 'ru', {
        hairTypeFit: { straight: 1, wavy: 1, curly: 0, coily: -1 },
      }),
      makeProfile('ru'),
      [],
    );
    const all = [
      m.title,
      m.subtitle,
      m.headline,
      m.paragraph,
      ...m.rationale.flatMap((r) => [r.title, r.subline]),
    ].join(' ');
    expect(all).not.toMatch(/пористост/i);
    expect(all).not.toMatch(/ваш(им|ой|)? (тип|типам|цели|коже)/i);
  });

  it('hair: негативные обещания переформулированы под волосы (drying)', () => {
    const m = buildNarrative(makeHairAnalysis('shampoo', 'ru'), makeProfile('ru'), []);
    const neg = m.promises
      .filter((p) => p.negative)
      .map((p) => `${p.title} ${p.body}`)
      .join('\n');
    // Кожная версия drying содержит «кожа будет компенсаторно» — её быть не должно.
    expect(neg.toLowerCase()).not.toContain('кожа будет компенсаторно');
  });
});

describe('hair narrative parity — no skin text leaks (EN)', () => {
  for (const type of HAIR_TYPES) {
    it(`${type}: contains no skin wordings`, () => {
      const m = buildNarrative(makeHairAnalysis(type, 'en'), makeProfile('en'), []);
      const text = allText(m).toLowerCase();
      for (const bad of EN_FORBIDDEN) {
        expect(text, `found "${bad}" in ${type}`).not.toContain(bad.toLowerCase());
      }
    });
  }
});

describe('hair title comes from the analyzer dimension, not a skin axis', () => {
  const growthScales = [
    { id: 'growth_stimulation', name: 'Стимуляция роста', score: 9, maxScore: 10 },
    { id: 'antioxidant_protection', name: 'Антиоксидантная защита', score: 4, maxScore: 10 },
    { id: 'overall', name: 'Общая оценка', score: 7, maxScore: 10 },
  ] as unknown as AnalysisResult['scales'];

  it('RU: сыворотка для роста называется «стимулирующая рост», а не «осветляющая»', () => {
    const m = buildNarrative(
      makeHairAnalysis('hair_serum', 'ru', { scales: growthScales }),
      makeProfile('ru'),
      [],
    );
    expect(m.title.toLowerCase()).toContain('рост');
    expect(m.title.toLowerCase()).not.toContain('осветл');
    expect(m.subtitle.toLowerCase()).toContain('стимуляция роста');
  });

  it('EN: growth serum is titled "growth-stimulating", not "brightening"', () => {
    const m = buildNarrative(
      makeHairAnalysis('hair_serum', 'en', { scales: growthScales }),
      makeProfile('en'),
      [],
    );
    expect(m.title.toLowerCase()).toContain('growth');
    expect(m.title.toLowerCase()).not.toContain('brightening');
    expect(m.subtitle.toLowerCase()).toContain('growth stimulation');
  });

  it('conditioner: нет тавтологии «Кондиционирующий кондиционер»', () => {
    const scales = [
      { id: 'conditioning', name: 'Кондиционирование', score: 9, maxScore: 10 },
    ] as unknown as AnalysisResult['scales'];
    const m = buildNarrative(
      makeHairAnalysis('conditioner', 'ru', { scales }),
      makeProfile('ru'),
      [],
    );
    expect(m.title.toLowerCase()).not.toContain('кондиционирующий кондиционер');
  });
});

describe('hair SPF keeps acronyms readable', () => {
  const uvScales = [
    { id: 'uv_protection', name: 'UV-защита', score: 9, maxScore: 10 },
  ] as unknown as AnalysisResult['scales'];

  it('RU: «SPF для волос» и «UV-защита», а не «spf»/«uv»', () => {
    const m = buildNarrative(
      makeHairAnalysis('hair_spf', 'ru', { scales: uvScales }),
      makeProfile('ru'),
      [],
    );
    expect(m.title).toContain('SPF');
    expect(m.title).not.toMatch(/\bspf\b/);
    expect(m.subtitle).toContain('UV-защита');
    expect(m.subtitle).not.toMatch(/\buv\b/);
  });

  it('EN: "hair SPF" and "UV protection" keep caps', () => {
    const m = buildNarrative(
      makeHairAnalysis('hair_spf', 'en', { scales: uvScales }),
      makeProfile('en'),
      [],
    );
    expect(m.title).toContain('SPF');
    expect(m.subtitle).toContain('UV protection');
  });
});

describe('active-row comments are surface-neutral (no skin wording)', () => {
  const flatten = (c: typeof ACTIVE_COMMENTS) =>
    Object.values(c)
      .flatMap((v) => [...v.leaveOn, ...v.rinseOff])
      .join('\n')
      .toLowerCase();

  it('RU: нет «с кожей»/«на кожу» в комментариях активов', () => {
    const all = flatten(ACTIVE_COMMENTS);
    expect(all).not.toContain('с кожей');
    expect(all).not.toContain('на кожу');
  });

  it('EN: no "with skin"/"for the skin" in active comments', () => {
    const all = flatten(ACTIVE_COMMENTS_EN as typeof ACTIVE_COMMENTS);
    expect(all).not.toContain('with skin');
    expect(all).not.toContain('for the skin');
  });
});

describe('scalp/growth serum uses scalp surface, not length', () => {
  const growthScales = [
    { id: 'growth_stimulation', name: 'Стимуляция роста', score: 9, maxScore: 10 },
    { id: 'hydration', name: 'Увлажнение', score: 4, maxScore: 10 },
  ] as unknown as AnalysisResult['scales'];

  function withScalpActions(lang: 'ru' | 'en') {
    const a = makeHairAnalysis('hair_serum', lang, { scales: growthScales });
    // Осевые действия, которые имеют scalp-копир (soothing/hydration),
    // как в реальном пайплайне для сыворотки для роста.
    (a.productProfile as unknown as { actions: unknown[] }).actions = [
      {
        axis: 'soothing',
        labelRu: 'Успокоение',
        strength: 2,
        weight: 5,
        contributors: ['Panthenol'],
      },
      {
        axis: 'hydration',
        labelRu: 'Увлажнение',
        strength: 2,
        weight: 4,
        contributors: ['Glycerin'],
      },
    ];
    return a;
  }

  it('RU: обещания про кожу головы/скальп, не про длину', () => {
    const m = buildNarrative(withScalpActions('ru'), makeProfile('ru'), []);
    const text = m.promises
      .map((p) => `${p.title} ${p.body}`)
      .join('\n')
      .toLowerCase();
    expect(text).toMatch(/кож[еи] головы|скальп/);
    expect(text).not.toContain('длины');
    expect(text).not.toContain('сечения');
  });

  it('EN: promises talk about scalp, not length', () => {
    const m = buildNarrative(withScalpActions('en'), makeProfile('en'), []);
    const text = m.promises
      .map((p) => `${p.title} ${p.body}`)
      .join('\n')
      .toLowerCase();
    expect(text).toContain('scalp');
    expect(text).not.toContain('split ends');
    expect(text).not.toContain('the length');
  });
});

describe('UV filter is never labeled marketing/trace', () => {
  function uvSignal() {
    return {
      name: 'Benzophenone-4',
      concentrationLabel: '2-5%',
      source: 'inci_position_estimate',
      confidence: 'medium',
      verdict: 'insufficient_data',
      role: 'weak',
      overallEvidenceScore: 10,
      minEffectivePct: null,
      estimatedPctValue: 3,
    };
  }

  it('hair_spf: бензофенон-4 (insufficient_data) → badge uv_filter, не «маркетинг»/«рабочая доза»', () => {
    const a = makeHairAnalysis('hair_spf', 'ru', {
      scales: [
        { id: 'uv_protection', name: 'UV-защита', score: 9, maxScore: 10 },
      ] as unknown as AnalysisResult['scales'],
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        confidenceScore: 0.6,
        activeSignals: [uvSignal()],
      } as unknown as AnalysisResult['concentrationAnalysis'],
    });
    const m = buildNarrative(a, makeProfile('ru'), []);
    const uv = m.actives.find((x) => x.name === 'Benzophenone-4');
    expect(uv).toBeDefined();
    // Честность: признанный фильтр — не «маркетинг», но и НЕ «рабочая доза»
    // (концентрация и фактический SPF/UVA по списку INCI не измерялись).
    expect(uv?.badge).toBe('uv_filter');
    expect(uv?.badgeLabel).toBe('UV-фильтр');
    expect((uv?.comment ?? '').toLowerCase()).not.toContain('маркетинг');
    expect((uv?.comment ?? '').toLowerCase()).not.toContain('рабочая доза');
    // Роль не должна оставаться «слабый сигнал» — фильтр является ядром защиты.
    expect((uv?.meta ?? '').toLowerCase()).not.toContain('слабый сигнал');
  });
});

describe('hair PM note fits rinse-off vs leave-on', () => {
  it('hair_mask (rinse-off, PM): без «утром вымойте» и без SPF', () => {
    const m = buildNarrative(makeHairAnalysis('hair_mask', 'ru'), makeProfile('ru'), []);
    const step = m.routine?.stepLine ?? '';
    expect(step).not.toContain('утром вымойте');
    expect(step).not.toContain('утром обязателен SPF');
  });

  it('scalp_care (leave-on, PM): без «утром вымойте» (не противоречит «не смывать»)', () => {
    const m = buildNarrative(makeHairAnalysis('scalp_care', 'ru'), makeProfile('ru'), []);
    const step = m.routine?.stepLine ?? '';
    expect(step).not.toContain('утром вымойте');
  });
});
