import { describe, expect, it } from 'vitest';
import type { AnalysisResult, Ingredient } from '../../types';
import {
  evaluateContextLenses,
  getContextLensOptions,
  type ContextLensId,
  type FaceContextId,
  type HairContextId,
} from './contextLens';

function makeIngredients(names: string[]): Ingredient[] {
  return names.map((name, index) => ({
    name,
    rating: 'good',
    functions: [],
    concentration: '',
    isMarketing: false,
    position: index,
  }));
}

function makeAnalysis(
  productType: string,
  ingredientNames: string[],
  overrides: Partial<AnalysisResult> = {},
): AnalysisResult {
  return {
    id: 'test-analysis',
    date: '2026-12-25T00:00:00Z',
    productType,
    productTypeRu: productType,
    rawComposition: ingredientNames.join(', '),
    overallScore: 78,
    algorithmVerdict: 'Good',
    ingredients: makeIngredients(ingredientNames),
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
    scoreExplanation: '',
    ...overrides,
  };
}

const SKIN1004_SOOTHING_CREAM_INCI = [
  'Centella Asiatica Extract',
  'Glycerin',
  'Propanediol',
  'Dipropylene Glycol',
  'Cyclomethicone',
  'Water',
  '1,2-Hexanediol',
  'Trehalose',
  'Caprylyl Methicone',
  'C12-14 Pareth-12',
  'Carbomer',
  'Tromethamine',
  'Ammonium Acryloyldimethyltaurate/VP Copolymer',
  'C30-45 Alkyl Cetearyl Dimethicone Crosspolymer',
  'Xanthan Gum',
  'Mentha Piperita (Peppermint) Leaf Extract',
  'Zingiber Officinale (Ginger) Root Extract',
  'Butylene Glycol',
  'Ethylhexylglycerin',
  'Dipotassium Glycyrrhizate',
  'Tranexamic Acid',
  'Coptis Chinensis Root Extract',
  'Theobroma Cacao (Cocoa) Extract',
  'Dextrin',
  'Leuconostoc/Radish Root Ferment Filtrate',
  'Biosaccharide Gum-1',
  'Disodium EDTA',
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
];

const CYRILLIC_RE = /[А-Яа-яЁё]/;

describe('contextLens — options selection', () => {
  it('returns 5 face lenses for face product types and 4 hair lenses for hair product types', () => {
    const faceOpts = getContextLensOptions('cream');
    expect(faceOpts.map((o) => o.id)).toEqual(['acne', 'dry', 'oily', 'rosacea', 'pregnancy']);
    expect(getContextLensOptions('serum').map((o) => o.id)).toEqual(faceOpts.map((o) => o.id));
    expect(getContextLensOptions('spf').map((o) => o.id)).toEqual(faceOpts.map((o) => o.id));

    const hairOpts = getContextLensOptions('shampoo');
    expect(hairOpts.map((o) => o.id)).toEqual(['cgm', 'color', 'oily_scalp', 'damaged_hair']);
    expect(getContextLensOptions('hair_mask').map((o) => o.id)).toEqual(hairOpts.map((o) => o.id));
    expect(getContextLensOptions('hair-mask').map((o) => o.id)).toEqual(hairOpts.map((o) => o.id));
    expect(getContextLensOptions('leave_in').map((o) => o.id)).toEqual(hairOpts.map((o) => o.id));
  });
});

