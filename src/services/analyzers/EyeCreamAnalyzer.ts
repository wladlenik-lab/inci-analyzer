/**
 * Eye Cream Analyzer — специфичный анализатор для кремов для глаз
 *
 * Проверяет:
 * 1. Окулярную безопасность (отсутствие отдушек, эфирных масел)
 * 2. Наличие специфичных активов для глаз (кофеин, пептиды, ретинол)
 * 3. Мягкость формулы (pH, отсутствие раздражителей)
 * 4. Целевые проблемы (темные круги, отеки, морщины)
 * 5. Консистенция и текстура (не должна быть тяжелой)
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import {
  EyeCreamProfile,
  RedFlag,
  DetailedProductAnalysis,
  ProductDimension,
} from '../../types/productAnalysis';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { buildFaceVerdict, createFaceVerdictList } from './faceVerdictBuilder';
import { checkPregnancySafety } from './pregnancySafety';

// ═══════════════════════════════════════════════════════════════
//  КОНСТАНТЫ ДЛЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

// Запрещенные/нежелательные ингредиенты для области глаз
const OCULAR_UNSAFE = [
  { name: 'fragrance', reason: 'Allergen, can irritate eyes' },
  { name: 'parfum', reason: 'Allergen' },
  { name: 'essential oil', reason: 'Too strong for eye area' },
  { name: 'eucalyptus', reason: 'Stings eyes' },
  { name: 'menthol', reason: 'Stings eyes' },
  { name: 'peppermint', reason: 'Irritates eyes' },
  { name: 'camphor', reason: 'Toxic if near eyes' },
  { name: 'mica', reason: 'Can migrate into eyes' },
  { name: 'glitter', reason: 'Physical irritation risk' },
  { name: 'alcohol denat', reason: 'Dries and irritates' },
  { name: 'sd alcohol', reason: 'Dries and irritates' },
  { name: 'witch hazel', reason: 'Can be drying with alcohol' },
  { name: 'high % acids', reason: 'Too strong for thin eye skin' },
  { name: 'strong retinol', reason: 'Can irritate if not encapsulated' },
];

// Активы для темных кругов
const DARK_CIRCLE_ACTIVES = [
  { name: 'caffeine', strength: 'excellent', mechanism: 'vasoconstriction' },
  { name: 'coffee extract', strength: 'good', mechanism: 'vasoconstriction' },
  { name: 'green tea', strength: 'good', mechanism: 'antioxidant + vasoconstriction' },
  { name: 'camellia sinensis', strength: 'good', alias: 'green tea' },
  { name: 'vitamin k', strength: 'excellent', mechanism: 'blood clotting' },
  { name: 'niacinamide', strength: 'good', mechanism: 'brightening + barrier' },
  { name: 'vitamin c', strength: 'good', mechanism: 'brightening' },
  { name: 'ascorbyl glucoside', strength: 'good', mechanism: 'brightening' },
  { name: 'kojic acid', strength: 'moderate', mechanism: 'tyrosinase inhibition' },
  { name: 'arbutin', strength: 'moderate', mechanism: 'tyrosinase inhibition' },
  { name: 'licorice', strength: 'moderate', mechanism: 'brightening' },
  { name: 'glycyrrhiza glabra', strength: 'moderate', alias: 'licorice' },
];

// Активы для отеков
const PUFFINESS_ACTIVES = [
  { name: 'caffeine', strength: 'excellent', mechanism: 'diuretic effect' },
  { name: 'coffee extract', strength: 'good', mechanism: 'diuretic' },
  { name: 'escin', strength: 'excellent', mechanism: 'venous tone' },
  { name: 'horse chestnut', strength: 'excellent', mechanism: 'venous tone' },
  { name: 'aesculus hippocastanum', strength: 'excellent', alias: 'horse chestnut' },
  { name: 'hesperidin', strength: 'good', mechanism: 'lymphatic drainage' },
  { name: 'ruscogenin', strength: 'good', mechanism: 'microcirculation' },
  { name: "butcher's broom", strength: 'good', mechanism: 'microcirculation' },
  { name: 'ruscus aculeatus', strength: 'good', alias: "butcher's broom" },
  { name: 'peptides', strength: 'moderate', mechanism: 'firming' },
  { name: 'acetyl tetrapeptide-5', strength: 'excellent', mechanism: 'anti-edema' },
  { name: 'eyeliss', strength: 'excellent', mechanism: 'peptide complex for puffiness' },
];

// Активы для морщин/ anti-aging
const ANTI_AGING_EYE_ACTIVES = [
  { name: 'retinol', strength: 'excellent', caution: 'use low % or encapsulated' },
  { name: 'retinal', strength: 'excellent', caution: 'gentler than retinol' },
  {
    name: 'hydroxypinacolone retinoate',
    strength: 'excellent',
    alias: 'HPR',
    note: 'gentle retinoid',
  },
  { name: 'retinyl palmitate', strength: 'moderate', note: 'weak but gentle' },
  { name: 'peptides', strength: 'excellent', mechanism: 'collagen stimulation' },
  { name: 'matrixyl', strength: 'excellent', alias: 'palmitoyl pentapeptide-4' },
  { name: 'argireline', strength: 'good', mechanism: 'botox-like' },
  { name: 'acetyl hexapeptide-8', strength: 'good', alias: 'argireline' },
  { name: ' copper peptides', strength: 'excellent', mechanism: 'repair' },
  { name: 'ghk-cu', strength: 'excellent', alias: 'copper peptide' },
  { name: 'bakuchiol', strength: 'good', mechanism: 'retinol alternative' },
  { name: 'hyaluronic acid', strength: 'good', mechanism: 'hydration + plumping' },
  { name: 'sodium hyaluronate', strength: 'good', alias: 'hyaluronic acid' },
  { name: 'ceramide', strength: 'good', mechanism: 'barrier repair' },
];

// Увлажняющие агенты для области глаз
const EYE_AREA_HYDRATORS = [
  'hyaluronic acid',
  'sodium hyaluronate',
  'glycerin',
  'squalane',
  'panthenol',
  'beta-glucan',
  'allantoin',
  'bisabolol',
  'ceramide',
];

// Консистенция индикаторы (тяжелые = плохо для глаз)
const HEAVY_TEXTURE_INGREDIENTS = [
  'petrolatum',
  'mineral oil',
  'heavy wax',
  'beeswax',
  'candelilla wax',
  'high concentration oils',
  'coconut oil',
  'cocos nucifera',
  'shea butter in high %',
];

// ═══════════════════════════════════════════════════════════════
//  ИНТЕРФЕЙС ВХОДНЫХ ДАННЫХ
// ═══════════════════════════════════════════════════════════════

export interface EyeCreamAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
  targetConcerns?: ('dark_circles' | 'puffiness' | 'wrinkles' | 'dryness')[];
}

// ═══════════════════════════════════════════════════════════════
//  ГЛАВНАЯ ФУНКЦИЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

export function analyzeEyeCream(input: EyeCreamAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile } = input;

  // 1. Окулярная безопасность
  const ocularSafety = analyzeOcularSafety(ingredients);

  // 2. Анализ целевых активов
  const darkCircleAnalysis = analyzeDarkCircleActives(ingredients);
  const puffinessAnalysis = analyzePuffinessActives(ingredients);
  const antiAgingAnalysis = analyzeAntiAgingActives(ingredients);

  // 3. Увлажнение
  const hydrationAnalysis = analyzeEyeHydration(ingredients);

  // 4. Консистенция
  const textureAnalysis = analyzeEyeTexture(ingredients);

  const activeGentlenessScore = Math.min(
    100,
    50 +
      (antiAgingAnalysis.hasRetinoid ? -10 : 10) +
      (ingredients.some((i) => i.name.toLowerCase().includes('bisabolol')) ? 20 : 0),
  );
  const targetConcernsCoverage = Math.round(
    (darkCircleAnalysis.found.length > 0 ? 25 : 0) +
      (puffinessAnalysis.found.length > 0 ? 25 : 0) +
      (antiAgingAnalysis.found.length > 0 ? 25 : 0) +
      (hydrationAnalysis.hasHydrators ? 25 : 0),
  );

  // 6. Red flags
  const redFlags = collectEyeCreamRedFlags(
    ocularSafety,
    textureAnalysis,
    ingredients,
    profile,
    dbMap,
  );

  // 7. Общий score через единый manifest/scoring engine
  const { overallScore, weightsUsed } = calculateScoreFromManifest('eye_cream', 'default', [
    { id: 'ocularSafety', score: ocularSafety.score },
    { id: 'activeGentleness', score: activeGentlenessScore },
    { id: 'targetConcerns', score: targetConcernsCoverage },
    { id: 'hydration', score: hydrationAnalysis.score },
    { id: 'texture', score: textureAnalysis.score },
  ]);

  // 8. Измерения
  // В scoring engine пять измерений, и у каждого обязана быть своя строка на
  // экране: иначе полоски объясняют не весь балл. activeGentleness и hydration
  // раньше вообще не показывались (35 % оценки), а targetConcerns разнесён по
  // трём целевым полоскам — вес делится на три.
  const concernWeight = (weightsUsed.targetConcerns ?? 0) / 3;
  const dimensions: ProductDimension[] = [
    {
      id: 'ocular_safety',
      name: 'Окулярная безопасность',
      score: ocularSafety.score,
      maxScore: 100,
      description: ocularSafety.summary,
      impact: ocularSafety.isSafe ? 'positive' : 'negative',
      weight: weightsUsed.ocularSafety,
    },
    {
      id: 'active_gentleness',
      name: 'Мягкость активов',
      score: activeGentlenessScore,
      maxScore: 100,
      description: antiAgingAnalysis.hasRetinoid
        ? 'Есть ретиноид — следите за переносимостью'
        : activeGentlenessScore >= 60
          ? 'Формула мягкая для зоны вокруг глаз'
          : 'Средняя мягкость формулы',
      impact: activeGentlenessScore >= 60 ? 'positive' : 'neutral',
      weight: weightsUsed.activeGentleness,
    },
    {
      id: 'dark_circle_treatment',
      name: 'Лечение темных кругов',
      score: darkCircleAnalysis.score,
      maxScore: 100,
      description:
        darkCircleAnalysis.found.length > 0
          ? `${darkCircleAnalysis.found.length} активов: ${darkCircleAnalysis.found.slice(0, 2).join(', ')}`
          : 'Нет специфичных активов',
      impact: darkCircleAnalysis.score > 50 ? 'positive' : 'neutral',
      weight: concernWeight,
    },
    {
      id: 'puffiness_reduction',
      name: 'Уменьшение отеков',
      score: puffinessAnalysis.score,
      maxScore: 100,
      description:
        puffinessAnalysis.found.length > 0
          ? `${puffinessAnalysis.found.length} активов: ${puffinessAnalysis.found.slice(0, 2).join(', ')}`
          : 'Нет специфичных активов',
      impact: puffinessAnalysis.score > 50 ? 'positive' : 'neutral',
      weight: concernWeight,
    },
    {
      id: 'anti_aging',
      name: 'Антивозрастной уход',
      score: antiAgingAnalysis.score,
      maxScore: 100,
      description:
        antiAgingAnalysis.found.length > 0
          ? `${antiAgingAnalysis.found.length} активов: ${antiAgingAnalysis.found.slice(0, 2).join(', ')}`
          : 'Нет антивозрастных активов',
      impact: antiAgingAnalysis.score > 50 ? 'positive' : 'neutral',
      weight: concernWeight,
    },
    {
      id: 'hydration_support',
      name: 'Поддержка увлажнения',
      score: hydrationAnalysis.score,
      maxScore: 100,
      description: hydrationAnalysis.hasHydrators
        ? `${hydrationAnalysis.hydratorCount} увлажняющих агентов`
        : 'Без увлажнителей',
      impact: hydrationAnalysis.score > 50 ? 'positive' : 'neutral',
      weight: weightsUsed.hydration,
    },
    {
      id: 'texture_suitability',
      name: 'Текстура для глаз',
      score: textureAnalysis.score,
      maxScore: 100,
      description: textureAnalysis.isAppropriate
        ? 'Легкая текстура подходит для глаз'
        : 'Тяжелая текстура может создавать отеки',
      impact: textureAnalysis.isAppropriate ? 'positive' : 'negative',
      weight: weightsUsed.texture,
    },
  ];

  // 9. Формируем профиль
  const typeSpecificProfile: EyeCreamProfile = {
    ocularSafety: {
      fragranceFree: !ingredients.some((i) =>
        ['fragrance', 'parfum', 'perfume'].some((f) => i.name.toLowerCase().includes(f)),
      ),
      essentialOilFree: !ingredients.some((i) =>
        ['essential oil', 'eucalyptus', 'peppermint', 'menthol'].some((e) =>
          i.name.toLowerCase().includes(e),
        ),
      ),
      harshActivesFree: !ingredients.some((i) =>
        ['high concentration acids', 'strong retinol'].some((h) =>
          i.name.toLowerCase().includes(h),
        ),
      ),
      score: ocularSafety.score,
    },
    activeGentleness: {
      retinolEncapsulated: ingredients.some(
        (i) =>
          i.name.toLowerCase().includes('retinol') && i.name.toLowerCase().includes('encapsulated'),
      ),
      acidFree: !ingredients.some((i) =>
        ['glycolic', 'salicylic', 'lactic'].some((a) => i.name.toLowerCase().includes(a)),
      ),
      gentleActivesFound: ingredients
        .filter((i) =>
          ['bisabolol', 'allantoin', 'panthenol', 'caffeine'].some((g) =>
            i.name.toLowerCase().includes(g),
          ),
        )
        .map((i) => i.name),
      score: activeGentlenessScore,
    },
    targetConcerns: {
      darkCircles: darkCircleAnalysis.found,
      puffiness: puffinessAnalysis.found,
      fineLines: antiAgingAnalysis.found.filter((a) =>
        ['retinol', 'peptide', 'matrixyl', 'argireline'].some((p) => a.toLowerCase().includes(p)),
      ),
      coverage: targetConcernsCoverage,
    },
  };

  // 10. Вердикт
  const verdict = generateEyeCreamVerdict(
    ocularSafety,
    darkCircleAnalysis,
    puffinessAnalysis,
    antiAgingAnalysis,
    textureAnalysis,
  );

  // 11. Рекомендации
  const nextSteps = generateEyeCreamRecommendations(
    ocularSafety,
    darkCircleAnalysis,
    puffinessAnalysis,
    antiAgingAnalysis,
    textureAnalysis,
    profile,
  );

  return {
    productType: 'eye_cream',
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

function analyzeOcularSafety(ingredients: Ingredient[]): {
  score: number;
  isSafe: boolean;
  unsafeFound: string[];
  summary: string;
} {
  const unsafeFound: string[] = [];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    for (const unsafe of OCULAR_UNSAFE) {
      if (name.includes(unsafe.name)) {
        unsafeFound.push(`${ing.name} (${unsafe.reason})`);
      }
    }
  }

  const isSafe = unsafeFound.length === 0;
  let score = 100;
  score -= unsafeFound.length * 20;
  score = Math.max(0, score);

  const summary = isSafe
    ? 'Безопасно для области глаз — нет раздражителей'
    : `${unsafeFound.length} потенциальных раздражителя для глаз`;

  return { score, isSafe, unsafeFound, summary };
}

function analyzeDarkCircleActives(ingredients: Ingredient[]): {
  found: string[];
  score: number;
  hasCaffeine: boolean;
} {
  const found: string[] = [];
  let hasCaffeine = false;

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    for (const active of DARK_CIRCLE_ACTIVES) {
      if (name.includes(active.name) || (active.alias && name.includes(active.alias))) {
        found.push(active.name);
        if (active.name === 'caffeine') hasCaffeine = true;
      }
    }
  }

  // Удаляем дубликаты
  const uniqueFound = [...new Set(found)];

  let score = 30; // база
  score += uniqueFound.length * 15;
  if (hasCaffeine) score += 20; // Кофеин — лучший для темных кругов
  score = Math.min(100, score);

  return { found: uniqueFound, score, hasCaffeine };
}

function analyzePuffinessActives(ingredients: Ingredient[]): {
  found: string[];
  score: number;
  hasCaffeine: boolean;
} {
  const found: string[] = [];
  let hasCaffeine = false;

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    for (const active of PUFFINESS_ACTIVES) {
      if (name.includes(active.name) || (active.alias && name.includes(active.alias))) {
        found.push(active.name);
        if (active.name === 'caffeine') hasCaffeine = true;
      }
    }
  }

  const uniqueFound = [...new Set(found)];

  let score = 30;
  score += uniqueFound.length * 15;
  if (hasCaffeine) score += 20;
  score = Math.min(100, score);

  return { found: uniqueFound, score, hasCaffeine };
}

function analyzeAntiAgingActives(ingredients: Ingredient[]): {
  found: string[];
  score: number;
  hasRetinoid: boolean;
  hasPeptide: boolean;
} {
  const found: string[] = [];
  let hasRetinoid = false;
  let hasPeptide = false;

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    for (const active of ANTI_AGING_EYE_ACTIVES) {
      if (name.includes(active.name) || (active.alias && name.includes(active.alias))) {
        found.push(active.name);
        if (
          active.name.includes('retinol') ||
          active.name.includes('retinal') ||
          active.name.includes('retinoate')
        ) {
          hasRetinoid = true;
        }
        if (
          active.name.includes('peptide') ||
          active.name.includes('matrixyl') ||
          active.name.includes('argireline')
        ) {
          hasPeptide = true;
        }
      }
    }
  }

  const uniqueFound = [...new Set(found)];

  let score = 30;
  score += uniqueFound.length * 15;
  if (hasRetinoid) score += 20;
  if (hasPeptide) score += 15;
  score = Math.min(100, score);

  return { found: uniqueFound, score, hasRetinoid, hasPeptide };
}

function analyzeEyeHydration(ingredients: Ingredient[]): {
  hasHydrators: boolean;
  hydratorCount: number;
  score: number;
} {
  const found = ingredients.filter((ing) =>
    EYE_AREA_HYDRATORS.some((h) => ing.name.toLowerCase().includes(h)),
  );

  return {
    hasHydrators: found.length > 0,
    hydratorCount: found.length,
    score: Math.min(100, 30 + found.length * 10),
  };
}

function analyzeEyeTexture(ingredients: Ingredient[]): {
  isAppropriate: boolean;
  heavyFound: string[];
  score: number;
} {
  const heavyFound: string[] = [];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    for (const heavy of HEAVY_TEXTURE_INGREDIENTS) {
      if (name.includes(heavy)) {
        heavyFound.push(ing.name);
      }
    }
  }

  // Проверяем концентрацию по позиции
  const heavyInFirst10 = ingredients
    .filter((ing) => ing.position < 10)
    .filter((ing) =>
      HEAVY_TEXTURE_INGREDIENTS.some((h) => ing.name.toLowerCase().includes(h)),
    ).length;

  const isAppropriate = heavyInFirst10 < 2;

  let score = 100;
  score -= heavyInFirst10 * 25;
  score = Math.max(0, score);

  return { isAppropriate, heavyFound, score };
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function collectEyeCreamRedFlags(
  ocularSafety: ReturnType<typeof analyzeOcularSafety>,
  textureAnalysis: ReturnType<typeof analyzeEyeTexture>,
  ingredients: Ingredient[],
  profile: UserProfile,
  dbMap: Map<string, IngredientDBEntry>,
): RedFlag[] {
  const flags: RedFlag[] = [];

  // Опасные для глаз ингредиенты
  if (!ocularSafety.isSafe) {
    const critical = ocularSafety.unsafeFound.filter(
      (u) => u.includes('camphor') || u.includes('menthol'),
    );
    if (critical.length > 0) {
      flags.push({
        id: 'critical_ocular_unsafe',
        severity: 'critical',
        message: `Критически небезопасно для глаз: ${critical[0]}`,
        recommendation: 'НЕ используйте в области глаз. Может вызовать серьезное раздражение.',
      });
    } else {
      flags.push({
        id: 'ocular_unsafe',
        severity: 'warning',
        message: `${ocularSafety.unsafeFound.length} раздражителя для глаз`,
        recommendation: 'Замените на безопасные альтернативы (без отдушек и эфирных масел)',
      });
    }
  }

  // Тяжелая текстура
  if (!textureAnalysis.isAppropriate) {
    flags.push({
      id: 'heavy_texture',
      severity: 'warning',
      message: 'Тяжелая текстура может усиливать отеки',
      recommendation: 'Для области глаз используйте гелевые или легкие кремовые текстуры',
    });
  }

  // Сильный ретинол без оболочки
  const hasStrongRetinol = ingredients.some(
    (ing) => ing.name.toLowerCase().includes('retinol') && ing.position < 5,
  );
  if (hasStrongRetinol && !ingredients.some((i) => i.name.toLowerCase().includes('encapsulated'))) {
    flags.push({
      id: 'strong_retinol',
      severity: 'warning',
      message: 'Сильный ретинол может раздражать тонкую кожу глаз',
      recommendation: 'Используйте инкапсулированный ретинол или ретинал (мягче)',
    });
  }

  // Нет активов вообще
  const hasAnyActives = ingredients.some((ing) =>
    [...DARK_CIRCLE_ACTIVES, ...PUFFINESS_ACTIVES, ...ANTI_AGING_EYE_ACTIVES].some((a) =>
      ing.name.toLowerCase().includes(a.name),
    ),
  );
  if (!hasAnyActives) {
    flags.push({
      id: 'no_actives',
      severity: 'info',
      message: 'Нет специфичных активов для области глаз',
      recommendation: 'Это просто увлажняющий крем. Для эффекта добавьте кофеин или пептиды.',
    });
  }

  // Pregnancy safety
  if (profile.pregnancy) {
    const pregnancyFlags = checkPregnancySafety({ ingredients, profile, dbMap });
    flags.push(...pregnancyFlags);
  }

  return flags;
}

// ═══════════════════════════════════════════════════════════════
//  ВЕРДИКТ
// ═══════════════════════════════════════════════════════════════

function generateEyeCreamVerdict(
  ocularSafety: ReturnType<typeof analyzeOcularSafety>,
  darkCircleAnalysis: ReturnType<typeof analyzeDarkCircleActives>,
  puffinessAnalysis: ReturnType<typeof analyzePuffinessActives>,
  antiAgingAnalysis: ReturnType<typeof analyzeAntiAgingActives>,
  textureAnalysis: ReturnType<typeof analyzeEyeTexture>,
): DetailedProductAnalysis['verdict'] {
  const hasDarkCircleTreatment = darkCircleAnalysis.found.length > 0;
  const hasPuffinessTreatment = puffinessAnalysis.found.length > 0;
  const hasAntiAging = antiAgingAnalysis.found.length > 0;

  let category: string;
  let oneLiner: string;

  if (!ocularSafety.isSafe) {
    category = 'Небезопасно для глаз';
    oneLiner = 'Содержит раздражители — не используйте в области глаз';
  } else if (hasDarkCircleTreatment && hasPuffinessTreatment && hasAntiAging) {
    category = 'Премиальный eye cream';
    oneLiner = 'Комплексный уход: темные круги + отеки + морщины';
  } else if (hasDarkCircleTreatment || hasPuffinessTreatment) {
    category = 'Целевой eye cream';
    oneLiner = hasDarkCircleTreatment ? 'Фокус на темные круги' : 'Фокус на отеки';
  } else if (hasAntiAging) {
    category = 'Антивозрастной eye cream';
    oneLiner = 'Пептиды и ретиноиды против морщин';
  } else {
    category = 'Базовый увлажняющий';
    oneLiner = 'Увлажнение без специфичных активов';
  }

  const parts = createFaceVerdictList()
    .addWhen(ocularSafety.isSafe, 'Безопасная формула для глаз.')
    .addWhen(darkCircleAnalysis.hasCaffeine, 'Кофеин улучшает микроциркуляцию.')
    .addWhen(antiAgingAnalysis.hasPeptide, 'Пептиды стимулируют коллаген.')
    .addWhen(
      antiAgingAnalysis.found.length === 0,
      'Anti-age активов нет: для работы против морщин ищите в составе пептиды или ретинол.',
    )
    .addWhen(!textureAnalysis.isAppropriate, 'Тяжелая текстура может давать отеки.');
  const bestFor = createFaceVerdictList()
    .addWhen(hasDarkCircleTreatment, 'Темные круги')
    .addWhen(hasPuffinessTreatment, 'Утренние отеки')
    .addWhen(hasAntiAging, 'Морщины и профилактика')
    .addWhen(
      !hasDarkCircleTreatment && !hasPuffinessTreatment && !hasAntiAging,
      'Базовое увлажнение',
    );
  const avoidIf = createFaceVerdictList()
    .addWhen(!ocularSafety.isSafe, 'ВСЕ — небезопасно для глаз')
    .addWhen(!textureAnalysis.isAppropriate, 'Склонность к отекам')
    .addWhen(antiAgingAnalysis.hasRetinoid, 'Беременность (ретиноиды)');

  return buildFaceVerdict({
    scenario: { category, oneLiner },
    parts: parts.toArray(),
    fallbackDetailedExplanation: 'Крем для области вокруг глаз.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
  });
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateEyeCreamRecommendations(
  ocularSafety: ReturnType<typeof analyzeOcularSafety>,
  darkCircleAnalysis: ReturnType<typeof analyzeDarkCircleActives>,
  puffinessAnalysis: ReturnType<typeof analyzePuffinessActives>,
  antiAgingAnalysis: ReturnType<typeof analyzeAntiAgingActives>,
  textureAnalysis: ReturnType<typeof analyzeEyeTexture>,
  _profile: UserProfile,
): string[] {
  const recs: string[] = [];

  // Базовые рекомендации
  recs.push('Наносите безымянным пальцем (минимальное давление)');
  recs.push('Наносите на orbital bone (косточка), не на веко');
  recs.push('Делайте легкие постукивающие движения');

  // Частота
  if (antiAgingAnalysis.hasRetinoid) {
    recs.push('Начните с 2-3 раз в неделю, постепенно увеличивая');
  } else {
    recs.push('Можно использовать утром и вечером');
  }

  // Кофеин
  if (puffinessAnalysis.hasCaffeine || darkCircleAnalysis.hasCaffeine) {
    recs.push('Кофеин лучше работает утром (освежает)');
    recs.push('Храните в холодильнике для усиления эффекта против отеков');
  }

  // Ретинол
  if (antiAgingAnalysis.hasRetinoid) {
    recs.push('Ретинол ТОЛЬКО на ночь (фоточувствительность)');
    recs.push('Обязательно SPF днем — кожа вокруг глаз тонкая');
  }

  // Текстура
  if (!textureAnalysis.isAppropriate) {
    recs.push('⚠️ Тяжелая текстура — наносите очень малое количество');
  }

  // Способ применения
  if (darkCircleAnalysis.found.length > 0 || puffinessAnalysis.found.length > 0) {
    recs.push('Для лучшего результата: наносите за 10-15 минут до сна (дает впитаться)');
  }

  return recs;
}

// Экспорты
export { DARK_CIRCLE_ACTIVES, PUFFINESS_ACTIVES, ANTI_AGING_EYE_ACTIVES, OCULAR_UNSAFE };
