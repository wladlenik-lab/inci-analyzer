/**
 * Toner Analyzer — специфичный анализатор для тонеров
 * 
 * Проверяет:
 * 1. Основная функция (увлажнение vs astringent vs exfoliating)
 * 2. pH баланс (для кислотных тонеров)
 * 3. Наличие увлажняющих компонентов (глицерин, гиалурон)
 * 4. Отсутствие спиртов (astringent toners — outdated)
 * 5. Совместимость с рутиной
 */

import { Ingredient, UserProfile } from "../../types";
import { IngredientDBEntry } from "../../data/ingredientsDatabase";
import { 
  TonerProfile, 
  RedFlag, 
  DetailedProductAnalysis,
  ProductDimension 
} from "../../types/productAnalysis";

// ═══════════════════════════════════════════════════════════════
//  КОНСТАНТЫ ДЛЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

// Типы тонеров
const TONER_TYPES = {
  hydrating: {
    keywords: ['hyaluronic', 'glycerin', 'beta-glucan', 'ceramide', ' amino acid'],
    idealPh: '5.0-6.5',
  },
  exfoliating: {
    keywords: ['acid', 'aha', 'bha', 'pha', 'glycolic', 'salicylic', 'lactic', 'mandelic'],
    idealPh: '3.0-4.0',
  },
  astringent: {
    keywords: ['witch hazel', 'alcohol', 'astringent', 'tightening'],
    warning: 'outdated for most skin types',
  },
  soothing: {
    keywords: ['centella', 'aloe', 'allantoin', 'bisabolol', 'chamomile', 'calendula'],
  },
  ph_balancing: {
    keywords: ['ph balance', 'restore', 'acid mantle', 'niacinamide', 'zinc'],
  },
};

// Увлажняющие агенты для тонера
const TONER_HYDRATORS = [
  'hyaluronic acid', 'sodium hyaluronate', 'glycerin', 'sorbitol',
  'butylene glycol', 'propanediol', 'beta-glucan', 'panthenol',
  'sodium pca', 'urea', 'polyglutamic acid', 'ceramide'
];

// Раздражители (нежелательны в тонерах)
const TONER_IRRITANTS = [
  'alcohol denat', 'sd alcohol', 'witch hazel with alcohol',
  'high concentration fragrance', 'menthol', 'eucalyptus',
  'strong essential oils', 'peppermint'
];

// pH регуляторы
const PH_REGULATORS = [
  { name: 'citric acid', lowers: true },
  { name: 'sodium hydroxide', raises: true },
  { name: 'triethanolamine', raises: true },
  { name: 'tromethamine', raises: true },
  { name: 'phytic acid', lowers: true },
  { name: 'lactic acid', lowers: true },
];

// Активы для разных типов тонеров
const TONER_ACTIVES = {
  brightening: ['vitamin c', 'niacinamide', 'arbutin', 'licorice', 'kojic acid'],
  antiAging: ['peptide', 'adenosine', 'retinol', 'bakuchiol'],
  poreCare: ['bha', 'salicylic acid', 'witch hazel alcohol-free', 'niacinamide'],
  acne: ['tea tree', 'salicylic acid', 'centella asiatica'],
};

// ═══════════════════════════════════════════════════════════════
//  GOAL-DRIVEN SCORING — Toner
// ═══════════════════════════════════════════════════════════════

interface TonerWeights {
  hydration: number;
  ph: number;
  gentleness: number;
  functional: number;
  baselineBonus: number;
}

function calculateTonerWeights(primaryType: TonerPrimaryType): TonerWeights {
  switch (primaryType) {
    case 'hydrating':
      return { hydration: 0.55, ph: 0.15, gentleness: 0.20, functional: 0.10, baselineBonus: 5 };
    case 'exfoliating':
      return { hydration: 0.10, ph: 0.30, gentleness: 0.20, functional: 0.40, baselineBonus: 5 };
    case 'soothing':
      return { hydration: 0.25, ph: 0.15, gentleness: 0.50, functional: 0.10, baselineBonus: 5 };
    case 'ph_balancing':
      return { hydration: 0.10, ph: 0.40, gentleness: 0.20, functional: 0.30, baselineBonus: 5 };
    case 'astringent':
      return { hydration: 0.10, ph: 0.20, gentleness: 0.40, functional: 0.30, baselineBonus: 0 };
    case 'unknown':
    default:
      return { hydration: 0.25, ph: 0.25, gentleness: 0.25, functional: 0.25, baselineBonus: 0 };
  }
}