describe('contextLens — Face Lenses', () => {
  it('acne: avoids high-comedogenic leave-on, cautions on moderate/rinse-off, rewards anti-acne lightweight serum', () => {
    const heavyComedoCream = makeAnalysis(
      'cream',
      [
        'Aqua',
        'Isopropyl Myristate',
        'Cocos Nucifera Oil',
        'Myristyl Myristate',
        'Lanolin',
        'Glycerin',
      ],
      {
        comedogenicIndex: 4.1,
        comedogenicRisk: 'very_high',
        comedogenicAnalysis: {
          productIndex: 4.1,
          riskLevel: 'very_high',
          flaggedIngredients: [
            { name: 'Isopropyl Myristate', rating: 5 },
            { name: 'Cocos Nucifera Oil', rating: 4 },
          ],
          summary: '',
        },
      },
    );
    const avoidRes = evaluateContextLenses(heavyComedoCream, ['acne'], 'ru');
    expect(avoidRes.items[0].verdict).toBe('avoid');
    expect(avoidRes.items[0].flaggedIngredients).toEqual(
      expect.arrayContaining(['Isopropyl Myristate', 'Cocos Nucifera Oil']),
    );

    const moderateCream = makeAnalysis(
      'cream',
      ['Aqua', 'Glycerin', 'Stearic Acid', 'Niacinamide', 'Panthenol'],
      { comedogenicIndex: 2.3, comedogenicRisk: 'moderate' },
    );
    const cautionRes = evaluateContextLenses(moderateCream, ['acne'], 'ru');
    expect(cautionRes.items[0].verdict).toBe('caution');
    expect(cautionRes.items[0].flaggedIngredients).toContain('Stearic Acid');
    expect(cautionRes.items[0].helpfulIngredients).toContain('Niacinamide');

    const rinseOffHeavy = makeAnalysis(
      'cleanser',
      ['Cocos Nucifera Oil', 'Isopropyl Myristate', 'PEG-20 Glyceryl Triisostearate'],
      { comedogenicIndex: 4.0, comedogenicRisk: 'high' },
    );
    expect(evaluateContextLenses(rinseOffHeavy, ['acne'], 'ru').items[0].verdict).toBe('caution');

    const acneSerum = makeAnalysis('serum', [
      'Aqua',
      'Niacinamide',
      'Propanediol',
      'Salicylic Acid',
      'Zinc PCA',
      'Azelaic Acid',
      'Centella Asiatica Extract',
    ]);
    const goodRes = evaluateContextLenses(acneSerum, ['acne'], 'ru');
    expect(goodRes.items[0].verdict).toBe('good');
    expect(goodRes.items[0].flaggedIngredients).toEqual([]);
    expect(goodRes.items[0].helpfulIngredients).toEqual(
      expect.arrayContaining(['Niacinamide', 'Salicylic Acid', 'Zinc PCA', 'Azelaic Acid']),
    );
  });

  it('dry: avoids harsh sulfates & unbuffered alcohol, cautions on watery/acid formulas, approves barrier creams & gentle cleansers', () => {
    const slsCleanser = makeAnalysis('cleanser', [
      'Aqua',
      'Sodium Lauryl Sulfate',
      'Sodium Chloride',
      'Parfum',
    ]);
    expect(evaluateContextLenses(slsCleanser, ['dry'], 'ru').items[0].verdict).toBe('avoid');

    const highAlcoholToner = makeAnalysis('toner', [
      'Aqua',
      'Alcohol Denat.',
      'Glycerin',
      'Phenoxyethanol',
    ]);
    const alcRes = evaluateContextLenses(highAlcoholToner, ['dry'], 'ru');
    expect(alcRes.items[0].verdict).toBe('avoid');
    expect(alcRes.items[0].flaggedIngredients).toContain('Alcohol Denat.');

    const waterySerum = makeAnalysis('serum', [
      'Aqua',
      'Glycerin',
      'Sodium Hyaluronate',
      'Panthenol',
      '1,2-Hexanediol',
    ]);
    const wateryRes = evaluateContextLenses(waterySerum, ['dry'], 'ru');
    expect(wateryRes.items[0].verdict).toBe('caution');
    expect(wateryRes.items[0].summary).toContain('крем');

    const barrierCream = makeAnalysis('cream', [
      'Aqua',
      'Glycerin',
      'Caprylic/Capric Triglyceride',
      'Squalane',
      'Cetearyl Alcohol',
      'Ceramide NP',
      'Cholesterol',
      'Panthenol',
    ]);
    expect(evaluateContextLenses(barrierCream, ['dry'], 'ru').items[0].verdict).toBe('good');

    const gentleCleanser = makeAnalysis('cleanser', [
      'Aqua',
      'Glycerin',
      'Cocamidopropyl Betaine',
      'Coco-Glucoside',
      'Panthenol',
      'Ceramide NP',
    ]);
    expect(evaluateContextLenses(gentleCleanser, ['dry'], 'ru').items[0].verdict).toBe('good');
  });

  it('oily: avoids heavy occlusive/butter/rich-oil top-5 leave-on, cautions on moderately rich cream, approves lightweight oil-free gel', () => {
    const heavyBalm = makeAnalysis('cream', [
      'Aqua',
      'Petrolatum',
      'Butyrospermum Parkii Butter',
      'Paraffinum Liquidum',
      'Cera Alba',
    ]);
    const heavyRes = evaluateContextLenses(heavyBalm, ['oily'], 'ru');
    expect(heavyRes.items[0].verdict).toBe('avoid');
    expect(heavyRes.items[0].flaggedIngredients).toEqual(
      expect.arrayContaining(['Petrolatum', 'Butyrospermum Parkii Butter', 'Paraffinum Liquidum']),
    );

    const richEmollientCream = makeAnalysis('cream', [
      'Aqua',
      'Glycerin',
      'Cetearyl Alcohol',
      'Cetyl Alcohol',
      'Helianthus Annuus Seed Oil',
      'Simmondsia Chinensis Seed Oil',
      'Panthenol',
    ]);
    expect(evaluateContextLenses(richEmollientCream, ['oily'], 'ru').items[0].verdict).toBe(
      'caution',
    );

    const anhydrousFaceOil = makeAnalysis('face_oil', [
      'Simmondsia Chinensis Seed Oil',
      'Rosa Canina Fruit Oil',
      'Squalane',
      'Tocopherol',
    ]);
    expect(evaluateContextLenses(anhydrousFaceOil, ['oily'], 'ru').items[0].verdict).toBe(
      'caution',
    );

    const lightGel = makeAnalysis('serum', [
      'Aqua',
      'Niacinamide',
      'Propanediol',
      'Zinc PCA',
      'Salicylic Acid',
      'Silica',
      'Sodium Hyaluronate',
    ]);
    const lightRes = evaluateContextLenses(lightGel, ['oily'], 'ru');
    expect(lightRes.items[0].verdict).toBe('good');
    expect(lightRes.items[0].helpfulIngredients).toEqual(
      expect.arrayContaining(['Niacinamide', 'Zinc PCA', 'Salicylic Acid', 'Silica']),
    );
  });

  it('rosacea: avoids fragrance/alcohol/menthol/legacy UV, cautions on mild single trigger, approves calm mineral/centella formula', () => {
    const harshToner = makeAnalysis(
      'toner',
      ['Aqua', 'Alcohol Denat.', 'Parfum', 'Menthol', 'Limonene', 'Glycolic Acid'],
      { allergens: ['Limonene'] },
    );
    const avoidRes = evaluateContextLenses(harshToner, ['rosacea'], 'ru');
    expect(avoidRes.items[0].verdict).toBe('avoid');
    expect(avoidRes.items[0].flaggedIngredients).toEqual(
      expect.arrayContaining(['Alcohol Denat.', 'Parfum', 'Menthol', 'Limonene', 'Glycolic Acid']),
    );

    const legacySpf = makeAnalysis('spf', [
      'Aqua',
      'Homosalate',
      'Octocrylene',
      'Oxybenzone',
      'Avobenzone',
      'Glycerin',
    ]);
    expect(evaluateContextLenses(legacySpf, ['rosacea'], 'ru').items[0].verdict).toBe('avoid');

    const mildPhaToner = makeAnalysis('toner', [
      'Aqua',
      'Centella Asiatica Extract',
      'Glycerin',
      'Gluconolactone',
      'Panthenol',
      'Allantoin',
    ]);
    const mildRes = evaluateContextLenses(mildPhaToner, ['rosacea'], 'ru');
    expect(mildRes.items[0].verdict).toBe('caution');
    expect(mildRes.items[0].flaggedIngredients).toEqual(['Gluconolactone']);

    const calmMineral = makeAnalysis('spf', [
      'Aqua',
      'Zinc Oxide',
      'Centella Asiatica Extract',
      'Madecassoside',
      'Azelaic Acid',
      'Panthenol',
      'Allantoin',
      'Bisabolol',
      'Ceramide NP',
    ]);
    const calmRes = evaluateContextLenses(calmMineral, ['rosacea'], 'ru');
    expect(calmRes.items[0].verdict).toBe('good');
    expect(calmRes.items[0].flaggedIngredients).toEqual([]);
    expect(calmRes.items[0].helpfulIngredients).toEqual(
      expect.arrayContaining([
        'Zinc Oxide',
        'Centella Asiatica Extract',
        'Azelaic Acid',
        'Bisabolol',
      ]),
    );
  });

  it('pregnancy: explains unsafe retinoids/hydroquinone/Lilial, nuanced Cyclomethicone & BHA/Arbutin/UV caution, and safe formulas', () => {
    const retinolSerum = makeAnalysis('retinol', ['Aqua', 'Squalane', 'Retinol', 'Tocopherol'], {
      pregnancySafety: 'unsafe',
      pregnancyUnsafeIngredients: ['Retinol'],
    });
    const retRes = evaluateContextLenses(retinolSerum, ['pregnancy'], 'ru');
    expect(retRes.items[0].verdict).toBe('avoid');
    expect(retRes.items[0].flaggedIngredients).toContain('Retinol');
    expect(retRes.items[0].summary.toLowerCase()).toContain('ретиноид');

    const hydroquinoneCream = makeAnalysis('cream', ['Aqua', 'Glycerin', 'Hydroquinone'], {
      prohibited: ['Hydroquinone'],
      pregnancySafety: 'unsafe',
      pregnancyUnsafeIngredients: ['Hydroquinone'],
    });
    const hqRes = evaluateContextLenses(hydroquinoneCream, ['pregnancy'], 'ru');
    expect(hqRes.items[0].verdict).toBe('avoid');
    expect(hqRes.items[0].flaggedIngredients).toContain('Hydroquinone');

    const lilialCream = makeAnalysis('cream', ['Aqua', 'Glycerin', 'Butylphenyl Methylpropional'], {
      regionalBanned: [
        {
          name: 'Butylphenyl Methylpropional',
          tier: 'regional_eu_ban',
          labelRu: 'Региональный запрет ЕС (Annex II)',
          labelEn: 'Regional EU ban (Annex II)',
          reasonRu: 'Лилиаль',
          reasonEn: 'Lilial',
        },
      ],
    });
    expect(evaluateContextLenses(lilialCream, ['pregnancy'], 'ru').items[0].verdict).toBe('avoid');

    const bhaArbutinSerum = makeAnalysis(
      'serum',
      ['Aqua', 'Niacinamide', 'Salicylic Acid', 'Alpha-Arbutin', 'Glycerin'],
      { pregnancyCautionIngredients: ['Salicylic Acid'] },
    );
    const cautionRes = evaluateContextLenses(bhaArbutinSerum, ['pregnancy'], 'ru');
    expect(cautionRes.items[0].verdict).toBe('caution');
    expect(cautionRes.items[0].flaggedIngredients).toEqual(
      expect.arrayContaining(['Salicylic Acid', 'Alpha-Arbutin']),
    );
    expect(cautionRes.items[0].summary).toContain('арбутин');

    const safeCream = makeAnalysis(
      'cream',
      ['Aqua', 'Glycerin', 'Niacinamide', 'Ceramide NP', 'Panthenol', 'Squalane'],
      { pregnancySafety: 'safe' },
    );
    const safeRes = evaluateContextLenses(safeCream, ['pregnancy'], 'ru');
    expect(safeRes.items[0].verdict).toBe('good');
    expect(safeRes.items[0].summary).toContain(
      'Запрещённых и спорных при беременности компонентов не найдено',
    );
  });
});

