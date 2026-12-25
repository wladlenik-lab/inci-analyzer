import { describe, expect, it } from 'vitest';
import type { Ingredient } from '../../types';
import { QA_PRODUCTS } from '../../data/qaProducts';
import { splitInci, stripInciHeader } from '../../utils/inciParser';
import { evaluateCategoryFit } from './categoryFit';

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

function fromInci(inci: string): Ingredient[] {
  return makeIngredients(splitInci(stripInciHeader(inci)));
}

describe('categoryFit — all 22 specialized categories + pads', () => {
  it('spf: catches 0 UV filters, trace-only filter, UVA-only, UVB-only, unstable avobenzone, no UVA1, and passes broad-spectrum', () => {
    const noUv = evaluateCategoryFit(
      'spf',
      makeIngredients([
        'Aqua',
        'Glycerin',
        'Cetearyl Alcohol',
        'Caprylic/Capric Triglyceride',
        'Ceramide NP',
      ]),
    );
    expect(noUv.status).toBe('mismatch');
    expect(noUv.scoreCap).toBe(15);
    expect(noUv.hardVerdictOverride).toBe('poor');
    expect(noUv.reasonCode).toBe('spf_no_uv_filters');
    expect(noUv.suggestedTypeId).toBe('cream');

    const traceOnly = evaluateCategoryFit(
      'spf',
      makeIngredients([
        'Aqua',
        'Glycerin',
        'Cetearyl Alcohol',
        'Caprylic/Capric Triglyceride',
        'Squalane',
        'Niacinamide',
        'Panthenol',
        'Carbomer',
        'Phenoxyethanol',
        'Parfum',
        'Titanium Dioxide',
      ]),
    );
    expect(traceOnly.status).toBe('partial');
    expect(traceOnly.scoreCap).toBe(35);
    expect(traceOnly.reasonCode).toBe('spf_trace_filter_only');

    const uvaOnly = evaluateCategoryFit(
      'spf',
      makeIngredients(['Aqua', 'Diethylamino Hydroxybenzoyl Hexyl Benzoate', 'Glycerin']),
    );
    expect(uvaOnly.status).toBe('partial');
    expect(uvaOnly.scoreCap).toBe(30);
    expect(uvaOnly.reasonCode).toBe('spf_no_uvb');

    const uvbOnly = evaluateCategoryFit(
      'spf',
      makeIngredients(['Aqua', 'Ethylhexyl Triazone', 'Glycerin']),
    );
    expect(uvbOnly.status).toBe('partial');
    expect(uvbOnly.scoreCap).toBe(35);
    expect(uvbOnly.reasonCode).toBe('spf_no_uva');

    const unstableAvo = evaluateCategoryFit(
      'spf',
      makeIngredients([
        'Aqua',
        'Butyl Methoxydibenzoylmethane',
        'Ethylhexyl Salicylate',
        'Glycerin',
      ]),
    );
    expect(unstableAvo.status).toBe('partial');
    expect(unstableAvo.scoreCap).toBe(50);
    expect(unstableAvo.reasonCode).toBe('spf_unstable_avobenzone');

    const noUva1 = evaluateCategoryFit(
      'spf',
      makeIngredients(['Aqua', 'Titanium Dioxide', 'Glycerin']),
    );
    expect(noUva1.status).toBe('partial');
    expect(noUva1.scoreCap).toBe(60);
    expect(noUva1.reasonCode).toBe('spf_no_broad_spectrum');

    const broadGen3 = evaluateCategoryFit(
      'spf',
      makeIngredients([
        'Aqua',
        'Phenylene Bis-Diphenyltriazine',
        'Methoxypropylamino Cyclohexenylidene Ethoxyethylcyanoacetate',
        'Glycerin',
      ]),
    );
    expect(broadGen3.status).toBe('fit');
    expect(broadGen3.scoreCap).toBe(100);
  });

  it('hair_spf: mismatches with 0 UV filters and fits with UV filter', () => {
    const noUv = evaluateCategoryFit(
      'hair_spf',
      makeIngredients(['Aqua', 'Glycerin', 'Panthenol']),
    );
    expect(noUv.status).toBe('mismatch');
    expect(noUv.scoreCap).toBe(20);
    expect(noUv.hardVerdictOverride).toBe('poor');
    expect(noUv.reasonCode).toBe('hair_spf_no_uv_filters');

    const withUv = evaluateCategoryFit(
      'hair_spf',
      makeIngredients(['Aqua', 'Ethylhexyl Methoxycinnamate', 'Glycerin']),
    );
    expect(withUv.status).toBe('fit');
  });

  it('retinol: catches no retinoid, bakuchiol-only, weak ester in bottom third, and fits true retinoid', () => {
    const none = evaluateCategoryFit(
      'retinol',
      makeIngredients(['Aqua', 'Glycerin', 'Niacinamide']),
    );
    expect(none.status).toBe('mismatch');
    expect(none.scoreCap).toBe(25);
    expect(none.hardVerdictOverride).toBe('poor');
    expect(none.reasonCode).toBe('retinol_no_retinoid');

    const bakuchiol = evaluateCategoryFit(
      'retinol',
      makeIngredients(['Aqua', 'Squalane', 'Bakuchiol']),
    );
    expect(bakuchiol.status).toBe('partial');
    expect(bakuchiol.scoreCap).toBe(75);
    expect(bakuchiol.reasonCode).toBe('retinol_bakuchiol_only');

    const tailEster = evaluateCategoryFit(
      'retinol',
      makeIngredients([
        'Aqua',
        'Glycerin',
        'Squalane',
        'Cetearyl Alcohol',
        'Niacinamide',
        'Panthenol',
        'Phenoxyethanol',
        'Tocopherol',
        'Retinyl Palmitate',
      ]),
    );
    expect(tailEster.status).toBe('partial');
    expect(tailEster.scoreCap).toBe(50);
    expect(tailEster.reasonCode).toBe('retinol_weak_ester_tail');

    const retinol = evaluateCategoryFit(
      'retinol',
      makeIngredients(['Aqua', 'Glycerin', 'Retinol']),
    );
    expect(retinol.status).toBe('fit');
  });

  it('exfoliant: catches citric-acid buffer-only and 0 exfoliants', () => {
    const citricBuffer = evaluateCategoryFit(
      'exfoliant',
      makeIngredients([
        'Aqua',
        'Glycerin',
        'Niacinamide',
        'Panthenol',
        'Phenoxyethanol',
        'Citric Acid',
      ]),
    );
    expect(citricBuffer.status).toBe('mismatch');
    expect(citricBuffer.scoreCap).toBe(25);
    expect(citricBuffer.hardVerdictOverride).toBe('poor');
    expect(citricBuffer.reasonCode).toBe('exfoliant_citric_buffer_only');

    const noExf = evaluateCategoryFit(
      'exfoliant',
      makeIngredients(['Aqua', 'Glycerin', 'Panthenol']),
    );
    expect(noExf.status).toBe('mismatch');
    expect(noExf.scoreCap).toBe(25);
    expect(noExf.reasonCode).toBe('exfoliant_no_exfoliant');

    const aha = evaluateCategoryFit(
      'exfoliant',
      makeIngredients(['Aqua', 'Glycolic Acid', 'Glycerin']),
    );
    expect(aha.status).toBe('fit');
  });

  it('cleanser and shampoo: reject creams/waxes/clays without true cleansing agents', () => {
    const cream = makeIngredients([
      'Aqua',
      'Beeswax',
      'Lanolin',
      'Bentonite',
      'Glyceryl Stearate',
      'Cetearyl Olivate',
      'Sorbitan Olivate',
    ]);
    for (const id of ['cleanser', 'shampoo'] as const) {
      const res = evaluateCategoryFit(id, cream);
      expect(res.status).toBe('mismatch');
      expect(res.scoreCap).toBe(25);
      expect(res.hardVerdictOverride).toBe('poor');
      expect(res.reasonCode).toBe(`${id}_no_cleansing_system`);
    }
  });

  it('conditioner and hair_mask: reject sulfate shampoos and watery non-conditioning formulas', () => {
    const shampoo = makeIngredients([
      'Aqua',
      'Sodium Laureth Sulfate',
      'Cocamidopropyl Betaine',
      'Sodium Chloride',
      'Parfum',
    ]);
    const watery = makeIngredients(['Aqua', 'Glycerin', 'Niacinamide', 'Phenoxyethanol']);

    for (const id of ['conditioner', 'hair_mask'] as const) {
      const r1 = evaluateCategoryFit(id, shampoo);
      expect(r1.status).toBe('mismatch');
      expect(r1.scoreCap).toBe(25);
      expect(r1.hardVerdictOverride).toBe('poor');
      expect(r1.reasonCode).toBe(`${id}_no_conditioning_system`);

      const r2 = evaluateCategoryFit(id, watery);
      expect(r2.status).toBe('mismatch');
      expect(r2.reasonCode).toBe(`${id}_no_conditioning_system`);
    }
  });

  it('face_oil and hair_oil: reject watery serums and pass lipid/silicone oils', () => {
    const watery = makeIngredients([
      'Aqua',
      'Glycerin',
      'Niacinamide',
      'Sodium Hyaluronate',
      'Phenoxyethanol',
    ]);
    for (const id of ['face_oil', 'hair_oil'] as const) {
      const res = evaluateCategoryFit(id, watery);
      expect(res.status).toBe('mismatch');
      expect(res.scoreCap).toBe(25);
      expect(res.hardVerdictOverride).toBe('poor');
      expect(res.reasonCode).toBe(`${id}_no_oil_base`);
    }
  });

  it('spot_treatment, scalp_scrub, styling: enforce required functional systems', () => {
    const plainBase = makeIngredients(['Aqua', 'Glycerin', 'Panthenol', 'Phenoxyethanol']);

    const spot = evaluateCategoryFit('spot_treatment', plainBase);
    expect(spot.status).toBe('mismatch');
    expect(spot.scoreCap).toBe(30);
    expect(spot.hardVerdictOverride).toBe('poor');
    expect(spot.reasonCode).toBe('spot_no_blemish_actives');

    const scrub = evaluateCategoryFit('scalp_scrub', plainBase);
    expect(scrub.status).toBe('mismatch');
    expect(scrub.scoreCap).toBe(25);
    expect(scrub.hardVerdictOverride).toBe('poor');
    expect(scrub.reasonCode).toBe('scalp_scrub_no_exfoliant');

    const styling = evaluateCategoryFit('styling', plainBase);
    expect(styling.status).toBe('mismatch');
    expect(styling.scoreCap).toBe(30);
    expect(styling.hardVerdictOverride).toBe('poor');
    expect(styling.reasonCode).toBe('styling_no_styling_agents');
  });

  it('cream and eye_cream: reject harsh wash-off cleansers and flag emollient-free astringents', () => {
    const washOff = makeIngredients([
      'Aqua',
      'Sodium Lauryl Sulfate',
      'Cocamidopropyl Betaine',
      'Glycerin',
    ]);
    const astringent = makeIngredients(['Aqua', 'Alcohol Denat', 'Glycerin', 'Phenoxyethanol']);

    for (const id of ['cream', 'eye_cream'] as const) {
      const rWash = evaluateCategoryFit(id, washOff);
      expect(rWash.status).toBe('mismatch');
      expect(rWash.scoreCap).toBe(20);
      expect(rWash.hardVerdictOverride).toBe('poor');
      expect(rWash.reasonCode).toBe('leave_on_is_wash_off_cleanser');

      const rNoEmoll = evaluateCategoryFit(id, astringent);
      expect(rNoEmoll.status).toBe('partial');
      expect(rNoEmoll.scoreCap).toBe(45);
      expect(rNoEmoll.reasonCode).toBe(`${id}_no_emollients`);
    }
  });

  it('leave-on treatment categories (serum, essence, toner, pads, mask, leave_in, hair_serum, scalp_care): reject harsh wash-off cleansers and flag empty serum/scalp_care', () => {
    const washOff = makeIngredients([
      'Aqua',
      'Sodium Laureth Sulfate',
      'Cocamidopropyl Betaine',
      'Glycerin',
    ]);
    for (const id of [
      'serum',
      'essence',
      'toner',
      'pads',
      'mask',
      'leave_in',
      'hair_serum',
      'scalp_care',
    ] as const) {
      const res = evaluateCategoryFit(id, washOff);
      expect(res.status, `${id} should reject wash-off`).toBe('mismatch');
      expect(res.scoreCap).toBe(20);
      expect(res.hardVerdictOverride).toBe('poor');
      expect(res.reasonCode).toBe('leave_on_is_wash_off_cleanser');
    }

    const emptyFormula = makeIngredients(['Aqua', 'Phenoxyethanol', 'Parfum']);
    for (const id of ['serum', 'scalp_care'] as const) {
      const res = evaluateCategoryFit(id, emptyFormula);
      expect(res.status).toBe('partial');
      expect(res.scoreCap).toBe(45);
      expect(res.reasonCode).toBe(`${id}_empty_formula`);
    }
  });
});

describe('categoryFit — QA_PRODUCTS zero false-mismatch calibration', () => {
  it('passes every real product in QA_PRODUCTS without false mismatch', () => {
    const failures: string[] = [];

    for (const product of QA_PRODUCTS) {
      const ingredients = fromInci(product.inci);
      const fit = evaluateCategoryFit(product.typeId, ingredients, undefined, {
        rawComposition: product.inci,
        productName: product.name,
      });

      if (fit.status !== 'fit') {
        failures.push(
          `${product.brand} ${product.name} (${product.typeId}) => ${fit.status} [${fit.reasonCode}] cap=${fit.scoreCap}`,
        );
      }
    }

    expect(failures).toEqual([]);
  });
});