// ═══════════════════════════════════════════════════════════════
//  ИНТЕРФЕЙС ВХОДНЫХ ДАННЫХ
// ═══════════════════════════════════════════════════════════════

export interface TonerAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
  claimedPh?: number;
}

// ═══════════════════════════════════════════════════════════════
//  ГЛАВНАЯ ФУНКЦИЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

export function analyzeToner(input: TonerAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile, productName, claimedPh } = input;

  // 1. Определяем тип тонера
  const tonerType = analyzeTonerType(ingredients);
  
  // 2. Анализ увлажнения
  const hydrationAnalysis = analyzeTonerHydration(ingredients);
  
  // 3. Анализ pH
  const phAnalysis = analyzeTonerPH(ingredients, claimedPh, tonerType);
  
  // 4. Анализ раздражителей
  const irritantAnalysis = analyzeTonerIrritants(ingredients);
  
  // 5. Анализ активов
  const activesAnalysis = analyzeTonerActives(ingredients);
  
  // 6. Red flags
  const redFlags = collectTonerRedFlags(tonerType, phAnalysis, irritantAnalysis, ingredients);

  // Определяем goal-driven веса на основе типа тонера
  const tonerWeights = calculateTonerWeights(tonerType.primary);

  // 7. Измерения
  const dimensions: ProductDimension[] = [
    {
      id: "hydration_level",
      name: "Уровень увлажнения",
      score: hydrationAnalysis.score,
      maxScore: 100,
      description: `${hydrationAnalysis.hydrators} увлажняющих агентов`,
      impact: hydrationAnalysis.score > 50 ? "positive" : "neutral",
    },
    {
      id: "ph_appropriateness",
      name: "pH соответствие типу",
      score: phAnalysis.score,
      maxScore: 100,
      description: phAnalysis.summary,
      impact: phAnalysis.isOptimal ? "positive" : phAnalysis.isWrongForType ? "negative" : "neutral",
    },
    {
      id: "gentleness",
      name: "Мягкость",
      score: 100 - irritantAnalysis.score,
      maxScore: 100,
      description: irritantAnalysis.found.length === 0 
        ? "Нет раздражителей"
        : `${irritantAnalysis.found.length} раздражителя`,
      impact: irritantAnalysis.found.length > 0 ? "negative" : "positive",
    },
    {
      id: "functional_benefits",
      name: "Функциональные преимущества",
      score: activesAnalysis.score,
      maxScore: 100,
      description: activesAnalysis.summary,
      impact: activesAnalysis.found.length > 0 ? "positive" : "neutral",
    },
  ];

  // 8. Общий score (goal-driven)
  const rawScore = Math.round(
    dimensions[0].score * tonerWeights.hydration +
    dimensions[1].score * tonerWeights.ph +
    dimensions[2].score * tonerWeights.gentleness +
    dimensions[3].score * tonerWeights.functional +
    tonerWeights.baselineBonus
  );
  const overallScore = Math.min(100, rawScore);

  // 9. Формируем профиль
  const typeSpecificProfile: TonerProfile = {
    tonerType: {
      primaryFunction: tonerType.primary,
      isHydrating: tonerType.isHydrating,
      isExfoliating: tonerType.isExfoliating,
      isAstringent: tonerType.isAstringent,
      isSoothing: tonerType.isSoothing,
    },
    formulationQuality: {
      hydrationScore: hydrationAnalysis.score,
      hasHumectants: hydrationAnalysis.hasHumectants,
      hasFilmFormers: hydrationAnalysis.hasFilmFormers,
      potentialStickiness: hydrationAnalysis.stickinessRisk,
    },
  };

  // 10. Вердикт
  const verdict = generateTonerVerdict(tonerType, hydrationAnalysis, phAnalysis, activesAnalysis);
  
  // 11. Рекомендации
  const nextSteps = generateTonerRecommendations(tonerType, phAnalysis, profile);

  return {
    productType: "toner",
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

type TonerPrimaryType = 'hydrating' | 'exfoliating' | 'astringent' | 'soothing' | 'ph_balancing' | 'unknown';

function analyzeTonerType(ingredients: Ingredient[]): {
  primary: TonerPrimaryType;
  isHydrating: boolean;
  isExfoliating: boolean;
  isAstringent: boolean;
  isSoothing: boolean;
  isPhBalancing: boolean;
} {
  const result: {
    primary: TonerPrimaryType;
    isHydrating: boolean;
    isExfoliating: boolean;
    isAstringent: boolean;
    isSoothing: boolean;
    isPhBalancing: boolean;
  } = {
    primary: 'unknown',
    isHydrating: false,
    isExfoliating: false,
    isAstringent: false,
    isSoothing: false,
    isPhBalancing: false,
  };
  
  // Проверяем каждый тип
  // True exfoliating acids (AHA/BHA/PHA) — not pH buffers like citric acid
  const hasTrueExfoliatingAcids = ingredients.some(ing => {
    const name = ing.name.toLowerCase();
    return ['glycolic', 'salicylic', 'lactic', 'mandelic', 'aha', 'bha', 'pha'].some(k => name.includes(k));
  });
  const hasCitricAcid = ingredients.some(ing => ing.name.toLowerCase().includes('citric acid'));
  // Citric acid alone = pH buffer, not exfoliating
  const hasAcids = hasTrueExfoliatingAcids || (hasCitricAcid && hasTrueExfoliatingAcids);

  const hasHydrators = ingredients.filter(ing => 
    TONER_TYPES.hydrating.keywords.some(k => ing.name.toLowerCase().includes(k))
  ).length;
  
  const hasAstringent = ingredients.some(ing => 
    TONER_TYPES.astringent.keywords.some(k => ing.name.toLowerCase().includes(k))
  );
  
  const hasSoothers = ingredients.some(ing => 
    TONER_TYPES.soothing.keywords.some(k => ing.name.toLowerCase().includes(k))
  );
  
  result.isExfoliating = hasTrueExfoliatingAcids;
  result.isHydrating = hasHydrators >= 2;
  result.isAstringent = hasAstringent;
  result.isSoothing = hasSoothers;
  
  // Проверяем pH-balancing ингредиенты
  const hasPhBalancing = ingredients.some(ing =>
    TONER_TYPES.ph_balancing.keywords.some(k => ing.name.toLowerCase().includes(k))
  );
  result.isPhBalancing = hasPhBalancing || hasCitricAcid;

  // Определяем primary
  if (hasTrueExfoliatingAcids) {
    result.primary = 'exfoliating';
  } else if (hasCitricAcid && !hasTrueExfoliatingAcids) {
    result.primary = 'ph_balancing'; // Citric acid alone = pH buffer
  } else if (hasAstringent) {
    result.primary = 'astringent';
  } else if (hasSoothers && !result.isHydrating) {
    result.primary = 'soothing';
  } else if (hasPhBalancing && !result.isHydrating) {
    result.primary = 'ph_balancing';
  } else if (result.isHydrating) {
    result.primary = 'hydrating';
  } else if (hasPhBalancing) {
    result.primary = 'ph_balancing';
  }
  
  return result;
}

function analyzeTonerHydration(ingredients: Ingredient[]): {
  score: number;
  hydrators: number;
  hasHumectants: boolean;
  hasFilmFormers: boolean;
  stickinessRisk: boolean;
} {
  let hydrators = 0;
  let hasHumectants = false;
  let hasFilmFormers = false;
  
  const filmFormers = ['polyquaternium', 'pvp', 'carbomer', 'xanthan gum'];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    
    if (TONER_HYDRATORS.some(h => name.includes(h))) {
      hydrators++;
      hasHumectants = true;
    }
    if (filmFormers.some(f => name.includes(f))) {
      hasFilmFormers = true;
    }
  }
  
  // Риск липкости при слишком многих увлажнителях без баланса
  const stickinessRisk = hydrators > 5 && !hasFilmFormers;
  
  let score = 20; // База
  score += hydrators * 15;
  score = Math.min(100, score);
  
  return { score, hydrators, hasHumectants, hasFilmFormers, stickinessRisk };
}