describe('contextLens — Hair Lenses', () => {
  it('cgm: rejects sulfates, non-water-soluble silicones, mineral oil/wax, drying alcohol; approves CGM-clean + water-soluble PEG-12 Dimethicone', () => {
    const nonCgmShampoo = makeAnalysis('shampoo', [
      'Aqua',
      'Sodium Laureth Sulfate',
      'Dimethicone',
      'Amodimethicone',
      'Paraffinum Liquidum',
    ]);
    const badRes = evaluateContextLenses(nonCgmShampoo, ['cgm'], 'ru');
    expect(badRes.items[0].verdict).toBe('avoid');
    expect(badRes.items[0].flaggedIngredients).toEqual(
      expect.arrayContaining([
        'Sodium Laureth Sulfate',
        'Dimethicone',
        'Amodimethicone',
        'Paraffinum Liquidum',
      ]),
    );

    const siliconeSerum = makeAnalysis('hair_serum', [
      'Cyclopentasiloxane',
      'Dimethiconol',
      'Phenyl Trimethicone',
      'Argania Spinosa Kernel Oil',
    ]);
    expect(evaluateContextLenses(siliconeSerum, ['cgm'], 'ru').items[0].verdict).toBe('avoid');

    const cgmConditioner = makeAnalysis('conditioner', [
      'Aqua',
      'Cetearyl Alcohol',
      'Behentrimonium Methosulfate',
      'Glycerin',
      'PEG-12 Dimethicone',
      'Butyrospermum Parkii Butter',
      'Panthenol',
    ]);
    const goodRes = evaluateContextLenses(cgmConditioner, ['cgm'], 'ru');
    expect(goodRes.items[0].verdict).toBe('good');
    expect(goodRes.items[0].flaggedIngredients).toEqual([]);
  });

  it('color: avoids harsh sulfate shampoo, cautions on high alcohol, approves sulfate-free UV/antioxidant care', () => {
    const sulfateShampoo = makeAnalysis('shampoo', [
      'Aqua',
      'Sodium Lauryl Sulfate',
      'Cocamidopropyl Betaine',
      'Sodium Chloride',
    ]);
    expect(evaluateContextLenses(sulfateShampoo, ['color'], 'ru').items[0].verdict).toBe('avoid');

    const alcoholSpray = makeAnalysis('styling', [
      'Aqua',
      'Alcohol Denat.',
      'VP/VA Copolymer',
      'Panthenol',
    ]);
    expect(evaluateContextLenses(alcoholSpray, ['color'], 'ru').items[0].verdict).toBe('caution');

    const colorSafeShampoo = makeAnalysis('shampoo', [
      'Aqua',
      'Sodium Cocoyl Isethionate',
      'Cocamidopropyl Betaine',
      'Ethylhexyl Triazone',
      'Tocopherol',
      'Panthenol',
    ]);
    const goodRes = evaluateContextLenses(colorSafeShampoo, ['color'], 'ru');
    expect(goodRes.items[0].verdict).toBe('good');
    expect(goodRes.items[0].helpfulIngredients).toEqual(
      expect.arrayContaining(['Ethylhexyl Triazone', 'Tocopherol', 'Sodium Cocoyl Isethionate']),
    );
  });

  it('oily_scalp: avoids heavy oils/butters/silicones in top 6, cautions on 1 rich lipid in rinse-off, rewards anti-dandruff/clarifying actives', () => {
    const heavyMask = makeAnalysis('hair_mask', [
      'Aqua',
      'Butyrospermum Parkii Butter',
      'Cocos Nucifera Oil',
      'Dimethicone',
      'Cetearyl Alcohol',
    ]);
    const avoidRes = evaluateContextLenses(heavyMask, ['oily_scalp'], 'ru');
    expect(avoidRes.items[0].verdict).toBe('avoid');
    expect(avoidRes.items[0].flaggedIngredients).toEqual(
      expect.arrayContaining(['Butyrospermum Parkii Butter', 'Cocos Nucifera Oil', 'Dimethicone']),
    );

    const lightCondWithOneOil = makeAnalysis('conditioner', [
      'Aqua',
      'Cetearyl Alcohol',
      'Behentrimonium Chloride',
      'Glycerin',
      'Argania Spinosa Kernel Oil',
      'Panthenol',
    ]);
    expect(evaluateContextLenses(lightCondWithOneOil, ['oily_scalp'], 'ru').items[0].verdict).toBe(
      'caution',
    );

    const antiDandruffShampoo = makeAnalysis('shampoo', [
      'Aqua',
      'Sodium Lauroyl Sarcosinate',
      'Cocamidopropyl Betaine',
      'Salicylic Acid',
      'Piroctone Olamine',
      'Climbazole',
      'Niacinamide',
      'Zinc PCA',
      'Caffeine',
    ]);
    const goodRes = evaluateContextLenses(antiDandruffShampoo, ['oily_scalp'], 'ru');
    expect(goodRes.items[0].verdict).toBe('good');
    expect(goodRes.items[0].helpfulIngredients).toEqual(
      expect.arrayContaining([
        'Salicylic Acid',
        'Piroctone Olamine',
        'Climbazole',
        'Niacinamide',
        'Caffeine',
      ]),
    );
  });

  it('damaged_hair: avoids stripping SLS/alcohol without repair, cautions on sea salt/bare formula, approves proteins/bond-builders/ceramides', () => {
    const strippingShampoo = makeAnalysis('shampoo', [
      'Aqua',
      'Sodium Lauryl Sulfate',
      'Sodium Chloride',
      'Citric Acid',
    ]);
    expect(evaluateContextLenses(strippingShampoo, ['damaged_hair'], 'ru').items[0].verdict).toBe(
      'avoid',
    );

    const seaSaltSpray = makeAnalysis('styling', [
      'Aqua',
      'Maris Sal',
      'Magnesium Sulfate',
      'Glycerin',
    ]);
    expect(evaluateContextLenses(seaSaltSpray, ['damaged_hair'], 'ru').items[0].verdict).toBe(
      'caution',
    );

    const repairMask = makeAnalysis('hair_mask', [
      'Aqua',
      'Cetearyl Alcohol',
      'Behentrimonium Chloride',
      'Hydrolyzed Keratin',
      'Bis-Aminopropyl Diglycol Dimaleate',
      'Ceramide NP',
      'Argania Spinosa Kernel Oil',
      'Panthenol',
    ]);
    const goodRes = evaluateContextLenses(repairMask, ['damaged_hair'], 'ru');
    expect(goodRes.items[0].verdict).toBe('good');
    expect(goodRes.items[0].helpfulIngredients).toEqual(
      expect.arrayContaining([
        'Bis-Aminopropyl Diglycol Dimaleate',
        'Hydrolyzed Keratin',
        'Ceramide NP',
        'Behentrimonium Chloride',
      ]),
    );
  });
});

