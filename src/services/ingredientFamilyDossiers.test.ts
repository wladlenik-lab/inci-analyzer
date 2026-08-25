import { describe, expect, it } from 'vitest';
import {
  findFamilyInteractionReason,
  getFamilyBestForLabels,
  getFamilyEffectLabel,
  getFamilyKnowledgeOverlayEntry,
  getIngredientFamilyDossier,
} from './ingredientFamilyDossiers';

describe('ingredientFamilyDossiers', () => {
  it('provides curated dossier data for bifida and peptide families', () => {
    const bifida = getIngredientFamilyDossier('Bifida Ferment Lysate');
    const peptide = getIngredientFamilyDossier('Oligopeptide-32');

    expect(bifida?.primaryEffectRu).toMatch(/барьер|переносим/i);
    expect(peptide?.primaryEffectRu).toMatch(/антивозраст/i);
    expect(getFamilyBestForLabels('Oligopeptide-32')).toContain('Упругость и мелкие морщины');
    expect(
      getFamilyKnowledgeOverlayEntry('Bifida Ferment Lysate')?.synergies?.length,
    ).toBeGreaterThan(0);
    expect(getFamilyEffectLabel('Oligopeptide-32')).toMatch(/антивозраст/i);
  });

  it('resolves family-level interaction rules for peptides and ferments', () => {
    const peptideConflict = findFamilyInteractionReason(
      'Oligopeptide-32',
      'Glycolic Acid',
      'conflict',
    );
    const bifidaSynergy = findFamilyInteractionReason(
      'Bifida Ferment Lysate',
      'Niacinamide',
      'synergy',
    );

    expect(peptideConflict?.reason).toMatch(/кисл/i);
    expect(bifidaSynergy?.reason).toMatch(/барьер|реактив/i);
  });

  it('14-5: osmolyte family covers ectoin/trehalose but not surfactant betaines', () => {
    const ectoin = getIngredientFamilyDossier('Ectoin');
    const trehalose = getIngredientFamilyDossier('Trehalose');
    const surfactant = getIngredientFamilyDossier('Cocamidopropyl Betaine');

    expect(ectoin?.primaryEffectRu).toMatch(/стресс/i);
    expect(trehalose?.overlay.pregnancySafe).toBe(true);
    expect(surfactant).toBeUndefined();
  });
});
