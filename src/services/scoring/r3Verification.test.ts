/**
 * R3 M1 Verification Tests — Real-Product Regressions against actual CosIng DB.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadCosingData } from '../cosingLoader';
import { analyzeProductWithRouter } from '../ProductAnalyzerRouter';
import { buildNarrative } from '../narrative';
import { buildProductTheses } from './productTheses';
import { computeUniversalOverallScoreBreakdown } from './universalScore';
import { resolveIngredientsByNames } from '../ingredientDbService';
import { normalizeIngredientName } from '../../data/ingestRegistry';
import type { UserProfile } from '../../types';

const NEUTRAL_PROFILE: UserProfile = {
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
};

const SENSITIVE_PREGNANT_PROFILE: UserProfile = {
  ...NEUTRAL_PROFILE,
  skinType: 'sensitive',
  sensitivity: 'high',
  pregnancy: true,
};

describe('R3 M1 Verification — Real-Product & Semantic Contracts', () => {
  beforeAll(async () => {
    await loadCosingData();
  }, 30000);

  it('LRP Anthelios UVMune 400 (Alcohol Denat. in top-3 + UV filters) is capped <= 94 (<= 9/10, never 10/10)', async () => {
    const uvmuneInci =
      'Aqua / Water, Alcohol Denat., Triethyl Citrate, Diisopropyl Sebacate, Silica, Ethylhexyl Salicylate, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Ethylhexyl Triazone, Butyl Methoxydibenzoylmethane, Glycerin, Propanediol, C12-22 Alkyl Acrylate/Hydroxyethylacrylate Copolymer, Methoxypropylamino Cyclohexenylidene Ethoxyethylcyanoacetate, Perlite, Tocopherol, Caprylic/Capric Triglyceride, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Caprylyl Glycol, Hydroxyethylcellulose, Terephthalylidene Dicamphor Sulfonic Acid, Triethanolamine, Trisodium Ethylenediamine Disuccinate';
    const rawNames = uvmuneInci.split(',').map((s) => s.trim());
    const dbMap = await resolveIngredientsByNames(rawNames);
    const ingredients = rawNames.map((name, position) => {
      const entry = dbMap.get(normalizeIngredientName(name));
      return {
        name,
        rating: entry?.rating ?? ('unknown' as const),
        functions: entry?.functions ?? [],
        concentration: '',
        isMarketing: false,
        position,
      };
    });

    const universal = computeUniversalOverallScoreBreakdown(ingredients, dbMap, {
      productType: 'spf',
    });
    expect(universal.score).toBeLessThanOrEqual(94);

    const analysis = await analyzeProductWithRouter({
      rawComposition: uvmuneInci,
      productType: { id: 'spf', title: 'SPF', description: '', icon: '', type: 'face' },
      profile: NEUTRAL_PROFILE,
      productName: 'La Roche-Posay Anthelios UVMune 400 Invisible Fluid SPF50+',
    });
    expect(analysis.overallScore).toBeLessThanOrEqual(9);
  });

  it("Paula's Choice 2% BHA under Sensitive + High + Pregnant drops to 5–6/10 (mixed), flags ЧУВСТВ. КОЖА, explains pregnancy caution, and blocks clean_formula", async () => {
    const pc2Bha =
      'Aqua, Methylpropanediol, Butylene Glycol, Salicylic Acid, Polysorbate 20, Camellia Oleifera Leaf Extract, Sodium Hydroxide, Tetrasodium EDTA';

    const analysis = await analyzeProductWithRouter({
      rawComposition: pc2Bha,
      productType: { id: 'toner', title: 'Тоник', description: '', icon: '', type: 'face' },
      profile: SENSITIVE_PREGNANT_PROFILE,
      productName: "Paula's Choice Skin Perfecting 2% BHA Liquid Exfoliant",
    });

    expect(analysis.overallScore).toBeGreaterThanOrEqual(4);
    expect(analysis.overallScore).toBeLessThanOrEqual(6);

    const narrative = buildNarrative(analysis, SENSITIVE_PREGNANT_PROFILE, []);
    expect(narrative.band).toBe('mixed');
    expect(narrative.personal.sensitiveTone).toBe('nuance');
    expect(narrative.personal.sensitive).not.toBe('Подходит');
    expect(narrative.personal.pregnancyTone).toBe('nuance');
    expect(narrative.personal.pregnancy).toBe('Осторожно');

    const theses = buildProductTheses(analysis, 'ru', SENSITIVE_PREGNANT_PROFILE);
    const conIds = theses.cons.map((c) => c.id);
    expect(conIds).toContain('pregnancy_caution');
    const pregCon = theses.cons.find((c) => c.id === 'pregnancy_caution')!;
    expect(pregCon.detail).toMatch(/salicylic|салицил/i);
    expect(theses.pros.some((p) => p.id === 'clean_formula')).toBe(false);
    expect(theses.pros.map((p) => p.detail).join(' ')).not.toContain(
      'комфортная база на каждый день',
    );
  });

  it('CeraVe Foaming Cleanser with parabens caps score <= 7 (<= 70) under pregnancy: true and explains pregnancy caution in cons', async () => {
    const ceraveFoamingParabens =
      'Aqua, Cocamidopropyl Hydroxysultaine, Glycerin, Sodium Lauroyl Sarcosinate, Propanediol, Niacinamide, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Sodium Methyl Cocoyl Taurate, Methylparaben, Propylparaben, Cholesterol, Phytosphingosine, Xanthan Gum, Phenoxyethanol';

    const analysis = await analyzeProductWithRouter({
      rawComposition: ceraveFoamingParabens,
      productType: { id: 'cleanser', title: 'Очищение', description: '', icon: '', type: 'face' },
      profile: SENSITIVE_PREGNANT_PROFILE,
      productName: 'CeraVe Foaming Cleanser',
    });

    expect(analysis.overallScore).toBeLessThanOrEqual(7);
    expect(analysis.pregnancySafety).not.toBe('safe');
    expect(analysis.pregnancyCautionIngredients?.join(' ')).toMatch(/propylparaben/i);

    const narrative = buildNarrative(analysis, SENSITIVE_PREGNANT_PROFILE, []);
    expect(narrative.personal.pregnancy).toBe('Осторожно');

    const theses = buildProductTheses(analysis, 'ru', SENSITIVE_PREGNANT_PROFILE);
    const pregCon = theses.cons.find((c) => c.id === 'pregnancy_caution');
    expect(pregCon).toBeDefined();
    expect(pregCon!.detail).toMatch(/methylparaben|propylparaben|парабен/i);
  });

  it('Effaclar Duo+M: semantic anti-acne/sebum priority (not "Увлажняющее средство"), no false acrylamide stop-list, Salicylic/LHA caution in cons', async () => {
    const effaclarDuoM =
      'Aqua / Water, Glycerin, Dimethicone, Isocetyl Stearate, Niacinamide, Isopropyl Lauroyl Sarcosinate, Silica, Ammonium Polyacryloyldimethyl Taurate, Oryza Sativa Starch, Punica Granatum Pericarp Extract, Potassium Cetyl Phosphate, Sorbitan Oleate, Zinc PCA, Glyceryl Stearate SE, Isohexadecane, Sodium Hydroxide, Myristyl Myristate, 2-Oleamido-1,3-Octadecanediol, Mannose, Poloxamer 338, Propanediol, Hydroxyethoxyphenyl Butanone, Capryloyl Salicylic Acid, Caprylyl Glycol, Vitreoscilla Ferment, Citric Acid, Trisodium Ethylenediamine Disuccinate, Maltodextrin, Xanthan Gum, Pentylene Glycol, Polysorbate 80, Acrylamide/Sodium Acryloyldimethyltaurate Copolymer, Salicylic Acid, Piroctone Olamine, Parfum / Fragrance';

    const analysis = await analyzeProductWithRouter({
      rawComposition: effaclarDuoM,
      productType: { id: 'other', title: 'Универсальный', description: '', icon: '', type: 'face' },
      profile: SENSITIVE_PREGNANT_PROFILE,
      productName: '',
    });

    // Not false pregnancy stop-list from copolymer, and copolymer must not pollute pregnancyCautionIngredients
    expect(analysis.overallScore).toBeLessThanOrEqual(7);
    expect(analysis.pregnancySafety).not.toBe('unsafe');
    expect(analysis.pregnancySafety).not.toBe('safe');
    expect(analysis.pregnancyUnsafeIngredients).toEqual([]);
    expect(analysis.pregnancyCautionIngredients?.join(' ')).toMatch(/Salicylic Acid/i);
    expect(analysis.pregnancyCautionIngredients?.join(' ')).not.toMatch(/acrylamide/i);

    const narrative = buildNarrative(analysis, SENSITIVE_PREGNANT_PROFILE, []);
    expect(narrative.title).not.toBe('Увлажняющее средство');
    expect(narrative.personal.pregnancy).toBe('Осторожно');

    const theses = buildProductTheses(analysis, 'ru', SENSITIVE_PREGNANT_PROFILE);
    const pregCon = theses.cons.find((c) => c.id === 'pregnancy_caution');
    expect(pregCon).toBeDefined();
    expect(pregCon!.detail).toMatch(/salicylic|салицил/i);
    expect(pregCon!.detail).not.toMatch(/acrylamide/i);
  });

  it('Fructooligosaccharides is classified as prebiotic (not probiotic) in section 3.9 and cleanser tldr', async () => {
    const biodermaSensibio =
      'Aqua/Water/Eau, PEG-6 Caprylic/Capric Glycerides, Fructooligosaccharides, Mannitol, Xylitol, Rhamnose, Cucumis Sativus Fruit Extract, Propylene Glycol, Cetrimonium Bromide, Disodium EDTA';

    const analysis = await analyzeProductWithRouter({
      rawComposition: biodermaSensibio,
      productType: { id: 'cleanser', title: 'Очищение', description: '', icon: '', type: 'face' },
      profile: NEUTRAL_PROFILE,
      productName: 'Bioderma Sensibio H2O',
    });

    const theses = buildProductTheses(analysis, 'ru', NEUTRAL_PROFILE);
    const microPro = theses.pros.find((p) => p.id === 'probiotics_microbiome');
    expect(microPro).toBeDefined();
    expect(microPro!.title).toBe('Пребиотики для микробиома');
    expect(microPro!.detail).toMatch(/пребиотик/i);
    expect(microPro!.detail).not.toMatch(/пробиотик/i);
    expect(theses.tldr).toMatch(/пребиотик/i);
    expect(theses.tldr).not.toMatch(/пробиотик/i);
  });
});
