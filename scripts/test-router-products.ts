/**
 * Test Router Products — прогон реальных составов через частные анализаторы
 * Загружает cosing-compiled.json напрямую (без Vite env)
 */

import { resolve } from 'path';
import { pathToFileURL } from 'url';
import { analyzeSerum, analyzeToner, analyzeCream } from '../src/services/analyzers';
import type { UserProfile, Ingredient } from '../src/types';
import type { IngredientDBEntry } from '../src/data/ingredientsDatabase';

// ═══════════════════════════════════════════════════════════════
//  ЗАГРУЗКА COSING 2026 НАПРЯМУЮ
// ═══════════════════════════════════════════════════════════════

async function loadCosingData() {
  const filePath = pathToFileURL(resolve(process.cwd(), 'src/data/cosing-compiled.json')).href;
  const mod = await import(filePath);
  return mod.default ?? mod;
}

const cosingData = await loadCosingData();

const dbMap = new Map<string, IngredientDBEntry>();
for (const entry of cosingData) {
  const decoded: IngredientDBEntry = {
    name: entry.n,
    aliases: entry.a || [],
    category: entry.c as IngredientDBEntry['category'],
    rating: entry.r as IngredientDBEntry['rating'],
    pregnancySafe: entry.p ?? null,
    comedogenic: entry.d ?? null,
    functions: entry.f || [],
    conflicts: entry.x || [],
    synergies: entry.s || [],
    skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
    uvFilterGeneration: entry.u ?? null,
    minEffectivePct: null,
    maxSafePct: null,
    typicalConcentration: entry.t || '',
    fungalAcneSafe: null,
    endocrineDisruptor: null,
    carcinogenFlag: null,
    allergenFlag: entry.g ?? null,
    description: '',
    notes: '',
    source: 'cosing',
    tier: 2,
    verified: true,
  };
  dbMap.set(entry.n.toLowerCase(), decoded);
  for (const alias of entry.a || []) {
    dbMap.set(alias.toLowerCase(), decoded);
  }
}

console.log(`[COSING 2026] Loaded ${dbMap.size} entries into dbMap`);

// ═══════════════════════════════════════════════════════════════
//  ПРОФИЛЬ ПОЛЬЗОВАТЕЛЯ
// ═══════════════════════════════════════════════════════════════

const profile: UserProfile = {
  firstName: '', lastName: '', age: undefined, gender: '',
  skinType: 'normal', sensitivity: 'low', concerns: [], allergies: [],
  pregnancy: false, strictMode: false,
  hairType: undefined, hairThickness: undefined, hairDensity: undefined,
  scalpType: undefined, hairPorosity: undefined, colorTreated: undefined,
  hairConcerns: [],
  showUnknownIngredients: true, concentrationUnit: 'percent',
  showConflicts: true, language: 'ru', theme: 'system',
  notificationsEnabled: true, haptics: true,
  appLockEnabled: false, appLockPinHash: '',
};

// ═══════════════════════════════════════════════════════════════
//  СОСТАВЫ ДЛЯ ТЕСТА
// ═══════════════════════════════════════════════════════════════

const SERUM_COMPOSITION = `Water, Niacinamide, Zinc PCA, Glycerin, Hyaluronic Acid, Panthenol, Allantoin, Phenoxyethanol`;
const TONER_COMPOSITION = `Water, Glycerin, Butylene Glycol, Niacinamide, Citric Acid, Sodium Hyaluronate, Panthenol, Phenoxyethanol`;
const CREAM_COMPOSITION = `Water, Glycerin, Squalane, Ceramide NP, Niacinamide, Shea Butter, Panthenol, Phenoxyethanol, Cetearyl Alcohol`;

function cleanName(name: string): string {
  return name
    .replace(/\([^)]*\)/g, '')
    .replace(/\d+[\.,]?\d*\s*%/g, '')
    .replace(/\*$/, '')
    .trim()
    .toLowerCase();
}

function normalizeInci(raw: string): string[] {
  return raw
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);
}

function buildIngredients(rawComposition: string): Ingredient[] {
  const rawNames = normalizeInci(rawComposition);
  const originalTokens = rawComposition
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);

  return rawNames.map((name, idx) => {
    const cleaned = cleanName(name);
    const entry = dbMap.get(cleaned) ?? null;
    const originalRaw = originalTokens[idx] ?? name;
    const checkRaw = originalRaw.toLowerCase();

    const isMarketing =
      checkRaw.includes('(trace)') ||
      checkRaw.includes('trace amount') ||
      /\b0\.0{2,}\d+%?\b/.test(name) ||
      entry?.typicalConcentration?.toLowerCase()?.includes('trace') ||
      entry?.category === 'additive' ||
      (entry?.rating === 'warning' && entry?.notes?.includes('Маркетинг'));

    return {
      name: entry?.name || name.trim(),
      russianName: name.trim(),
      rating: entry?.rating || 'neutral',
      functions: entry?.functions || [],
      concentration: entry?.typicalConcentration || '',
      isMarketing,
      position: idx,
    };
  });
}

