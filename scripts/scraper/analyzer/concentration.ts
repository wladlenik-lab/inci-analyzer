/**
 * P1.4: Concentration detection parser.
 * Extracts numeric percentages / ppm / mg/g from raw ingredient strings.
 */

import type { AnalyzedIngredient, ParsedConcentration } from './types.js';

/**
 * Parse concentration from a raw ingredient name string.
 * Examples:
 *   "Niacinamide 5%" -> 5
 *   "Glycerin (5-10%)" -> 7.5 (midpoint)
 *   "Salicylic Acid 2 %" -> 2
 *   "Water, 70%" -> 70
 *   "Aqua ~90%" -> 90
 *   "Retinol 0.1%" -> 0.1
 */
export function parseConcentration(rawString: string): ParsedConcentration {
  const clean = rawString.trim();

  // Range like "5-10%" or "5–10%" -> take midpoint
  // Check BEFORE direct percentage to avoid matching "10%" inside "(5-10%)"
  const rangePct = /(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*%/.exec(clean);
  if (rangePct) {
    const low = parseFloat(rangePct[1]);
    const high = parseFloat(rangePct[2]);
    return {
      ingredient: clean,
      rawValue: rangePct[0],
      numericValue: (low + high) / 2,
      unit: '%',
      confidence: 'medium',
    };
  }

  // Direct percentage with number before %
  const directPct = /(\d+(?:\.\d+)?)\s*%/.exec(clean);
  if (directPct) {
    const val = parseFloat(directPct[1]);
    return {
      ingredient: clean,
      rawValue: directPct[0],
      numericValue: val,
      unit: '%',
      confidence: 'high',
    };
  }

  // "~90%" or "about 90%"
  const approxPct = /(?:~|about|approx\.?|ca\.?)\s*(\d+(?:\.\d+)?)\s*%/.exec(clean);
  if (approxPct) {
    return {
      ingredient: clean,
      rawValue: approxPct[0],
      numericValue: parseFloat(approxPct[1]),
      unit: '%',
      confidence: 'medium',
    };
  }

  // ppm / mg/g
  const ppmMatch = /(\d+(?:\.\d+)?)\s*ppm/.exec(clean);
  if (ppmMatch) {
    return {
      ingredient: clean,
      rawValue: ppmMatch[0],
      numericValue: parseFloat(ppmMatch[1]),
      unit: 'ppm',
      confidence: 'high',
    };
  }

  const mgMatch = /(\d+(?:\.\d+)?)\s*mg\/g/.exec(clean);
  if (mgMatch) {
    return {
      ingredient: clean,
      rawValue: mgMatch[0],
      numericValue: parseFloat(mgMatch[1]) / 10, // mg/g -> %
      unit: '%',
      confidence: 'high',
    };
  }

  return {
    ingredient: clean,
    rawValue: '',
    numericValue: null,
    unit: 'unknown',
    confidence: 'low',
  };
}

/**
 * Parse concentrations for a list of ingredients.
 */
export function parseAllConcentrations(
  rawStrings: string[]
): ParsedConcentration[] {
  return rawStrings.map((s) => parseConcentration(s));
}

/**
 * Cross-check parsed concentrations against known safe/effective ranges.
 */
export function checkConcentrationRanges(
  ingredients: AnalyzedIngredient[]
): { name: string; estimatedPct: string; withinRange: boolean | null; note: string }[] {
  const results: ReturnType<typeof checkConcentrationRanges> = [];

  for (const ing of ingredients) {
    const e = ing.entry;
    const parsed = ing.parsedConcentration;

    const minPct = e?.minEffectivePct ?? null;
    const maxPct = e?.maxSafePct ?? null;
    const parsedVal = parsed?.numericValue ?? null;

    if (minPct === null || maxPct === null) {
      if (parsedVal !== null) {
        results.push({
          name: ing.name,
          estimatedPct: `${parsedVal}%`,
          withinRange: null,
          note: 'Parsed but no reference range in database.',
        });
      }
      continue;
    }

    if (parsedVal === null) {
      results.push({
        name: ing.name,
        estimatedPct: 'unknown',
        withinRange: null,
        note: `Typical range: ${e?.typicalConcentration || `${minPct}-${maxPct}%`}`,
      });
      continue;
    }

    const withinRange = parsedVal >= minPct && parsedVal <= maxPct;
    const note = withinRange
      ? `Within safe/effective range (${minPct}-${maxPct}%).`
      : parsedVal < minPct
        ? `Below effective threshold (${minPct}%). May be underdosed.`
        : `Above safe limit (${maxPct}%). Potential irritation risk.`;

    results.push({
      name: ing.name,
      estimatedPct: `${parsedVal}%`,
      withinRange,
      note,
    });
  }

  return results;
}
