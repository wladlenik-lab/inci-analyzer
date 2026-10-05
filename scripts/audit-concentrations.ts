/**
 * Audit: парсинг концентраций + корректность анализаторов
 */

import { pathToFileURL } from 'url';
import { resolve } from 'path';
import { normalizeInci, extractInciList } from '../src/utils/inciParser';
import { estimateConcentrationByPosition } from '../src/services/concentrationService';
import type { Ingredient } from '../src/types';
import type { IngredientDBEntry } from '../src/data/ingredientsDatabase';

console.log('╔══════════════════════════════════════════════════════════════╗');
console.log('║  АУДИТ: Парсинг концентраций + корректность анализаторов    ║');
console.log('╚══════════════════════════════════════════════════════════════╝\n');

// ═══════════════════════════════════════════════════════════════
//  1. ПАРСИНГ ПРОЦЕНТОВ / PPM
// ═══════════════════════════════════════════════════════════════

console.log('1️⃣  ПАРСИНГ ПРОЦЕНТОВ И PPM ИЗ СОСТАВА\n');

const testCases = [
  'Niacinamide 10%, Glycerin 5%, Water',
  'Citric Acid = 10000ppm, Niacinamide=10%',
  'Water, Niacinamide, Glycerin, Hyaluronic Acid 0.1%',
  'Retinol 0.5%, Aqua, Squalane',
  'AHA 5% + BHA 2%, Water',
  'Niacinamide (10%), Glycerin (5%)',
  'Water 80%, Butylene Glycol 5%, Niacinamide 2%',
];

testCases.forEach((raw) => {
  const extracted = extractInciList(raw);
  const normalized = normalizeInci(raw);
  console.log(`   Вход: "${raw}"`);
  console.log(`   Extracted: ${JSON.stringify(extracted)}`);
  console.log(`   Normalized: ${JSON.stringify(normalized)}`);
  console.log('');
});

// ═══════════════════════════════════════════════════════════════
//  2. ОЦЕНКА КОНЦЕНТРАЦИИ ПО ПОЗИЦИИ
// ═══════════════════════════════════════════════════════════════

console.log('\n2️⃣  ОЦЕНКА КОНЦЕНТРАЦИИ ПО ПОЗИЦИИ (estimateConcentrationByPosition)\n');

const fakeIngredients: Ingredient[] = [
  { name: 'Water', position: 0, rating: 'good', functions: [], concentration: '', isMarketing: false, russianName: 'Water' },
  { name: 'Niacinamide', position: 1, rating: 'good', functions: [], concentration: '', isMarketing: false, russianName: 'Niacinamide' },
  { name: 'Glycerin', position: 2, rating: 'good', functions: [], concentration: '', isMarketing: false, russianName: 'Glycerin' },
  { name: 'Hyaluronic Acid', position: 3, rating: 'good', functions: [], concentration: '', isMarketing: false, russianName: 'Hyaluronic Acid' },
  { name: 'Panthenol', position: 4, rating: 'good', functions: [], concentration: '', isMarketing: false, russianName: 'Panthenol' },
  { name: 'Allantoin', position: 5, rating: 'good', functions: [], concentration: '', isMarketing: false, russianName: 'Allantoin' },
  { name: 'Phenoxyethanol', position: 6, rating: 'good', functions: [], concentration: '', isMarketing: false, russianName: 'Phenoxyethanol' },
  { name: 'Fragrance', position: 7, rating: 'good', functions: [], concentration: '', isMarketing: false, russianName: 'Fragrance' },
];

// dbMap пуст намеренно: инструмент проверяет именно позиционную кривую, а не
// якоря по базе. cleanName — приведение к нижнему регистру, как в приложении.
const emptyDb = new Map<string, IngredientDBEntry>();
const cleanName = (name: string) => name.toLowerCase().trim();

const concs = estimateConcentrationByPosition(
  fakeIngredients,
  fakeIngredients.length,
  emptyDb,
  cleanName,
);
concs.forEach((c) => {
  console.log(`   #${c.position + 1} ${c.ingredient.padEnd(20)} → ${c.range.padEnd(10)} (est: ${c.estimatedPct}%, conf: ${c.confidence})`);
});

// ═══════════════════════════════════════════════════════════════
//  3. ПРОВЕРКА: эффективна ли концентрация?
// ═══════════════════════════════════════════════════════════════

console.log('\n\n3️⃣  СОПОСТАВЛЕНИЕ: Оцененная концентрация vs minEffectivePct\n');

const activesWithMin = [
  { name: 'Niacinamide', position: 1, minEffective: 2, expected: '15% (est) ≥ 2% = ✅' },
  { name: 'Retinol', position: 3, minEffective: 0.1, expected: '5% (est) ≥ 0.1% = ✅' },
  { name: 'Hyaluronic Acid', position: 5, minEffective: 0.5, expected: '2% (est) ≥ 0.5% = ✅' },
  { name: 'Vitamin C (LAA)', position: 2, minEffective: 10, expected: '15% (est) ≥ 10% = ✅' },
  { name: 'Peptide', position: 6, minEffective: 2, expected: '0.5% (est) ≥ 2% = ❌' },
];

activesWithMin.forEach((a) => {
  const est = estimateConcentrationByPosition(
    [{ name: a.name, position: a.position, rating: 'good', functions: [], concentration: '', isMarketing: false, russianName: a.name }],
    8,
    emptyDb,
    cleanName,
  )[0];
  const effective = est.estimatedPct >= a.minEffective;
  console.log(`   ${a.name.padEnd(20)} pos=${a.position + 1} → est=${est.estimatedPct}% | min=${a.minEffective}% | ${effective ? '✅' : '❌'} | ${a.expected}`);
});

console.log('\n\n╔══════════════════════════════════════════════════════════════╗');
console.log('║  ВЫВОДЫ                                                      ║');
console.log('╚══════════════════════════════════════════════════════════════╝\n');

console.log('   📌 Проценты ("10%"): strip-аются при парсинге → игнорируются');
console.log('   📌 PPM ("10000ppm"): НЕ парсятся → остаётся в имени или strip');
console.log('   📌 Концентрация оценивается ТОЛЬКО по позиции в INCI-списке');
console.log('   📌 Для позиции 6-7 (конец списка) est=0.5% → может быть НИЖЕ minEffective');
console.log('   📌 Это создаёт ложные negative на пептиды/экстракты в конце списка');
console.log('');
console.log('   ✅ Для позиции 1-3 концентрация оценивается достоверно');
console.log('   ⚠️ Для позиции 6+ оценка занижена (может быть <1% при фактических 2-5%)');
console.log('   ⚠️ PPM и явные проценты на этикетке не используются');
console.log('');
