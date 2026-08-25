/**
 * calibrate-real-products.ts — Фаза 14, шаг 14-4.
 *
 * Прогоняет РЕАЛЬНЫЕ составы (InciDecoder/официальные страницы брендов,
 * источники зафиксированы в docs/calibration-2026-08.md) через
 * analyzeProductLocally и печатает калибровочную таблицу: score, вердикт,
 * беременность, комедогенность, активы, предупреждения, неизвестные INCI.
 *
 * Запуск: npx tsx scripts/calibrate-real-products.ts
 */

import { UserProfile } from '../src/types';
import { analyzeProductLocally } from '../src/services/localAnalysisService';
import { resolveIngredientsByNamesSync } from '../src/services/ingredientDbService';
import { normalizeIngredientName } from '../src/data/ingestRegistry';
import { computeUniversalOverallScoreBreakdown } from '../src/services/scoring/universalScore';

const profile: UserProfile = {
  id: 'calibration',
  skinType: 'combination',
  sensitivity: 'medium',
  concerns: ['hydration'],
  hairType: 'straight',
  scalpType: 'normal',
  subscriptionTier: 'free',
  onboardingCompleted: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'system',
} as UserProfile;

interface CalProduct {
  brand: string;
  name: string;
  purpose: string;
  productType: string;
  productTypeRu: string;
  source: string;
  inci: string;
}

const PRODUCTS: CalProduct[] = [
  {
    brand: 'Bioderma',
    name: 'Sensibio H2O',
    purpose: 'мицеллярная вода: умывалка/тонер для увлажнения',
    productType: 'cleanser',
    productTypeRu: 'Мицеллярная вода',
    source: 'incidecoder.com/products/bioderma-sensibio-h2o',
    inci: 'Aqua/Water/Eau, PEG-6 Caprylic/Capric Glycerides, Fructooligosaccharides, Mannitol, Xylitol, Rhamnose, Cucumis Sativus (Cucumber) Fruit Extract, Propylene Glycol, Cetrimonium Bromide, Disodium EDTA',
  },
  {
    brand: 'Bioderma',
    name: 'Hydrabio Serum',
    purpose: 'увлажняющая сыворотка',
    productType: 'serum',
    productTypeRu: 'Увлажняющая сыворотка',
    source: 'incidecoder.com/products/bioderma-hydrabio-serum',
    inci: 'Aqua/Water/Eau, Glycerin, Xylitol, Sodium Polyacrylate, Dimethicone, Cyclopentasiloxane, Trideceth-6, Disodium EDTA, Niacinamide, PEG/PPG-18/18 Dimethicone, Fructooligosaccharides, Mannitol, Sodium Hyaluronate, Hexyldecanol, Caprylic/Capric Triglyceride, Rhamnose, Laminaria Ochroleuca Extract, Pyrus Malus (Apple) Seed Extract, Brassica Campestris (Rapeseed) Sterols, Tocopherol, Chlorphenesin, Phenoxyethanol, Fragrance (Parfum)',
  },
  {
    brand: "A'pieu",
    name: 'Cicative Boosting Toner',
    purpose: 'увлажняющий/успокаивающий тонер',
    productType: 'toner',
    productTypeRu: 'Увлажняющий тонер',
    source: 'incidecoder.com/products/apieu-cicative-boosting-toner (порядок части ингредиентов приблизительный: источник публикует алфавитный список)',
    inci: 'Water, Butylene Glycol, Dipropylene Glycol, Propanediol, Glycereth-26, Betaine, Niacinamide, Mineral Water, Hexanediol, Hexylglycerin, PPG-20 Methyl Glucose Ether, Ocimum Basilicum (Basil) Leaf Extract, Calcium Chloride, Magnesium Aspartate, Copper Gluconate, Zinc Gluconate, Adenosine, Diethylene Glycol, Disodium EDTA, Tromethamine, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Xanthan Gum, Phenoxyethanol',
  },
  {
    brand: 'Bioderma',
    name: 'Sébium Sensitive',
    purpose: 'крем против акне, успокаивающий',
    productType: 'cream',
    productTypeRu: 'Крем для проблемной кожи',
    source: 'incidecoder.com/products/bioderma-sebium-sensitive + bioderma.co.uk (официальный порядок)',
    inci: 'Aqua/Water/Eau, Glycerin, Methyl Methacrylate Crosspolymer, Dipropylene Glycol, Zinc Gluconate, Coco-Caprylate/Caprate, Vinyl Dimethicone/Methicone Silsesquioxane Crosspolymer, Caprylic/Capric Triglyceride, Arachidyl Alcohol, Behenyl Alcohol, Polyacrylate Crosspolymer-6, Sodium Polyacrylate, Glycyrrhetinic Acid, Propylene Glycol, Arachidyl Glucoside, Bakuchiol, Laminaria Ochroleuca Extract, Mannitol, Xylitol, Sodium Metabisulfite, Rhamnose, Ginkgo Biloba Leaf Extract, Tocopherol, Fructooligosaccharides, Fragrance (Parfum)',
  },
];

async function main() {
  for (const p of PRODUCTS) {
    console.log('\n════════════════════════════════════════════════════════════');
    console.log(`${p.brand} ${p.name} — ${p.purpose}`);
    console.log(`Источник: ${p.source}`);
    const r = await analyzeProductLocally(p.inci, p.productType, p.productTypeRu, profile);
    console.log(`Score: ${r.overallScore}/10 · Вердикт: ${r.algorithmVerdict}`);
    const dbMap = resolveIngredientsByNamesSync(r.ingredients.map((i) => i.name));
    const bd = computeUniversalOverallScoreBreakdown(r.ingredients, dbMap);
    console.log(`Universal ${bd.score}/100 · parts: ${JSON.stringify(bd.parts)}${bd.notes.length ? ` · notes: ${bd.notes.join('; ')}` : ''}`);
    const conf = (r as any).analysisConfidence;
    console.log(`Confidence: ${conf?.level ?? '?'} (${conf?.score ?? '?'})`);
    console.log(`Беременность: ${r.pregnancySafety}${r.pregnancyUnsafeIngredients?.length ? ' · unsafe: ' + r.pregnancyUnsafeIngredients.join(', ') : ''}${r.pregnancyUnknownIngredients?.length ? ' · unknown: ' + r.pregnancyUnknownIngredients.join(', ') : ''}`);
    const entry = (name: string) => dbMap.get(normalizeIngredientName(name));
    const com = r.ingredients.filter((i) => (entry(i.name)?.comedogenic ?? 0) >= 3);
    console.log(`Комедогенные (≥3): ${com.length ? com.map((i) => `${i.name}(${entry(i.name)?.comedogenic})`).join(', ') : 'нет'}`);
    const actives = r.ingredients.filter((i) => i.rating !== 'unknown' && entry(i.name)?.category === 'active');
    console.log(`Активы: ${actives.length ? actives.map((i) => i.name).join(', ') : 'нет'}`);
    const unknown = r.ingredients.filter((i) => i.rating === 'unknown');
    console.log(`Неизвестные базе: ${unknown.length ? unknown.map((i) => i.name).join(', ') : 'нет'}`);
    for (const w of r.warnings ?? []) {
      console.log(`⚠️ ${typeof w === 'string' ? w : (w as any).message ?? JSON.stringify(w)}`);
    }
  }
  console.log('\n════════════════════════════════════════════════════════════');
}

main().catch((e) => {
  console.error('Fatal:', e);
  process.exit(1);
});
