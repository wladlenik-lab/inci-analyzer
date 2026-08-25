import type { IngredientCategory, SkinTypeFit } from '../data/ingredientsDatabase';

const PEPTIDE_NAME_RE =
  /\b(?:di|tri|tetra|penta|hexa|hepta|octa|nona|deca|oligo|poly)?peptide(?:-\d+)?\b/i;
const GROWTH_FACTOR_RE =
  /\b(?:(?:sh|rh)-(?:oligopeptide|polypeptide)-1|epidermal growth factor|fibroblast growth factor|insulin-?like growth factor|growth factor)\b/i;
const COPPER_PEPTIDE_RE = /\b(?:copper tripeptide(?:-\d+)?|copper peptide|ghk-?cu)\b/i;

const BENEFICIAL_FERMENT_MARKERS = [
  'bifida',
  'galactomyces',
  'saccharomyces',
  'lactobacillus',
  'lactococcus',
  'aspergillus',
  'kluyveromyces',
];

const NON_PERFORMANCE_FERMENT_EXCLUSIONS = [
  'leuconostoc/radish root ferment filtrate',
  'radish root ferment filtrate',
];

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

export type IngredientSignalFamilyKey =
  | 'bifida_ferment'
  | 'galactomyces_ferment'
  | 'saccharomyces_ferment'
  | 'lactobacillus_ferment'
  | 'growth_factor_peptide'
  | 'copper_peptide'
  | 'signal_peptide'
  | 'osmolyte';

export function isGrowthFactorLikeName(name: string): boolean {
  return GROWTH_FACTOR_RE.test(normalizeName(name));
}

export function isCopperPeptideLikeName(name: string): boolean {
  return COPPER_PEPTIDE_RE.test(normalizeName(name));
}

export function isPeptideLikeName(name: string): boolean {
  const normalized = normalizeName(name);
  return (
    isGrowthFactorLikeName(normalized) ||
    isCopperPeptideLikeName(normalized) ||
    PEPTIDE_NAME_RE.test(normalized)
  );
}

export function isBeneficialFermentName(name: string): boolean {
  const normalized = normalizeName(name);
  if (!/(ferment|lysate|filtrate)/.test(normalized)) return false;
  if (NON_PERFORMANCE_FERMENT_EXCLUSIONS.some((marker) => normalized.includes(marker))) {
    return false;
  }
  return BENEFICIAL_FERMENT_MARKERS.some((marker) => normalized.includes(marker));
}

export function isLowDoseFermentName(name: string): boolean {
  const normalized = normalizeName(name);
  if (!isBeneficialFermentName(normalized)) return false;
  return (
    normalized.includes('bifida') ||
    normalized.includes('galactomyces') ||
    normalized.includes('saccharomyces') ||
    normalized.includes('lysate') ||
    normalized.includes('filtrate')
  );
}

export function getIngredientSignalFamilyKey(name: string): IngredientSignalFamilyKey | undefined {
  const normalized = normalizeName(name);

  if (normalized.includes('bifida') && /(ferment|lysate|filtrate)/.test(normalized)) {
    return 'bifida_ferment';
  }
  if (normalized.includes('galactomyces') && /(ferment|lysate|filtrate)/.test(normalized)) {
    return 'galactomyces_ferment';
  }
  if (normalized.includes('saccharomyces') && /(ferment|lysate|filtrate)/.test(normalized)) {
    return 'saccharomyces_ferment';
  }
  if (
    (normalized.includes('lactobacillus') || normalized.includes('lactococcus')) &&
    /(ferment|lysate|filtrate)/.test(normalized)
  ) {
    return 'lactobacillus_ferment';
  }
  if (isGrowthFactorLikeName(normalized)) {
    return 'growth_factor_peptide';
  }
  if (isCopperPeptideLikeName(normalized)) {
    return 'copper_peptide';
  }
  if (isPeptideLikeName(normalized)) {
    return 'signal_peptide';
  }
  // Осмолиты (калибровка 14-5): эктоин, трегалоза, таурин, инозитол и чистый
  // бетаин. «cocamidopropyl betaine» НЕ осмолит — это ПАВ, поэтому betaine
  // матчим только точным именем.
  if (
    normalized === 'betaine' ||
    /\b(ectoin|trehalose|taurine|myo-?inositol|inositol)\b/.test(normalized)
  ) {
    return 'osmolyte';
  }

  return undefined;
}

