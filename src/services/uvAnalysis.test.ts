import { describe, it, expect } from 'vitest';
import { detectUvFilterProfile, buildUVAnalysis } from './uvAnalysis';
import { IngredientDBEntry } from '../data/ingredientsDatabase';

describe('uvAnalysis', () => {
  it('detects a modern chemical filter correctly', () => {
    const profile = detectUvFilterProfile('tinosorb s');
    expect(profile).not.toBeNull();
    expect(profile?.name).toBe('Tinosorb S');
    expect(profile?.type).toBe('chemical');
    expect(profile?.stable).toBe(true);
    expect(profile?.uva1).toBe(true);
    expect(profile?.uvb).toBe(true);
  });

  it('detects an unstable legacy filter correctly', () => {
    const profile = detectUvFilterProfile('avobenzone');
    expect(profile).not.toBeNull();
    expect(profile?.name).toBe('Avobenzone');
    expect(profile?.type).toBe('chemical');
    expect(profile?.stable).toBe(false);
    expect(profile?.uva1).toBe(true);
  });

  it('detects a mineral filter correctly', () => {
    const profile = detectUvFilterProfile('zinc oxide');
    expect(profile).not.toBeNull();
    expect(profile?.name).toBe('Zinc Oxide');
    expect(profile?.type).toBe('mineral');
    expect(profile?.stable).toBe(true);
    expect(profile?.uva1).toBe(true);
    expect(profile?.uva2).toBe(true);
    expect(profile?.uvb).toBe(true);
  });

  it('detects aliases properly', () => {
    const profile = detectUvFilterProfile('butyl methoxydibenzoylmethane');
    expect(profile?.name).toBe('Avobenzone'); // Canonical name
  });

  it('does not trust raw DB category without canonical UV registry match', () => {
    const mockDb: IngredientDBEntry = {
      name: 'New Fancy Filter',
      aliases: [],
      category: 'uv_filter',
      rating: 'good',
      pregnancySafe: true,
      comedogenic: 0,
      functions: [],
      conflicts: [],
      synergies: [],
      skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
      uvFilterGeneration: 3,
      minEffectivePct: null,
      maxSafePct: null,
      typicalConcentration: '',
      fungalAcneSafe: true,
      endocrineDisruptor: false,
      carcinogenFlag: false,
      allergenFlag: false,
      description: '',
      notes: '',
      source: '',
      tier: 1,
      verified: true
    };
    
    const profile = detectUvFilterProfile('New Fancy Filter', mockDb);
    expect(profile).toBeNull();
  });

  it('buildUVAnalysis analyzes full composition', () => {
    const ingredients: any[] = [
      { name: 'Water' },
      { name: 'Zinc Oxide' },
      { name: 'Titanium Dioxide' },
    ];
    
    const dbMap = new Map();
    
    const analysis = buildUVAnalysis(ingredients, dbMap);
    expect(analysis?.hasUVFilters).toBe(true);
    expect(analysis?.coverage).toBe('broad_spectrum_mineral');
    expect(analysis?.hasMineral).toBe(true);
    expect(analysis?.hasChemical).toBe(false);
    expect(analysis?.stability).toBe('stable');
  });

  it('buildUVAnalysis detects mixed stability', () => {
    const ingredients: any[] = [
      { name: 'Water' },
      { name: 'Avobenzone' }, // Unstable
      { name: 'Octocrylene' }, // Stable
    ];
    
    const dbMap = new Map();
    
    const analysis = buildUVAnalysis(ingredients, dbMap);
    expect(analysis?.hasUVFilters).toBe(true);
    expect(analysis?.coverage).toBe('broad_spectrum');
    expect(analysis?.stability).toBe('mixed');
  });
});
