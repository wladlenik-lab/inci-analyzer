/**
 * Cleanser Analyzer — специфичный анализатор для очищающих средств
 *
 * Проверяет:
 * 1. pH баланс (5.0-6.5 оптимально для кожи)
 * 2. Мягкость ПАВ (SLS/SLES vs мягкие анионные vs амфотерные)
 * 3. Наличие увлажняющих/защитных компонентов после очищения
 * 4. Отсутствие раздражителей (спирты, отдушки, ментол)
 * 5. Соответствие типу кожи
 * 6. Двойное очищение compatibility
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import {
  CleanserProfile,
  RedFlag,
  DetailedProductAnalysis,
  ProductDimension,
} from '../../types/productAnalysis';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { normalizeIngredientName, hasNormalizedFunction } from '../../data/ingestRegistry';
import { buildFaceVerdict, createFaceVerdictList } from './faceVerdictBuilder';
import { checkPregnancySafety } from './pregnancySafety';

// ═══════════════════════════════════════════════════════════════
//  ПАВ (Поверхностно-активные вещества) (Fallback)
// ═══════════════════════════════════════════════════════════════

/** @deprecated Используйте dbEntry.category === 'surfactant' && dbEntry.rating === 'warning' */
// Жесткие анионные ПАВ (избегать для лица)
const HARSH_SURFACTANTS = [
  { name: 'sodium lauryl sulfate', harshness: 'high', alternative: 'SLES or gentle surfactants' },
  {
    name: 'sodium laureth sulfate',
    harshness: 'medium',
    note: 'milder than SLS but still stripping',
  },
  { name: 'sls', harshness: 'high' },
  { name: 'sles', harshness: 'medium' },
  { name: 'ammonium lauryl sulfate', harshness: 'high' },
  { name: 'ammonium laureth sulfate', harshness: 'medium' },
  { name: 'tea-lauryl sulfate', harshness: 'medium' },
  { name: 'sodium coco sulfate', harshness: 'medium' },
];

/** @deprecated Используйте dbEntry.category === 'surfactant' && dbEntry.rating === 'good' */
// Мягкие анионные ПАВ (приемлемы)
const MILD_ANIONIC_SURFACTANTS = [
  { name: 'sodium cocoyl isethionate', gentleness: 'excellent', note: 'sci - "baby foam"' },
  { name: 'sodium lauroyl sarcosinate', gentleness: 'excellent', note: 'amino acid derived' },
  { name: 'sodium cocoyl glutamate', gentleness: 'excellent', note: 'amino acid derived' },
  { name: 'sodium lauroyl methyl isethionate', gentleness: 'excellent' },
  { name: 'sodium methyl cocoyl taurate', gentleness: 'excellent', note: 'amino acid derived' },
  { name: 'potassium cocoate', gentleness: 'good', note: 'potassium soap - milder than sodium' },
  { name: 'sodium olivate', gentleness: 'good', note: 'olive oil soap' },
];

/** @deprecated Используйте dbEntry.category === 'surfactant' && dbEntry.rating === 'good' */
// Амфотерные ПАВ (самые мягкие, pH зависимые)
const AMPHOTERIC_SURFACTANTS = [
  {
    name: 'cocamidopropyl betaine',
    gentleness: 'excellent',
    note: 'most common secondary surfactant',
  },
  { name: 'cocamidopropyl hydroxysultaine', gentleness: 'excellent' },
  { name: 'cocobetaine', gentleness: 'excellent' },
  { name: 'lauryl betaine', gentleness: 'excellent' },
  { name: 'decyl glucoside', gentleness: 'excellent', note: 'non-ionic, very mild' },
  { name: 'coco-glucoside', gentleness: 'excellent', note: 'non-ionic, very mild' },
  { name: 'lauryl glucoside', gentleness: 'excellent', note: 'non-ionic' },
  { name: 'caprylyl/capryl glucoside', gentleness: 'excellent' },
];

/** @deprecated Используйте dbEntry.category === 'buffering_agent' */
// pH индикаторы и буферы
const PH_INDICATORS = [
  { name: 'citric acid', lowers: true },
  { name: 'sodium hydroxide', raises: true },
  { name: 'triethanolamine', raises: true },
  { name: 'tromethamine', raises: true },
  { name: 'arginine', raises: true },
  { name: 'sodium citrate', buffers: true },
  { name: 'phytic acid', lowers: true },
];