function analyzeTonerPH(
  ingredients: Ingredient[],
  claimedPh: number | undefined,
  tonerType: ReturnType<typeof analyzeTonerType>
): {
  score: number;
  isOptimal: boolean;
  isWrongForType: boolean;
  summary: string;
} {
  // Если заявлен pH
  if (claimedPh !== undefined) {
    let isOptimal = false;
    let isWrong = false;
    
    if (tonerType.isExfoliating) {
      isOptimal = claimedPh >= 3.0 && claimedPh <= 4.0;
      isWrong = claimedPh > 5.0;
    } else {
      isOptimal = claimedPh >= 5.0 && claimedPh <= 6.5;
      isWrong = claimedPh < 4.5 || claimedPh > 7.0;
    }
    
    return {
      score: isOptimal ? 100 : isWrong ? 40 : 70,
      isOptimal,
      isWrongForType: isWrong,
      summary: isOptimal 
        ? `pH ${claimedPh} — идеально для ${tonerType.isExfoliating ? 'кислотного' : 'обычного'} тонера`
        : `pH ${claimedPh} — ${isWrong ? 'неподходящий' : 'приемлемый'}`,
    };
  }
  
  // Без заявленного pH
  return {
    score: 50,
    isOptimal: false,
    isWrongForType: false,
    summary: "pH не указан производителем",
  };
}

