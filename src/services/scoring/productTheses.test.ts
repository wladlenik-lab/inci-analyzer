import { describe, expect, it } from 'vitest';
import type { AnalysisResult, Ingredient, SkinTypeFitAnalysis } from '../../types';
import { evaluateCategoryFit } from './categoryFit';
import { buildProductTheses } from './productTheses';

function makeIngredients(
  names: string[],
  overrides?: Record<string, Partial<Ingredient>>,
): Ingredient[] {
  return names.map((name, index) => ({
    name,
    rating: 'good',
    functions: [],
    concentration: '',
    isMarketing: false,
    position: index,
    ...(overrides?.[name] ?? {}),
  }));
}

function makeSkinFit(
  ratings: Record<
    'oily' | 'dry' | 'sensitive' | 'acne',
    'excellent' | 'good' | 'neutral' | 'poor' | 'avoid'
  >,
): SkinTypeFitAnalysis {
  const scoreMap = { excellent: 0.9, good: 0.6, neutral: 0, poor: -0.5, avoid: -0.9 };
  return {
    oily: {
      skinType: 'oily',
      score: scoreMap[ratings.oily],
      rating: ratings.oily,
      contributors: [],
    },
    dry: { skinType: 'dry', score: scoreMap[ratings.dry], rating: ratings.dry, contributors: [] },
    sensitive: {
      skinType: 'sensitive',
      score: scoreMap[ratings.sensitive],
      rating: ratings.sensitive,
      contributors: [],
    },
    acne: {
      skinType: 'acne',
      score: scoreMap[ratings.acne],
      rating: ratings.acne,
      contributors: [],
    },
  };
}

function makeAnalysis(
  productType: string,
  ingredientNames: string[],
  overrides: Partial<AnalysisResult> = {},
): AnalysisResult {
  const ingredients = overrides.ingredients ?? makeIngredients(ingredientNames);
  const categoryFit = overrides.categoryFit ?? evaluateCategoryFit(productType, ingredients);

  return {
    id: `test-${productType}`,
    date: '2026-04-01T00:00:00.000Z',
    productType,
    productTypeRu: productType,
    rawComposition: ingredients.map((i) => i.name).join(', '),
    overallScore: 8,
    algorithmVerdict: 'Хороший состав',
    ingredients,
    scales: [],
    comedogenic: [],
    warnings: [],
    conflicts: [],
    synergies: [],
    hasMarketingDoses: false,
    marketingIngredients: [],
    marketingDoseCount: 0,
    comedogenicIndex: 0,
    comedogenicRisk: 'none',
    scoreExplanation: 'Тестовое объяснение',
    pregnancySafety: 'safe',
    categoryFit,
    ...overrides,
  };
}

function collectAllText(model: ReturnType<typeof buildProductTheses>): string {
  return [
    model.tldr,
    ...model.pros.flatMap((p) => [p.title, p.detail]),
    ...model.cons.flatMap((c) => [c.title, c.detail]),
    model.usage.timingLabel,
    model.usage.skinFitLabel ?? '',
  ].join('\n');
}

