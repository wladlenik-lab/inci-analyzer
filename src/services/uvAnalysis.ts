import { Ingredient, UVFilterAnalysis, UVFilterInfo } from "../types";

function cleanName(name: string): string {
  return name
    .replace(/\([^)]*\)/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Detect UV filters in ingredient list and build coverage/stability analysis.
 * Single source of truth for UV analysis — used by both ProductAnalyzerRouter and localAnalysisService.
 */
export function buildUVAnalysis(
  ingredients: Ingredient[],
  dbMap?: Map<string, any>,
): UVFilterAnalysis | undefined {
  if (!dbMap) return undefined;

  const filters: UVFilterInfo[] = [];
  const badFilters: string[] = [];
  let hasMineral = false;
  let hasChemical = false;

  for (const ing of ingredients) {
    const db = dbMap.get(cleanName(ing.name));
    if (!db || db.category !== 'uv_filter') continue;

    const gen = db.uvFilterGeneration ?? 2;
    const nameLower = db.name.toLowerCase();
    const isMineral = nameLower.includes('zinc') || nameLower.includes('titanium');
    if (isMineral) hasMineral = true; else hasChemical = true;

    const isUVB = gen <= 1 || ['octinoxate', 'octisalate', 'octocrylene', 'homosalate', 'ensulizole'].some(n => nameLower.includes(n));
    const isUVA = gen >= 2 || ['avobenzone', 'zinc oxide', 'tinosorb', 'mexoryl', 'uva plus'].some(n => nameLower.includes(n));

    filters.push({
      name: db.name,
      generation: gen,
      type: isMineral ? 'mineral' : 'chemical',
      uvb: isUVB || (isMineral && nameLower.includes('zinc')),
      uva: isUVA || (isMineral && nameLower.includes('zinc')),
      stable: gen >= 2 || isMineral,
      reefSafe: !['oxybenzone', 'octinoxate', 'octocrylene'].some(n => nameLower.includes(n)),
      endocrineRisk: ['oxybenzone', 'benzophenone-3', '4-methylbenzylidene camphor'].some(n => nameLower.includes(n)),
    });

    if (['oxybenzone', 'octinoxate'].some(n => nameLower.includes(n))) badFilters.push(db.name);
  }

  if (filters.length === 0) {
    return { hasUVFilters: false, filters: [], coverage: 'none', stability: 'stable', hasMineral: false, hasChemical: false, badFilters: [], summary: 'UV-фильтры не обнаружены' };
  }

  const hasUVB = filters.some(f => f.uvb);
  const hasUVA = filters.some(f => f.uva);
  const allMineral = filters.every(f => f.type === 'mineral');
  let coverage: UVFilterAnalysis['coverage'] = 'none';
  if (hasUVB && hasUVA) coverage = allMineral ? 'broad_spectrum_mineral' : 'broad_spectrum';
  else if (hasUVB) coverage = 'uvb_only';
  else if (hasUVA) coverage = 'uva_only';

  const unstableCount = filters.filter(f => !f.stable).length;
  const stability: UVFilterAnalysis['stability'] = unstableCount === 0 ? 'stable' : unstableCount === filters.length ? 'unstable' : 'mixed';

  const coverageRu = coverage === 'broad_spectrum' || coverage === 'broad_spectrum_mineral' ? 'широкий спектр' : coverage;
  const summary = `${filters.length} фильтр(ов): ${coverageRu}. ${stability === 'stable' ? 'Фотостабильные' : 'Есть нестабильные'}.`;

  return { hasUVFilters: true, filters, coverage, stability, hasMineral, hasChemical, badFilters, summary };
}