function analyzeTonerIrritants(ingredients: Ingredient[]): {
  found: string[];
  score: number;
} {
  const found: string[] = [];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (TONER_IRRITANTS.some(i => name.includes(i))) {
      found.push(ing.name);
    }
  }
  
  return { found, score: found.length * 20 };
}

function analyzeTonerActives(ingredients: Ingredient[]): {
  found: string[];
  score: number;
  summary: string;
} {
  const found: string[] = [];
  const categories: string[] = [];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    
    for (const [category, actives] of Object.entries(TONER_ACTIVES)) {
      for (const active of actives) {
        if (name.includes(active) && !found.includes(active)) {
          found.push(active);
          if (!categories.includes(category)) {
            categories.push(category);
          }
        }
      }
    }
  }
  
  let score = 30;
  score += found.length * 10;
  score = Math.min(100, score);
  
  const summary = found.length === 0
    ? "Нет дополнительных активов"
    : `${found.length} активов: ${categories.join(', ')}`;
  
  return { found, score, summary };
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function collectTonerRedFlags(
  tonerType: ReturnType<typeof analyzeTonerType>,
  phAnalysis: ReturnType<typeof analyzeTonerPH>,
  irritantAnalysis: ReturnType<typeof analyzeTonerIrritants>,
  ingredients: Ingredient[]
): RedFlag[] {
  const flags: RedFlag[] = [];
  
  // Astringent с алкоголем — устаревший подход
  if (tonerType.isAstringent) {
    const hasAlcohol = ingredients.some(ing => 
      ing.name.toLowerCase().includes('alcohol denat') || 
      ing.name.toLowerCase().includes('sd alcohol')
    );
    if (hasAlcohol) {
      flags.push({
        id: "alcohol_astringent",
        severity: "warning",
        message: "Астрингентный тонер с алкоголем — устаревшая формула",
        recommendation: "Алкоголь сушит кожу и разрушает барьер. Используйте увлажняющий тонер.",
      });
    }
  }
  
  // Кислотный тонер с неправильным pH
  if (tonerType.isExfoliating && phAnalysis.isWrongForType) {
    flags.push({
      id: "wrong_ph_acid",
      severity: "critical",
      message: "pH кислотного тонера слишком высокий — кислоты не работают",
      recommendation: "Для AHA/BHA pH должен быть 3.0-4.0. При pH > 5.0 эффективность резко падает.",
    });
  }
  
  // Слишком много раздражителей
  if (irritantAnalysis.found.length >= 2) {
    flags.push({
      id: "many_irritants",
      severity: "warning",
      message: `${irritantAnalysis.found.length} раздражителей — риск сенсибилизации`,
      recommendation: "Уберите ментол, спирт или сильные эфирные масла",
    });
  }
  
  // Нет функции
  if (!tonerType.isHydrating && !tonerType.isExfoliating && !tonerType.isSoothing) {
    flags.push({
      id: "no_clear_function",
      severity: "info",
      message: "Тонер без явной функции (только вода + консерванты?)",
      recommendation: "Добавьте глицерин или гиалуроновую кислоту для увлажнения",
    });
  }
  
  return flags;
}

