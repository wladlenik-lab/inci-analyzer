/**
 * Mask Analyzer — специфичный анализатор для масок
 *
 * Проверяет:
 * 1. Тип маски (sleeping, wash-off clay, wash-off rinse, sheet)
 * 2. Интенсивность/концентрацию активов
 * 3. Окклюзивный эффект (для sleeping масок)
 * 4. Риск раздражения (высокие концентрации)
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import {
  MaskProfile,
  RedFlag,
  DetailedProductAnalysis,
  ProductDimension,
} from '../../types/productAnalysis';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { buildFaceVerdict, createFaceVerdictList } from './faceVerdictBuilder';
import { checkPregnancySafety } from './pregnancySafety';

// ═══════════════════════════════════════════════════════════════
//  КОНСТАНТЫ ДЛЯ МАСОК
// ═══════════════════════════════════════════════════════════════

// Индикаторы типов масок
const MASK_TYPE_INDICATORS = {
  sleeping: ['sleeping mask', 'overnight mask', 'night mask', 'leave-on mask'],
  clay: ['clay', 'kaolin', 'bentonite', 'rhassoul', "fuller's earth"],
  sheet: ['sheet mask', 'hydrogel', 'bio-cellulose', 'cotton mask'],
  peel_off: ['peel-off', 'rubber mask', 'modeling mask'],
};

// Активы высокой концентрации (common in masks)
const HIGH_CONC_ACTIVES = [
  'vitamin c',
  'niacinamide',
  'aha',
  'bha',
  'retinol',
  'peptide',
  'hyaluronic acid',
  'centella asiatica',
  'snail mucin',
  'propolis',
];

// Окклюзивные агенты (для sleeping масок)
const OCCLUSIVE_AGENTS = [
  'petrolatum',
  'dimethicone',
  'squalane',
  'shea butter',
  'ceramide',
  'cholesterol',
  'fatty alcohol',
];

// ═══════════════════════════════════════════════════════════════
//  ИНТЕРФЕЙС ВХОДНЫХ ДАННЫХ
// ═══════════════════════════════════════════════════════════════

export interface MaskAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

// ═══════════════════════════════════════════════════════════════
//  ГЛАВНАЯ ФУНКЦИЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

export function analyzeMask(input: MaskAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile, productName } = input;

  // 1. Определяем тип маски
  const maskType = analyzeMaskType(ingredients);

  // 2. Анализ интенсивности
  const intensityAnalysis = analyzeMaskIntensity(ingredients);

  // 3. Анализ окклюзии (для sleeping)
  const occlusionAnalysis = analyzeOcclusion(ingredients, maskType);

  // 4. Red flags
  const redFlags = collectMaskRedFlags(maskType, intensityAnalysis, ingredients, profile, dbMap);

  // 5. Измерения
  const dimensions: ProductDimension[] = [
    {
      id: 'intensity',
      name: 'Интенсивность',
      score: intensityAnalysis.score,
      maxScore: 100,
      description:
        intensityAnalysis.found.length > 0
          ? `${intensityAnalysis.found.length} активов высокой концентрации`
          : 'Стандартная концентрация',
      impact: intensityAnalysis.score > 70 ? 'positive' : 'neutral',
    },
    {
      id: 'occlusion',
      name: 'Окклюзивный эффект',
      score: occlusionAnalysis.score,
      maxScore: 100,
      description: occlusionAnalysis.hasOcclusion
        ? 'Создает защитную пленку для усиления проникновения'
        : 'Низкая окклюзия',
      impact: maskType === 'sleeping' && !occlusionAnalysis.hasOcclusion ? 'negative' : 'neutral',
    },
    {
      id: 'treatment_time',
      name: 'Время воздействия',
      score: maskType === 'sleeping' ? 100 : maskType === 'wash_off_clay' ? 60 : 70,
      maxScore: 100,
      description:
        maskType === 'sleeping'
          ? 'Ночное действие (8+ часов)'
          : maskType === 'wash_off_clay'
            ? '10-15 минут'
            : '15-20 минут',
      impact: maskType === 'sleeping' ? 'positive' : 'neutral',
    },
    {
      id: 'gentleness',
      name: 'Мягкость',
      score: 100 - (intensityAnalysis.hasStrongActives && intensityAnalysis.count > 3 ? 20 : 0),
      maxScore: 100,
      description:
        intensityAnalysis.hasStrongActives && intensityAnalysis.count > 3
          ? 'Много активов — риск раздражения'
          : 'Безопасный уровень активов',
      impact: intensityAnalysis.count > 4 ? 'negative' : 'positive',
    },
  ];

  // 6. Общий score через единый manifest/scoring engine
  const treatmentTimeScore = maskType === 'sleeping' ? 100 : maskType === 'wash_off_clay' ? 60 : 70;
  const gentlenessScore =
    100 - (intensityAnalysis.hasStrongActives && intensityAnalysis.count > 3 ? 20 : 0);
  const { overallScore } = calculateScoreFromManifest('mask', 'default', [
    { id: 'intensity', score: intensityAnalysis.score },
    { id: 'occlusion', score: occlusionAnalysis.score },
    { id: 'treatmentTime', score: treatmentTimeScore },
    { id: 'gentleness', score: gentlenessScore },
  ]);

  // 7. Формируем профиль
  const typeSpecificProfile: MaskProfile = {
    intensityLevel: {
      type: maskType,
      score: intensityAnalysis.score,
    },
    occlusionEfficacy: {
      occlusiveIngredients: occlusionAnalysis.found,
      score: occlusionAnalysis.score,
    },
    activeDelivery: {
      highConcentrationActives: intensityAnalysis.found,
      penetrationTime: maskType === 'sleeping' ? 480 : maskType === 'wash_off_clay' ? 15 : 20,
      score: intensityAnalysis.score,
    },
  };

  // 8. Вердикт
  const verdict = generateMaskVerdict(maskType, intensityAnalysis, occlusionAnalysis, profile);

  // 9. Рекомендации
  const nextSteps = generateMaskRecommendations(maskType, intensityAnalysis, profile);

  return {
    productType: 'mask',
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

type MaskType = 'sleeping' | 'wash_off_rinse' | 'wash_off_clay' | 'sheet';

function analyzeMaskType(ingredients: Ingredient[]): MaskType {
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();

    for (const [type, indicators] of Object.entries(MASK_TYPE_INDICATORS)) {
      if (indicators.some((i) => name.includes(i))) {
        if (type === 'sleeping') return 'sleeping';
        if (type === 'sheet') return 'sheet';
        if (type === 'clay') return 'wash_off_clay';
      }
    }
  }

  // Default detection
  const hasClay = ingredients.some((i) =>
    ['kaolin', 'bentonite'].some((c) => i.name.toLowerCase().includes(c)),
  );
  if (hasClay) return 'wash_off_clay';

  return 'wash_off_rinse';
}

function analyzeMaskIntensity(ingredients: Ingredient[]): {
  score: number;
  found: string[];
  hasStrongActives: boolean;
  count: number;
} {
  const found: string[] = [];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (HIGH_CONC_ACTIVES.some((a) => name.includes(a))) {
      found.push(ing.name);
    }
  }

  const hasStrongActives = found.some((f) =>
    ['vitamin c', 'aha', 'bha', 'retinol'].some((s) => f.toLowerCase().includes(s)),
  );

  return {
    score: Math.min(100, 30 + found.length * 10 + (hasStrongActives ? 15 : 0)),
    found,
    hasStrongActives,
    count: found.length,
  };
}

function analyzeOcclusion(
  ingredients: Ingredient[],
  _maskType: string,
): {
  score: number;
  hasOcclusion: boolean;
  found: string[];
} {
  const found: string[] = [];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (OCCLUSIVE_AGENTS.some((o) => name.includes(o))) {
      found.push(ing.name);
    }
  }

  const hasOcclusion = found.length >= 2;

  return {
    score: Math.min(100, found.length * 15),
    hasOcclusion,
    found,
  };
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function collectMaskRedFlags(
  maskType: string,
  intensityAnalysis: ReturnType<typeof analyzeMaskIntensity>,
  ingredients: Ingredient[],
  profile: UserProfile,
  dbMap: Map<string, IngredientDBEntry>,
): RedFlag[] {
  const flags: RedFlag[] = [];

  // Sleeping mask без окклюзии
  if (maskType === 'sleeping' && !analyzeOcclusion(ingredients, maskType).hasOcclusion) {
    flags.push({
      id: 'sleeping_no_occlusion',
      severity: 'warning',
      message: 'Sleeping mask без окклюзивных агентов',
      recommendation: 'Добавьте squalane, ceramides или dimethicone для создания защитной пленки',
    });
  }

  // Слишком много активов
  if (intensityAnalysis.count > 5) {
    flags.push({
      id: 'too_many_actives',
      severity: 'warning',
      message: `${intensityAnalysis.count} активов — риск раздражения и конфликтов`,
      recommendation: 'Сократите до 2-3 основных активов. Качество > количество.',
    });
  }

  // Кислоты в sleeping mask
  const hasAcids = ingredients.some((i) =>
    ['aha', 'bha', 'glycolic', 'salicylic'].some((a) => i.name.toLowerCase().includes(a)),
  );
  if (maskType === 'sleeping' && hasAcids) {
    flags.push({
      id: 'acids_in_sleeping',
      severity: 'warning',
      message: 'Кислоты в overnight mask — длительное воздействие',
      recommendation:
        'Понизьте концентрацию или используйте PHA (мягче). Не используйте с ретинолом.',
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

function generateMaskVerdict(
  maskType: MaskType,
  intensityAnalysis: ReturnType<typeof analyzeMaskIntensity>,
  occlusionAnalysis: ReturnType<typeof analyzeOcclusion>,
  profile: UserProfile,
): DetailedProductAnalysis['verdict'] {
  const typeNames: Record<MaskType, string> = {
    sleeping: 'Ночная маска (Sleeping mask)',
    wash_off_clay: 'Глиняная маска',
    wash_off_rinse: 'Смываемая маска',
    sheet: 'Тканевая маска',
  };

  const oneLiners: Record<MaskType, string> = {
    sleeping: 'Интенсивный ночной уход с окклюзией',
    wash_off_clay: 'Очищение и себорегуляция',
    wash_off_rinse: 'Целевой уход по проблеме',
    sheet: 'Экспресс-увлажнение',
  };

  const parts = createFaceVerdictList()
    .addWhen(intensityAnalysis.hasStrongActives, 'Высокая концентрация активов.')
    .addWhen(occlusionAnalysis.hasOcclusion, 'Окклюзия усиливает проникновение.')
    .addWhen(intensityAnalysis.count > 4, 'Богатый состав — может раздражать чувствительную кожу.');
  const bestFor = createFaceVerdictList()
    .addWhen(maskType === 'sleeping', 'Все типы кожи (ночной уход)')
    .addWhen(maskType === 'wash_off_clay', 'Жирная, проблемная кожа')
    .addWhen(maskType === 'sheet', 'Экспресс-увлажнение перед мероприятием')
    .add(intensityAnalysis.hasStrongActives ? 'Зрелая кожа с явными проблемами' : 'Базовый уход');
  const avoidIf = createFaceVerdictList()
    .addWhen(
      maskType === 'wash_off_clay' && profile.skinType === 'dry',
      'Сухая кожа (может пересушить)',
    )
    .addWhen(intensityAnalysis.count > 5, 'Чувствительная кожа (слишком много активов)');

  return buildFaceVerdict({
    scenario: {
      category: typeNames[maskType] || 'Маска',
      oneLiner: oneLiners[maskType] || 'Интенсивный уход',
    },
    parts: parts.toArray(),
    fallbackDetailedExplanation: 'Маска для усиленного ухода.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
  });
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateMaskRecommendations(
  maskType: string,
  intensityAnalysis: ReturnType<typeof analyzeMaskIntensity>,
  _profile: UserProfile,
): string[] {
  const recs: string[] = [];

  // Базовые
  recs.push('Наносите на очищенную кожу');

  if (maskType === 'sleeping') {
    recs.push('Наносите за 30 минут до сна (даст время частично впитаться)');
    recs.push('Можно использовать поверх сыворотки для усиления эффекта');
    recs.push('Утром умывайтесь как обычно');
  } else if (maskType === 'wash_off_clay') {
    recs.push('Наносите на 10-15 минут, не давайте полностью высохнуть (спреите водой)');
    recs.push('Используйте 1-2 раза в неделю');
    recs.push('Обязательно увлажните после');
  } else if (maskType === 'sheet') {
    recs.push('15-20 минут — не оставляйте до полного высыхания (обратный эффект)');
    recs.push('После снятия вбейте остатки эссенции (не смывайте)');
  } else {
    recs.push('10-20 минут по инструкции');
    recs.push('Смывайте теплой водой');
  }

  // Частота
  if (intensityAnalysis.hasStrongActives) {
    recs.push('1-2 раза в неделю (сильный состав)');
  } else {
    recs.push('2-3 раза в неделю или по необходимости');
  }

  // Совместимость
  if (intensityAnalysis.hasStrongActives) {
    recs.push('⚠️ Не используйте в тот же вечер с ретинолом или кислотами');
  }

  return recs;
}

// Экспорты
export { MASK_TYPE_INDICATORS, HIGH_CONC_ACTIVES, OCCLUSIVE_AGENTS };