/** @deprecated Используйте dbEntry.category === 'humectant' */
// Увлажняющие агенты (важны после очищения)
const CLEANSING_MOISTURIZERS = [
  'glycerin',
  'sorbitol',
  'hyaluronic acid',
  'sodium pca',
  'urea',
  'polyquaternium-7',
  'polyquaternium-10',
  'pathenol',
  'allantoin',
  'aloe vera',
  'aloe barbadensis',
  'beta-glucan',
  'ceramide',
];

/** @deprecated Используйте dbEntry.category === 'soothing' или dbEntry.category === 'emollient' */
// Эмоленты для защиты барьера
const CLEANSING_EMOLLIENTS = [
  'oat extract',
  'avena sativa',
  'chamomile',
  'bisabolol',
  'squalane',
  'jojoba oil',
  'sweet almond oil',
];

/** @deprecated Используйте dbEntry.scalpIrritant или dbEntry.category === 'fragrance' */
// Раздражители для очищающих (нежелательны)
const CLEANSING_IRRITANTS = [
  'alcohol denat',
  'sd alcohol',
  'menthol',
  'peppermint',
  'eucalyptus',
  'camphor',
  'fragrance',
  'parfum',
  'essential oil',
];

/** @deprecated Используйте dbEntry.category === 'active' && dbEntry.functions.includes('exfoliating') */
// Ферменты для энзимных очищающих
const CLEANSING_ENZYMES = [
  { name: 'bromelain', source: 'pineapple' },
  { name: 'papain', source: 'papaya' },
  { name: 'subtilisin', source: 'bacterial' },
];

// ═══════════════════════════════════════════════════════════════
//  ИНТЕРФЕЙС ВХОДНЫХ ДАННЫХ
// ═══════════════════════════════════════════════════════════════

export interface CleanserAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
  claimedPh?: number;
}

// ═══════════════════════════════════════════════════════════════
//  GOAL-DRIVEN SCORING
// ═══════════════════════════════════════════════════════════════

type CleanserGoal =
  | 'deep_cleanse'
  | 'gentle_cleanse'
  | 'makeup_removal'
  | 'acne_control'
  | 'general';

function determineCleanserGoal(ingredients: Ingredient[]): CleanserGoal {
  // Makeup removal: oil-based with emulsifiers
  const oilBased = ingredients.filter((ing) =>
    ['oil', 'butter', 'jojoba', 'squalane', 'caprylic/capric'].some((o) =>
      ing.name.toLowerCase().includes(o),
    ),
  ).length;
  const hasEmulsifiers = ingredients.some((ing) =>
    ['peg', 'polysorbate', 'cetearyl', 'emulsifying'].some((e) =>
      ing.name.toLowerCase().includes(e),
    ),
  );
  if (oilBased >= 2 && hasEmulsifiers) return 'makeup_removal';

  // Acne control: salicylic acid, tea tree, zinc
  const hasAcneActives = ingredients.some((ing) =>
    ['salicylic acid', 'tea tree', 'melaleuca', 'zinc pca', 'zinc gluconate'].some((a) =>
      ing.name.toLowerCase().includes(a),
    ),
  );
  if (hasAcneActives) return 'acne_control';

  // Deep cleanse: sulfates, clay
  const hasSulfates = ingredients.some((ing) =>
    ['sodium lauryl sulfate', 'sodium laureth sulfate', 'sls', 'sles'].some((s) =>
      ing.name.toLowerCase().includes(s),
    ),
  );
  const hasClay = ingredients.some((ing) =>
    ['kaolin', 'bentonite', 'clay', 'charcoal'].some((c) => ing.name.toLowerCase().includes(c)),
  );
  if (hasSulfates || hasClay) return 'deep_cleanse';

  // Gentle cleanse: amino acid surfactants, glucosides
  const hasGentleSurfactants = ingredients.some(
    (ing) =>
      MILD_ANIONIC_SURFACTANTS.some((s) => ing.name.toLowerCase().includes(s.name)) ||
      AMPHOTERIC_SURFACTANTS.some((s) => ing.name.toLowerCase().includes(s.name)),
  );
  if (hasGentleSurfactants && !hasSulfates) return 'gentle_cleanse';

  return 'general';
}

// Функция calculateCleanserWeights удалена в пользу analyzerManifest

// ═══════════════════════════════════════════════════════════════
//  ГЛАВНАЯ ФУНКЦИЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

