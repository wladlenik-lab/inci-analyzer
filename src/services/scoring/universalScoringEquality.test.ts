/**
 * Инварианты категорийно-осознанного скоринга (Category-Fit) и 4-уровневой
 * регуляторной модели (Tier 1–4):
 * - Состав оценивается ПО ЗАДАЧАМ выбранной категории (SPF без УФ-фильтров → 1–2/10,
 *   ретинол без ретиноидов → 2–3/10, умывашка без ПАВ → 2–3/10).
 * - Совместимые leave-on форматы (toner / serum / essence) на подходящем составе
 *   получают согласованные оценки без ложных банов.
 * - Экологические REACH-ограничения (Cyclomethicone в SKIN1004) не ломают оценку
 *   крема и не помечают кожу как чувствительную.
 * - Региональные / устаревшие баны ЕС (Lilial, Pentasodium Pentetate) ограничивают
 *   балл до 5–6/10 без ложного красного стопа «контрафакт», а реальные острые
 *   запреты (Hydroquinone) по-прежнему жёстко режутся до 2/10.
 */
import { describe, expect, it } from 'vitest';
import { analyzeProductWithRouter } from '../ProductAnalyzerRouter';
import { buildNarrative } from '../narrative';
import type { UserProfile } from '../../types';

const CENTELLA_COMPOSITION =
  'Water, Glycerin, Butylene Glycol, Centella Asiatica Extract(30,000 ppm), 1,2-Hexanediol, Cellulose Gum, Ethylhexylglycerin';

const SKIN1004_SOOTHING_CREAM =
  'Centella Asiatica Extract, Glycerin, Propanediol, Dipropylene Glycol, Cyclomethicone, Water, 1,2-Hexanediol, Trehalose, Caprylyl Methicone, C12-14 Pareth-12, Carbomer, Tromethamine, Ammonium Acryloyldimethyltaurate/VP Copolymer, C30-45 Alkyl Cetearyl Dimethicone Crosspolymer, Xanthan Gum, Mentha Piperita (Peppermint) Leaf Extract, Zingiber Officinale (Ginger) Root Extract, Butylene Glycol, Ethylhexylglycerin, Dipotassium Glycyrrhizate, Tranexamic Acid, Coptis Chinensis Root Extract, Theobroma Cacao (Cocoa) Extract, Dextrin, Leuconostoc/Radish Root Ferment Filtrate, Biosaccharide Gum-1, Disodium EDTA, Sodium Hyaluronate, Beta-Glucan, Ceramide EOP, Ceramide NS, Ceramide NP, Ceramide AP, Phytosphingosine, Hydrogenated Lecithin, Cetearyl Alcohol, Stearic Acid, Cholesterol';

const BASE_PROFILE = {
  skinType: 'normal',
  sensitivity: 'medium',
  concerns: [],
  allergies: [],
  pregnancy: false,
  strictMode: false,
  language: 'ru',
} as unknown as UserProfile;

async function analyzeAs(typeId: string, composition = CENTELLA_COMPOSITION) {
  return analyzeProductWithRouter({
    rawComposition: composition,
    productType: { id: typeId, title: typeId, description: '', icon: '', type: 'face' },
    profile: BASE_PROFILE,
  });
}

