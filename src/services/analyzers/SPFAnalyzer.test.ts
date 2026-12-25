import { describe, expect, it } from 'vitest';
import type { Ingredient, UserProfile } from '../../types';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { analyzeSPF } from './SPFAnalyzer';
import { findUvFilter, findUvRegulatoryRecord } from '../../data/uvRegistry';

const defaultProfile: UserProfile = {
  firstName: '',
  lastName: '',
  age: undefined,
  gender: '',
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
  strictMode: false,
  hairType: undefined,
  hairThickness: undefined,
  hairDensity: undefined,
  scalpType: undefined,
  colorTreated: undefined,
  hairConcerns: [],
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'system',
};

function buildIngredients(names: string[]): Ingredient[] {
  return names.map((name, position) => ({
    name,
    russianName: name,
    rating: 'good',
    functions: [],
    concentration: '',
    isMarketing: false,
    position,
  }));
}

function buildDbMap(names: string[]): Map<string, IngredientDBEntry> {
  const map = new Map<string, IngredientDBEntry>();
  for (const name of names) {
    map.set(name.toLowerCase().trim(), {
      name,
      aliases: [],
      category: 'other',
      rating: 'good',
      pregnancySafe: true,
      comedogenic: 0,
      functions: [],
      conflicts: [],
      synergies: [],
    } as unknown as IngredientDBEntry);
  }
  return map;
}

describe('SPFAnalyzer — hard caps, trace filters, and Gen-3 EU Annex VI filters', () => {
  it('caps 0-UV-filter formulas at <=15 with explicit critical red flag and verdict', () => {
    const names = [
      'Aqua',
      'Glycerin',
      'Cetearyl Alcohol',
      'Caprylic/Capric Triglyceride',
      'Ceramide NP',
    ];
    const result = analyzeSPF({
      ingredients: buildIngredients(names),
      dbMap: buildDbMap(names),
      profile: defaultProfile,
    });

    expect(result.overallScore).toBeLessThanOrEqual(15);
    expect(result.safetyCap).toBeLessThanOrEqual(15);
    expect(result.redFlags.some((f) => f.id === 'no_uv_filters' && f.severity === 'critical')).toBe(
      true,
    );
    expect(result.verdict.oneLiner).toContain('В составе нет УФ-фильтров');
    expect(result.verdict.bestFor).toEqual([]);
  });

  it('caps UVA-only formulas (no UVB) at <=30', () => {
    const names = ['Aqua', 'Diethylamino Hydroxybenzoyl Hexyl Benzoate', 'Glycerin'];
    const result = analyzeSPF({
      ingredients: buildIngredients(names),
      dbMap: buildDbMap(names),
      profile: defaultProfile,
    });

    expect(result.overallScore).toBeLessThanOrEqual(30);
    expect(result.safetyCap).toBeLessThanOrEqual(30);
    expect(result.redFlags.some((f) => f.id === 'no_uvb')).toBe(true);
  });

  it('caps UVB-only formulas (no UVA) at <=35', () => {
    const names = ['Aqua', 'Ethylhexyl Triazone', 'Ethylhexyl Salicylate', 'Glycerin'];
    const result = analyzeSPF({
      ingredients: buildIngredients(names),
      dbMap: buildDbMap(names),
      profile: defaultProfile,
    });

    expect(result.overallScore).toBeLessThanOrEqual(35);
    expect(result.safetyCap).toBeLessThanOrEqual(35);
    expect(result.redFlags.some((f) => f.id === 'no_uva1')).toBe(true);
  });

  it('caps trace-only UV filter (Titanium Dioxide colorant in tail of >=10 INCI) at <=35', () => {
    const names = [
      'Aqua',
      'Glycerin',
      'Cetearyl Alcohol',
      'Caprylic/Capric Triglyceride',
      'Butyrospermum Parkii Butter',
      'Niacinamide',
      'Panthenol',
      'Carbomer',
      'Phenoxyethanol',
      'Parfum',
      'Titanium Dioxide',
    ];
    const result = analyzeSPF({
      ingredients: buildIngredients(names),
      dbMap: buildDbMap(names),
      profile: defaultProfile,
    });

    expect(result.overallScore).toBeLessThanOrEqual(35);
    expect(result.safetyCap).toBeLessThanOrEqual(35);
    expect(result.redFlags.some((f) => f.id === 'trace_uv_filter_only')).toBe(true);
  });

  it('recognizes new Gen-3 EU Annex VI filters (TriAsorB, Mexoryl 400, Tinosorb A2B, HAA299, Neo Heliopan AP) and Padimate O INCI alias', () => {
    expect(findUvFilter('TRIS-BIPHENYL TRIAZINE')?.id).toBe('tris_biphenyl_triazine');
    expect(findUvFilter('TRIS-BIPHENYL TRIAZINE')?.euMaximumConcentration).toBe('10%');
    expect(findUvFilter('METHOXYPROPYLAMINO CYCLOHEXENYLIDENE ETHOXYETHYLCYANOACETATE')?.id).toBe(
      'methoxypropylamino_cyclohexenylidene',
    );
    expect(
      findUvFilter('METHOXYPROPYLAMINO CYCLOHEXENYLIDENE ETHOXYETHYLCYANOACETATE')
        ?.euMaximumConcentration,
    ).toBe('3%');
    expect(findUvFilter('PHENYLENE BIS-DIPHENYLTRIAZINE')?.id).toBe(
      'phenylene_bis_diphenyltriazine',
    );
    expect(findUvFilter('PHENYLENE BIS-DIPHENYLTRIAZINE')?.euMaximumConcentration).toBe('5%');
    expect(findUvFilter('BIS-(DIETHYLAMINOHYDROXYBENZOYL BENZOYL) PIPERAZINE')?.id).toBe('haa299');
    expect(findUvFilter('DISODIUM PHENYL DIBENZIMIDAZOLE TETRASULFONATE')?.id).toBe(
      'disodium_phenyl_dibenzimidazole_tetrasulfonate',
    );
    expect(findUvFilter('ETHYLHEXYL DIMETHYL PABA')?.id).toBe('padimate_o');
    expect(findUvRegulatoryRecord('TRIS-BIPHENYL TRIAZINE')?.referenceNumber).toBe('29');

    // Modern European SPF using TriAsorB + Mexoryl 400 + Tinosorb A2B
    const modernNames = [
      'Aqua',
      'Phenylene Bis-Diphenyltriazine',
      'Methoxypropylamino Cyclohexenylidene Ethoxyethylcyanoacetate',
      'Tris-Biphenyl Triazine',
      'Glycerin',
      'Niacinamide',
    ];
    const result = analyzeSPF({
      ingredients: buildIngredients(modernNames),
      dbMap: buildDbMap(modernNames),
      profile: defaultProfile,
    });

    expect(result.overallScore).toBeGreaterThanOrEqual(80);
    expect(result.safetyCap).toBe(100);
    expect(result.verdict.category).toBe('Broad Spectrum SPF');
    expect(result.redFlags.some((f) => f.severity === 'critical')).toBe(false);
  });
});
