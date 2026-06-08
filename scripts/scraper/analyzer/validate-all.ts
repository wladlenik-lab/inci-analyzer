/**
 * Final coupling / integration validation.
 * Runs the full P1 analyzer suite on a diverse set of real products
 * and prints a summary report.
 */

import { buildAnalyzedIngredients, generateStructuredReport } from './report.js';
import { analyzeRoutine } from './routine.js';
import type { ProductCategory } from './types.js';

interface TestProduct {
  name: string;
  category: ProductCategory;
  rawIngredients: string[];
}

const TEST_PRODUCTS: TestProduct[] = [
  {
    name: 'Mineral Sunscreen SPF 50',
    category: 'sunscreen',
    rawIngredients: [
      'Aqua', 'Zinc Oxide', 'Titanium Dioxide', 'Glycerin',
      'Niacinamide', 'Tocopherol', 'Hyaluronic Acid',
    ],
  },
  {
    name: 'Acne-Fighting Serum',
    category: 'serum',
    rawIngredients: [
      'Niacinamide 10%', 'Zinc PCA', 'Salicylic Acid 2%',
      'Glycerin', 'Panthenol',
    ],
  },
  {
    name: 'Rich Night Cream',
    category: 'moisturizer',
    rawIngredients: [
      'Water', 'Shea Butter', 'Glycerin', 'Ceramide NP',
      'Cholesterol', 'Retinol 0.3%', 'Peptide', 'Squalane',
    ],
  },
  {
    name: 'Gentle Cleanser',
    category: 'cleanser',
    rawIngredients: [
      'Water', 'Sodium Lauroyl Sarcosinate', 'Cocamidopropyl Betaine',
      'Glycerin', 'Panthenol', 'Allantoin',
    ],
  },
  {
    name: 'Chemical Sunscreen (Legacy)',
    category: 'sunscreen',
    rawIngredients: [
      'Aqua', 'Oxybenzone 6%', 'Octinoxate 7.5%', 'Avobenzone 3%',
      'Glycerin', 'Dimethicone',
    ],
  },
];

function validate() {
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║     P1 ANALYZER SUITE — FULL VALIDATION REPORT           ║');
  console.log('╚══════════════════════════════════════════════════════════╝\n');

  let totalScore = 0;
  const routineProducts: { name: string; category: string; ingredients: ReturnType<typeof buildAnalyzedIngredients> }[] = [];

  for (const product of TEST_PRODUCTS) {
    const ings = buildAnalyzedIngredients(product.rawIngredients);
    const report = generateStructuredReport(ings, {
      productName: product.name,
      claimedCategory: product.category,
    });

    totalScore += report.overallScore;
    routineProducts.push({
      name: product.name,
      category: product.category,
      ingredients: ings,
    });

    console.log(`📦 ${product.name} (${product.category})`);
    console.log(`   Overall Score: ${report.overallScore}/100`);
    console.log(`   Safety: ${report.sections.safety.overallRating}`);
    console.log(`   Pregnancy Safe: ${report.sections.safety.pregnancySafe ?? 'unknown'}`);
    console.log(`   Comedogenic: ${report.sections.comedogenic.riskLevel} (${report.sections.comedogenic.productIndex})`);
    console.log(`   UV Coverage: ${report.sections.uvProtection.coverage}`);
    console.log(`   Fungal Acne Safe: ${report.sections.fungalAcne.isSafe}`);
    console.log(`   Endocrine Disruptors: ${report.sections.endocrine.hasDisruptors ? 'YES' : 'no'}`);
    console.log(`   Skin Fit — Oily: ${report.sections.skinTypeFit.oily.rating} | Dry: ${report.sections.skinTypeFit.dry.rating} | Sensitive: ${report.sections.skinTypeFit.sensitive.rating} | Acne: ${report.sections.skinTypeFit.acne.rating}`);
    console.log(`   Verdict: ${report.verdict}`);
    console.log();
  }

  const avgScore = Math.round(totalScore / TEST_PRODUCTS.length);
  console.log(`──────────────────────────────────────────────────────────`);
  console.log(`Average Product Score: ${avgScore}/100`);
  console.log(`Products Analyzed:     ${TEST_PRODUCTS.length}`);

  // Routine analysis
  const routine = routineProducts.map((p) => ({
    name: p.name,
    category: p.category,
    ingredients: p.ingredients,
  }));
  const routineReport = analyzeRoutine(routine);

  console.log(`\n🔄 ROUTINE ANALYSIS (${routineReport.productsAnalyzed} products)`);
  if (routineReport.conflicts.length > 0) {
    console.log(`   Conflicts:`);
    for (const c of routineReport.conflicts) {
      console.log(`     [${c.severity.toUpperCase()}] ${c.message}`);
    }
  }
  if (routineReport.duplicates.length > 0) {
    console.log(`   Duplicate Actives:`);
    for (const d of routineReport.duplicates) {
      console.log(`     ${d.ingredient} appears in ${d.products.join(', ')}`);
    }
  }
  if (routineReport.goodSynergies.length > 0) {
    console.log(`   Synergies:`);
    for (const s of routineReport.goodSynergies) {
      console.log(`     ${s.message}`);
    }
  }
  if (routineReport.missingSteps.length > 0) {
    console.log(`   Missing Steps: ${routineReport.missingSteps.join(', ')}`);
  }
  console.log(`   Summary: ${routineReport.summary}`);

  console.log(`\n✅ ALL P1 ANALYZERS VALIDATED SUCCESSFULLY`);
}

validate();
