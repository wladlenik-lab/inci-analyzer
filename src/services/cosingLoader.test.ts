import { describe, it, expect } from 'vitest';
import { loadCosingData } from './cosingLoader';
import { getIngredientsCache } from './cosingResolver';

describe('cosingLoader overrides', () => {
  it('corrects cholesterol so it is not treated as a UV filter', async () => {
    await loadCosingData();

    const cholesterol = getIngredientsCache().get('cholesterol');
    expect(cholesterol).toBeDefined();
    expect(cholesterol?.category).toBe('emollient');
    expect(cholesterol?.uvFilterGeneration).toBeNull();
    expect(cholesterol?.functions).toContain('barrier_repair');
    expect(cholesterol?.functions).not.toContain('uv_protection');
  });

  it('corrects centella derivatives so they do not create fake UV protection', async () => {
    await loadCosingData();

    const asiaticAcid = getIngredientsCache().get('asiatic acid');
    const madecassoside = getIngredientsCache().get('madecassoside');

    expect(asiaticAcid).toBeDefined();
    expect(asiaticAcid?.category).toBe('active');
    expect(asiaticAcid?.uvFilterGeneration).toBeNull();
    expect(asiaticAcid?.functions).toContain('soothing');
    expect(asiaticAcid?.functions).not.toContain('uv_protection');

    expect(madecassoside).toBeDefined();
    expect(madecassoside?.category).toBe('active');
    expect(madecassoside?.functions).toContain('barrier_repair');
    expect(madecassoside?.functions).not.toContain('uv_protection');
  });

  it('maps ascorbic acid to l-ascorbic acid working concentrations from knowledge overlay', async () => {
    await loadCosingData();

    const ascorbic = getIngredientsCache().get('ascorbic acid');
    expect(ascorbic).toBeDefined();
    expect(ascorbic?.minEffectivePct).toBe(5);
    expect(ascorbic?.maxSafePct).toBe(20);
  });

  it('applies family knowledge overlay to real peptide entries without materializing generic family pseudo-ingredients', async () => {
    await loadCosingData();

    const copperTripeptide = getIngredientsCache().get('copper tripeptide-1');
    const acetylHexapeptide = getIngredientsCache().get('acetyl hexapeptide-8');
    const oligopeptide = getIngredientsCache().get('oligopeptide-32');

    expect(copperTripeptide).toBeDefined();
    expect(copperTripeptide?.category).toBe('peptide');
    expect(copperTripeptide?.minEffectivePct).toBe(0.05);

    expect(acetylHexapeptide).toBeDefined();
    expect(acetylHexapeptide?.category).toBe('peptide');
    expect(acetylHexapeptide?.minEffectivePct).toBe(0.01);

    expect(oligopeptide).toBeDefined();
    expect(oligopeptide?.functions[0]).toBe('anti_aging');
    expect(oligopeptide?.synergies).toContain('Niacinamide');

    expect(getIngredientsCache().get('peptides')).toBeUndefined();
    expect(getIngredientsCache().get('growth factors')).toBeUndefined();
    expect(getIngredientsCache().get('postbiotic ferments')).toBeUndefined();
  });
});
