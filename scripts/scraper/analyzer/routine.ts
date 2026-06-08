/**
 * P1.7: Routine analysis.
 * Detects conflicts, duplications, missing steps, and good synergies
 * across multiple products in a skincare routine.
 */

import type { AnalyzedIngredient, RoutineAnalysis, RoutineConflict } from './types.js';

interface ProductInRoutine {
  name: string;
  category: string;
  ingredients: AnalyzedIngredient[];
}

// Known dangerous / irritating / redundant ingredient pairs
const CONFLICT_RULES: {
  a: string[];
  b: string[];
  type: RoutineConflict['type'];
  message: string;
  severity: RoutineConflict['severity'];
}[] = [
  {
    a: ['retinol', 'retinal', 'tretinoin', 'adapalene', 'tazarotene'],
    b: ['benzoyl peroxide'],
    type: 'irritating',
    message: 'Retinoids + Benzoyl Peroxide can cause severe irritation and cancel each other out.',
    severity: 'high',
  },
  {
    a: ['retinol', 'retinal', 'tretinoin'],
    b: ['glycolic acid', 'lactic acid', 'mandelic acid', 'citric acid'],
    type: 'irritating',
    message: 'Retinoids + AHAs increase irritation and photosensitivity risk.',
    severity: 'high',
  },
  {
    a: ['retinol', 'retinal', 'tretinoin'],
    b: ['salicylic acid'],
    type: 'irritating',
    message: 'Retinoids + BHA can over-exfoliate and damage the skin barrier.',
    severity: 'medium',
  },
  {
    a: ['glycolic acid', 'lactic acid', 'mandelic acid'],
    b: ['salicylic acid'],
    type: 'irritating',
    message: 'AHA + BHA combined may over-exfoliate. Use cautiously or alternate days.',
    severity: 'medium',
  },
  {
    a: ['vitamin c (l-ascorbic acid)', 'ascorbic acid'],
    b: ['niacinamide'],
    type: 'ineffective',
    message: 'Old advice: L-Ascorbic Acid + Niacinamide can form nicotinic acid. Modern formulas tolerate it, but pH mismatch may reduce efficacy.',
    severity: 'low',
  },
  {
    a: ['copper peptide'],
    b: ['vitamin c (l-ascorbic acid)', 'ascorbic acid'],
    type: 'ineffective',
    message: 'Copper peptides + Vitamin C may oxidize each other.',
    severity: 'medium',
  },
  {
    a: ['vitamin c (l-ascorbic acid)', 'ascorbic acid'],
    b: ['retinol', 'retinal', 'tretinoin'],
    type: 'dangerous',
    message: 'Vitamin C (low pH) + Retinoids are best used at different times of day to avoid irritation.',
    severity: 'medium',
  },
];

const SYNERGY_RULES: {
  ingredients: string[];
  message: string;
}[] = [
  { ingredients: ['niacinamide', 'zinc pca'], message: 'Niacinamide + Zinc PCA = excellent sebum control.' },
  { ingredients: ['vitamin c (l-ascorbic acid)', 'vitamin e'], message: 'Vitamin C + Vitamin E = antioxidant network boost.' },
  { ingredients: ['vitamin c (l-ascorbic acid)', 'ferulic acid'], message: 'Vitamin C + Ferulic Acid = improved photoprotection and stability.' },
  { ingredients: ['hyaluronic acid', 'glycerin'], message: 'HA + Glycerin = multi-layer hydration.' },
  { ingredients: ['ceramide', 'cholesterol', 'fatty acid'], message: 'Ceramide + Cholesterol + Fatty Acid = optimal barrier repair (3:1:1 ratio ideal).' },
  { ingredients: ['retinol', 'peptide'], message: 'Retinol + Peptides = collagen boost without extra irritation.' },
];

