import { describe, it, expect } from 'vitest';
import type {
  AnalysisResult,
  ActiveEvidenceSignal,
  Ingredient,
  ProductAction,
  ProductActionAxis,
} from '../types';
import { detectClaim, reconcileClaim } from './claimReconciliation';
import { normalizeIngredientName } from '../data/ingestRegistry';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';

function makeSignal(overrides: Partial<ActiveEvidenceSignal> = {}): ActiveEvidenceSignal {
  return {
    name: 'Glycolic Acid',
    concentrationLabel: '<0.1%',
    source: 'inci_position_estimate',
    confidence: 'low',
    verdict: 'below_likely_threshold',
    note: '',
    minEffectivePct: 5,
    estimatedPctValue: 0.05,
    overallEvidenceScore: 4,
    categoryRelevanceScore: 0.5,
    concentrationEvidenceScore: 0.3,
    functionalEvidenceScore: 0.8,
    prominenceScore: 0.2,
    confidenceComponentScore: 0.42,
    role: 'trace',
    tier: 'unsupported',
    lowDoseActive: false,
    dbBacked: true,
    whyIncluded: '',
    ...overrides,
  };
}

function makeAction(
  axis: ProductActionAxis,
  weight: number,
  strength: 0 | 1 | 2 | 3,
  contributors: string[],
  labelRu: string,
): ProductAction {
  return { axis, weight, strength, contributors, labelRu };
}

function makeIngredient(name: string, position: number): Ingredient {
  return { name, position, rating: 'good', functions: [], concentration: '', isMarketing: false };
}

function makeAnalysis(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    id: 'test',
    date: new Date().toISOString(),
    productType: 'toner',
    productTypeRu: 'Тонер',
    rawComposition: '',
    overallScore: 0,
    algorithmVerdict: '',
    ingredients: [],
    scales: [],
    comedogenic: [],
    warnings: [],
    conflicts: [],
    synergies: [],
    hasMarketingDoses: false,
    marketingIngredients: [],
    marketingDoseCount: 0,
    comedogenicIndex: 0,
    ...overrides,
  } as AnalysisResult;
}

describe('detectClaim', () => {
  it('prefers the user override above everything', () => {
    const analysis = makeAnalysis({
      productType: 'exfoliant',
      declaredClaim: 'brightening',
      productName: 'Exfoliating Peeling Gel',
    });
    expect(detectClaim(analysis)).toEqual({ axis: 'brightening', source: 'user' });
  });

  it('uses the category-implied claim for treatment categories', () => {
    expect(detectClaim(makeAnalysis({ productType: 'exfoliant' }))?.axis).toBe('exfoliation');
    expect(detectClaim(makeAnalysis({ productType: 'retinol' }))?.axis).toBe('anti_aging');
    expect(detectClaim(makeAnalysis({ productType: 'spot_treatment' }))?.axis).toBe('anti_acne');
    expect(detectClaim(makeAnalysis({ productType: 'spf' }))?.axis).toBe('sun_protection');
  });

  it('detects a claim from product-name keywords', () => {
    const analysis = makeAnalysis({
      productType: 'serum',
      productName: 'Some By Mi AHA BHA PHA 30 Days Miracle Serum',
    });
    expect(detectClaim(analysis)).toEqual({ axis: 'exfoliation', source: 'keyword' });
  });

  it('scans only the marketing header, not the INCI body', () => {
    // "Salicylic Acid" in the INCI body must not be read as an anti-acne claim.
    const analysis = makeAnalysis({
      productType: 'toner',
      rawComposition: 'Hydrating Toner\nIngredients: Water, Glycerin, Salicylic Acid',
    });
    expect(detectClaim(analysis)?.axis).toBe('hydration');
  });

  it('returns null when there is no claim signal at all', () => {
    const analysis = makeAnalysis({ productType: 'toner', rawComposition: 'Water, Glycerin' });
    expect(detectClaim(analysis)).toBeNull();
  });
});

