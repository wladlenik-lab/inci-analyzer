import { describe, it, expect } from 'vitest';
import { analyzeProductLocally, parseRawCompositionLocally } from './localAnalysisService';
import { splitInci, extractConcentration, parseDeclaredConcentration } from '../utils/inciParser';
import { UserProfile } from '../types';

describe('Centella Analysis Test', () => {
  const mockProfile: UserProfile = {
    skinType: 'oily',
    sensitivity: 'medium',
    concerns: [],
    pregnancy: false,
    strictMode: false,
    showUnknownIngredients: true,
    concentrationUnit: 'percentage',
    showConflicts: true,
    language: 'ru',
    theme: 'light',
  };

  it('should correctly identify Centella 3% as a soothing product, not just hydration', async () => {
    const composition =
      'Water, Glycerin, Butylene Glycol, Centella Asiatica Extract(30,000 ppm), 1,2-Hexanediol, Cellulose Gum, Ethylhexylglycerin';
    const result = await analyzeProductLocally(composition, 'serum', 'Сыворотка', mockProfile);

    console.log('Archetype:', result.productProfile?.archetype);
    console.log('Dominant Action:', result.productProfile?.actions[0]);
    console.log(
      'Actions:',
      result.productProfile?.actions.map((a) => `${a.axis}: ${a.weight}`),
    );

    // Soothing should be prominent
    const soothingAction = result.productProfile?.actions.find((a) => a.axis === 'soothing');
    console.log('Soothing Action:', soothingAction);
    expect(soothingAction).toBeDefined();
    expect(soothingAction!.weight).toBeGreaterThan(2);

    // It should ideally be the dominant action or at least very high
    expect(result.productProfile?.actions[0].axis).toBe('soothing');
  });
});

describe('INCI token parsing: ppm concentrations and digit-comma names', () => {
  const mockProfile: UserProfile = {
    skinType: 'oily',
    sensitivity: 'medium',
    concerns: [],
    pregnancy: false,
    strictMode: false,
    showUnknownIngredients: true,
    concentrationUnit: 'percentage',
    showConflicts: true,
    language: 'ru',
    theme: 'light',
  };

  const composition =
    'Water, Glycerin, Butylene Glycol, Centella Asiatica Extract(30,000 ppm), 1,2-Hexanediol, Cellulose Gum, Ethylhexylglycerin';

  it('splitInci keeps "30,000 ppm" and "1,2-Hexanediol" as single tokens', () => {
    const tokens = splitInci(composition);
    expect(tokens).toHaveLength(7);
    expect(tokens[3]).toContain('30,000 ppm');
    expect(tokens[4]).toBe('1,2-Hexanediol');
    // No torn fragments
    expect(tokens.some((t) => t === '1' || t === '2-Hexanediol' || t.endsWith('Extract(30'))).toBe(
      false,
    );
  });

  it('extractConcentration reads "30,000 ppm" as 3% equivalent', () => {
    expect(extractConcentration('Centella Asiatica Extract(30,000 ppm)')).toBe('30000ppm');
    expect(parseDeclaredConcentration('30000ppm')).toBe(3);
  });

  it('centella gets declared concentration "30000ppm" at position 3 (0-based)', async () => {
    const result = await analyzeProductLocally(composition, 'serum', 'Сыворотка', mockProfile);
    const centella = result.ingredients.find((i) => i.name.toLowerCase().includes('centella'));
    expect(centella).toBeDefined();
    expect(centella!.position).toBe(3);
    expect(centella!.concentration).toBe('30000ppm');
    expect(parseDeclaredConcentration(centella!.concentration)).toBe(3);

    // Concentration analysis must see it as brand-declared 3%
    const detected = result.concentrationAnalysis?.detected?.find((d) =>
      d.ingredient.toLowerCase().includes('centella'),
    );
    expect(detected).toBeDefined();
    expect(detected!.unit).toBe('ppm');
    expect(detected!.numericValue).toBe(3);
    expect(detected!.source).toBe('declared_by_brand');
  });

  it('"1,2-Hexanediol" survives as a single ingredient (not torn into "1" + "2-Hexanediol")', async () => {
    const result = await analyzeProductLocally(composition, 'serum', 'Сыворотка', mockProfile);
    const names = result.ingredients.map((i) => i.name.toLowerCase());
    expect(names.some((n) => n.includes('1,2-hexanediol'))).toBe(true);
    expect(names.some((n) => n === '2-hexanediol' || n === '1')).toBe(false);
    // Total ingredient count matches the 7 tokens in the composition
    expect(result.ingredients).toHaveLength(7);
  });

  it('parseRawCompositionLocally keeps declared ppm concentration (smart split)', async () => {
    const { ingredients } = await parseRawCompositionLocally(composition);
    const centella = ingredients.find((i) => i.name.toLowerCase().includes('centella'));
    expect(centella).toBeDefined();
    expect(centella!.concentration).toBe('30000ppm');
    expect(centella!.position).toBe(3);
    expect(ingredients.some((i) => i.name.toLowerCase().includes('1,2-hexanediol'))).toBe(true);
  });
});