export function analyzeCleanser(input: CleanserAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile, productName, claimedPh } = input;

  // 0. Определение цели продукта
  const goal = determineCleanserGoal(ingredients);

  // 1. Анализ типа очищения
  const cleansingType = analyzeCleansingType(ingredients, dbMap);

  // 2. Анализ ПАВ
  const surfactantAnalysis = analyzeSurfactants(ingredients, dbMap);

  // 3. Анализ pH
  const phAnalysis = analyzeCleanserPH(ingredients, claimedPh, surfactantAnalysis);

  // 4. Анализ увлажнения
  const hydrationAnalysis = analyzeCleanserHydration(ingredients, dbMap);

  // 5. Анализ раздражителей
  const irritantAnalysis = analyzeCleanserIrritants(ingredients);

  // 6. Проверка совместимости с типом кожи
  const skinTypeMatch = analyzeSkinTypeMatch(surfactantAnalysis, irritantAnalysis, profile);

  // 7. Red flags
  const redFlags = collectCleanserRedFlags(
    surfactantAnalysis,
    phAnalysis,
    irritantAnalysis,
    ingredients,
    dbMap,
    profile,
  );

  // 8. Измерения
  const dimensions: ProductDimension[] = [
    {
      id: 'cleansing_efficacy',
      name: 'Эффективность очищения',
      score: surfactantAnalysis.hasCleansingAgent ? 80 : 0,
      maxScore: 100,
      description: surfactantAnalysis.summary,
      impact: surfactantAnalysis.hasCleansingAgent ? 'positive' : 'negative',
    },
    {
      id: 'ph_balance',
      name: 'pH баланс',
      score: phAnalysis.score,
      maxScore: 100,
      description: phAnalysis.summary,
      impact: phAnalysis.isOptimal ? 'positive' : phAnalysis.isTooHigh ? 'negative' : 'neutral',
    },
    {
      id: 'gentleness',
      name: 'Мягкость',
      score: surfactantAnalysis.gentlenessScore,
      maxScore: 100,
      description: `${surfactantAnalysis.mildSurfactants} мягких ПАВ, ${surfactantAnalysis.harshSurfactants} жестких`,
      impact: surfactantAnalysis.harshSurfactants > 0 ? 'negative' : 'positive',
    },
    {
      id: 'post_cleanse_care',
      name: 'Забота после очищения',
      score: hydrationAnalysis.score,
      maxScore: 100,
      description: `${hydrationAnalysis.moisturizers} увлажнителей, ${hydrationAnalysis.emollients} эмолентов`,
      impact: hydrationAnalysis.score > 60 ? 'positive' : 'neutral',
    },
  ];

  // 9. Gentleness fix: если жесткие ПАВ, но есть counterbalance
  if (surfactantAnalysis.harshSurfactants > 0) {
    const counterbalance = surfactantAnalysis.mildSurfactants + surfactantAnalysis.amphotericCount;
    const hydrationSupport = hydrationAnalysis.score;
    let minGentleness = 0;
    if (counterbalance >= 2 && hydrationSupport >= 50) minGentleness = 40;
    else if (counterbalance >= 1 && hydrationSupport >= 40) minGentleness = 30;
    else if (hydrationSupport >= 60) minGentleness = 25;

    if (minGentleness > 0 && dimensions[2].score < minGentleness) {
      dimensions[2].score = minGentleness;
      dimensions[2].description = `${surfactantAnalysis.mildSurfactants} мягких ПАВ, ${surfactantAnalysis.harshSurfactants} жестких (counterbalanced)`;
    }
  }

  // 10. Общий score с goal-driven весами
  const { overallScore: baseScore } = calculateScoreFromManifest('cleanser', goal, [
    { id: 'efficacy', score: dimensions[0].score },
    { id: 'ph', score: dimensions[1].score },
    { id: 'gentleness', score: dimensions[2].score },
    { id: 'postCleanse', score: dimensions[3].score },
  ]);

  let overallScore = baseScore;
  let safetyCap = 100;

  // Калибровка: штраф за экстремальную жесткость
  if (surfactantAnalysis.harshSurfactants > 0 && dimensions[2].score < 30) {
    overallScore = Math.min(overallScore, 45); // Не выше 4-5 из 10
    safetyCap = 45;
  }

  overallScore = Math.min(100, Math.max(0, overallScore));

  // 10. Формируем профиль
  const typeSpecificProfile: CleanserProfile = {
    cleansingType: {
      primaryMechanism: cleansingType.mechanism,
      isMicellar: cleansingType.isMicellar,
      isOilBased: cleansingType.isOilBased,
      isEnzyme: cleansingType.isEnzyme,
      isSoap: cleansingType.isSoap,
    },
    surfactantProfile: {
      harshAnionicCount: surfactantAnalysis.harshSurfactants,
      mildAnionicCount: surfactantAnalysis.mildSurfactants,
      amphotericCount: surfactantAnalysis.amphotericCount,
      gentlenessScore: surfactantAnalysis.gentlenessScore,
      primarySurfactant: surfactantAnalysis.primarySurfactant,
    },
    pHProfile: {
      estimatedPH: phAnalysis.estimatedPh,
      isOptimal: phAnalysis.isOptimal,
      isTooHigh: phAnalysis.isTooHigh,
      isTooLow: phAnalysis.isTooLow,
      hasBuffer: phAnalysis.hasBuffer,
    },
    residueFeel: {
      squeakyCleanRisk: surfactantAnalysis.harshSurfactants > 0 && hydrationAnalysis.score < 50,
      filmFormingIngredients: hydrationAnalysis.emollientList,
      strippedRisk:
        surfactantAnalysis.harshSurfactants > 0 && surfactantAnalysis.amphotericCount === 0,
    },
  };

  // 11. Вердикт
  const verdict = generateCleanserVerdict(
    cleansingType,
    surfactantAnalysis,
    phAnalysis,
    hydrationAnalysis,
  );

  // 12. Рекомендации
  const nextSteps = generateCleanserRecommendations(
    cleansingType,
    surfactantAnalysis,
    phAnalysis,
    profile,
  );

  return {
    productType: 'cleanser',
    overallScore,
    safetyCap,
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

type CleansingMechanism = 'surfactant' | 'micellar' | 'oil' | 'enzyme' | 'soap' | 'unknown';

function analyzeCleansingType(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): {
  mechanism: CleansingMechanism;
  isMicellar: boolean;
  isOilBased: boolean;
  isEnzyme: boolean;
  isSoap: boolean;
} {
  const result: {
    mechanism: CleansingMechanism;
    isMicellar: boolean;
    isOilBased: boolean;
    isEnzyme: boolean;
    isSoap: boolean;
  } = {
    mechanism: 'unknown',
    isMicellar: false,
    isOilBased: false,
    isEnzyme: false,
    isSoap: false,
  };

  // Проверяем мицеллярную воду
  const micellarIndicators = ['micelle', 'micellar', 'polyaminopropyl biguanide'];
  result.isMicellar = ingredients.some((ing) =>
    micellarIndicators.some((m) => ing.name.toLowerCase().includes(m)),
  );

  // Проверяем масляное очищение
  // Use only explicit oil/butter name patterns — NOT dbEntry.category === 'emollient',
  // which incorrectly flags ceramides, fatty alcohols, and cholesterol as "oils".
  const oilNamePatterns = [
    'oil',
    'butter',
    'jojoba',
    'squalane',
    'caprylic/capric',
    'triglyceride',
    'mineral oil',
    'lanolin',
  ];
  const oilCount = ingredients.filter((ing) => {
    const name = ing.name.toLowerCase();
    return oilNamePatterns.some((o) => name.includes(o));
  }).length;
  result.isOilBased = oilCount >= 3;

  // Проверяем энзимы
  result.isEnzyme = ingredients.some((ing) => {
    const name = ing.name.toLowerCase();
    const dbEntry = dbMap.get(name);
    return (
      CLEANSING_ENZYMES.some((e) => name.includes(e.name)) ||
      (dbEntry?.category === 'active' && hasNormalizedFunction(dbEntry?.functions, 'exfoliating'))
    );
  });

  // Проверяем мыло (saponified oils)
  result.isSoap = ingredients.some(
    (ing) =>
      ing.name.toLowerCase().includes('soap') || ing.name.toLowerCase().includes('saponified'),
  );

  // Определяем основной механизм
  if (result.isMicellar) result.mechanism = 'micellar';
  else if (result.isEnzyme) result.mechanism = 'enzyme';
  else if (result.isOilBased) result.mechanism = 'oil';
  else if (result.isSoap) result.mechanism = 'soap';
  else if (
    ingredients.some((ing) => {
      const name = ing.name.toLowerCase();
      const dbEntry = dbMap.get(name);
      return (
        dbEntry?.category === 'surfactant' ||
        [...HARSH_SURFACTANTS, ...MILD_ANIONIC_SURFACTANTS, ...AMPHOTERIC_SURFACTANTS].some((s) =>
          name.includes(s.name),
        )
      );
    })
  )
    result.mechanism = 'surfactant';

  return result;
}

function analyzeSurfactants(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): {
  harshSurfactants: number;
  mildSurfactants: number;
  amphotericCount: number;
  gentlenessScore: number;
  hasCleansingAgent: boolean;
  primarySurfactant: string | null;
  summary: string;
} {
  let harshCount = 0;
  let mildCount = 0;
  let amphotericCount = 0;
  let primarySurfactant: string | null = null;

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    const dbEntry = dbMap.get(name);

    const isHarsh =
      HARSH_SURFACTANTS.some((s) => name.includes(s.name)) ||
      (dbEntry?.category === 'surfactant' && dbEntry?.rating === 'warning');
    const isMild =
      MILD_ANIONIC_SURFACTANTS.some((s) => name.includes(s.name)) ||
      (dbEntry?.category === 'surfactant' && dbEntry?.rating === 'good' && !dbEntry?.sulfateFree);
    const isAmphoteric =
      AMPHOTERIC_SURFACTANTS.some((s) => name.includes(s.name)) ||
      (dbEntry?.category === 'surfactant' && dbEntry?.sulfateFree === true);

    if (isHarsh) {
      harshCount++;
      if (!primarySurfactant && ing.position < 5) primarySurfactant = ing.name;
    } else if (isAmphoteric) {
      amphotericCount++;
      if (!primarySurfactant && ing.position < 5) primarySurfactant = ing.name;
    } else if (isMild) {
      mildCount++;
      if (!primarySurfactant && ing.position < 5) primarySurfactant = ing.name;
    }
  }

  const hasCleansingAgent = harshCount > 0 || mildCount > 0 || amphotericCount > 0;

  // Оценка мягкости
  let gentlenessScore = 50;
  gentlenessScore += mildCount * 15;
  gentlenessScore += amphotericCount * 20;
  gentlenessScore -= harshCount * 25;
  gentlenessScore = Math.max(0, Math.min(100, gentlenessScore));

  // Summary
  let summary: string;
  if (harshCount > 0) {
    summary = `${harshCount} жестких ПАВ — риск пересушивания`;
  } else if (mildCount > 0 && amphotericCount > 0) {
    summary = `Отличное сочетание: ${mildCount} мягких + ${amphotericCount} амфотерных`;
  } else if (amphotericCount > 0) {
    summary = `${amphotericCount} амфотерных ПАВ — очень мягкое очищение`;
  } else if (mildCount > 0) {
    summary = `${mildCount} мягких ПАВ — безопасное очищение`;
  } else {
    summary = 'ПАВ не обнаружены — возможно, не очищающее средство';
  }

  return {
    harshSurfactants: harshCount,
    mildSurfactants: mildCount,
    amphotericCount,
    gentlenessScore,
    hasCleansingAgent,
    primarySurfactant,
    summary,
  };
}