// ═══════════════════════════════════════════════════════════════
//  ВЕРДИКТ
// ═══════════════════════════════════════════════════════════════

function generateTonerVerdict(
  tonerType: ReturnType<typeof analyzeTonerType>,
  hydrationAnalysis: ReturnType<typeof analyzeTonerHydration>,
  phAnalysis: ReturnType<typeof analyzeTonerPH>,
  activesAnalysis: ReturnType<typeof analyzeTonerActives>
): DetailedProductAnalysis["verdict"] {
  
  let category: string;
  let oneLiner: string;
  
  switch (tonerType.primary) {
    case 'exfoliating':
      category = "Кислотный тонер (Acid Toner)";
      oneLiner = "Ежедневная эксфолиация — использовать с осторожностью";
      break;
    case 'astringent':
      category = "Астрингентный тонер";
      oneLiner = "Сужает поры (временно) — может сушить";
      break;
    case 'soothing':
      category = "Успокаивающий тонер";
      oneLiner = "Снимает покраснения и воспаления";
      break;
    case 'hydrating':
      category = "Увлажняющий тонер";
      oneLiner = "Essence-like toner — первый шаг увлажнения";
      break;
    default:
      category = "Базовый тонер";
      oneLiner = "Подготовка кожи к последующему уходу";
  }
  
  const parts: string[] = [];
  if (hydrationAnalysis.score > 70) parts.push("Отличное увлажнение.");
  if (phAnalysis.isOptimal) parts.push("Оптимальный pH.");
  if (activesAnalysis.found.length > 0) parts.push(`Содержит ${activesAnalysis.found.length} дополнительных активов.`);
  
  return {
    category,
    oneLiner,
    detailedExplanation: parts.join(" ") || "Тонер для баланса кожи после очищения.",
    bestFor: [
      tonerType.isHydrating ? "Сухая и обезвоженная кожа" : "",
      tonerType.isExfoliating ? "Тусклая кожа, неровная текстура" : "",
      tonerType.isSoothing ? "Чувствительная, раздраженная кожа" : "",
      tonerType.isAstringent ? "Жирная кожа (с осторожностью)" : "",
    ].filter(Boolean),
    avoidIf: [
      tonerType.isAstringent ? "Сухая/чувствительная кожа" : "",
      tonerType.isExfoliating ? "Использование с другими кислотами (переэксфолиация)" : "",
    ].filter(Boolean),
  };
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateTonerRecommendations(
  tonerType: ReturnType<typeof analyzeTonerType>,
  phAnalysis: ReturnType<typeof analyzeTonerPH>,
  profile: UserProfile
): string[] {
  const recs: string[] = [];
  
  // Базовые
  recs.push("Наносите на чистую, слегка влажную кожу");
  recs.push("Дайте впитаться 1-2 минуты перед следующим продуктом");
  
  // Способ нанесения
  if (tonerType.isHydrating) {
    recs.push("Можно наносить в 3-7 слоев (7-skin method) для интенсивного увлажнения");
  }
  
  if (tonerType.isExfoliating) {
    recs.push("Начните с 2-3 раз в неделю");
    recs.push("Не используйте с ретинолом или витамином C в одной рутине");
  }
  
  // pH
  if (phAnalysis.isOptimal && tonerType.isExfoliating) {
    recs.push("Ждите 20-30 минут перед нанесением ретинола (передержка pH)");
  }
  
  // По типу кожи
  if (profile.skinType === 'sensitive') {
    recs.push("Тестируйте на шее перед использованием на лице");
  }
  
  return recs;
}

// Экспорты
export { TONER_TYPES, TONER_HYDRATORS, TONER_ACTIVES };
