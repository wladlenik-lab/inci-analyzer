/**
 * P1.9: Structured report generator.
 * Composes all P1.1–P1.8 analyses into a single production-ready report.
 */

import type { AnalyzedIngredient, ProductCategory, StructuredReport, SkinType } from './types.js';
import { scoreAllSkinTypes } from './skin-type.js';
import { analyzeComedogenic } from './comedogenic.js';
import { analyzeUVFilters } from './uv-filter.js';
import { analyzeFungalAcne } from './fungal-acne.js';
import { analyzeEndocrine } from './endocrine.js';
import { checkConcentrationRanges } from './concentration.js';
import { scoreProductType } from './product-type.js';

export interface ReportOptions {
  productName?: string;
  claimedCategory?: ProductCategory;
}

/**
 * Generate a complete structured analysis report for a product ingredient list.
 */
export function generateStructuredReport(
  ingredients: AnalyzedIngredient[],
  options: ReportOptions = {}
): StructuredReport {
  const skinTypeScores = scoreAllSkinTypes(ingredients);
  const comedogenic = analyzeComedogenic(ingredients);
  const uvProtection = analyzeUVFilters(ingredients);
  const fungalAcne = analyzeFungalAcne(ingredients);
  const endocrine = analyzeEndocrine(ingredients);
  const concentration = {
    detected: ingredients
      .map((i) => i.parsedConcentration)
      .filter((c): c is NonNullable<typeof c> => c !== null && c.numericValue !== null),
    keyActives: checkConcentrationRanges(ingredients),
  };

  // Conflicts & synergies from entry data
  const allConflicts = new Set<string>();
  const allSynergies = new Set<string>();
  for (const ing of ingredients) {
    if (ing.entry?.conflicts) {
      for (const c of ing.entry.conflicts) allConflicts.add(c);
    }
    if (ing.entry?.synergies) {
      for (const s of ing.entry.synergies) allSynergies.add(s);
    }
  }

  // Safety flags
  let pregnancySafe: boolean | null = true;
  for (const ing of ingredients) {
    if (ing.entry?.pregnancySafe === false) pregnancySafe = false;
    if (ing.entry?.pregnancySafe === null) pregnancySafe = null;
  }
  // If we never saw false but saw null, keep null
  if (pregnancySafe === true) {
    const hasNull = ingredients.some((i) => i.entry?.pregnancySafe === null);
    if (hasNull) pregnancySafe = null;
  }

  const allergenRisk = ingredients.some((i) => i.entry?.allergenFlag === true);
  const carcinogenRisk = ingredients.some((i) => i.entry?.carcinogenFlag === true);

  // Overall rating
  const hasBad = ingredients.some((i) => i.entry?.rating === 3);
  const hasCaution = ingredients.some((i) => i.entry?.rating === 2);
  const overallRating: StructuredReport['sections']['safety']['overallRating'] = hasBad
    ? 'poor'
    : hasCaution
      ? 'moderate'
      : 'good';

  // Product fit
  const productFit = options.claimedCategory
    ? scoreProductType(ingredients, options.claimedCategory)
    : null;

  // Overall score (0–100)
  let overallScore = 70; // base
  if (skinTypeScores.oily.rating === 'excellent' || skinTypeScores.dry.rating === 'excellent') overallScore += 5;
  if (skinTypeScores.sensitive.rating === 'avoid') overallScore -= 15;
  if (skinTypeScores.acne.rating === 'avoid') overallScore -= 10;
  if (comedogenic.riskLevel === 'high' || comedogenic.riskLevel === 'very_high') overallScore -= 15;
  if (uvProtection.coverage === 'broad_spectrum' || uvProtection.coverage === 'broad_spectrum_mineral') overallScore += 10;
  if (fungalAcne.isSafe) overallScore += 5; else overallScore -= 5;
  if (!endocrine.hasDisruptors) overallScore += 5; else overallScore -= endocrine.severityScore * 2;
  if (productFit) overallScore += productFit.fitScore > 70 ? 5 : productFit.fitScore < 40 ? -10 : 0;
  if (hasBad) overallScore -= 20;
  if (hasCaution) overallScore -= 5;
  overallScore = Math.max(0, Math.min(100, overallScore));

  // Verdict
  let verdict: string;
  if (overallScore >= 80) verdict = 'Excellent formulation with strong safety profile.';
  else if (overallScore >= 60) verdict = 'Good product with minor concerns. Check flagged ingredients.';
  else if (overallScore >= 40) verdict = 'Mixed results. Several caution flags raised. Review before use.';
  else verdict = 'Multiple serious concerns. Consider alternatives.';

  const safetyNotes: string[] = [];
  if (pregnancySafe === false) safetyNotes.push('Not safe for pregnancy.');
  if (allergenRisk) safetyNotes.push('Contains potential allergens.');
  if (carcinogenRisk) safetyNotes.push('Contains ingredient flagged as carcinogen.');
  if (endocrine.hasDisruptors) safetyNotes.push('Contains endocrine disruptors.');
  if (safetyNotes.length === 0) safetyNotes.push('No major safety flags from known ingredients.');

  return {
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    productName: options.productName,
    ingredientsAnalyzed: ingredients.length,
    sections: {
      safety: {
        overallRating,
        pregnancySafe,
        endocrineRisk: endocrine.hasDisruptors,
        carcinogenRisk,
        allergenRisk,
        notes: safetyNotes,
      },
      skinTypeFit: skinTypeScores,
      comedogenic,
      uvProtection,
      fungalAcne,
      endocrine,
      concentration,
      conflictsAndSynergies: {
        conflicts: Array.from(allConflicts),
        synergies: Array.from(allSynergies),
      },
      productFit,
    },
    overallScore,
    verdict,
  };
}

/**
 * Quick helper: build AnalyzedIngredient[] from raw strings + known database lookup.
 * Useful for CLI tests and frontend adapters.
 */
import { KNOWN_DATABASE } from '../known-database.js';
import { parseConcentration } from './concentration.js';

export function buildAnalyzedIngredients(rawNames: string[]): AnalyzedIngredient[] {
  return rawNames.map((name) => {
    const displayName = name.trim();
    // Strip concentration suffixes for DB lookup (e.g. "Niacinamide 5%" -> "niacinamide")
    const baseName = displayName
      .toLowerCase()
      .replace(/\s*\d+(?:\.\d+)?\s*%/g, '')
      .replace(/\s*\(\d+[-–]\d+(?:\.\d+)?%\)/g, '')
      .replace(/\s*~\s*\d+(?:\.\d+)?\s*%/g, '')
      .trim();
    const entry = KNOWN_DATABASE[baseName] ?? null;
    return {
      name: baseName,
      displayName,
      entry,
      parsedConcentration: parseConcentration(name),
    };
  });
}