function analyzeCleanserPH(
  ingredients: Ingredient[],
  claimedPh: number | undefined,
  _surfactantAnalysis: ReturnType<typeof analyzeSurfactants>,
): {
  score: number;
  estimatedPh: number | null;
  isOptimal: boolean;
  isTooHigh: boolean;
  isTooLow: boolean;
  hasBuffer: boolean;
  summary: string;
} {
  // Если заявлен pH
  if (claimedPh !== undefined) {
    const isOptimal = claimedPh >= 5.0 && claimedPh <= 6.5;
    const isTooHigh = claimedPh > 7.0;
    const isTooLow = claimedPh < 4.5;

    let score = 50;
    if (isOptimal) score = 100;
    else if (claimedPh >= 4.5 && claimedPh <= 7.0) score = 70;
    else score = 40;

    return {
      score,
      estimatedPh: claimedPh,
      isOptimal,
      isTooHigh,
      isTooLow,
      hasBuffer: true, // Если заявлен pH, предполагаем буферизацию
      summary: isOptimal
        ? `pH ${claimedPh} — оптимальный для кожи`
        : isTooHigh
          ? `pH ${claimedPh} — щелочной, разрушает барьер`
          : `pH ${claimedPh} — приемлемый`,
    };
  }

  // Оценка по ингредиентам
  const hasAcidifiers = ingredients.some((ing) =>
    PH_INDICATORS.some((p) => p.lowers && ing.name.toLowerCase().includes(p.name)),
  );
  const hasAlkalizers = ingredients.some((ing) =>
    PH_INDICATORS.some((p) => p.raises && ing.name.toLowerCase().includes(p.name)),
  );
  const hasBuffers = ingredients.some((ing) =>
    PH_INDICATORS.some((p) => p.buffers && ing.name.toLowerCase().includes(p.name)),
  );

  // Мыло обычно щелочное (pH 9-10)
  const isSoap = ingredients.some(
    (ing) =>
      ing.name.toLowerCase().includes('soap') || ing.name.toLowerCase().includes('saponified'),
  );

  if (isSoap) {
    return {
      score: 40,
      estimatedPh: 9.5,
      isOptimal: false,
      isTooHigh: true,
      isTooLow: false,
      hasBuffer: false,
      summary: 'Мыло — щелочное pH ~9.5, может разрушать барьер кожи',
    };
  }

  // По наличию регуляторов pH
  if (hasAcidifiers && !hasAlkalizers) {
    return {
      score: 85,
      estimatedPh: 5.5,
      isOptimal: true,
      isTooHigh: false,
      isTooLow: false,
      hasBuffer: hasBuffers,
      summary: 'Есть кислотные регуляторы — предполагаемый pH ~5.5 (оптимальный)',
    };
  }

  if (hasAlkalizers && !hasAcidifiers) {
    return {
      score: 60,
      estimatedPh: 7.0,
      isOptimal: false,
      isTooHigh: false,
      isTooLow: false,
      hasBuffer: false,
      summary: 'Щелочные компоненты — pH может быть >7, нейтральный',
    };
  }

  return {
    score: 50,
    estimatedPh: null,
    isOptimal: false,
    isTooHigh: false,
    isTooLow: false,
    hasBuffer: false,
    summary: 'Невозможно оценить pH без данных производителя',
  };
}

