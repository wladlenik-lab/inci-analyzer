import { describe, it, expect } from 'vitest';
import type { AnalysisResult, Ingredient, UserProfile } from '../../types';
import { buildNarrative, getNarrativeBand, pickVariant, fill } from '.';
import type { FormulaCharacter, NarrativeBand } from './types';
import { ALL_CATEGORY_IDS, getCategoryConfig } from './categoryConfig';
import { HERO_HEADLINES, HERO_PARAGRAPHS } from './pools/hero';
import { HERO_HEADLINES_EN, HERO_PARAGRAPHS_EN } from './pools/heroEn';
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

describe('честность подписей (проклик 15–16.10.2026)', () => {
  it('цель в персональной полосе всегда с заглавной, откуда бы она ни пришла', () => {
    // Словари осей дают разный регистр: `productActions` — «Очищение»,
    // `ingredientLabels`/`HAIR_AXIS_LABEL` — «очищение». На экране крем читался
    // как «Восстановление барьера», а шампунь — как «очищение».
    const hair = makeAnalysis('shampoo', 6);
    hair.productProfile = {
      ...hair.productProfile!,
      actions: [
        {
          axis: 'hydration',
          labelRu: 'увлажнение',
          strength: 3,
          weight: 4,
          contributors: ['Glycerin'],
        },
      ],
    };
    expect(buildNarrative(hair, PROFILE, []).personal.goal).toBe('Увлажнение');

    const sun = makeAnalysis('spf', 8);
    sun.productProfile = {
      ...sun.productProfile!,
      actions: [
        {
          axis: 'sun_protection',
          labelRu: 'УФ-защита',
          strength: 3,
          weight: 4,
          contributors: ['Glycerin'],
        },
      ],
    };
    // Заглавные аббревиатуры не деформировать: «УФ-защита» остаётся как есть.
    expect(buildNarrative(sun, PROFILE, []).personal.goal).toBe('УФ-защита');
  });

  it('карточка «РИСК» называет ингредиенты, из-за которых она появилась', () => {
    // Прежняя версия ставила пустой список: человек видел «риск» без единого
    // имени и не понимал, чего избегать в составе.
    const a = makeAnalysis('cream', 6);
    a.warnings = ['result.warnComedogenic:Isopropyl Myristate,Cocos Nucifera Oil'];
    a.comedogenic = [
      { name: 'Isopropyl Myristate', rating: 5, description: '' },
      { name: 'Cocos Nucifera Oil', rating: 4, description: '' },
      { name: 'Glycerin', rating: 1, description: '' },
    ];
    const model = buildNarrative(a, PROFILE, []);
    const negative = model.promises.find((p) => p.negative);
    expect(negative).toBeTruthy();
    expect(negative!.ingredients).toContain('Isopropyl Myristate');
    expect(negative!.ingredients).toContain('Cocos Nucifera Oil');
    // Низкий рейтинг комедогенности не приплетается.
    expect(negative!.ingredients).not.toContain('Glycerin');
  });

  /**
   * A2: запрещённое в ЕС вещество (COSING Annex II). До 18.10.2026 такого
   * сигнала не существовало: реестр отдавал гидрохинон обычным активом с
   * рейтингом `good`, и экран про это молчал.
   */
  it('запрещённое вещество получает отдельную карточку и называет себя', () => {
    const a = makeAnalysis('cream', 6);
    a.prohibited = ['Hydroquinone'];
    const model = buildNarrative(a, PROFILE, []);
    const card = model.attention.find((x) => /запрещ/i.test(`${x.title} ${x.body}`));
    expect(card, 'карточка про запрет обязана появиться').toBeTruthy();
    // Жёсткость формулировки: это не «возможный нюанс», а основание не наносить.
    // Варианты пула равнозначны (Annex II / «запрещённое в косметике в ЕС»),
    // поэтому проверяем смысл, а не конкретную синонимичную фразу.
    expect(card!.body).toMatch(/Annex II|запрещённое в косметике в ЕС/i);
    expect(card!.expandable).toEqual(['Hydroquinone']);
  });

  it('без запрещённых позиций карточка не появляется (детектор не декоративный)', () => {
    const model = buildNarrative(makeAnalysis('cream', 6), PROFILE, []);
    expect(model.attention.some((x) => /запрещ/i.test(`${x.title} ${x.body}`))).toBe(false);
  });

  /**
   * Обещание не имеет права опираться на запрещённое вещество. Прогон по живому
   * приложению 19.10.2026 показал экран, где «Тон ровнее, пост-акне уходит
   * быстрее — ПОДТВЕРЖДЕНО · HYDROQUINONE, NIACINAMIDE» стояло рядом с карточкой
   * «запрещено в ЕС, не используйте средство».
   */
  it('запрещённое вещество исчезает из оснований обещаний', () => {
    const a = makeAnalysis('serum', 5);
    a.prohibited = ['Hydroquinone'];
    a.ingredients = [
      ...a.ingredients,
      { ...a.ingredients[0], name: 'Hydroquinone', prohibited: true },
    ];
    a.productProfile!.actions = [
      {
        axis: 'brightening',
        labelRu: 'Осветление',
        strength: 2,
        weight: 2,
        contributors: ['Hydroquinone'],
      },
      {
        axis: 'anti_aging',
        labelRu: 'Антивозрастное',
        strength: 2,
        weight: 2,
        contributors: ['Hydroquinone', 'Niacinamide'],
      },
    ];
    const model = buildNarrative(a, PROFILE, []);
    const positive = model.promises.filter((p) => !p.negative);

    // Ось, державшаяся только на запрещённом, не обещается вовсе.
    expect(positive.some((p) => p.ingredients.includes('Hydroquinone'))).toBe(false);
    // А смешанная ось остаётся, но называет только легальный компонент.
    expect(positive.every((p) => p.ingredients.length > 0)).toBe(true);
    expect(JSON.stringify(positive)).not.toMatch(/hydroquinone/i);
  });

  it('группа «prohibited» не зависит от поверхности: на волосах тоже видно', () => {
    const a = makeAnalysis('shampoo', 6);
    a.prohibited = ['Mercury'];
    const model = buildNarrative(a, PROFILE, []);
    expect(model.attention.some((x) => /запрещ/i.test(`${x.title} ${x.body}`))).toBe(true);
  });

  it('SPF говорит, что силу защиты по INCI проверить нельзя', () => {
    const model = buildNarrative(makeAnalysis('spf', 8), PROFILE, []);
    expect(model.paragraph).toContain('проверить нельзя');
  });

  it('hero не содержит фактов, которых у приложения нет (цена)', () => {
    // «За эти деньги обычно находят честнее» — проклик 16.10.2026: цена ни при
    // каком вводе составу не известна, а фраза утвержала обратное. Правило
    // проверяется по всему матриксу hero-копии (RU + EN), а не по одной строке:
    // цена может вернуться в любую другую ячейку.
    const forbidden =
      /за эти деньги|за такие деньги|деньги \u2014|за \d+ ?₽|₽|for this money|price|\$/i;
    const offenders: string[] = [];
    for (const [lang, pool] of [
      ['ru', HERO_PARAGRAPHS],
      ['en', HERO_PARAGRAPHS_EN],
    ] as const) {
      for (const [band, families] of Object.entries(pool)) {
        for (const [family, variants] of Object.entries(families)) {
          for (const text of variants) {
            if (forbidden.test(text)) offenders.push(`${lang}/${band}/${family}: ${text}`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('«чувствительная кожа» не может быть «безопасно» рядом с EU-аллергенами', () => {
    // Карточка «На что обратить внимание» говорит про аллергены прямо: «самая
    // частая причина контактных реакций». Тайл при этом оставался «Безопасно»,
    // потому что группа allergen в список оснований не входила (проклик
    // 16.10.2026). И число нюансов обязано быть фактическим, а не «1».
    const a = makeAnalysis('cream', 8);
    a.allergens = ['Linalool', 'Limonene'];
    const model = buildNarrative(a, PROFILE, []);
    expect(model.personal.sensitive).toMatch(/нюанс/);
    expect(model.personal.sensitiveTone).toBe('nuance');
    expect(model.personal.sensitive).toMatch(/^\d+ нюанс/);

    const clean = makeAnalysis('cream', 8);
    clean.allergens = [];
    clean.productProfile!.flags = [];
    const calm = buildNarrative(clean, PROFILE, []);
    expect(calm.personal.sensitive).toBe('Известных нюансов нет');
    expect(calm.personal.sensitiveTone).toBe('ok');
  });

  it('hero-пулы RU и EN зеркальны по составу ячеек и числу вариантов', () => {
    // Пулы копируются руками, и расхождение набирается незаметно: правят RU,
    // а EN-пользователь получает либо пустую строку, либо старый набор фраз.
    // Тот же закон, что уже закреплен для attention-групп и актив-глоссов,
    // теперь распространён и на hero (правка 16.10.2026 добавила третий вариант
    // в mixed.treat — зеркало обязано быть рядом).
    expect(Object.keys(HERO_PARAGRAPHS_EN).sort()).toEqual(Object.keys(HERO_PARAGRAPHS).sort());
    for (const [band, families] of Object.entries(HERO_PARAGRAPHS)) {
      const enFamilies =
        HERO_PARAGRAPHS_EN[band as keyof typeof HERO_PARAGRAPHS_EN] ?? ({} as never);
      expect(Object.keys(enFamilies).sort(), `bands/${band}`).toEqual(Object.keys(families).sort());
      for (const [family, variants] of Object.entries(families)) {
        const en = (enFamilies as Record<string, string[]>)[family] ?? [];
        expect(en.length, `${band}/${family}: разное число вариантов`).toBe(variants.length);
        for (const [i, text] of variants.entries()) {
          expect(text.trim().length, `${band}/${family}[${i}] RU пустой`).toBeGreaterThan(0);
          expect(en[i]?.trim().length, `${band}/${family}[${i}] EN пустой`).toBeGreaterThan(0);
        }
      }
    }
    for (const band of Object.keys(HERO_HEADLINES) as NarrativeBand[]) {
      expect(HERO_HEADLINES_EN[band]).toHaveLength(HERO_HEADLINES[band].length);
    }
  });

  it('ни одна копия пула не выдумывает арифметику состава', () => {
    // «Половина обещаний — маркетинг» звучала при любом соотношении рабочих и
    // нерабочих сигналов (проклик 16.10.2026), то есть текст самостоятельно
    // считал то, чего в нём нет. Доли, проценты и «большинство» обязаны приходить
    // из расчёта (слоты вроде {activesLine}), а не из копировальной строки.
    const forbidden =
      /\bполовина\b|\bполовиной\b|\bбольшинств|\bменьшинств|\bтреть состав|half of|majority of|minority of/i;
    const pools: Record<string, unknown> = {
      HERO_PARAGRAPHS,
      HERO_PARAGRAPHS_EN,
      HERO_HEADLINES,
      HERO_HEADLINES_EN,
      EFFECT_SUMMARY,
      EFFECT_SUMMARY_EN,
      ACTIVE_GLOSS,
      ACTIVE_GLOSS_EN,
    };
    const offenders: string[] = [];
    for (const [name, pool] of Object.entries(pools)) {
      for (const text of JSON.stringify(pool).split('","')) {
        const clean = text.replace(/^\[?"?|"?\]?$/g, '');
        if (forbidden.test(clean)) offenders.push(`${name}: ${clean.slice(0, 80)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('диагноз hero про дозы звучит только когда дозы действительно меньшинство', () => {
    // Проклик 16.10.2026: при «4 из 6 активов в рабочих дозах» вердикт говорил
    // «главная проблема — дозы». Два разных диагноза про один состав — это не
    // стиль, это ошибка. Выбор варианта обязаны делать факты.
    const signal = (name: string, verdict: string) => ({
      name,
      concentrationLabel: '1%',
      source: 'inci_position_estimate',
      confidence: 'medium',
      verdict,
      note: '',
      minEffectivePct: 1,
      estimatedPctValue: 1,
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
    });
    // Первая категория с семейством treat — чтобы тест не зависел от порядка
    // справочника и не проверял не ту ячейку матрицы.
    const treatCategory = [...ALL_CATEGORY_IDS].find(
      (id) => getCategoryConfig(id).family === 'treat',
    );
    expect(treatCategory, 'в справочнике категорий есть семейство treat').toBeTruthy();

    const majorityWorking = makeAnalysis(treatCategory!, 5);
    majorityWorking.concentrationAnalysis!.activeSignals = [
      signal('Niacinamide', 'above_effective_threshold'),
      signal('Panthenol', 'possible_working_range'),
      signal('Allantoin', 'possible_working_range'),
      signal('Arginine', 'below_likely_threshold'),
    ] as never;
    majorityWorking.ingredients = [
      makeIngredient('Aqua', 1),
      makeIngredient('Niacinamide', 2),
      makeIngredient('Panthenol', 3),
      makeIngredient('Allantoin', 4),
      makeIngredient('Arginine', 5),
    ];
    const ok = buildNarrative(majorityWorking, PROFILE, []);
    expect(ok.band).toBe('mixed');
    expect(ok.paragraph).not.toContain('Главная проблема — дозы');
    expect(ok.paragraph).toContain('Активы в порядке');

    const minorityWorking = makeAnalysis(treatCategory!, 5);
    minorityWorking.concentrationAnalysis!.activeSignals = [
      signal('Niacinamide', 'above_effective_threshold'),
      signal('Arginine', 'below_likely_threshold'),
      signal('Caffeine', 'below_likely_threshold'),
    ] as never;
    const weak = buildNarrative(minorityWorking, PROFILE, []);
    expect(weak.paragraph).toContain('Главная проблема — дозы');
    expect(weak.paragraph).not.toContain('Активы в порядке');
  });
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

  it('same formula reads the same after a recompute (seed is not analysis.id)', () => {
    const first = makeAnalysis('toner', 8);
    const second = { ...makeAnalysis('toner', 8), id: 'another-uuid-after-recompute' };
    const a = buildNarrative(first, PROFILE, []);
    const b = buildNarrative(second, PROFILE, []);
    expect(b.headline).toBe(a.headline);
    expect(b.paragraph).toBe(a.paragraph);
    expect(b.effectSummary).toBe(a.effectSummary);
    expect(b.routine?.stepLine ?? '').toBe(a.routine?.stepLine ?? '');
    expect(b.actives.map((x) => `${x.name}:${x.comment}`).join('|')).toBe(
      a.actives.map((x) => `${x.name}:${x.comment}`).join('|'),
    );
  });

  it('значимая доля без рабочего порога — «Доза не оценена», а не «Следовая доля»', () => {
    // Проклик 24.10.2026: кора ивы с оценкой 10-30% получала бейдж «Следовая
    // доля» и комментарий про маркетинговую долю.
    const analysis = makeAnalysis('toner', 8);
    analysis.ingredients = [
      makeIngredient('Aqua', 1),
      makeIngredient('Salix Alba Bark Water', 2),
      makeIngredient('Glycerin', 3),
    ];
    analysis.concentrationAnalysis!.activeSignals = [
      {
        name: 'Salix Alba Bark Water',
        concentrationLabel: '10-30%',
        source: 'inci_position_estimate',
        confidence: 'low',
        verdict: 'insufficient_data',
        note: '',
        minEffectivePct: null,
        estimatedPctValue: 20,
        overallEvidenceScore: 10,
        categoryRelevanceScore: 0.5,
        concentrationEvidenceScore: 0.5,
        functionalEvidenceScore: 0.5,
        prominenceScore: 0.5,
        confidenceComponentScore: 0.5,
        role: 'supportive',
        tier: 'low',
        lowDoseActive: false,
        dbBacked: true,
        whyIncluded: 'test',
      },
    ] as unknown as NonNullable<AnalysisResult['concentrationAnalysis']>['activeSignals'];

    const row = buildNarrative(analysis, PROFILE, []).actives.find((x) => /salix/i.test(x.name));
    expect(row?.badge).toBe('unrated');
    expect(row?.badgeLabel).toBe('Доза не оценена');

    // Настоящая следо­вая доля остаётся следовой.
    analysis.concentrationAnalysis!.activeSignals![0]!.concentrationLabel = '<0.1%';
    const low = buildNarrative(analysis, PROFILE, []).actives.find((x) => /salix/i.test(x.name));
    expect(low?.badge).toBe('trace');
  });

  it('неподтверждённое обещание меняет hero, а не только карточку', () => {
    const analysis = makeAnalysis('toner', 8);
    analysis.claimCheck = {
      verdict: 'mismatch',
      claimedAxis: 'exfoliation',
      claimedLabelRu: 'Отшелушивание',
      claimedLabelEn: 'Exfoliation',
    } as never;

    const ru = buildNarrative(analysis, PROFILE, []);
    expect(ru.headline).toContain('слабое обещание');
    expect(ru.paragraph).toContain('не даст');
    expect(ru.paragraph).toContain('Отшелушивание');

    const en = buildNarrative(analysis, { ...PROFILE, language: 'en' as const }, []);
    expect(en.headline).toContain('weak claim');
    expect(en.paragraph).toContain('will not deliver');
    expect(en.paragraph).not.toMatch(/[Ѐ-ӿ]/);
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
    expect(buildNarrative(c, PROFILE, []).personal.pregnancy).toBe('Ограничений не найдено');
    expect(buildNarrative(c, { ...PROFILE, language: 'en' as const }, []).personal.pregnancy).toBe(
      'No known restrictions',
    );
  });

  it('legacy analysis without safety facts and ingredients reports no data', () => {
    const legacy = makeAnalysis('toner', 8);
    legacy.pregnancySafety = undefined;
    legacy.ingredients = [];
    const model = buildNarrative(legacy, PROFILE, []);
    expect(model.personal.pregnancy).toBe('Нет данных');
    expect(model.personal.pregnancyTone).toBe('unknown');
    expect(model.personal.sensitive).toBe('Нет данных');
    expect(model.personal.sensitiveTone).toBe('unknown');
  });

  it('UV-фильтр/ароматический аллерген даёт «Осторожно», а не «Стоп-лист»', () => {
    const a = makeAnalysis('spf', 8);
    a.pregnancySafety = 'unknown';
    a.pregnancyCautionIngredients = ['Homosalate'];
    const ru = buildNarrative(a, PROFILE, []);
    expect(ru.personal.pregnancy).toBe('Осторожно');
    expect(ru.personal.pregnancyTone).toBe('nuance');

    const en = buildNarrative(a, { ...PROFILE, language: 'en' as const }, []);
    expect(en.personal.pregnancy).toBe('Caution');
  });

  it('«нет данных» в предупреждении не превращается в «Стоп-лист»', () => {
    // Проклик 24.10.2026: тонер из воды, гликолей и пантенола показывал
    // «Стоп-лист» только потому, что предупреждение начиналось со слова
    // «Беременность». Статус берётся из поля анализа, а не из текста.
    const a = makeAnalysis('toner', 8);
    a.pregnancySafety = 'unknown';
    a.warnings = ['Беременность: нет данных по компонентам (PROTEASE)'];
    const model = buildNarrative(a, PROFILE, []);
    expect(model.personal.pregnancy).toBe('Нет данных');
    expect(model.personal.pregnancyTone).toBe('unknown');

    // Старый анализ без поля: сигнал из текста трактуем как «нет данных».
    const legacy = makeAnalysis('toner', 8);
    legacy.warnings = ['Беременность: нет данных по компонентам (PROTEASE)'];
    expect(buildNarrative(legacy, PROFILE, []).personal.pregnancy).toBe('Нет данных');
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

  it('excellent × working names a concrete effect WITHOUT fabricated timeframes', () => {
    // ENG-12: «через 2–3 недели» — непроверяемое обещание; честный текст
    // называет зависимость от регулярности, а не выдуманный срок.
    const summary = buildNarrative(makeAnalysis('serum', 9), PROFILE, []).effectSummary;
    expect(summary).toMatch(/регулярн|индивидуальн/i);
    expect(summary).not.toMatch(/\d+[–-]\d+\s*недел/i);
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

  it('excellent × working never fabricates a numeric time horizon', () => {
    // ENG-12: сроки эффекта не фабрикуются ни в одном варианте пула.
    for (const { template } of variantsOf(EFFECT_SUMMARY).filter(
      (v) => v.band === 'excellent' && v.ch === 'working',
    )) {
      expect(template).not.toMatch(/\d+[–-]\d+\s*недел|к \d+[–-]\d+ неделе/i);
      expect(template).toMatch(/регулярн/i);
    }
    for (const { template } of variantsOf(EFFECT_SUMMARY_EN).filter(
      (v) => v.band === 'excellent' && v.ch === 'working',
    )) {
      expect(template).not.toMatch(/\d+[–-]\d+\s*weeks|by week \d+/i);
      expect(template).toMatch(/regular|consistent/i);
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
      /(1 компонент(?=\s|$)|[234] компонента(?=\s|$)|(?:0|[5-9]|\d{2,}) компонентов(?=\s|$)|Не все компоненты)/,
    );
    expect(title).not.toContain('1 компонентов');
  });
});
