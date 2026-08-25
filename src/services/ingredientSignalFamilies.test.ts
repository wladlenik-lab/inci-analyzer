import { describe, expect, it } from 'vitest';
import {
  getIngredientFamilyFunctions,
  getKnowledgeOverlayFamilyKey,
  isBeneficialFermentName,
  isGrowthFactorLikeName,
  isLowDoseFermentName,
  isPeptideLikeName,
} from './ingredientSignalFamilies';

describe('ingredientSignalFamilies', () => {
  it('detects growth-factor style peptides and maps them to the growth-factor knowledge family', () => {
    expect(isGrowthFactorLikeName('sh-Oligopeptide-1')).toBe(true);
    expect(isPeptideLikeName('sh-Oligopeptide-1')).toBe(true);
    expect(getKnowledgeOverlayFamilyKey('sh-Oligopeptide-1')).toBe('growth factors');
    expect(getIngredientFamilyFunctions('sh-Oligopeptide-1')).toContain('cell_renewal');
  });

  it('detects beneficial ferment families but excludes preservative-style ferment filtrates', () => {
    expect(isBeneficialFermentName('Saccharomyces Ferment Filtrate')).toBe(true);
    expect(isLowDoseFermentName('Saccharomyces Ferment Filtrate')).toBe(true);
    expect(getKnowledgeOverlayFamilyKey('Saccharomyces Ferment Filtrate')).toBe(
      'postbiotic ferments',
    );

    expect(isBeneficialFermentName('Leuconostoc/Radish Root Ferment Filtrate')).toBe(false);
    expect(isLowDoseFermentName('Leuconostoc/Radish Root Ferment Filtrate')).toBe(false);
  });
});