// ═══════════════════════════════════════════════════════════════
//  ТЕСТЫ
// ═══════════════════════════════════════════════════════════════

console.log('\n╔══════════════════════════════════════════════════════════════╗');
console.log('║  ТЕСТ ЧАСТНЫХ АНАЛИЗАТОРОВ (COSING 2026)                    ║');
console.log('╚══════════════════════════════════════════════════════════════╝\n');

// === SERUM ===
{
  const ingredients = buildIngredients(SERUM_COMPOSITION);
  console.log('📦 СЫВОРОТКА');
  console.log('   Состав:', SERUM_COMPOSITION);
  console.log(
    '   Разрешено в COSING:',
    ingredients.filter((i) => i.rating !== 'neutral').length,
    '/',
    ingredients.length
  );
  ingredients.forEach((i) => {
    const flag = i.rating === 'neutral' ? '⚪' : i.rating === 'good' ? '✅' : '⚠️';
    console.log(`      ${flag} ${i.name.padEnd(24)} | cat: ${i.category || '—'} | rating: ${i.rating} | fns: ${i.functions.slice(0, 3).join(', ')}`);
  });

  const result = analyzeSerum({ ingredients, dbMap, profile });
  console.log('   ► Overall Score:', result.overallScore, '/100');
  console.log('   ► Dimensions:');
  result.dimensions.forEach((d) => {
    console.log(`      • ${d.name}: ${d.score}/100 (${d.impact})`);
  });
  console.log('   ► Verdict:', result.verdict.oneLiner);
  console.log('   ► Category:', result.verdict.category);
  console.log('   ► Red flags:', result.redFlags.length);
  result.redFlags.forEach((f) => console.log(`      ⚠️  [${f.severity}] ${f.message}`));
  console.log('');
}

// === TONER ===
{
  const ingredients = buildIngredients(TONER_COMPOSITION);
  console.log('📦 ТОНЕР');
  console.log('   Состав:', TONER_COMPOSITION);
  console.log(
    '   Разрешено в COSING:',
    ingredients.filter((i) => i.rating !== 'neutral').length,
    '/',
    ingredients.length
  );
  ingredients.forEach((i) => {
    const flag = i.rating === 'neutral' ? '⚪' : i.rating === 'good' ? '✅' : '⚠️';
    console.log(`      ${flag} ${i.name.padEnd(24)} | cat: ${i.category || '—'} | rating: ${i.rating} | fns: ${i.functions.slice(0, 3).join(', ')}`);
  });

  const result = analyzeToner({ ingredients, dbMap, profile });
  console.log('   ► Overall Score:', result.overallScore, '/100');
  console.log('   ► Dimensions:');
  result.dimensions.forEach((d) => {
    console.log(`      • ${d.name}: ${d.score}/100 (${d.impact})`);
  });
  console.log('   ► Verdict:', result.verdict.oneLiner);
  console.log('   ► Category:', result.verdict.category);
  console.log('   ► Red flags:', result.redFlags.length);
  result.redFlags.forEach((f) => console.log(`      ⚠️  [${f.severity}] ${f.message}`));
  console.log('');
}

// === CREAM ===
{
  const ingredients = buildIngredients(CREAM_COMPOSITION);
  console.log('📦 КРЕМ');
  console.log('   Состав:', CREAM_COMPOSITION);
  console.log(
    '   Разрешено в COSING:',
    ingredients.filter((i) => i.rating !== 'neutral').length,
    '/',
    ingredients.length
  );
  ingredients.forEach((i) => {
    const flag = i.rating === 'neutral' ? '⚪' : i.rating === 'good' ? '✅' : '⚠️';
    console.log(`      ${flag} ${i.name.padEnd(24)} | cat: ${i.category || '—'} | rating: ${i.rating} | fns: ${i.functions.slice(0, 3).join(', ')}`);
  });

  const result = analyzeCream({ ingredients, dbMap, profile });
  console.log('   ► Overall Score:', result.overallScore, '/100');
  console.log('   ► Dimensions:');
  result.dimensions.forEach((d) => {
    console.log(`      • ${d.name}: ${d.score}/100 (${d.impact})`);
  });
  console.log('   ► Verdict:', result.verdict.oneLiner);
  console.log('   ► Category:', result.verdict.category);
  console.log('   ► Red flags:', result.redFlags.length);
  result.redFlags.forEach((f) => console.log(`      ⚠️  [${f.severity}] ${f.message}`));
  console.log('');
}

console.log('╔══════════════════════════════════════════════════════════════╗');
console.log('║  ГОТОВО                                                      ║');
console.log('╚══════════════════════════════════════════════════════════════╝');
