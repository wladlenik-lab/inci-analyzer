/**
 * Essence/Ampoule Analyzer — специфичный анализатор для эссенций и ампул
 *
 * Проверяет:
 * 1. Ферментацию (galactomyces, bifida, saccharomyces)
 * 2. Легкость текстуры (не окклюзивные)
 * 3. Концентрацию активов
 * 4. Пенетрацию (проникновение)
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import {
  LightweightActiveProfile,
  RedFlag,
  DetailedProductAnalysis,
  ProductDimension,
} from '../../types/productAnalysis';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { buildFaceVerdict, createFaceVerdictList } from './faceVerdictBuilder';

// ═══════════════════════════════════════════════════════════════
//  КОНСТАНТЫ
// ═══════════════════════════════════════════════════════════════

// Ферментированные компоненты
const FERMENTED_INGREDIENTS = [
  { name: 'galactomyces ferment filtrate', type: 'yeast', benefits: ['brightening', 'texture'] },
  { name: 'bifida ferment lysate', type: 'bacteria', benefits: ['barrier', 'anti-aging'] },
  { name: 'saccharomyces ferment', type: 'yeast', benefits: ['moisture', 'radiance'] },
  { name: 'lactobacillus ferment', type: 'bacteria', benefits: ['soothing', 'barrier'] },
  { name: 'rice ferment', type: 'grain', benefits: ['brightening', 'moisture'] },
  { name: 'soybean ferment', type: 'legume', benefits: ['anti-aging', 'moisture'] },
];

// Активы для эссенций (водорастворимые)
const ESSENCE_ACTIVES = [
  'niacinamide',
  'vitamin c',
  'hyaluronic acid',
  'centella asiatica',
  'panthenol',
  'allantoin',
  'beta-glucan',
  'peptide',
  'adenosine',
];

// Penetration enhancers
const PENETRATION_BOOSTERS = [
  'propylene glycol',
  'butylene glycol',
  'ethylhexylglycerin',
  'lecithin',
  'phospholipid',
  'dimethyl isosorbide',
];

// Нежелательные для эссенций (тяжелые)
const HEAVY_UNWANTED = ['mineral oil', 'petrolatum', 'heavy silicone', 'wax', 'butter'];

// ═══════════════════════════════════════════════════════════════
//  ИНТЕРФЕЙС
// ═══════════════════════════════════════════════════════════════

export interface EssenceAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

// ═══════════════════════════════════════════════════════════════
//  ГЛАВНАЯ ФУНКЦИЯ
// ═══════════════════════════════════════════════════════════════

export function analyzeEssence(input: EssenceAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile, productName } = input;

  // 1. Анализ ферментации
  const fermentationAnalysis = analyzeFermentation(ingredients);

  // 2. Анализ активов
  const activesAnalysis = analyzeEssenceActives(ingredients);

  // 3. Пенетрация
  const penetrationAnalysis = analyzePenetration(ingredients);

  // 4. Текстура
  const textureAnalysis = analyzeEssenceTexture(ingredients);

  // 5. Red flags
  const redFlags = collectEssenceRedFlags(textureAnalysis, ingredients);

  // 6. Измерения
  const dimensions: ProductDimension[] = [
    {
      id: 'fermentation_quality',
      name: 'Качество ферментации',
      score: fermentationAnalysis.score,
      maxScore: 100,
      description:
        fermentationAnalysis.found.length > 0
          ? `${fermentationAnalysis.found.length} ферментов: ${fermentationAnalysis.found.join(', ')}`
          : 'Нет ферментированных компонентов',
      impact: fermentationAnalysis.score > 50 ? 'positive' : 'neutral',
    },
    {
      id: 'active_concentration',
      name: 'Концентрация активов',
      score: activesAnalysis.score,
      maxScore: 100,
      description:
        activesAnalysis.found.length > 0
          ? `${activesAnalysis.found.length} активов высокой концентрации`
          : 'Базовая формула',
      impact: activesAnalysis.score > 60 ? 'positive' : 'neutral',
    },
    {
      id: 'penetration_boost',
      name: 'Усиление проникновения',
      score: penetrationAnalysis.score,
      maxScore: 100,
      description: penetrationAnalysis.hasBoosters
        ? 'Усилители пенетрации присутствуют'
        : 'Стандартное проникновение',
      impact: penetrationAnalysis.hasBoosters ? 'positive' : 'neutral',
    },
    {
      id: 'texture_lightness',
      name: 'Легкость текстуры',
      score: textureAnalysis.score,
      maxScore: 100,
      description: textureAnalysis.isLight
        ? 'Водянистая, быстро впитывается'
        : textureAnalysis.hasHeavy
          ? 'Есть тяжелые компоненты'
          : 'Средняя легкость',
      impact: textureAnalysis.isLight
        ? 'positive'
        : textureAnalysis.hasHeavy
          ? 'negative'
          : 'neutral',
    },
  ];

  // 7. Общий score через единый manifest/scoring engine
  const { overallScore } = calculateScoreFromManifest('essence', 'default', [
    { id: 'fermentation', score: fermentationAnalysis.score },
    { id: 'actives', score: activesAnalysis.score },
    { id: 'penetration', score: penetrationAnalysis.score },
    { id: 'texture', score: textureAnalysis.score },
  ]);

  // 8. Профиль
  const typeSpecificProfile: LightweightActiveProfile = {
    fermentationQuality: {
      fermentedIngredients: fermentationAnalysis.found,
      score: fermentationAnalysis.score,
    },
    layeringCompatibility: {
      texture: textureAnalysis.isLight ? 'watery' : textureAnalysis.hasHeavy ? 'milky' : 'viscous',
      layersWell: !textureAnalysis.hasHeavy,
      score: textureAnalysis.score,
    },
    penetrationEnhancement: {
      enhancesAbsorptionOf: penetrationAnalysis.boosters,
      score: penetrationAnalysis.score,
    },
  };

  // 9. Вердикт
  const verdict = generateEssenceVerdict(fermentationAnalysis, activesAnalysis, textureAnalysis);

  // 10. Рекомендации
  const nextSteps = generateEssenceRecommendations(
    fermentationAnalysis,
    penetrationAnalysis,
    profile,
  );

  return {
    productType: 'essence',
    overallScore,
    dimensions,
    redFlags,
    typeSpecificProfile,
    verdict,
    nextSteps,
  };
}

// ═══════════════════════════════════════════════════════════════
//  АНАЛИЗАТОРЫ
// ═══════════════════════════════════════════════════════════════

function analyzeFermentation(ingredients: Ingredient[]) {
  const found: string[] = [];
  let depth = 0;

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    for (const ferment of FERMENTED_INGREDIENTS) {
      if (name.includes(ferment.name)) {
        found.push(ferment.name);
        depth++;
      }
    }
  }

  return {
    found,
    depth: depth > 2 ? 'deep' : depth > 0 ? 'moderate' : 'none',
    score: Math.min(100, found.length * 25),
  };
}

function analyzeEssenceActives(ingredients: Ingredient[]) {
  const found: string[] = [];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (ESSENCE_ACTIVES.some((a) => name.includes(a))) {
      found.push(ing.name);
    }
  }

  return {
    found,
    score: Math.min(100, 30 + found.length * 10),
  };
}

function analyzePenetration(ingredients: Ingredient[]) {
  const boosters: string[] = [];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (PENETRATION_BOOSTERS.some((p) => name.includes(p))) {
      boosters.push(ing.name);
    }
  }

  return {
    hasBoosters: boosters.length > 0,
    boosters,
    score: Math.min(100, 50 + boosters.length * 15),
  };
}

function analyzeEssenceTexture(ingredients: Ingredient[]) {
  let hasHeavy = false;
  let lightIndicators = 0;

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();

    if (HEAVY_UNWANTED.some((h) => name.includes(h))) {
      hasHeavy = true;
    }
    if (['water', 'aqua', 'extract', 'ferment'].some((l) => name.includes(l))) {
      lightIndicators++;
    }
  }

  return {
    hasHeavy,
    isLight: !hasHeavy && lightIndicators > 3,
    score: hasHeavy ? 40 : lightIndicators > 3 ? 90 : 70,
  };
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function collectEssenceRedFlags(
  textureAnalysis: ReturnType<typeof analyzeEssenceTexture>,
  _ingredients: Ingredient[],
): RedFlag[] {
  const flags: RedFlag[] = [];

  if (textureAnalysis.hasHeavy) {
    flags.push({
      id: 'heavy_in_essence',
      severity: 'warning',
      message: 'Тяжелые компоненты в эссенции',
      recommendation: 'Эссенции должны быть легкими. Перенесите тяжелые компоненты в крем.',
    });
  }

  return flags;
}

// ═══════════════════════════════════════════════════════════════
//  ВЕРДИКТ
// ═══════════════════════════════════════════════════════════════

function generateEssenceVerdict(
  fermentationAnalysis: ReturnType<typeof analyzeFermentation>,
  activesAnalysis: ReturnType<typeof analyzeEssenceActives>,
  textureAnalysis: ReturnType<typeof analyzeEssenceTexture>,
): DetailedProductAnalysis['verdict'] {
  let category: string;
  let oneLiner: string;

  if (fermentationAnalysis.found.length >= 2) {
    category = 'Ферментированная эссенция';
    oneLiner = 'Богата ферментами для сияния и текстуры';
  } else if (activesAnalysis.found.length >= 3) {
    category = 'Активная эссенция';
    oneLiner = 'Высокая концентрация водорастворимых активов';
  } else {
    category = 'Базовая эссенция';
    oneLiner = 'Увлажнение и подготовка кожи';
  }

  const bestFor = createFaceVerdictList('Все типы кожи')
    .addWhen(fermentationAnalysis.found.length > 0, 'Тусклая кожа (сияние)')
    .addWhen(activesAnalysis.found.length > 2, 'Целевой уход');
  const avoidIf = createFaceVerdictList().addWhen(
    textureAnalysis.hasHeavy,
    'Для layering (тяжелая)',
  );

  return buildFaceVerdict({
    scenario: { category, oneLiner },
    fallbackDetailedExplanation: 'Эссенция для увлажнения и подготовки кожи.',
    detailSuffix: `Эссенция с ${activesAnalysis.found.length} активами и ${fermentationAnalysis.found.length} ферментами.`,
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
    defaultBestFor: ['Все типы кожи'],
  });
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateEssenceRecommendations(
  fermentationAnalysis: ReturnType<typeof analyzeFermentation>,
  penetrationAnalysis: ReturnType<typeof analyzePenetration>,
  _profile: UserProfile,
): string[] {
  const recs: string[] = [];

  recs.push('Наносите на влажную кожу после тонера');
  recs.push('Дайте впитаться 1-2 минуты перед следующим продуктом');
  recs.push('Можно наносить в несколько слоев (7-skin method)');

  if (fermentationAnalysis.found.length > 0) {
    recs.push('Ферменты работают лучше на кислотном pH (используйте после тонера)');
  }

  if (penetrationAnalysis.hasBoosters) {
    recs.push('Усилители пенетрации помогут следующим продуктам работать лучше');
  }

  return recs;
}

export { FERMENTED_INGREDIENTS, ESSENCE_ACTIVES };