describe('Категорийно-осознанный скоринг и 4-уровневая регуляторная модель', () => {
  it('увлажняющий состав с центеллой даёт осмысленный балл в подходящих форматах (toner / serum / essence)', async () => {
    const toner = await analyzeAs('toner');
    const serum = await analyzeAs('serum');
    const essence = await analyzeAs('essence');

    expect(toner.categoryFit?.status).toBe('fit');
    expect(serum.categoryFit?.status).toBe('fit');
    expect(essence.categoryFit?.status).toBe('fit');
    expect(toner.overallScore).toBe(serum.overallScore);
    expect(serum.overallScore).toBe(essence.overallScore);
    expect(toner.overallScore).toBeGreaterThanOrEqual(5);
  });

  it('случайный состав БЕЗ УФ-фильтров в категории SPF получает 1–2/10 и красный вердикт mismatch', async () => {
    const spf = await analyzeAs('spf');
    const narrative = buildNarrative(spf, BASE_PROFILE);

    expect(spf.overallScore).toBeLessThanOrEqual(2);
    expect(spf.categoryFit?.status).toBe('mismatch');
    expect(spf.categoryFit?.reasonCode).toBe('spf_no_uv_filters');
    expect(narrative.band).toBe('poor');
    expect(narrative.headline).toMatch(/солнцезащит/i);
  });

  it('неподходящая категория режет балл и для других специализированных категорий (retinol / exfoliant / cleanser / face_oil)', async () => {
    const retinol = await analyzeAs('retinol');
    const exfoliant = await analyzeAs('exfoliant');
    const cleanser = await analyzeAs('cleanser');
    const faceOil = await analyzeAs('face_oil');

    expect(retinol.overallScore).toBeLessThanOrEqual(3);
    expect(retinol.categoryFit?.status).toBe('mismatch');
    expect(exfoliant.overallScore).toBeLessThanOrEqual(3);
    expect(exfoliant.categoryFit?.status).toBe('mismatch');
    expect(cleanser.overallScore).toBeLessThanOrEqual(3);
    expect(cleanser.categoryFit?.status).toBe('mismatch');
    expect(faceOil.overallScore).toBeLessThanOrEqual(3);
    expect(faceOil.categoryFit?.status).toBe('mismatch');
  });

  it('SKIN1004 Centella Soothing Cream с Cyclomethicone не банится как Annex II, получает ≥7/10 и эко-пометку REACH', async () => {
    const cream = await analyzeAs('cream', SKIN1004_SOOTHING_CREAM);
    const narrative = buildNarrative(cream, BASE_PROFILE);

    expect(cream.prohibited ?? []).toHaveLength(0);
    expect(cream.ecoRestricted?.some((r) => /cyclomethicone/i.test(r.name))).toBe(true);
    expect(cream.overallScore).toBeGreaterThanOrEqual(7);
    expect(cream.pregnancySafety).not.toBe('unsafe');
    expect(cream.pregnancyCautionIngredients?.some((n) => /cyclomethicone/i.test(n))).toBe(true);
    expect(narrative.personal.pregnancyTone).toBe('nuance');
    expect(
      narrative.attention.some((card) => card.kind === 'info' && /REACH/i.test(card.title)),
    ).toBe(true);
  });

  it('региональный/устаревший бан ЕС (Pentasodium Pentetate / Lilial) ограничивает балл до 5–6/10 без красного стопа 2/10', async () => {
    const lrpLike =
      'Water, Butyrospermum Parkii Butter, Glycerin, Niacinamide, Dimethicone, Ceramide NP, Panthenol, Pentasodium Pentetate, Tocopherol';
    const result = await analyzeAs('cream', lrpLike);

    expect(result.prohibited ?? []).toHaveLength(0);
    expect(result.regionalBanned?.some((r) => /pentasodium pentetate/i.test(r.name))).toBe(true);
    expect(result.overallScore).toBeLessThanOrEqual(6);
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
  });

  it('реальный острый запрет Annex II (Hydroquinone) по-прежнему получает 2/10 и красный стоп', async () => {
    const toxicCream =
      'Water, Glycerin, Butyrospermum Parkii Butter, Hydroquinone, Niacinamide, Ceramide NP, Tocopherol';
    const result = await analyzeAs('cream', toxicCream);
    const narrative = buildNarrative(result, BASE_PROFILE);

    expect(result.prohibited?.some((n) => /hydroquinone/i.test(n))).toBe(true);
    expect(result.overallScore).toBeLessThanOrEqual(2);
    expect(narrative.band).toBe('poor');
  });
});
