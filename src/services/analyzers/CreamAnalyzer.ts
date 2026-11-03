/**
 * Cream Analyzer — специфичный анализатор для кремов
 *
 * Проверяет:
 * 1. Тип крема (увлажняющий, питательный, антивозрастной)
 * 2. Баланс эмолентов/гумектантов/окклюзивов
 * 3. Текстуру (легкая/средняя/тяжелая)
 * 4. Восстановление барьера
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { parseDeclaredConcentration } from '../../utils/inciParser';
import {
  CreamProfile,
  RedFlag,
  DetailedProductAnalysis,
  ProductDimension,
} from '../../types/productAnalysis';
import { normalizeIngredientName, hasNormalizedFunction } from '../../data/ingestRegistry';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { buildFaceVerdict, createFaceVerdictList } from './faceVerdictBuilder';
import { isPregnancyUnsafeIngredient, isPregnancyCautionIngredient } from '../retinoids';
import { pickVariant } from '../narrative/pick';

// ═══════════════════════════════════════════════════════════════
//  КОНСТАНТЫ ДЛЯ КРЕМОВ (Fallback)
// ═══════════════════════════════════════════════════════════════

/** @deprecated Используйте dbEntry.category === 'humectant' */
// Humectants (притягивают влагу)
const HUMECTANTS = [
  'glycerin',
  'hyaluronic acid',
  'sodium hyaluronate',
  'sorbitol',
  'butylene glycol',
  'propylene glycol',
  'urea',
  'sodium pca',
  'betaine',
  'panthenol',
  'honey',
  'aloe vera',
];

/** @deprecated Используйте dbEntry.category === 'emollient' */
// Emollients (смягчают)
const EMOLLIENTS = [
  'squalane',
  'jojoba oil',
  'sweet almond oil',
  'shea butter',
  'cocoa butter',
  'dimethicone',
  'cyclomethicone',
  'isopropyl palmitate',
  'cetyl alcohol',
  'stearyl alcohol',
  'cetearyl alcohol',
];

/** @deprecated Используйте dbEntry.category === 'emollient' && dbEntry.filmForming === true */
// Occlusives (запирают влагу)
const OCCLUSIVES = [
  'petrolatum',
  'mineral oil',
  'dimethicone',
  'beeswax',
  'lanolin',
  'cocoa butter',
  'shea butter',
];

/** @deprecated Используйте dbEntry.functions.includes('barrier_repair') */
// Барьер-восстанавливающие
const BARRIER_REPAIR = [
  'ceramide',
  'cholesterol',
  'fatty acid',
  'phytosphingosine',
  'niacinamide',
  'panthenol',
  'beta-glucan',
  'allantoin',
  'madecassoside',
  'zinc gluconate',
  'copper gluconate',
  'manganese gluconate',
];

/** @deprecated Используйте dbEntry.functions.includes('anti_aging') */
// Антивозрастные
const ANTI_AGING = [
  'retinol',
  'retinal',
  'peptide',
  'adenosine',
  'coenzyme q10',
  'resveratrol',
  'bakuchiol',
  'growth factor',
];

// ═══════════════════════════════════════════════════════════════
//  ИНТЕРФЕЙС
// ═══════════════════════════════════════════════════════════════

export interface CreamAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

// ═══════════════════════════════════════════════════════════════
//  ГЛАВНАЯ ФУНКЦИЯ
// ═══════════════════════════════════════════════════════════════