describe('buildProductTheses — Human Product Thesis Engine', () => {
  it('1. Mild cleanser with humectants + bifida ferment → 3+ clear pros, 0 cons, human cleanser TL;DR', () => {
    const analysis = makeAnalysis(
      'cleanser',
      [
        'Aqua',
        'Glycerin',
        'Sodium Cocoyl Isethionate',
        'Cocamidopropyl Betaine',
        'Coco-Glucoside',
        'Bifida Ferment Lysate',
        'Panthenol',
        'Sodium Hyaluronate',
        'Allantoin',
        '1,2-Hexanediol',
      ],
      {
        skinTypeFit: makeSkinFit({
          oily: 'good',
          dry: 'excellent',
          sensitive: 'excellent',
          acne: 'good',
        }),
      },
    );

    const res = buildProductTheses(analysis, 'ru');

    expect(res.cons).toHaveLength(0);
    expect(res.pros.length).toBeGreaterThanOrEqual(3);
    expect(res.pros.length).toBeLessThanOrEqual(4);

    const proTitles = res.pros.map((p) => p.title);
    expect(proTitles).toContain('Мягкая очищающая основа');
    expect(proTitles).toContain('Увлажняет при умывании');
    expect(proTitles).toContain('Пробиотики для микробиома');

    const probioticPro = res.pros.find((p) => p.id === 'probiotics_microbiome');
    expect(probioticPro?.detail).toContain('бифидобактерии');

    const mildPro = res.pros.find((p) => p.id === 'mild_cleansing_base');
    expect(mildPro?.detail).toContain('кокоил изетионат');
    expect(mildPro?.detail).toContain('кокамидопропил бетаин');

    expect(res.tldr).toMatch(/Мягкая умывалка/i);
    expect(res.tldr).toMatch(/пробиотиками/i);
    expect(res.tldr).toMatch(/не сушит кожу/i);

    expect(res.usage.timing).toBe('wash_off');
    expect(res.usage.timingLabel).toMatch(/Смываемое/i);
    expect(res.usage.skinFitLabel).toMatch(/всех типов кожи/i);
  });

  it('2. SKIN1004 Centella Soothing Cream (with Cyclomethicone ecoRestricted) → barrier + soothing + humectants + probiotics, 0 cons (NO REACH)', () => {
    const analysis = makeAnalysis(
      'cream',
      [
        'Centella Asiatica Extract (72%)',
        'Glycerin',
        'Propanediol',
        'Dipropylene Glycol',
        'Cyclomethicone',
        'Water',
        '1,2-Hexanediol',
        'Trehalose',
        'Caprylyl Methicone',
        'Carbomer',
        'Tromethamine',
        'Mentha Piperita (Peppermint) Leaf Extract',
        'Dipotassium Glycyrrhizate',
        'Tranexamic Acid',
        'Leuconostoc/Radish Root Ferment Filtrate',
        'Sodium Hyaluronate',
        'Beta-Glucan',
        'Ceramide EOP',
        'Ceramide NS',
        'Ceramide NP',
        'Ceramide AP',
        'Phytosphingosine',
        'Hydrogenated Lecithin',
        'Cetearyl Alcohol',
        'Stearic Acid',
        'Cholesterol',
      ],
      {
        pregnancySafety: 'safe',
        pregnancyCautionIngredients: [],
        ecoRestricted: [
          {
            name: 'Cyclomethicone',
            tier: 'eco_restricted',
            labelRu: 'Эко-ограничение ЕС (REACH)',
            labelEn: 'EU environmental restriction (REACH)',
            reasonRu: 'Летучий силикон D4/D5/D6 — ограничение REACH по экологии.',
            reasonEn: 'Cyclic silicone REACH persistence restriction.',
          },
        ],
        skinTypeFit: makeSkinFit({
          oily: 'good',
          dry: 'excellent',
          sensitive: 'excellent',
          acne: 'good',
        }),
      },
    );

    const res = buildProductTheses(analysis, 'ru');

    // ZERO cons when pregnancyCautionIngredients is empty: NEVER REACH / Cyclomethicone eco essays
    expect(res.cons).toHaveLength(0);
    expect(collectAllText(res)).not.toMatch(/REACH|Cyclomethicone|циклометикон|эколог/i);

    // When pregnancyCautionIngredients includes Cyclomethicone, R3 explains pregnancy_caution without eco essays
    const resWithCaution = buildProductTheses(
      { ...analysis, pregnancyCautionIngredients: ['Cyclomethicone'] },
      'ru',
    );
    expect(resWithCaution.cons.some((c) => c.id === 'pregnancy_caution')).toBe(true);
    expect(resWithCaution.pros.some((p) => p.id === 'clean_formula')).toBe(false);
    expect(collectAllText(resWithCaution)).not.toMatch(/REACH|эколог/i);

    const proIds = res.pros.map((p) => p.id);
    expect(proIds).toContain('barrier_repair');
    expect(proIds).toContain('soothing_calm');
    expect(proIds).toContain('hydration');
    expect(proIds).toContain('probiotics_microbiome');

    // 4 Ceramides (EOP, NS, NP, AP) must deduplicate into a single "церамиды"
    const barrierPro = res.pros.find((p) => p.id === 'barrier_repair')!;
    const ceramideMatches = barrierPro.detail.match(/церамид/gi) ?? [];
    expect(ceramideMatches).toHaveLength(1);
    expect(barrierPro.detail).toContain('фитосфингозин');

    const soothingPro = res.pros.find((p) => p.id === 'soothing_calm')!;
    expect(soothingPro.detail).toContain('центелла');

    const probPro = res.pros.find((p) => p.id === 'probiotics_microbiome')!;
    expect(probPro.detail).toContain('фермент лейконостока');

    expect(res.tldr).toMatch(/барьерный крем/i);
    expect(res.tldr).toMatch(/центеллой/i);
    expect(res.tldr).toMatch(/церамидами/i);
    expect(res.tldr).toMatch(/без раздражителей/i);

    expect(res.usage.timing).toBe('both');
    expect(res.usage.timingLabel).toBe('Утро и вечер');
  });

  it('3. Harsh SLS + Alcohol Denat + Fragrance cleanser → cons include harsh sulfates, drying alcohol, fragrance', () => {
    const analysis = makeAnalysis('cleanser', [
      'Aqua',
      'Sodium Lauryl Sulfate',
      'Sodium Laureth Sulfate',
      'Alcohol Denat.',
      'Glycerin',
      'Parfum',
      'Limonene',
      'Linalool',
    ]);

    const res = buildProductTheses(analysis, 'ru');

    expect(res.cons).toHaveLength(3);
    const conIds = res.cons.map((c) => c.id);
    expect(conIds).toContain('harsh_sulfates');
    expect(conIds).toContain('drying_alcohol');
    expect(conIds).toContain('fragrance_allergens');

    const sulfateCon = res.cons.find((c) => c.id === 'harsh_sulfates')!;
    expect(sulfateCon.severity).toBe('warning');
    expect(sulfateCon.detail).toContain('SLS');
    expect(sulfateCon.detail).toContain('SLES');

    const alcoholCon = res.cons.find((c) => c.id === 'drying_alcohol')!;
    expect(alcoholCon.detail).toContain('денатурированный спирт');

    const fragCon = res.cons.find((c) => c.id === 'fragrance_allergens')!;
    expect(fragCon.title).toBe('Отдушки и аллергены');
    expect(fragCon.detail).toContain('отдушка');

    expect(res.tldr).toMatch(/сульфатах/i);
    expect(res.tldr).toMatch(/сушить/i);
  });

  it('4. 0-UV-filter serum analyzed as SPF → danger con with NO repeated title prefix + honest TL;DR + null skinFitLabel', () => {
    const analysis = makeAnalysis(
      'spf',
      ['Aqua', 'Glycerin', 'Niacinamide', 'Panthenol', 'Sodium Hyaluronate', 'Phenoxyethanol'],
      {
        skinTypeFit: makeSkinFit({
          oily: 'good',
          dry: 'good',
          sensitive: 'good',
          acne: 'good',
        }),
      },
    );

    const resRu = buildProductTheses(analysis, 'ru');
    expect(resRu.cons.length).toBeGreaterThanOrEqual(1);
    const mismatchRu = resRu.cons[0];
    expect(mismatchRu.id).toBe('category_mismatch');
    expect(mismatchRu.severity).toBe('danger');
    expect(mismatchRu.title).toBe('Не является солнцезащитным средством');
    // Crucial: detail must NOT repeat the title prefix!
    expect(mismatchRu.detail.toLowerCase().startsWith(mismatchRu.title.toLowerCase())).toBe(false);
    expect(mismatchRu.detail).toMatch(/^В составе нет ни одного УФ-фильтра/);

    expect(resRu.tldr).toMatch(/не солнцезащитное средство/i);
    expect(resRu.tldr).toMatch(/нет ни одного УФ-фильтра/i);
    expect(resRu.usage.skinFitLabel).toBeNull();
    expect(resRu.pros.some((p) => p.id.startsWith('uv_'))).toBe(false);

    // Also verify EN prefix stripping
    const resEn = buildProductTheses(analysis, 'en');
    const mismatchEn = resEn.cons[0];
    expect(mismatchEn.severity).toBe('danger');
    expect(mismatchEn.detail.toLowerCase().startsWith('not a sunscreen')).toBe(false);
    expect(mismatchEn.detail).toMatch(/^No UV filters were found/);
    expect(resEn.tldr).toMatch(/not a sunscreen/i);
    expect(resEn.usage.skinFitLabel).toBeNull();
  });

  it('5. Modern broad-spectrum SPF → modern photostable filters pro, AM timing, skips late alcohol', () => {
    const analysis = makeAnalysis(
      'spf',
      [
        'Aqua',
        'Dicaprylyl Carbonate',
        'Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine',
        'Ethylhexyl Triazone',
        'Diethylamino Hydroxybenzoyl Hexyl Benzoate',
        'Glycerin',
        'Alcohol Denat.',
        'Tocopherol',
        'Centella Asiatica Extract',
        'Phenoxyethanol',
      ],
      {
        skinTypeFit: makeSkinFit({
          oily: 'good',
          dry: 'good',
          sensitive: 'good',
          acne: 'good',
        }),
      },
    );

    const res = buildProductTheses(analysis, 'ru');

    expect(res.cons).toHaveLength(0);
    expect(res.pros[0].id).toBe('uv_modern_broad');
    expect(res.pros[0].title).toBe('Современные УФ-фильтры');
    expect(res.pros[0].detail).toContain('Тиносорб S');
    expect(res.pros[0].detail).toContain('Ювинул T 150');
    expect(res.pros[0].detail).toContain('Ювинул A Plus');

    expect(res.tldr).toMatch(/Современный санскрин/i);
    expect(res.tldr).toMatch(/UVB.*UVA/i);

    expect(res.usage.timing).toBe('am');
    expect(res.usage.timingLabel).toBe('Утром перед выходом');
  });

  it('6. Retinol serum → PM-only + morning SPF timing, anti-aging pro, pregnancy stop-list con', () => {
    const analysis = makeAnalysis(
      'retinol',
      [
        'Aqua',
        'Squalane',
        'Glycerin',
        'Retinol',
        'Ceramide NP',
        'Panthenol',
        'Tocopherol',
        'Phenoxyethanol',
      ],
      {
        pregnancySafety: 'unsafe',
        pregnancyUnsafeIngredients: ['Retinol'],
      },
    );

    const res = buildProductTheses(analysis, 'ru');

    expect(res.usage.timing).toBe('pm');
    expect(res.usage.timingLabel).toBe('Только вечером · утром SPF');

    expect(res.pros[0].id).toBe('retinoid_renewal');
    expect(res.pros[0].title).toBe('Антивозрастное обновление');
    expect(res.pros[0].detail).toMatch(/ретинол/i);

    const pregCon = res.cons.find((c) => c.id === 'pregnancy_unsafe');
    expect(pregCon).toBeDefined();
    expect(pregCon?.severity).toBe('warning');
    expect(pregCon?.title).toBe('Нельзя при беременности');
    expect(pregCon?.detail).toContain('ретинол');

    expect(res.tldr).toMatch(/Вечернее средство с ретинолом/i);
    expect(res.tldr).toMatch(/SPF утром/i);
  });

  it('7. Hair conditioner & shampoo → hair-appropriate pros/cons and ZERO skin-only terms', () => {
    const SKIN_FORBIDDEN_ON_HAIR =
      /\b(?:кожа|кожи|кожу|кожей|лицо|лица|лицу|поры|пор|порами|skin|face|facial|pores|breakout|acne)\b/i;

    const conditioner = makeAnalysis(
      'conditioner',
      [
        'Aqua',
        'Cetearyl Alcohol',
        'Behentrimonium Chloride',
        'Dimethicone',
        'Hydrolyzed Keratin',
        'Argania Spinosa Kernel Oil',
        'Glycerin',
        'Panthenol',
        'Cocos Nucifera Oil',
        'Parfum',
      ],
      {
        // Even if comedogenicRisk were mistakenly populated, hair surface must ignore it
        comedogenicRisk: 'high',
        comedogenic: [{ name: 'Cocos Nucifera Oil', rating: 4, description: '' }],
        hairTypeFit: { straight: 0.2, wavy: 0.6, curly: 0.8, coily: 0.7, damaged: 0.9 },
      },
    );

    const condRu = buildProductTheses(conditioner, 'ru');
    const condEn = buildProductTheses(conditioner, 'en');

    expect(condRu.pros.map((p) => p.id)).toContain('hair_detangling');
    expect(condRu.pros.map((p) => p.id)).toContain('hair_strengthening');
    expect(condRu.pros.map((p) => p.id)).toContain('hair_nourishing');
    expect(condRu.cons.some((c) => c.id === 'comedogenic_risk')).toBe(false);
    expect(condRu.usage.timing).toBe('wash_off');
    expect(condRu.usage.skinFitLabel).toMatch(/волос/i);

    expect(collectAllText(condRu)).not.toMatch(SKIN_FORBIDDEN_ON_HAIR);
    expect(collectAllText(condEn)).not.toMatch(SKIN_FORBIDDEN_ON_HAIR);

    // Shampoo with mild base + piroctone olamine
    const shampoo = makeAnalysis(
      'shampoo',
      [
        'Aqua',
        'Sodium Cocoyl Isethionate',
        'Cocamidopropyl Betaine',
        'Glycerin',
        'Piroctone Olamine',
        'Panthenol',
        'Bisabolol',
      ],
      {
        hairTypeFit: { straight: 0.5, wavy: 0.5, curly: 0.5, coily: 0.5 },
      },
    );

    const shampRu = buildProductTheses(shampoo, 'ru');
    const shampEn = buildProductTheses(shampoo, 'en');

    expect(shampRu.cons).toHaveLength(0);
    expect(shampRu.pros.map((p) => p.id)).toContain('mild_shampoo_base');
    expect(shampRu.pros.map((p) => p.id)).toContain('scalp_antidandruff');
    expect(shampRu.tldr).toMatch(/перхоти/i);
    expect(shampRu.tldr).toMatch(/пироктон оламином/i);
    expect(shampRu.usage.skinFitLabel).toBe('Подойдёт для всех типов волос');

    // No face/pore words on shampoo either
    expect(collectAllText(shampRu)).not.toMatch(
      /\b(?:лицо|лица|поры|пор|комедог|face|pores|acne)\b/i,
    );
    expect(collectAllText(shampEn)).not.toMatch(/\b(?:face|facial|pores|skin|acne)\b/i);
  });

  it('8. English mode produces clean natural English with ZERO Cyrillic characters across product types', () => {
    const CYRILLIC_RE = /[А-Яа-яЁё]/;

    const fixtures: AnalysisResult[] = [
      makeAnalysis(
        'cleanser',
        ['Aqua', 'Sodium Cocoyl Isethionate', 'Glycerin', 'Bifida Ferment Lysate'],
        {
          skinTypeFit: makeSkinFit({
            oily: 'good',
            dry: 'good',
            sensitive: 'excellent',
            acne: 'good',
          }),
        },
      ),
      makeAnalysis('cream', [
        'Centella Asiatica Extract',
        'Glycerin',
        'Ceramide NP',
        'Cholesterol',
        'Cyclomethicone',
      ]),
      makeAnalysis('cleanser', ['Aqua', 'Sodium Lauryl Sulfate', 'Alcohol Denat.', 'Parfum']),
      makeAnalysis('spf', ['Aqua', 'Glycerin', 'Niacinamide']),
      makeAnalysis('spf', [
        'Aqua',
        'Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine',
        'Ethylhexyl Triazone',
        'Glycerin',
      ]),
      makeAnalysis('retinol', ['Aqua', 'Squalane', 'Retinol', 'Ceramide NP'], {
        pregnancySafety: 'unsafe',
        pregnancyUnsafeIngredients: ['Retinol'],
      }),
      makeAnalysis(
        'conditioner',
        ['Aqua', 'Behentrimonium Chloride', 'Hydrolyzed Keratin', 'Argania Spinosa Kernel Oil'],
        {
          hairTypeFit: { straight: 0.4, wavy: 0.6, curly: 0.8, coily: 0.5 },
        },
      ),
      makeAnalysis('serum', ['Aqua', 'Glycerin', 'Niacinamide'], {
        regionalBanned: [
          {
            name: 'Butylphenyl Methylpropional',
            tier: 'regional_eu_ban',
            labelRu: 'Региональный запрет ЕС',
            labelEn: 'Regional EU ban',
            reasonRu: 'Запрещён в ЕС.',
            reasonEn: 'Banned in EU.',
          },
        ],
      }),
    ];

    for (const fixture of fixtures) {
      const enModel = buildProductTheses(fixture, 'en');
      const fullText = collectAllText(enModel);
      expect(fullText.length).toBeGreaterThan(20);
      expect(fullText, `Cyrillic leaked in ${fixture.productType}:\n${fullText}`).not.toMatch(
        CYRILLIC_RE,
      );
    }
  });

  it('9. Handles EU Annex II health ban, regional EU ban, alkaline soap, high-dose active, comedogenic risk, and trace-only serum actives', () => {
    // EU Annex II acute health ban
    const banned = makeAnalysis('cream', ['Aqua', 'Glycerin', 'Hydroquinone', 'Cetearyl Alcohol'], {
      prohibited: ['Hydroquinone'],
    });
    const bannedRes = buildProductTheses(banned, 'ru');
    expect(bannedRes.cons[0].id).toBe('prohibited_substance');
    expect(bannedRes.cons[0].severity).toBe('danger');
    expect(bannedRes.cons[0].detail).toContain('гидрохинон');
    expect(bannedRes.tldr).toMatch(/запрещённый/i);
    expect(bannedRes.usage.skinFitLabel).toBeNull();

    // Alkaline soap cleanser
    const soapCleanser = makeAnalysis('cleanser', [
      'Aqua',
      'Glycerin',
      'Myristic Acid',
      'Lauric Acid',
      'Potassium Hydroxide',
    ]);
    const soapRes = buildProductTheses(soapCleanser, 'ru');
    expect(soapRes.cons.some((c) => c.id === 'alkaline_soap')).toBe(true);
    expect(soapRes.cons.find((c) => c.id === 'alkaline_soap')?.title).toBe(
      'Щелочное мыло в основе',
    );

    // High-dose reactive active + comedogenic face cream
    const potentHeavy = makeAnalysis(
      'serum',
      ['Aqua', 'Niacinamide (20%)', 'Isopropyl Myristate', 'Glycerin'],
      {
        comedogenicRisk: 'high',
        comedogenic: [{ name: 'Isopropyl Myristate', rating: 5, description: '' }],
        doseWarnings: [
          {
            ingredient: 'Niacinamide',
            estimatedPct: 20,
            source: 'declared_by_brand',
            confidence: 'high',
            cautionPct: 10,
            severity: 'high',
            assertive: true,
            reactionRu: 'возможно покраснение',
            reactionEn: 'may cause flushing',
          },
        ],
      },
    );
    const potentRes = buildProductTheses(potentHeavy, 'ru');
    expect(potentRes.cons.map((c) => c.id)).toContain('high_dose_active');
    expect(potentRes.cons.map((c) => c.id)).toContain('comedogenic_risk');
    expect(potentRes.cons.find((c) => c.id === 'comedogenic_risk')?.detail).toContain(
      'изопропилмиристат',
    );

    // Trace-only treatment serum
    const traceSerum = makeAnalysis(
      'serum',
      ['Aqua', 'Glycerin', 'Niacinamide', 'Phenoxyethanol'],
      {
        marketingIngredients: ['Niacinamide'],
        concentrationAnalysis: {
          detected: [],
          keyActives: [],
          confidenceScore: 0.7,
          activeSignals: [
            {
              name: 'Niacinamide',
              concentrationLabel: '<0.5%',
              source: 'inci_position_estimate',
              confidence: 'medium',
              verdict: 'below_likely_threshold',
              note: '',
              minEffectivePct: 2,
              estimatedPctValue: 0.3,
              overallEvidenceScore: 5,
              categoryRelevanceScore: 0.8,
              concentrationEvidenceScore: 0.2,
              functionalEvidenceScore: 0.8,
              prominenceScore: 0.2,
              confidenceComponentScore: 0.6,
              role: 'trace',
              tier: 'low',
              lowDoseActive: true,
              dbBacked: true,
              whyIncluded: 'test',
            },
          ],
        },
      },
    );
    const traceRes = buildProductTheses(traceSerum, 'ru');
    expect(traceRes.cons.some((c) => c.id === 'trace_actives')).toBe(true);
    expect(traceRes.tldr).toMatch(/следовых дозах/i);

    // Partial category fit (UVB-only SPF)
    const uvbOnly = makeAnalysis('spf', ['Aqua', 'Ethylhexyl Triazone', 'Glycerin']);
    const uvbRes = buildProductTheses(uvbOnly, 'ru');
    expect(uvbRes.cons[0].id).toBe('category_partial');
    expect(uvbRes.cons[0].severity).toBe('warning');

    // Never leaks parser telemetry ("распознано" / "из ... компонентов")
    for (const model of [bannedRes, soapRes, potentRes, traceRes, uvbRes]) {
      expect(collectAllText(model)).not.toMatch(/распознан|recognized|without open data/i);
    }

    // Strictly deterministic
    expect(buildProductTheses(traceSerum, 'ru')).toEqual(buildProductTheses(traceSerum, 'ru'));
  });

  it('10. Withheld / all-unknown compositions return empty pros/cons, neutral usage, and zero telemetry words', () => {
    const unknownOnly = makeAnalysis('universal', ['привет как дела', '12345', 'абракадабра'], {
      ingredients: makeIngredients(['привет как дела', '12345', 'абракадабра'], {
        'привет как дела': { rating: 'unknown' },
        '12345': { rating: 'unknown' },
        абракадабра: { rating: 'unknown' },
      }),
      scoreWithheld: true,
    });

    const resRu = buildProductTheses(unknownOnly, 'ru');
    expect(resRu.pros).toHaveLength(0);
    expect(resRu.cons).toHaveLength(0);
    expect(resRu.usage.timing).toBe('both');
    expect(resRu.usage.timingLabel).toBe('Проверьте список ингредиентов');
    expect(resRu.usage.skinFitLabel).toBeNull();
    expect(resRu.tldr).not.toMatch(/чистый состав|уходовое средство/i);
    expect(collectAllText(resRu)).not.toMatch(/распознан|recognized|without open data/i);

    const resEn = buildProductTheses(unknownOnly, 'en');
    expect(resEn.pros).toHaveLength(0);
    expect(resEn.cons).toHaveLength(0);
    expect(resEn.usage.timingLabel).toBe('Check the ingredient list');
    expect(resEn.usage.skinFitLabel).toBeNull();
    expect(collectAllText(resEn)).not.toMatch(/распознан|recognized|without open data/i);
  });

  it('11. Fixes Zinc PCA humectant misclassification, Gen-2 Octisalate modern label, universal SPF timing, BHA tautology, and RU conjunctions/prepositions', () => {
    // 2a: Zinc PCA must NOT be described as a humectant
    const niacinamideZinc = makeAnalysis('serum', [
      'Aqua',
      'Niacinamide',
      'Zinc PCA',
      'Pentylene Glycol',
    ]);
    const zincRes = buildProductTheses(niacinamideZinc, 'ru');
    const zincHydration = zincRes.pros.find((p) => p.id === 'hydration');
    expect(zincHydration?.detail ?? '').not.toMatch(/цинк/i);
    expect(zincRes.pros.some((p) => p.id === 'blemish_control')).toBe(true);

    // 2b: Gen-2 Octisalate + Avobenzone must NOT trigger "Фотостабильные фильтры нового поколения"
    const gen2Spf = makeAnalysis('spf', [
      'Aqua',
      'Avobenzone',
      'Ethylhexyl Salicylate',
      'Octocrylene',
      'Glycerin',
    ]);
    const gen2Res = buildProductTheses(gen2Spf, 'ru');
    expect(gen2Res.pros.some((p) => p.id === 'uv_modern_broad')).toBe(false);
    expect(collectAllText(gen2Res)).not.toMatch(/нового поколения|фотостабильных фильтрах/i);

    // 2c: SPF analyzed via universal mode gets AM usage hint
    const universalSpf = makeAnalysis('universal', [
      'Aqua',
      'Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine',
      'Ethylhexyl Triazone',
      'Diethylamino Hydroxybenzoyl Hexyl Benzoate',
      'Glycerin',
    ]);
    const univSpfRu = buildProductTheses(universalSpf, 'ru');
    expect(univSpfRu.usage.timing).toBe('am');
    expect(univSpfRu.usage.timingLabel).toBe('Утром перед выходом');

    // 2f: BHA-only formula avoids "Салициловая кислота (салициловая кислота)" tautology
    const bhaSerum = makeAnalysis('serum', ['Aqua', 'Glycerin', 'Salicylic Acid']);
    const bhaRes = buildProductTheses(bhaSerum, 'ru');
    const bhaPro = bhaRes.pros.find((p) => p.id === 'exfoliation');
    expect(bhaPro?.detail).toContain('Салициловая кислота растворяет себум');
    expect(bhaPro?.detail).not.toMatch(/Салициловая кислота \(салициловая кислота\)/i);

    // 2g: SPF TL;DR uses "и с успокаивающими компонентами" & serum TL;DR avoids double "и"
    const soothingSpf = makeAnalysis('spf', [
      'Aqua',
      'Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine',
      'Ethylhexyl Triazone',
      'Centella Asiatica Extract',
    ]);
    expect(buildProductTheses(soothingSpf, 'ru').tldr).toContain('и с успокаивающими компонентами');

    const brighteningSoothingSerum = makeAnalysis('serum', [
      'Aqua',
      'Niacinamide',
      'Centella Asiatica Extract',
      'Glycerin',
    ]);
    const serumTldr = buildProductTheses(brighteningSoothingSerum, 'ru').tldr;
    expect(serumTldr).toContain(', а также ');
    expect(serumTldr).not.toMatch(/сияния и успокаивает/i);
  });
});