export function analyzeRoutine(products: ProductInRoutine[]): RoutineAnalysis {
  const conflicts: RoutineConflict[] = [];
  const duplicates: RoutineAnalysis['duplicates'] = [];
  const goodSynergies: RoutineAnalysis['goodSynergies'] = [];
  const missingSteps: string[] = [];

  // Gather all ingredients across all products
  const allIngredients: { product: string; ing: AnalyzedIngredient }[] = [];
  for (const prod of products) {
    for (const ing of prod.ingredients) {
      allIngredients.push({ product: prod.name, ing });
    }
  }

  // Conflict detection
  const ingredientNames = allIngredients.map(({ ing }) => ing.name);
  for (const rule of CONFLICT_RULES) {
    const foundA = allIngredients
      .filter(({ ing }) => rule.a.some((k) => ing.name.includes(k)))
      .map(({ product, ing }) => ({ product, name: ing.name }));
    const foundB = allIngredients
      .filter(({ ing }) => rule.b.some((k) => ing.name.includes(k)))
      .map(({ product, ing }) => ({ product, name: ing.name }));

    if (foundA.length > 0 && foundB.length > 0) {
      conflicts.push({
        type: rule.type,
        ingredientsA: foundA.map((x) => `${x.name} (${x.product})`),
        ingredientsB: foundB.map((x) => `${x.name} (${x.product})`),
        message: rule.message,
        severity: rule.severity,
      });
    }
  }

  // Duplicate active detection
  const activeCounts: Record<string, { count: number; products: Set<string> }> = {};
  for (const { product, ing } of allIngredients) {
    if (ing.entry?.category === 'active' || ing.entry?.category === 'acid') {
      activeCounts[ing.name] ??= { count: 0, products: new Set() };
      activeCounts[ing.name].count++;
      activeCounts[ing.name].products.add(product);
    }
  }
  for (const [ingName, data] of Object.entries(activeCounts)) {
    if (data.count > 1 || data.products.size > 1) {
      duplicates.push({
        ingredient: ingName,
        count: data.count,
        products: Array.from(data.products),
      });
    }
  }

  // Synergy detection
  for (const rule of SYNERGY_RULES) {
    const present = rule.ingredients.filter((k) =>
      allIngredients.some(({ ing }) => ing.name.includes(k))
    );
    if (present.length >= 2) {
      goodSynergies.push({
        ingredients: present,
        message: rule.message,
      });
    }
  }

  // Missing steps
  const hasCleanser = products.some((p) => /cleanser|wash|gel|foam/i.test(p.category));
  const hasMoisturizer = products.some((p) => /moisturizer|cream|lotion/i.test(p.category));
  const hasSunscreen = products.some((p) =>
    /sunscreen|spf|sun/i.test(p.category) ||
    p.ingredients.some((ing) => ing.entry?.category === 'uv_filter')
  );
  const hasTreatment = products.some((p) =>
    /serum|treatment|active|essence/i.test(p.category) ||
    p.ingredients.some((ing) => ing.entry?.category === 'active')
  );

  if (!hasCleanser) missingSteps.push('Cleanser');
  if (!hasMoisturizer) missingSteps.push('Moisturizer');
  if (!hasSunscreen) missingSteps.push('Sunscreen (AM)');
  if (!hasTreatment) missingSteps.push('Treatment serum (optional but recommended)');

  const summaryParts: string[] = [];
  if (conflicts.length > 0) summaryParts.push(`${conflicts.length} conflict(s) detected.`);
  if (duplicates.length > 0) summaryParts.push(`${duplicates.length} duplicate active(s).`);
  if (goodSynergies.length > 0) summaryParts.push(`${goodSynergies.length} synergy(ies).`);
  if (missingSteps.length > 0) summaryParts.push(`Missing: ${missingSteps.join(', ')}.`);
  if (summaryParts.length === 0) summaryParts.push('Routine looks well-balanced.');

  return {
    productsAnalyzed: products.length,
    conflicts,
    duplicates,
    missingSteps,
    goodSynergies,
    summary: summaryParts.join(' '),
  };
}