export function getIngredientFamilyFunctions(name: string): string[] {
  const familyKey = getIngredientSignalFamilyKey(name);

  if (familyKey === 'copper_peptide') {
    return ['anti_aging', 'barrier_repair'];
  }
  if (familyKey === 'growth_factor_peptide') {
    return ['anti_aging', 'cell_renewal', 'barrier_repair'];
  }
  if (familyKey === 'signal_peptide') {
    return ['anti_aging'];
  }
  if (familyKey === 'galactomyces_ferment') {
    return ['brightening', 'hydration', 'sebum_control'];
  }
  if (familyKey === 'bifida_ferment') {
    return ['barrier_repair', 'soothing', 'anti_aging'];
  }
  if (familyKey === 'saccharomyces_ferment') {
    return ['hydration', 'antioxidant', 'barrier_repair'];
  }
  if (familyKey === 'lactobacillus_ferment') {
    return ['soothing', 'barrier_repair', 'hydration'];
  }
  if (familyKey === 'osmolyte') {
    return ['soothing', 'hydration', 'barrier_repair'];
  }

  const normalized = normalizeName(name);
  if (isBeneficialFermentName(normalized)) {
    if (normalized.includes('galactomyces')) {
      return ['hydration', 'brightening', 'sebum_control'];
    }
    if (normalized.includes('bifida')) {
      return ['barrier_repair', 'soothing', 'anti_aging'];
    }
    if (normalized.includes('saccharomyces')) {
      return ['hydration', 'antioxidant', 'barrier_repair'];
    }
    return ['hydration', 'soothing', 'barrier_repair'];
  }

  return [];
}

export function getIngredientFamilyCategory(name: string): IngredientCategory | undefined {
  const familyKey = getIngredientSignalFamilyKey(name);
  if (
    familyKey === 'growth_factor_peptide' ||
    familyKey === 'copper_peptide' ||
    familyKey === 'signal_peptide'
  ) {
    return 'peptide';
  }
  if (familyKey && familyKey.includes('ferment')) {
    return 'active';
  }
  if (familyKey === 'osmolyte') {
    return 'soothing';
  }
  return undefined;
}

export function getIngredientFamilySkinFit(name: string): SkinTypeFit | undefined {
  const familyKey = getIngredientSignalFamilyKey(name);

  if (
    familyKey === 'growth_factor_peptide' ||
    familyKey === 'copper_peptide' ||
    familyKey === 'signal_peptide'
  ) {
    return { oily: 0, dry: 1, sensitive: 1, acne: 0 };
  }
  if (familyKey && familyKey.includes('ferment')) {
    if (familyKey === 'galactomyces_ferment') {
      return { oily: 1, dry: 0, sensitive: 1, acne: 1 };
    }
    return { oily: 0, dry: 1, sensitive: 1, acne: 1 };
  }
  if (familyKey === 'osmolyte') {
    return { oily: 0, dry: 1, sensitive: 1, acne: 0 };
  }

  return undefined;
}

export function getKnowledgeOverlayFamilyKey(name: string): string | undefined {
  const familyKey = getIngredientSignalFamilyKey(name);

  if (familyKey === 'copper_peptide') {
    return 'copper peptide';
  }
  if (familyKey === 'growth_factor_peptide') {
    return 'growth factors';
  }
  if (familyKey && familyKey.includes('ferment')) {
    return 'postbiotic ferments';
  }
  if (familyKey === 'signal_peptide') {
    return 'peptides';
  }

  return undefined;
}