function analyzeCleanserHydration(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): {
  score: number;
  moisturizers: number;
  emollients: number;
  moisturizerList: string[];
  emollientList: string[];
} {
  const foundMoisturizers: string[] = [];
  const foundEmollients: string[] = [];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    const dbEntry = dbMap.get(name);

    if (
      CLEANSING_MOISTURIZERS.some((m) => name.includes(m)) ||
      dbEntry?.category === 'humectant' ||
      dbEntry?.category === 'moisturizer'
    ) {
      foundMoisturizers.push(ing.name);
    }
    if (
      CLEANSING_EMOLLIENTS.some((e) => name.includes(e)) ||
      dbEntry?.category === 'soothing' ||
      dbEntry?.category === 'emollient'
    ) {
      foundEmollients.push(ing.name);
    }
  }

  let score = 30; // База
  score += foundMoisturizers.length * 10;
  score += foundEmollients.length * 15;
  score = Math.min(100, score);

  return {
    score,
    moisturizers: foundMoisturizers.length,
    emollients: foundEmollients.length,
    moisturizerList: foundMoisturizers,
    emollientList: foundEmollients,
  };
}

function analyzeCleanserIrritants(ingredients: Ingredient[]): {
  found: string[];
  hasDryingAlcohol: boolean;
  hasMenthol: boolean;
  hasFragrance: boolean;
  score: number; // чем выше, тем хуже
} {
  const found: string[] = [];
  let hasDryingAlcohol = false;
  let hasMenthol = false;
  let hasFragrance = false;

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();

    if (CLEANSING_IRRITANTS.some((i) => name.includes(i))) {
      found.push(ing.name);
      if (name.includes('alcohol denat') || name.includes('sd alcohol')) hasDryingAlcohol = true;
      if (name.includes('menthol')) hasMenthol = true;
      if (name.includes('fragrance') || name.includes('parfum')) hasFragrance = true;
    }
  }

  const score = found.length * 15;

  return { found, hasDryingAlcohol, hasMenthol, hasFragrance, score };
}