describe('contextLens — SKIN1004 Madagascar Centella Soothing Cream, multi-lens, guards & EN parity', () => {
  const skin1004Analysis = makeAnalysis('cream', SKIN1004_SOOTHING_CREAM_INCI, {
    productName: 'SKIN1004 Madagascar Centella Soothing Cream',
    comedogenicIndex: 0.4,
    comedogenicRisk: 'none',
    pregnancySafety: 'unknown',
    pregnancyCautionIngredients: ['Cyclomethicone'],
    ecoRestricted: [
      {
        name: 'Cyclomethicone',
        tier: 'eco_restricted',
        labelRu: 'Эко-ограничение ЕС (REACH)',
        labelEn: 'EU environmental restriction (REACH)',
        reasonRu: 'Циклический силикон',
        reasonEn: 'Cyclic silicone',
      },
    ],
  });

  it('evaluates SKIN1004 accurately across rosacea, pregnancy, acne, dry, and oily', () => {
    const allFace: FaceContextId[] = ['acne', 'dry', 'oily', 'rosacea', 'pregnancy'];
    const result = evaluateContextLenses(skin1004Analysis, allFace, 'ru');
    const byId = Object.fromEntries(result.items.map((item) => [item.id, item]));

    // Rosacea: peppermint + ginger extracts in tail -> mild caution (NOT avoid)
    expect(byId.rosacea.verdict).toBe('caution');
    expect(byId.rosacea.flaggedIngredients).toEqual(
      expect.arrayContaining([
        'Mentha Piperita (Peppermint) Leaf Extract',
        'Zingiber Officinale (Ginger) Root Extract',
      ]),
    );
    expect(byId.rosacea.helpfulIngredients).toContain('Centella Asiatica Extract');

    // Pregnancy: explains Cyclomethicone nuance clearly
    expect(byId.pregnancy.verdict).toBe('caution');
    expect(byId.pregnancy.flaggedIngredients).toEqual(['Cyclomethicone']);
    expect(byId.pregnancy.summary).toContain('Cyclomethicone');
    expect(byId.pregnancy.summary).toContain('D4');
    expect(byId.pregnancy.summary.toLowerCase()).toContain('ретинол');

    // Acne, Dry, Oily: good (trace tail Stearic Acid and Cocoa Extract are not false positives)
    expect(byId.acne.verdict).toBe('good');
    expect(byId.dry.verdict).toBe('good');
    expect(byId.oily.verdict).toBe('good');

    // Multi-lens overallVerdict takes worst ('caution' > 'good')
    expect(result.overallVerdict).toBe('caution');
  });

  it('computes overallVerdict as worst across selected lenses and deduplicates IDs', () => {
    const combo = makeAnalysis('cream', [
      'Aqua',
      'Glycerin',
      'Butyrospermum Parkii Butter',
      'Ceramide NP',
      'Panthenol',
    ]);
    const res = evaluateContextLenses(combo, ['dry', 'oily', 'dry'], 'ru');
    expect(res.items).toHaveLength(2);
    expect(res.items[0].verdict).toBe('good'); // dry
    expect(res.items[1].verdict).toBe('avoid'); // oily (Shea Butter top 5)
    expect(res.overallVerdict).toBe('avoid');

    expect(evaluateContextLenses(combo, [], 'ru')).toEqual({
      overallVerdict: 'good',
      items: [],
    });
  });

  it('never contradicts a hard prohibited safety stop or categoryFit mismatch', () => {
    const prohibitedProduct = makeAnalysis(
      'cream',
      ['Aqua', 'Glycerin', 'Ceramide NP', 'Squalane', 'Hydroquinone'],
      { prohibited: ['Hydroquinone'] },
    );
    const stopRes = evaluateContextLenses(prohibitedProduct, ['dry', 'acne', 'pregnancy'], 'ru');
    expect(stopRes.overallVerdict).toBe('avoid');
    for (const item of stopRes.items) {
      expect(item.verdict).toBe('avoid');
      expect(item.flaggedIngredients).toContain('Hydroquinone');
    }

    const mismatchedSpf = makeAnalysis(
      'spf',
      ['Aqua', 'Glycerin', 'Squalane', 'Ceramide NP', 'Panthenol'],
      {
        categoryFit: {
          status: 'mismatch',
          scoreCap: 15,
          hardVerdictOverride: 'poor',
          reasonCode: 'spf_no_uv_filters',
          titleRu: 'Нет УФ-фильтров',
          titleEn: 'No UV filters',
          explanationRu: 'В составе нет УФ-фильтров.',
          explanationEn: 'No UV filters found.',
        },
      },
    );
    const mismatchRes = evaluateContextLenses(mismatchedSpf, ['dry', 'oily'], 'ru');
    expect(mismatchRes.overallVerdict).toBe('caution');
    for (const item of mismatchRes.items) {
      expect(item.verdict).toBe('caution');
      expect(item.summary).toContain('Нет УФ-фильтров');
    }
  });

  it('outputs zero Cyrillic characters in EN mode across all 9 lenses, SKIN1004, prohibited, and mismatch cases', () => {
    const faceIds: FaceContextId[] = ['acne', 'dry', 'oily', 'rosacea', 'pregnancy'];
    const hairIds: HairContextId[] = ['cgm', 'color', 'oily_scalp', 'damaged_hair'];
    const allIds: ContextLensId[] = [...faceIds, ...hairIds];

    const enSkin1004 = evaluateContextLenses(skin1004Analysis, faceIds, 'en');
    expect(enSkin1004.items).toHaveLength(5);
    for (const item of enSkin1004.items) {
      expect(item.label).not.toMatch(CYRILLIC_RE);
      expect(item.summary).not.toMatch(CYRILLIC_RE);
    }

    const enHair = evaluateContextLenses(
      makeAnalysis('shampoo', [
        'Aqua',
        'Sodium Laureth Sulfate',
        'Dimethicone',
        'Butyrospermum Parkii Butter',
        'Alcohol Denat.',
      ]),
      hairIds,
      'en',
    );
    for (const item of enHair.items) {
      expect(item.label).not.toMatch(CYRILLIC_RE);
      expect(item.summary).not.toMatch(CYRILLIC_RE);
    }

    const enGuarded = evaluateContextLenses(
      makeAnalysis('spf', ['Aqua', 'Glycerin', 'Squalane', 'Hydroquinone'], {
        productTypeRu: 'Санскрин',
        prohibited: ['Hydroquinone'],
        categoryFit: {
          status: 'mismatch',
          scoreCap: 15,
          hardVerdictOverride: 'poor',
          reasonCode: 'spf_no_uv_filters',
          titleRu: 'Нет УФ-фильтров',
          titleEn: 'No UV filters',
          explanationRu: 'Нет фильтров',
          explanationEn: 'No UV filters found',
        },
      }),
      allIds,
      'en',
    );
    for (const item of enGuarded.items) {
      expect(item.label).not.toMatch(CYRILLIC_RE);
      expect(item.summary).not.toMatch(CYRILLIC_RE);
    }
  });
});