describe('reconcileClaim', () => {
  it('explains the Round Lab case: marketed exfoliating, actually hydrating', () => {
    const analysis = makeAnalysis({
      productType: 'toner',
      declaredClaim: 'exfoliation',
      ingredients: [
        makeIngredient('Water', 0),
        makeIngredient('Glycerin', 1),
        makeIngredient('Sodium Hyaluronate', 2),
        makeIngredient('Glycolic Acid', 14),
      ],
      productProfile: {
        archetype: 'toner',
        archetypeLabelRu: 'Тонер',
        oneLiner: '',
        actions: [
          makeAction('hydration', 8, 3, ['Glycerin', 'Sodium Hyaluronate'], 'Увлажнение'),
          makeAction('exfoliation', 0.3, 0, ['Glycolic Acid'], 'Отшелушивание'),
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 0.5,
      },
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          makeSignal({
            name: 'Glycolic Acid',
            verdict: 'below_likely_threshold',
            concentrationLabel: '<0.1%',
            minEffectivePct: 5,
          }),
        ],
        confidenceScore: 0.5,
      },
    });

    const check = reconcileClaim(analysis);

    expect(check).not.toBeNull();
    expect(check!.verdict).toBe('mismatch');
    expect(check!.claimedAxis).toBe('exfoliation');
    expect(check!.actualAxis).toBe('hydration');
    expect(check!.evidence).toHaveLength(1);
    expect(check!.evidence[0].name).toBe('Glycolic Acid');
    expect(check!.evidence[0].position).toBe(14);
    // Explanation cites the specific ingredient, not a generalized claim.
    expect(check!.explanationRu).toMatch(/Glycolic Acid/i);
    expect(check!.explanationRu).toMatch(/увлажн/i);
  });

  it('confirms a real exfoliant with a declared working dose of glycolic acid', () => {
    const analysis = makeAnalysis({
      productType: 'exfoliant',
      ingredients: [makeIngredient('Glycolic Acid', 1), makeIngredient('Water', 0)],
      productProfile: {
        archetype: 'exfoliant',
        archetypeLabelRu: 'Эксфолиант',
        oneLiner: '',
        actions: [makeAction('exfoliation', 6, 3, ['Glycolic Acid'], 'Отшелушивание')],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 0.9,
      },
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          makeSignal({
            name: 'Glycolic Acid',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'above_effective_threshold',
            concentrationLabel: '8%',
            estimatedPctValue: 8,
            minEffectivePct: 5,
            role: 'core',
            overallEvidenceScore: 26,
          }),
        ],
        confidenceScore: 0.9,
      },
    });

    const check = reconcileClaim(analysis);

    expect(check!.verdict).toBe('confirmed');
    expect(check!.claimSource).toBe('category');
    expect(check!.confidence).toBe('high');
  });

  it('flags weak_dose when the claimed axis dominates but its active is sub-working', () => {
    const analysis = makeAnalysis({
      productType: 'serum',
      productName: 'Brightening Serum',
      ingredients: [makeIngredient('Water', 0), makeIngredient('Arbutin', 19)],
      productProfile: {
        archetype: 'serum',
        archetypeLabelRu: 'Сыворотка',
        oneLiner: '',
        actions: [makeAction('brightening', 1.2, 1, ['Arbutin'], 'Осветление')],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 0.4,
      },
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          makeSignal({
            name: 'Arbutin',
            verdict: 'below_likely_threshold',
            concentrationLabel: '<0.1%',
            minEffectivePct: 1,
          }),
        ],
        confidenceScore: 0.4,
      },
    });

    const check = reconcileClaim(analysis);

    expect(check!.verdict).toBe('weak_dose');
    expect(check!.claimedAxis).toBe('brightening');
    expect(check!.claimSource).toBe('keyword');
  });

  it('reports absent when nothing in the formula serves the claim', () => {
    const analysis = makeAnalysis({
      productType: 'cream',
      declaredClaim: 'brightening',
      ingredients: [makeIngredient('Water', 0), makeIngredient('Glycerin', 1)],
      productProfile: {
        archetype: 'cream',
        archetypeLabelRu: 'Крем',
        oneLiner: '',
        actions: [makeAction('hydration', 7, 3, ['Glycerin'], 'Увлажнение')],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 0.5,
      },
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [],
        confidenceScore: 0.5,
      },
    });

    const check = reconcileClaim(analysis);

    expect(check!.verdict).toBe('absent');
    expect(check!.evidence).toHaveLength(0);
    expect(check!.actualAxis).toBe('hydration');
  });

  it('confirms a hydrating claim on an actual hydrator (no false gap)', () => {
    const analysis = makeAnalysis({
      productType: 'toner',
      declaredClaim: 'hydration',
      ingredients: [makeIngredient('Water', 0), makeIngredient('Sodium Hyaluronate', 3)],
      productProfile: {
        archetype: 'toner',
        archetypeLabelRu: 'Тонер',
        oneLiner: '',
        actions: [makeAction('hydration', 8, 3, ['Sodium Hyaluronate'], 'Увлажнение')],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 0.7,
      },
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          makeSignal({
            name: 'Sodium Hyaluronate',
            verdict: 'possible_working_range',
            confidence: 'medium',
            concentrationLabel: '1-3%',
            minEffectivePct: 0.1,
            role: 'supportive',
            overallEvidenceScore: 16,
          }),
        ],
        confidenceScore: 0.7,
      },
    });

    const check = reconcileClaim(analysis);

    expect(check!.verdict).toBe('confirmed');
    expect(check!.claimedAxis).toBe(check!.actualAxis);
  });

  /**
   * Санскрин рынка K-beauty: фильтры в составе есть, а позиционная оценка дозы
   * у них «ниже порога» — потому что долю фильтра по INCI не определить. Раньше
   * карточка «Заявлено vs фактически» на этом основании выдавала «субрабочие
   * дозы» и «фактически работает как увлажнение», то есть лучший солнцезащитный
   * продукт выглядел бесполезным. Сила защиты — результат тестов готового
   * продукта, и говорить об этом обязано и сверка заявления.
   */
  it('confirms sun protection from recognized filters, not from position doses', () => {
    const spfWithFilters = makeAnalysis({
      productType: 'spf',
      uvProtection: {
        hasUVFilters: true,
        filters: [
          {
            name: 'Uvinul A Plus',
            generation: 3,
            type: 'chemical',
            uvb: false,
            uva: true,
            stable: true,
            reefSafe: true,
            endocrineRisk: false,
          },
        ],
        coverage: 'broad_spectrum',
        stability: 'stable',
        hasMineral: false,
        hasChemical: true,
        badFilters: [],
        summary: 'uv.summary',
      },
      ingredients: [makeIngredient('Water', 0), makeIngredient('Uvinul A Plus', 3)],
      productProfile: {
        archetype: 'sunscreen',
        archetypeLabelRu: 'Санскрин',
        oneLiner: '',
        actions: [
          makeAction('hydration', 2, 2, ['Glycerin'], 'Увлажнение'),
          makeAction('sun_protection', 1, 1, ['Uvinul A Plus'], 'Солнцезащита'),
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 0.4,
      },
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          makeSignal({
            name: 'Uvinul A Plus',
            verdict: 'below_likely_threshold',
            concentrationLabel: '<0.1%',
            minEffectivePct: 2,
          }),
        ],
        confidenceScore: 0.4,
      },
    });

    const check = reconcileClaim(spfWithFilters);
    expect(check?.verdict).toBe('confirmed');
    expect(check?.explanationRu).toContain('Uvinul A Plus');
    expect(check?.explanationRu).toContain('тестам готовой продукции');
    expect(check?.explanationRu).not.toContain('субрабочих');
    expect(check?.explanationEn).toContain('assigned to the finished product by testing');
    // «Фактически» не должно спорить с подтверждённым обещанием.
    expect(check?.actualLabelRu).toBe('Солнцезащита');
    // Список «что видим в составе» = те же фильтры, что названы в тексте.
    expect(check?.evidence.map((e) => e.name)).toEqual(['Uvinul A Plus']);
  });

  /**
   * Позиция в списке «что видим в составе» берётся из строки INCI, но COSING
   * пишет в `name` химический синоним — без записи базы позиция не находится,
   * и карточка обязана скрыть номер, а не врать «#1».
   */
  it('resolves filter positions through the DB entry, and hides unknown ones', () => {
    const blob = "2,2'-Methylene bis(6-(2H-benzotriazol-2-yl)-4-(1,1,3,3-tetramethylbutyl)phenol)";
    const base: Partial<AnalysisResult> = {
      productType: 'spf',
      ingredients: [makeIngredient('Water', 0), makeIngredient(blob, 7)],
      uvProtection: {
        hasUVFilters: true,
        filters: [
          {
            name: 'Tinosorb M',
            generation: 3,
            type: 'chemical',
            uvb: true,
            uva: true,
            stable: true,
            reefSafe: true,
            endocrineRisk: false,
          },
        ],
        coverage: 'broad_spectrum',
        stability: 'stable',
        hasMineral: false,
        hasChemical: true,
        badFilters: [],
        summary: 'uv.summary',
      },
    };
    const analysis = makeAnalysis(base);
    // Без базы позиция не установлена → -1 (карточка не печатает номер).
    expect(reconcileClaim(analysis)?.evidence[0].position).toBe(-1);

    const dbMap = new Map<string, IngredientDBEntry>([
      [
        normalizeIngredientName(blob),
        { name: blob, aliases: ['Bisoctrizole'] } as IngredientDBEntry,
      ],
    ]);
    expect(reconcileClaim(analysis, dbMap)?.evidence[0].position).toBe(7);
  });

  it('does not invent sun protection where no filter was recognized', () => {
    const withoutFilters = makeAnalysis({
      productType: 'spf',
      ingredients: [makeIngredient('Water', 0), makeIngredient('Uvinul A Plus', 3)],
      productProfile: {
        archetype: 'sunscreen',
        archetypeLabelRu: 'Санскрин',
        oneLiner: '',
        actions: [makeAction('sun_protection', 1, 1, ['Uvinul A Plus'], 'Солнцезащита')],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 0.4,
      },
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          makeSignal({
            name: 'Uvinul A Plus',
            verdict: 'below_likely_threshold',
            concentrationLabel: '<0.1%',
            minEffectivePct: 2,
          }),
        ],
        confidenceScore: 0.4,
      },
    });

    // Без распознанного фильтра остаётся прежнее честное «доза ниже рабочей».
    expect(reconcileClaim(withoutFilters)?.verdict).toBe('weak_dose');
  });

  it('returns null for hair product types (face-first scope)', () => {
    const analysis = makeAnalysis({ productType: 'hair_serum', declaredClaim: 'exfoliation' });
    expect(reconcileClaim(analysis)).toBeNull();
  });

  it('returns null when no claim can be determined', () => {
    const analysis = makeAnalysis({ productType: 'toner', rawComposition: 'Water, Glycerin' });
    expect(reconcileClaim(analysis)).toBeNull();
  });
});
