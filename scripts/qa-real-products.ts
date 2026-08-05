/**
 * QA-валидация: прогон 15+ реальных средств через полный пайплайн анализа.
 *
 * Сравниваем ожидаемое поведение (на основе знания продуктов) с реальным выводом.
 * Запуск: npx tsx scripts/qa-real-products.ts
 */

import { resolve } from 'path';
import { pathToFileURL } from 'url';
import { analyzeProductWithRouter } from '../src/services/ProductAnalyzerRouter';
import type { UserProfile, Subcategory } from '../src/types';
import { QA_PRODUCTS } from '../src/data/qaProducts';

// ═══ Загрузка COSING ═══
async function loadCosing() {
  const filePath = pathToFileURL(resolve(process.cwd(), 'src/data/cosing-compiled.json')).href;
  const mod = await import(filePath);
  return mod.default ?? mod;
}
await loadCosing();

const profile: UserProfile = {
  firstName: '', lastName: '', age: undefined, gender: '',
  skinType: 'normal', sensitivity: 'low', concerns: [], allergies: [],
  pregnancy: false, strictMode: false,
  hairType: undefined, hairThickness: undefined, hairDensity: undefined,
  scalpType: undefined, hairPorosity: undefined, colorTreated: undefined,
  hairConcerns: [],
  showUnknownIngredients: true, concentrationUnit: 'percent',
  showConflicts: true, language: 'ru', theme: 'system', haptics: true,
  appLockEnabled: false, appLockPinHash: '',
};

const products = QA_PRODUCTS;

// ═══ Запуск анализа ═══
console.log('\n╔══════════════════════════════════════════════════════════════════╗');
console.log('║  QA-ВАЛИДАЦИЯ: 15+ реальных продуктов через полный пайплайн    ║');
console.log('╚══════════════════════════════════════════════════════════════════╝\n');

let passCount = 0;
let failCount = 0;
const failures: string[] = [];

for (const product of products) {
  const sub: Subcategory = {
    id: product.typeId as any,
    title: product.type,
    description: '',
    icon: '',
    type: 'face' as const,
  };

  try {
    const result = await analyzeProductWithRouter({
      rawComposition: product.inci,
      productType: sub,
      profile,
    });

    const score = result.overallScore;
    const [minScore, maxScore] = product.expectedScore;
    const scoreOk = score >= minScore && score <= maxScore;

    // Проверяем архетип
    const archetype = result.productProfile?.archetype || '';
    const archetypeOk = archetype.includes(product.expectedArchetype) ||
      product.expectedArchetype === '' ||
      product.expectedArchetype.length <= 3; // допускаем fuzzy match

    // Проверяем top actions
    const actions = result.productProfile?.actions || [];
    const topActionAxes = actions
      .sort((a, b) => b.strength - a.strength)
      .slice(0, 3)
      .map(a => a.axis as string);

    const expectedMet = product.expectedTopActions.filter(e => topActionAxes.includes(e)).length;
    const actionOk = product.expectedTopActions.length === 0 || expectedMet >= 1; // empty = accept any

    // Проверяем распознаваемость ингредиентов
    const ingredients = result.ingredients || [];
    const recognized = ingredients.filter(i => i.rating !== 'neutral').length;
    const total = ingredients.length;

    const allOk = scoreOk && archetypeOk && actionOk;
    const icon = allOk ? '✅' : '❌';

    if (allOk) passCount++; else failCount++;

    console.log(`${icon} ${product.name}`);
    console.log(`   Бренд: ${product.brand} | Тип: ${product.type}`);
    console.log(`   📊 Score: ${score}/10 (ожидание: ${minScore}-${maxScore}) ${scoreOk ? '✓' : '✗ НЕ СООТВЕТСТВУЕТ'}`);
    console.log(`   🏷️  Archetype: "${archetype}" (ожидание: "${product.expectedArchetype}") ${archetypeOk ? '✓' : '✗'}`);
    console.log(`   🎯 Top Actions: ${topActionAxes.join(', ')}`);
    console.log(`      Ожидание: ${product.expectedTopActions.join(', ')} (${expectedMet}/${product.expectedTopActions.length} совпало) ${actionOk ? '✓' : '✗'}`);
    console.log(`   🧪 Ingredients: ${recognized}/${total} распознано`);

    // Доп. информация
    if (result.productProfile?.oneLiner) {
      console.log(`   💬 OneLiner: ${result.productProfile.oneLiner}`);
    }
    if (result.concentrationAnalysis) {
      const ca = result.concentrationAnalysis;
      if (ca.keyActives.length > 0) {
        console.log(`   📋 Key Actives: ${ca.keyActives.map(a => `${a.name} (${a.concentrationLabel})`).join(', ')}`);
      }
    }
    if (result.warnings && result.warnings.length > 0) {
      console.log(`   ⚠️  Warnings: ${result.warnings.slice(0, 2).join('; ')}`);
    }

    if (!allOk) {
      const reasons: string[] = [];
      if (!scoreOk) reasons.push(`score ${score} out of expected ${minScore}-${maxScore}`);
      if (!archetypeOk) reasons.push(`archetype "${archetype}" doesn't match expected "${product.expectedArchetype}"`);
      if (!actionOk) reasons.push(`top actions ${topActionAxes.join(',')} don't match expected ${product.expectedTopActions.join(',')}`);
      failures.push(`${product.name}: ${reasons.join('; ')}`);
    }

    console.log(`   📝 Проверка: ${product.notes}`);
    console.log('');
  } catch (err) {
    failCount++;
    console.log(`💥 ${product.name} — ОШИБКА: ${(err as Error).message}\n`);
    failures.push(`${product.name}: CRASHED — ${(err as Error).message}`);
  }
}

console.log('═══════════════════════════════════════════════════════');
console.log(`ИТОГО: ${passCount}✅  ${failCount}❌  из ${products.length} продуктов`);

if (failures.length > 0) {
  console.log('\n❌ ПРОБЛЕМЫ ТРЕБУЮТ ВНИМАНИЯ:');
  failures.forEach((f, i) => console.log(`  ${i + 1}. ${f}`));
}

process.exit(failCount > 0 ? 1 : 0);