export function analyzeCream(input: CreamAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile } = input;

  // 1. Анализ состава
  const composition = analyzeCreamComposition(ingredients, dbMap);

  // 2. Определяем тип крема
  const creamType = determineCreamType(ingredients, composition);

  // 3. Текстура
  const textureAnalysis = analyzeTexture(ingredients);

  // 4. Red flags
  const redFlags = collectCreamRedFlags(composition, ingredients, profile);

  // 5. Измерения
  const dimensions: ProductDimension[] = [
    {
      id: 'hydration_balance',
      name: 'Баланс увлажнения',
      score: composition.humectantScore,
      maxScore: 100,
      description: `${composition.humectants} гумектантов, ${composition.emollients} эмолентов`,
      impact: composition.humectantScore > 50 ? 'positive' : 'neutral',
    },
    {
      id: 'barrier_repair',
      name: 'Восстановление барьера',
      score: composition.barrierScore,
      maxScore: 100,
      description:
        composition.barrierIngredients.length > 0
          ? `${composition.barrierIngredients.length} барьер-компонентов`
          : 'Нет специфичных компонентов',
      impact: composition.barrierScore > 60 ? 'positive' : 'neutral',
    },
    {
      id: 'texture_appropriateness',
      name: 'Текстура',
      score: textureAnalysis.score,
      maxScore: 100,
      description: textureAnalysis.isHeavy
        ? 'Насыщенная, для сухой кожи'
        : textureAnalysis.isLight
          ? 'Легкая, для жирной кожи'
          : 'Универсальная',
      impact: 'neutral',
    },
    {
      id: 'anti_aging',
      name: 'Антивозрастной потенциал',
      score: composition.antiAgingScore,
      maxScore: 100,
      description:
        composition.antiAging.length > 0
          ? `${composition.antiAging.length} антивозрастных компонентов`
          : 'Базовый уход',
      impact: composition.antiAgingScore > 50 ? 'positive' : 'neutral',
    },
  ];

  // 6. Общий score через единый manifest/scoring engine
  const { overallScore } = calculateScoreFromManifest('cream', creamType, [
    { id: 'hydration', score: dimensions[0].score },
    { id: 'barrier', score: dimensions[1].score },
    { id: 'texture', score: dimensions[2].score },
    { id: 'antiAging', score: dimensions[3].score },
  ]);

  // 7. Профиль
  const typeSpecificProfile: CreamProfile = {
    barrierSupport: {
      ceramidesFound: composition.barrierIngredients.some((i) =>
        i.toLowerCase().includes('ceramide'),
      ),
      cholesterolFound: composition.barrierIngredients.some((i) =>
        i.toLowerCase().includes('cholesterol'),
      ),
      fattyAcidsFound: composition.barrierIngredients.filter((i) =>
        i.toLowerCase().includes('fatty'),
      ),
      nmfsFound: composition.humectantList.filter((i) =>
        ['urea', 'sodium pca', 'amino acid'].some((n) => i.toLowerCase().includes(n)),
      ),
      score: composition.barrierScore,
    },
    occlusionLevel: {
      level:
        composition.weightedOcclusives >= 2.5
          ? 'heavy'
          : composition.weightedOcclusives >= 1
            ? 'medium'
            : 'light',
      occlusiveIngredients: composition.occlusiveList,
      suitableFor:
        composition.weightedOcclusives >= 2.5
          ? 'very_dry'
          : composition.weightedOcclusives >= 1
            ? 'dry'
            : 'oily',
      score: Math.min(100, Math.round(composition.weightedOcclusives * 20)),
    },
    textureMatch: {
      gelBased: ingredients.some((i) => i.name.toLowerCase().includes('gel')),
      creamBased: true,
      balmBased: composition.occlusives > 3,
      suitableForSkinType: textureAnalysis.isLight
        ? 'oily/combination'
        : textureAnalysis.isHeavy
          ? 'dry/very dry'
          : 'all',
    },
    dayNightSuitability: {
      hasSPF: ingredients.some(
        (i) => i.name.toLowerCase().includes('spf') || i.name.toLowerCase().includes('uv'),
      ),
      photosensitizingIngredients: ingredients
        .filter((i) => ['retinol', 'aha', 'bha'].some((p) => i.name.toLowerCase().includes(p)))
        .map((i) => i.name),
      recommendedTime: textureAnalysis.isHeavy ? 'pm' : 'both',
    },
  };

  // 8. Вердикт
  const verdict = generateCreamVerdict(creamType, composition, textureAnalysis, ingredients);

  // 9. Рекомендации
  const nextSteps = generateCreamRecommendations(creamType, composition, textureAnalysis);

  return {
    productType: 'cream',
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

function analyzeCreamComposition(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>) {
  const humectantList: string[] = [];
  const emollientList: string[] = [];
  const occlusiveList: string[] = [];
  const barrierIngredients: string[] = [];
  const antiAging: string[] = [];
  let weightedHumectants = 0;
  let weightedEmollients = 0;
  let weightedOcclusives = 0;
  let weightedBarrierIngredients = 0;
  let weightedAntiAging = 0;

  const getIngredientWeight = (ingredient: Ingredient): number => {
    const declaredPct = parseDeclaredConcentration(ingredient.concentration);
    if (declaredPct !== null) {
      if (declaredPct >= 5) return 1.8;
      if (declaredPct >= 1) return 1.3;
      return 0.7;
    }
    if (ingredient.position < 3) return 1.5;
    if (ingredient.position < 6) return 1;
    if (ingredient.position < 10) return 0.6;
    return 0.25;
  };

  for (const ing of ingredients) {
    const name = normalizeIngredientName(ing.name);
    const dbEntry = dbMap.get(name);
    const weight = getIngredientWeight(ing);

    if (HUMECTANTS.some((h) => name.includes(h)) || dbEntry?.category === 'humectant') {
      humectantList.push(ing.name);
      weightedHumectants += weight;
    }
    if (EMOLLIENTS.some((e) => name.includes(e)) || dbEntry?.category === 'emollient') {
      emollientList.push(ing.name);
      weightedEmollients += weight;
    }
    if (
      OCCLUSIVES.some((o) => name.includes(o)) ||
      (dbEntry?.category === 'emollient' && dbEntry?.filmForming)
    ) {
      occlusiveList.push(ing.name);
      weightedOcclusives += weight;
    }
    if (
      BARRIER_REPAIR.some((b) => name.includes(b)) ||
      hasNormalizedFunction(dbEntry?.functions, 'barrier_repair')
    ) {
      barrierIngredients.push(ing.name);
      weightedBarrierIngredients += weight;
    }
    if (
      ANTI_AGING.some((a) => name.includes(a)) ||
      hasNormalizedFunction(dbEntry?.functions, 'anti_aging')
    ) {
      antiAging.push(ing.name);
      weightedAntiAging += weight;
    }
  }

  return {
    humectants: humectantList.length,
    emollients: emollientList.length,
    occlusives: occlusiveList.length,
    humectantList,
    emollientList,
    occlusiveList,
    barrierIngredients,
    antiAging,
    weightedHumectants,
    weightedOcclusives,
    weightedBarrierIngredients,
    weightedAntiAging,
    humectantScore: Math.min(
      100,
      Math.round(20 + weightedHumectants * 20 + Math.min(weightedEmollients, 3) * 8),
    ),
    barrierScore: Math.min(100, Math.round(weightedBarrierIngredients * 25)),
    antiAgingScore: Math.min(100, Math.round(weightedAntiAging * 22)),
  };
}

function determineCreamType(
  ingredients: Ingredient[],
  composition: ReturnType<typeof analyzeCreamComposition>,
) {
  if (composition.weightedBarrierIngredients >= 2.2) return 'barrier-repair';
  if (composition.weightedAntiAging >= 1.6) return 'anti-aging';
  if (composition.weightedOcclusives >= 2.5) return 'nourishing';
  if (composition.weightedHumectants >= 2.2) return 'hydrating';
  return 'basic';
}

function analyzeTexture(ingredients: Ingredient[]) {
  let heavyCount = 0;
  let lightCount = 0;

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (['petrolatum', 'beeswax', 'cocoa butter', 'heavy oil'].some((h) => name.includes(h))) {
      heavyCount++;
    }
    if (['gel', 'water', 'light oil', 'squalane'].some((l) => name.includes(l))) {
      lightCount++;
    }
  }

  return {
    isHeavy: heavyCount >= 2,
    isLight: lightCount > heavyCount,
    spreadability: heavyCount >= 2 ? 'moderate' : 'excellent',
    absorption: heavyCount >= 2 ? 'slow' : lightCount > heavyCount ? 'fast' : 'medium',
    score: Math.min(100, 60 + (lightCount - heavyCount) * 10),
  };
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function collectCreamRedFlags(
  composition: ReturnType<typeof analyzeCreamComposition>,
  ingredients: Ingredient[],
  profile: UserProfile,
): RedFlag[] {
  const flags: RedFlag[] = [];

  if (composition.weightedHumectants < 0.5) {
    flags.push({
      id: 'no_humectants',
      severity: 'warning',
      message: 'Нет гумектантов — крем может не увлажнять',
      recommendation: 'Добавьте glycerin или hyaluronic acid',
    });
  }

  // Много окклюзивов — факт формулы: она тяжелее для жирной кожи, независимо
  // от того, что указано (или не указано) в профиле.
  if (composition.weightedOcclusives >= 2.5) {
    flags.push({
      id: 'too_occlusive_for_oily',
      severity: 'info',
      message: 'Много окклюзивов — для жирной кожи это тяжело',
      recommendation: 'Используйте меньшее количество или только на ночь',
    });
  }

  // Pregnancy safety checks
  if (profile.pregnancy) {
    const pregnancyUnsafe = ingredients.filter((ing) =>
      isPregnancyUnsafeIngredient(ing.name, undefined),
    );
    if (pregnancyUnsafe.length > 0) {
      flags.push({
        id: 'pregnancy_unsafe_ingredients',
        severity: 'critical',
        message: `Небезопасно при беременности: ${pregnancyUnsafe.map((i) => i.name).join(', ')}`,
        recommendation:
          'Избегайте ретиноидов и гидрохинона во время беременности. Проконсультируйтесь с врачом.',
      });
    }
    const pregnancyCaution = ingredients.filter((ing) =>
      isPregnancyCautionIngredient(ing.name, undefined),
    );
    if (pregnancyCaution.length > 0) {
      flags.push({
        id: 'pregnancy_caution_ingredients',
        severity: 'warning',
        message: `Требует осторожности при беременности: ${pregnancyCaution.map((i) => i.name).join(', ')}`,
        recommendation:
          'Салициловая кислота и бензоилпероксид в низких концентрациях обычно допустимы, но проконсультируйтесь с врачом.',
      });
    }
  }

  return flags;
}

// ═══════════════════════════════════════════════════════════════
//  ВЕРДИКТ
// ═══════════════════════════════════════════════════════════════

function generateCreamVerdict(
  creamType: string,
  composition: ReturnType<typeof analyzeCreamComposition>,
  textureAnalysis: ReturnType<typeof analyzeTexture>,
  ingredients: Ingredient[],
): DetailedProductAnalysis['verdict'] {
  const typeNames: Record<string, string> = {
    'barrier-repair': 'Восстанавливающий крем',
    'anti-aging': 'Антивозрастной крем',
    nourishing: 'Питательный крем',
    hydrating: 'Увлажняющий крем',
    basic: 'Базовый крем',
  };

  // One-liner options for each type
  const oneLinerOptions: Record<string, string[]> = {
    'barrier-repair': [
      'Восстановление кожного барьера и успокоение',
      'Укрепление защиты и снижение чувствительности',
      'Восстановление и защита кожи',
      'Снятие раздражения и восстановление',
    ],
    'anti-aging': [
      'Уход с антивозрастными активами',
      'Профилактика признаков старения',
      'Питание и антиоксидантная защита',
      'Антивозрастной уход за кожей',
    ],
    nourishing: [
      'Насыщенное питание и мягкость',
      'Глубокое питание и восстановление',
      'Питание для сухой и обезвоженной кожи',
      'Насыщенный уход за кожей',
    ],
    hydrating: [
      'Ежедневное увлажнение и комфорт',
      'Глубокое увлажнение и свежесть',
      'Увлажнение и мягкость кожи',
      'Базовое увлажнение для каждой кожи',
    ],
    basic: ['Ежедневный уход за кожей', 'Простой и эффективный уход', 'Базовый комфорт для кожи'],
  };

  // oneLiner выбирается детерминированно из самого состава: Math.random заставлял
  // экран результата переписывать себя при каждой перезагрузке (одно и то же
  // средство получало то «Восстановление и защита кожи», то «Снятие раздражения
  // и восстановление»), что мешало и регресс-тестам, и доверию к разбору.
  // Хеш по INCI даёт стабильный текст на продукт и разнообразие между продуктами.
  const options = oneLinerOptions[creamType] || oneLinerOptions['basic'];
  const oneLiner = pickVariant(
    options,
    `cream:${ingredients.map((i) => i.name.toLowerCase().trim()).join('|')}`,
  );

  // Generate user-friendly detailed explanation without jargon
  let detailedExplanation = '';
  if (composition.humectants > 0 && composition.emollients > 0) {
    detailedExplanation = `Крем с ${composition.humectants} увлажняющими и ${composition.emollients} смягчающими компонентами.`;
  } else if (composition.humectants > 0) {
    detailedExplanation = `Крем с ${composition.humectants} увлажняющими компонентами.`;
  } else if (composition.emollients > 0) {
    detailedExplanation = `Крем с ${composition.emollients} смягчающими компонентами.`;
  } else {
    detailedExplanation = 'Базовый крем для ухода за кожей.';
  }

  const bestFor = createFaceVerdictList()
    .addWhen(creamType === 'barrier-repair', 'Чувствительная и поврежденная кожа')
    .addWhen(creamType === 'anti-aging', 'Зрелая кожа')
    .addWhen(creamType === 'nourishing', 'Сухая кожа')
    .addWhen(creamType === 'hydrating', 'Все типы кожи');
  const avoidIf = createFaceVerdictList().addWhen(
    textureAnalysis.isHeavy,
    'Жирная кожа (может утяжелять)',
  );

  return buildFaceVerdict({
    scenario: {
      category: typeNames[creamType] || 'Крем',
      oneLiner,
    },
    parts: [detailedExplanation],
    fallbackDetailedExplanation: 'Базовый крем для ухода за кожей.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
  });
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateCreamRecommendations(
  creamType: string,
  composition: ReturnType<typeof analyzeCreamComposition>,
  textureAnalysis: ReturnType<typeof analyzeTexture>,
): string[] {
  const recs: string[] = [];

  recs.push('Наносите на влажную кожу после тонера/эссенции');
  recs.push('Утром — за 5-10 минут до макияжа (дать впитаться)');

  if (textureAnalysis.isHeavy) {
    recs.push('Тяжелую текстуру лучше использовать на ночь');
  }

  if (creamType === 'anti-aging') {
    recs.push('Используйте регулярно — эффект накопительный');
  }

  if (creamType === 'nourishing' || textureAnalysis.isHeavy) {
    recs.push('На особо сухие зоны можно наносить в 2 слоя');
  }

  return recs;
}

export { HUMECTANTS, EMOLLIENTS, OCCLUSIVES };