function analyzeSkinTypeMatch(
  surfactantAnalysis: ReturnType<typeof analyzeSurfactants>,
  irritantAnalysis: ReturnType<typeof analyzeCleanserIrritants>,
  profile: UserProfile,
): { score: number; warnings: string[] } {
  const warnings: string[] = [];
  let score = 100;

  if (profile.skinType === 'sensitive') {
    if (surfactantAnalysis.harshSurfactants > 0) {
      score -= 30;
      warnings.push('Жесткие ПАВ не подходят для чувствительной кожи');
    }
    if (irritantAnalysis.hasFragrance) {
      score -= 20;
      warnings.push('Отдушка может раздражать чувствительную кожу');
    }
  }

  if (profile.skinType === 'dry') {
    if (surfactantAnalysis.harshSurfactants > 0) {
      score -= 25;
      warnings.push('Пересушит сухую кожу');
    }
    if (irritantAnalysis.hasDryingAlcohol) {
      score -= 20;
      warnings.push('Спирт еще больше сушит');
    }
  }

  if (profile.skinType === 'oily') {
    if (surfactantAnalysis.gentlenessScore > 80 && surfactantAnalysis.harshSurfactants === 0) {
      // Очень мягкое очищение может быть недостаточным для жирной кожи
      score -= 10;
      warnings.push('Может недостаточно очищать очень жирную кожу');
    }
  }

  return { score: Math.max(0, score), warnings };
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function collectCleanserRedFlags(
  surfactantAnalysis: ReturnType<typeof analyzeSurfactants>,
  phAnalysis: ReturnType<typeof analyzeCleanserPH>,
  irritantAnalysis: ReturnType<typeof analyzeCleanserIrritants>,
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  profile: UserProfile,
): RedFlag[] {
  const flags: RedFlag[] = [];

  // Нет очищающих агентов
  if (!surfactantAnalysis.hasCleansingAgent) {
    flags.push({
      id: 'no_cleansing_agent',
      severity: 'critical',
      message: 'Не обнаружены очищающие компоненты',
      recommendation: 'Это может быть не очищающее средство. Проверьте состав.',
    });
    return flags;
  }

  // SLS/SLES для лица
  if (surfactantAnalysis.harshSurfactants > 0) {
    const hasSLS = ingredients.some((ing) =>
      ing.name.toLowerCase().includes('sodium lauryl sulfate'),
    );
    if (hasSLS) {
      flags.push({
        id: 'sls_for_face',
        severity: 'critical',
        message: 'SLS (Sodium Lauryl Sulfate) — слишком жесткий для лица',
        recommendation:
          'Замените на Sodium Laureth Sulfate (SLES) или лучше — на аминокислотные ПАВ',
      });
    } else {
      flags.push({
        id: 'harsh_surfactants',
        severity: 'warning',
        message: `${surfactantAnalysis.harshSurfactants} жестких ПАВ — риск пересушивания`,
        recommendation: 'Добавьте амфотерные ПАВ (CAPB) или замените на мягкие анионные',
      });
    }
  }

  // Щелочной pH
  if (phAnalysis.isTooHigh) {
    flags.push({
      id: 'alkaline_ph',
      severity: 'warning',
      message: `Щелочной pH ${phAnalysis.estimatedPh} — разрушает кислотный мантл`,
      recommendation:
        'Оптимальный pH для кожи 5.0-6.5. Добавьте лимонную кислоту или глюконолактон.',
    });
  }

  // Сушащий спирт
  if (irritantAnalysis.hasDryingAlcohol) {
    flags.push({
      id: 'drying_alcohol',
      severity: 'warning',
      message: 'Содержит сушащий спирт (alcohol denat / SD alcohol)',
      recommendation: 'Уберите спирт или добавьте больше увлажняющих компонентов',
    });
  }

  // Ментол
  if (irritantAnalysis.hasMenthol) {
    flags.push({
      id: 'menthol',
      severity: 'warning',
      message: "Ментол — раздражитель, создает ложное ощущение 'свежести'",
      recommendation: 'Замените на настоящие успокаивающие: аллантоин, бисаболол',
    });
  }

  // Нет увлажнения при жестких ПАВ
  if (surfactantAnalysis.harshSurfactants > 0) {
    const hydration = analyzeCleanserHydration(ingredients, dbMap);
    if (hydration.score < 40) {
      flags.push({
        id: 'harsh_no_hydration',
        severity: 'warning',
        message: 'Жесткие ПАВ без достаточного увлажнения',
        recommendation: 'Обязательно добавьте глицерин, пантенол или бета-глюкан',
      });
    }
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

function generateCleanserVerdict(
  cleansingType: ReturnType<typeof analyzeCleansingType>,
  surfactantAnalysis: ReturnType<typeof analyzeSurfactants>,
  phAnalysis: ReturnType<typeof analyzeCleanserPH>,
  hydrationAnalysis: ReturnType<typeof analyzeCleanserHydration>,
): DetailedProductAnalysis['verdict'] {
  let category: string;
  let oneLiner: string;

  switch (cleansingType.mechanism) {
    case 'micellar':
      category = 'Мицеллярное очищение';
      oneLiner = 'Мягкое очищение без смывания (но лучше смыть)';
      break;
    case 'oil':
      category = 'Масляное очищение';
      oneLiner = 'Двойное очищение: этап 1 — растворение SPF/макияжа';
      break;
    case 'enzyme':
      category = 'Энзимное очищение';
      oneLiner = 'Бромелайн/папаин — мягкое отшелушивание';
      break;
    case 'soap':
      category = 'Мыло';
      oneLiner = 'Щелочное, может пересушивать — только для тела';
      break;
    case 'surfactant':
      if (surfactantAnalysis.gentlenessScore > 70) {
        category = 'Мягкое ПАВ-очищение';
        oneLiner = 'Аминокислотные или амфотерные ПАВ — безопасно для лица';
      } else {
        category = 'Стандартное ПАВ-очищение';
        oneLiner = 'Средняя мягкость — подходит нормальной коже';
      }
      break;
    default:
      category = 'Тип очищения не определен';
      oneLiner = 'Не удалось определить механизм очищения';
  }

  const parts: string[] = [];
  if (phAnalysis.isOptimal) parts.push('Оптимальный pH для кожи.');
  if (surfactantAnalysis.gentlenessScore > 70) parts.push('Мягкие ПАВ не повреждают барьер.');
  if (hydrationAnalysis.score > 60) parts.push('Хороший уход после очищения.');

  const bestFor = createFaceVerdictList(
    cleansingType.mechanism === 'oil' ? 'Снятие макияжа и SPF' : 'Ежедневное очищение',
  )
    .addWhen(phAnalysis.isOptimal, 'Поддержание кислотного мантла')
    .add(surfactantAnalysis.gentlenessScore > 70 ? 'Чувствительная кожа' : 'Нормальная кожа');
  const avoidIf = createFaceVerdictList()
    .addWhen(cleansingType.mechanism === 'soap', 'Для лица (щелочное)')
    .addWhen(surfactantAnalysis.harshSurfactants > 0, 'Сухая/чувствительная кожа')
    .addWhen(phAnalysis.isTooHigh, 'Поврежденный барьер');

  return buildFaceVerdict({
    scenario: { category, oneLiner },
    parts,
    fallbackDetailedExplanation: 'Очищающее средство.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
  });
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateCleanserRecommendations(
  cleansingType: ReturnType<typeof analyzeCleansingType>,
  surfactantAnalysis: ReturnType<typeof analyzeSurfactants>,
  phAnalysis: ReturnType<typeof analyzeCleanserPH>,
  profile: UserProfile,
): string[] {
  const recs: string[] = [];

  // Базовые рекомендации
  recs.push('Умывайтесь теплой (не горячей) водой');
  recs.push('Массируйте круговыми движениями 30-60 секунд');
  recs.push('Тщательно промокните полотенцем (не растирайте)');

  // Двойное очищение
  if (cleansingType.mechanism === 'oil') {
    recs.push('Наносите на сухую кожу, эмульгируйте водой, затем смывайте');
    recs.push('Двойное очищение: масло → пенка/гель');
  }

  // Частота
  if (surfactantAnalysis.gentlenessScore > 80) {
    recs.push('Можно использовать утром и вечером');
  } else if (surfactantAnalysis.harshSurfactants > 0) {
    recs.push('Ограничьте до 1 раза в день (вечером)');
  }

  // pH
  if (!phAnalysis.isOptimal) {
    recs.push('Используйте тоник с pH 5.5 после очищения для восстановления баланса');
  }

  // По типу кожи
  if (profile.skinType === 'dry' || profile.skinType === 'sensitive') {
    recs.push(
      'Сразу после умывания наносите увлажняющий крем (влажная кожа удерживает влагу лучше)',
    );
  }

  // Мицеллярная вода
  if (cleansingType.isMicellar) {
    recs.push('⚠️ Мицеллярную воду лучше смывать — остатки ПАВ могут раздражать');
  }

  return recs;
}

// Экспорты
export {
  HARSH_SURFACTANTS,
  MILD_ANIONIC_SURFACTANTS,
  AMPHOTERIC_SURFACTANTS,
  CLEANSING_MOISTURIZERS,
};
