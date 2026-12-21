import { Ingredient, UVFilterAnalysis, UVFilterInfo } from '../types';
import { IngredientDBEntry } from '../data/ingredientsDatabase';
import { findUvFilter, isUvFilterIdentity } from '../data/uvRegistry';

export function isKnownUvFilter(name: string): boolean {
  return isUvFilterIdentity(name);
}

import { normalizeIngredientName as cleanName } from '../data/ingestRegistry';

export type DetectedUvFilterProfile = UVFilterInfo & {
  uva1: boolean;
  uva2: boolean;
};

export function detectUvFilterProfile(
  ingredientName: string,
  db?: IngredientDBEntry | null,
): DetectedUvFilterProfile | null {
  const filter =
    findUvFilter(ingredientName) ||
    (db?.name ? findUvFilter(db.name) : undefined) ||
    // COSING пишет в `name` химический синоним («2,2'-Methylene bis(6-(2H-
    // benzotriazol-2-yl)-4-(1,1,3,3-tetramethylbutyl)phenol)»,
    // «Benzoic acid, 2-hydroxy-»), и тогда канонического INCI там нет — он
    // живёт только в `aliases`. Без этого шага реальный санскрин терял фильтр
    // в блоке защиты: ETHYLHEXYL TRIAZONE не попал в список при проверке
    // браузером 05.10.2026, хотя в составе он был.
    db?.aliases?.map(findUvFilter).find(Boolean);
  if (!filter) return null;

  return {
    name: filter.canonicalName,
    generation: filter.generation,
    type: filter.type,
    uvb: filter.coverage.uvb,
    uva: filter.coverage.uva1 || filter.coverage.uva2,
    uva1: filter.coverage.uva1,
    uva2: filter.coverage.uva2,
    stable: filter.stability.photostable,
    reefSafe: filter.safety.reefSafe,
    endocrineRisk: filter.safety.endocrineRisk,
  };
}

/**
 * Detect UV filters in ingredient list and build coverage/stability analysis.
 * Single source of truth for UV analysis — used by both ProductAnalyzerRouter and localAnalysisService.
 */
export function buildUVAnalysis(
  ingredients: Ingredient[],
  dbMap?: Map<string, IngredientDBEntry>,
): UVFilterAnalysis | undefined {
  if (!dbMap) return undefined;

  const filters: UVFilterInfo[] = [];
  const badFilters: string[] = [];
  let hasMineral = false;
  let hasChemical = false;

  for (const ing of ingredients) {
    const db = dbMap.get(cleanName(ing.name));
    const detected = detectUvFilterProfile(ing.name, db);
    if (!detected) continue;

    if (detected.type === 'mineral') hasMineral = true;
    else hasChemical = true;

    filters.push({
      name: detected.name,
      generation: detected.generation,
      type: detected.type,
      uvb: detected.uvb,
      uva: detected.uva,
      stable: detected.stable,
      reefSafe: detected.reefSafe,
      endocrineRisk: detected.endocrineRisk,
    });

    if (!detected.reefSafe) {
      badFilters.push(detected.name);
    }
  }

  if (filters.length === 0) {
    return {
      hasUVFilters: false,
      filters: [],
      coverage: 'none',
      stability: 'stable',
      hasMineral: false,
      hasChemical: false,
      badFilters: [],
      summary: 'uv.noFilters',
    };
  }

  const hasUVB = filters.some((f) => f.uvb);
  const hasUVA = filters.some((f) => f.uva);
  const hasUVA1 = ingredients.some((ing) => {
    const db = dbMap.get(cleanName(ing.name));
    return detectUvFilterProfile(ing.name, db)?.uva1 === true;
  });
  const allMineral = filters.every((f) => f.type === 'mineral');
  let coverage: UVFilterAnalysis['coverage'] = 'none';
  if (hasUVB && hasUVA1) coverage = allMineral ? 'broad_spectrum_mineral' : 'broad_spectrum';
  else if (hasUVB) coverage = 'uvb_only';
  else if (hasUVA) coverage = 'uva_only';

  const unstableCount = filters.filter((f) => !f.stable).length;
  const stability: UVFilterAnalysis['stability'] =
    unstableCount === 0 ? 'stable' : unstableCount === filters.length ? 'unstable' : 'mixed';

  // i18n key — rendered with params (count/coverage/stability) by UVFilterCard
  const summary = 'uv.summary';

  return {
    hasUVFilters: true,
    filters,
    coverage,
    stability,
    hasMineral,
    hasChemical,
    badFilters,
    summary,
  };
}
