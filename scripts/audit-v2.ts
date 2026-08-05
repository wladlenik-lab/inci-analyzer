/**
 * Audit v2: проверка всех трёх исправлений
 */

import { extractConcentration, parseDeclaredConcentration } from '../src/utils/inciParser';

console.log('╔══════════════════════════════════════════════════════════════╗');
console.log('║  АУДИТ v2: Проверка исправлений                            ║');
console.log('╚══════════════════════════════════════════════════════════════╝\n');

// ═══════════════════════════════════════════════════════════════
//  1. ПАРСИНГ КОНЦЕНТРАЦИЙ
// ═══════════════════════════════════════════════════════════════

console.log('1️⃣  extractConcentration + parseDeclaredConcentration\n');

const testCases = [
  { raw: 'Niacinamide 10%', expected: '10%' },
  { raw: 'Niacinamide=10%', expected: '10%' },
  { raw: 'Citric Acid = 10000ppm', expected: '10000ppm' },
  { raw: 'Niacinamide (10%)', expected: '10%' },
  { raw: 'Water 80%', expected: '80%' },
  { raw: 'Retinol 0.5%', expected: '0.5%' },
  { raw: 'AHA 5% + BHA 2%', expected: '' }, // не парсится (сложный токен)
  { raw: 'Hyaluronic Acid', expected: '' },
];

testCases.forEach((tc) => {
  const extracted = extractConcentration(tc.raw);
  const parsed = parseDeclaredConcentration(extracted);
  const ok = extracted === tc.expected;
  console.log(`   ${ok ? '✅' : '❌'} "${tc.raw}"`);
  console.log(`      extracted: "${extracted}" | parsed: ${parsed !== null ? parsed + '%' : 'null'} | expected: "${tc.expected}"`);
});

// ═══════════════════════════════════════════════════════════════
//  2. estimateConcentrationByPosition с declared concentration
// ═══════════════════════════════════════════════════════════════

console.log('\n2️⃣  estimateConcentrationByPosition с declared concentration\n');

import { estimateConcentrationByPosition } from '../src/services/concentrationService';

const fakeIngredients = [
  { name: 'Water', position: 0, rating: 'good' as const, functions: [], concentration: '80%', isMarketing: false, russianName: 'Water' },
  { name: 'Niacinamide', position: 1, rating: 'good' as const, functions: [], concentration: '10%', isMarketing: false, russianName: 'Niacinamide' },
  { name: 'Glycerin', position: 2, rating: 'good' as const, functions: [], concentration: '', isMarketing: false, russianName: 'Glycerin' },
  { name: 'Peptide', position: 6, rating: 'good' as const, functions: [], concentration: '2%', isMarketing: false, russianName: 'Peptide' },
  { name: 'Fragrance', position: 7, rating: 'good' as const, functions: [], concentration: '', isMarketing: false, russianName: 'Fragrance' },
];

const concs = estimateConcentrationByPosition(fakeIngredients, fakeIngredients.length, new Map(), (name: string) => name.trim().toLowerCase());
concs.forEach((c) => {
  const ing = fakeIngredients.find(i => i.name === c.ingredient);
  const declared = ing?.concentration || '';
  const source = declared ? '(declared)' : '(position)';
  console.log(`   #${c.position + 1} ${c.ingredient.padEnd(20)} → ${c.range.padEnd(10)} est: ${c.estimatedPct}% conf: ${c.confidence} ${source}`);
});

// ═══════════════════════════════════════════════════════════════
//  3. TonerAnalyzer — Citric Acid
// ═══════════════════════════════════════════════════════════════

console.log('\n3️⃣  TonerAnalyzer — Citric Acid = pH buffer, не exfoliating\n');

import { analyzeToner } from '../src/services/analyzers';
import type { UserProfile } from '../src/types';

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

const tonerIngredients = [
  { name: 'Water', position: 0, rating: 'good' as const, functions: [], concentration: '', isMarketing: false, russianName: 'Water' },
  { name: 'Glycerin', position: 1, rating: 'good' as const, functions: [], concentration: '', isMarketing: false, russianName: 'Glycerin' },
  { name: 'Butylene Glycol', position: 2, rating: 'good' as const, functions: [], concentration: '', isMarketing: false, russianName: 'Butylene Glycol' },
  { name: 'Niacinamide', position: 3, rating: 'good' as const, functions: [], concentration: '', isMarketing: false, russianName: 'Niacinamide' },
  { name: 'Citric Acid', position: 4, rating: 'good' as const, functions: [], concentration: '', isMarketing: false, russianName: 'Citric Acid' },
  { name: 'Sodium Hyaluronate', position: 5, rating: 'good' as const, functions: [], concentration: '', isMarketing: false, russianName: 'Sodium Hyaluronate' },
  { name: 'Panthenol', position: 6, rating: 'good' as const, functions: [], concentration: '', isMarketing: false, russianName: 'Panthenol' },
  { name: 'Phenoxyethanol', position: 7, rating: 'good' as const, functions: [], concentration: '', isMarketing: false, russianName: 'Phenoxyethanol' },
];

const dbMap = new Map();

const tonerResult = analyzeToner({ ingredients: tonerIngredients, dbMap, profile });
console.log(`   Toner type: ${(tonerResult.typeSpecificProfile as any).tonerType || 'unknown'}`);
console.log(`   Overall Score: ${tonerResult.overallScore}`);
console.log(`   Verdict: ${tonerResult.verdict.oneLiner}`);
console.log(`   Verdict category: ${tonerResult.verdict.category}`);
console.log(`   Dimensions:`);
tonerResult.dimensions.forEach((d) => {
  console.log(`      • ${d.name}: ${d.score}/100 (${d.impact})`);
});

// ═══════════════════════════════════════════════════════════════
//  4. Shea Butter alias
// ═══════════════════════════════════════════════════════════════

console.log('\n4️⃣  Shea Butter alias в build-cosing-only.ts\n');

import { readFileSync } from 'fs';
const buildScript = readFileSync('./scripts/build-cosing-only.ts', 'utf8');
const hasSheaAlias = buildScript.includes('shea butter') && buildScript.includes('BUTYROSPERMUM PARKII BUTTER');
console.log(`   ${hasSheaAlias ? '✅' : '❌'} Shea Butter alias добавлен в COMMON_ALIASES`);

console.log('\n╔══════════════════════════════════════════════════════════════╗');
console.log('║  АУДИТ ЗАВЕРШЁН                                              ║');
console.log('╚══════════════════════════════════════════════════════════════╝');
