/**
 * P1.3: UV filter analysis.
 * Evaluates sunscreen ingredient coverage, stability, and safety.
 */

import type { AnalyzedIngredient, UVFilterAnalysis } from './types.js';

// Known mineral (physical) UV filters
const MINERAL_FILTERS = new Set([
  'zinc oxide', 'titanium dioxide',
]);

// Bad / legacy / reef-toxic filters
const BAD_CHEMICAL_FILTERS = new Set([
  'oxybenzone', 'octinoxate', 'octocrylene', 'homosalate',
]);

// UVA coverage filters (broad-spectrum chemical)
const UVA_FILTERS = new Set([
  'avobenzone', 'zinc oxide', 'titanium dioxide',
  'tinosorb m', 'tinosorb s', 'uvinul a plus',
  'bis-ethylhexyloxyphenol methoxyphenyl triazine',
  'diethylamino hydroxybenzoyl hexyl benzoate',
]);

// UVB coverage (almost all filters, but explicit)
const UVB_FILTERS = new Set([
  'zinc oxide', 'titanium dioxide', 'avobenzone',
  'octinoxate', 'oxybenzone', 'homosalate',
  'octisalate', 'octocrylene', 'ensulizole',
  'tinosorb m', 'tinosorb s', 'uvinul a plus',
  'bis-ethylhexyloxyphenol methoxyphenyl triazine',
  'diethylamino hydroxybenzoyl hexyl benzoate',
]);

// Photostable (or stabilized by other filters)
const PHOTOSTABLE_FILTERS = new Set([
  'zinc oxide', 'titanium dioxide', 'tinosorb m', 'tinosorb s',
  'bis-ethylhexyloxyphenol methoxyphenyl triazine',
  'uvinul a plus',
]);

// Avobenzone is unstable alone
const UNSTABLE_ALONE = new Set(['avobenzone']);

export function analyzeUVFilters(
  ingredients: AnalyzedIngredient[]
): UVFilterAnalysis {
  const filters: UVFilterAnalysis['filters'] = [];

  for (const ing of ingredients) {
    const e = ing.entry;
    if (!e || e.category !== 'uv_filter') continue;

    const name = ing.name;
    const isMineral = MINERAL_FILTERS.has(name);
    const isChemical = !isMineral;
    const gen = e.uvFilterGeneration ?? 1;

    filters.push({
      name,
      generation: gen,
      type: isMineral ? 'mineral' : 'chemical',
      uvb: UVB_FILTERS.has(name),
      uva: UVA_FILTERS.has(name),
      stable: PHOTOSTABLE_FILTERS.has(name),
      reefSafe: isMineral || !BAD_CHEMICAL_FILTERS.has(name),
      endocrineRisk: e.endocrineDisruptor ?? false,
    });
  }

  const hasMineral = filters.some((f) => f.type === 'mineral');
  const hasChemical = filters.some((f) => f.type === 'chemical');
  const badFilters = filters.filter((f) => BAD_CHEMICAL_FILTERS.has(f.name)).map((f) => f.name);

  // Stability
  const unstable = filters.some((f) => UNSTABLE_ALONE.has(f.name) && filters.length === 1);
  const stable = filters.every((f) => f.stable);
  let stability: UVFilterAnalysis['stability'];
  if (unstable) stability = 'unstable';
  else if (stable) stability = 'stable';
  else stability = 'mixed';

  // Coverage
  const hasUVB = filters.some((f) => f.uvb);
  const hasUVA = filters.some((f) => f.uva);
  let coverage: UVFilterAnalysis['coverage'];
  if (filters.length === 0) coverage = 'none';
  else if (hasUVB && hasUVA) {
    if (hasMineral) coverage = 'broad_spectrum_mineral';
    else coverage = 'broad_spectrum';
  } else if (hasUVB) coverage = 'uvb_only';
  else if (hasUVA) coverage = 'uva_only';
  else coverage = 'none';

  const summary = buildSummary(filters, coverage, stability, badFilters);

  return {
    hasUVFilters: filters.length > 0,
    filters,
    coverage,
    stability,
    hasMineral,
    hasChemical,
    badFilters,
    summary,
  };
}

function buildSummary(
  filters: UVFilterAnalysis['filters'],
  coverage: UVFilterAnalysis['coverage'],
  stability: UVFilterAnalysis['stability'],
  bad: string[]
): string {
  if (filters.length === 0) return 'No UV filters detected.';

  const parts: string[] = [];
  parts.push(`${filters.length} UV filter(s) detected.`);

  const covMap: Record<string, string> = {
    broad_spectrum_mineral: 'Broad-spectrum protection (mineral-based).',
    broad_spectrum: 'Broad-spectrum protection (chemical-based).',
    uvb_only: 'UVB protection only — UVA coverage missing.',
    uva_only: 'UVA protection only — UVB coverage missing.',
    none: 'Insufficient UV coverage.',
  };
  parts.push(covMap[coverage]);

  if (stability === 'unstable') parts.push('Unstable formulation — photodegradation risk.');
  else if (stability === 'mixed') parts.push('Mixed stability — some filters may degrade in sunlight.');
  else parts.push('Photostable formulation.');

  if (bad.length > 0) {
    parts.push(`Legacy filters present (${bad.join(', ')}) — consider reef-safe alternatives.`);
  }

  return parts.join(' ');
}
