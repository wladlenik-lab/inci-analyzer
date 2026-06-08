/**
 * Cream Analyzer — специфичный анализатор для кремов
 * 
 * Проверяет:
 * 1. Тип крема (увлажняющий, питательный, антивозрастной)
 * 2. Баланс эмолентов/гумектантов/окклюзивов
 * 3. Текстуру (легкая/средняя/тяжелая)
 * 4. Восстановление барьера
 */

import { Ingredient, UserProfile } from "../../types";
import { IngredientDBEntry } from "../../data/ingredientsDatabase";
import { 
  CreamProfile, 
  RedFlag, 
  DetailedProductAnalysis,
  ProductDimension 
} from "../../types/productAnalysis";

// ═══════════════════════════════════════════════════════════════
//  КОНСТАНТЫ ДЛЯ КРЕМОВ (Fallback)
// ═══════════════════════════════════════════════════════════════

/** @deprecated Используйте dbEntry.category === 'humectant' */
// Humectants (притягивают влагу)
const HUMECTANTS = [
  'glycerin', 'hyaluronic acid', 'sodium hyaluronate', 'sorbitol',
  'butylene glycol', 'propylene glycol', 'urea', 'sodium pca',
  'betaine', 'panthenol', 'honey', 'aloe vera'
];

/** @deprecated Используйте dbEntry.category === 'emollient' */
// Emollients (смягчают)
const EMOLLIENTS = [
  'squalane', 'jojoba oil', 'sweet almond oil', 'shea butter',
  'cocoa butter', 'dimethicone', 'cyclomethicone', 'isopropyl palmitate',
  'cetyl alcohol', 'stearyl alcohol', 'cetearyl alcohol'
];

/** @deprecated Используйте dbEntry.category === 'emollient' && dbEntry.filmForming === true */
// Occlusives (запирают влагу)
const OCCLUSIVES = [
  'petrolatum', 'mineral oil', 'dimethicone', 'beeswax',
  'lanolin', 'cocoa butter', 'shea butter'
];

/** @deprecated Используйте dbEntry.functions.includes('barrier_repair') */
// Барьер-восстанавливающие
const BARRIER_REPAIR = [
  'ceramide', 'cholesterol', 'fatty acid', 'phytosphingosine',
  'niacinamide', 'panthenol', 'beta-glucan', 'allantoin',
  'madecassoside', 'zinc gluconate', 'copper gluconate', 'manganese gluconate'
];

/** @deprecated Используйте dbEntry.functions.includes('anti_aging') */
// Антивозрастные
const ANTI_AGING = [
  'retinol', 'retinal', 'peptide', 'adenosine', 'coenzyme q10',
  'resveratrol', 'bakuchiol', 'growth factor'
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
  const { ingredients, dbMap, profile, productName } = input;

  // 1. Анализ состава
  const composition = analyzeCreamComposition(ingredients, dbMap);
  
  // 2. Определяем тип крема
  const creamType = determineCreamType(ingredients, composition);
  const weights = calculateAdaptiveWeights(creamType);

  // 3. Текстура
  const textureAnalysis = analyzeTexture(ingredients);

  // 4. Red flags
  const redFlags = collectCreamRedFlags(composition, ingredients, profile);

  // 5. Измерения
  const dimensions: ProductDimension[] = [
    {
      id: "hydration_balance",
      name: "Баланс увлажнения",
      score: composition.humectantScore,
      maxScore: 100,
      description: `${composition.humectants} гумектантов, ${composition.emollients} эмолентов`,
      impact: composition.humectantScore > 50 ? "positive" : "neutral",
    },
    {
      id: "barrier_repair",
      name: "Восстановление барьера",
      score: composition.barrierScore,
      maxScore: 100,
      description: composition.barrierIngredients.length > 0
        ? `${composition.barrierIngredients.length} барьер-компонентов`
        : "Нет специфичных компонентов",
      impact: composition.barrierScore > 60 ? "positive" : "neutral",
    },
    {
      id: "texture_appropriateness",
      name: "Текстура",
      score: textureAnalysis.score,
      maxScore: 100,
      description: textureAnalysis.isHeavy ? "Насыщенная, для сухой кожи" : textureAnalysis.isLight ? "Легкая, для жирной кожи" : "Универсальная",
      impact: "neutral",
    },
    {
      id: "anti_aging",
      name: "Антивозрастной потенциал",
      score: composition.antiAgingScore,
      maxScore: 100,
      description: composition.antiAging.length > 0
        ? `${composition.antiAging.length} антивозрастных компонентов`
        : "Базовый уход",
      impact: composition.antiAgingScore > 50 ? "positive" : "neutral",
    },
  ];

  // 6. Общий score (адаптивные веса по типу крема + baseline bonus)
  const overallScore = Math.min(100, Math.round(
    dimensions[0].score * weights.hydration +
    dimensions[1].score * weights.barrier +
    dimensions[2].score * weights.texture +
    dimensions[3].score * weights.antiAging +
    weights.baselineBonus
  ));

  // 7. Профиль
  const typeSpecificProfile: CreamProfile = {
    barrierSupport: {
      ceramidesFound: composition.barrierIngredients.some(i => i.toLowerCase().includes('ceramide')),
      cholesterolFound: composition.barrierIngredients.some(i => i.toLowerCase().includes('cholesterol')),
      fattyAcidsFound: composition.barrierIngredients.filter(i => i.toLowerCase().includes('fatty')),
      nmfsFound: composition.humectantList.filter(i => ['urea', 'sodium pca', 'amino acid'].some(n => i.toLowerCase().includes(n))),
      score: composition.barrierScore,
    },
    occlusionLevel: {
      level: composition.occlusives > 2 ? 'heavy' : composition.occlusives > 0 ? 'medium' : 'light',
      occlusiveIngredients: composition.occlusiveList,
      suitableFor: composition.occlusives > 2 ? 'very_dry' : composition.occlusives > 0 ? 'dry' : 'oily',
      score: Math.min(100, composition.occlusives * 20),
    },
    textureMatch: {
      gelBased: ingredients.some(i => i.name.toLowerCase().includes('gel')),
      creamBased: true,
      balmBased: composition.occlusives > 3,
      suitableForSkinType: textureAnalysis.isLight ? 'oily/combination' : textureAnalysis.isHeavy ? 'dry/very dry' : 'all',
    },
    dayNightSuitability: {
      hasSPF: ingredients.some(i => i.name.toLowerCase().includes('spf') || i.name.toLowerCase().includes('uv')),
      photosensitizingIngredients: ingredients
        .filter(i => ['retinol', 'aha', 'bha'].some(p => i.name.toLowerCase().includes(p)))
        .map(i => i.name),
      recommendedTime: textureAnalysis.isHeavy ? 'pm' : 'both',
    },
  };

  // 8. Вердикт
  const verdict = generateCreamVerdict(creamType, composition, textureAnalysis, profile);
  
  // 9. Рекомендации
  const nextSteps = generateCreamRecommendations(creamType, composition, textureAnalysis, profile);

  return {
    productType: "cream",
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
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    const dbEntry = dbMap.get(name);
    
    if (HUMECTANTS.some(h => name.includes(h)) || dbEntry?.category === 'humectant') humectantList.push(ing.name);
    if (EMOLLIENTS.some(e => name.includes(e)) || dbEntry?.category === 'emollient') emollientList.push(ing.name);
    if (OCCLUSIVES.some(o => name.includes(o)) || (dbEntry?.category === 'emollient' && dbEntry?.filmForming)) occlusiveList.push(ing.name);
    if (BARRIER_REPAIR.some(b => name.includes(b)) || dbEntry?.functions?.includes('barrier_repair')) barrierIngredients.push(ing.name);
    if (ANTI_AGING.some(a => name.includes(a)) || dbEntry?.functions?.includes('anti_aging')) antiAging.push(ing.name);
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
    humectantScore: Math.min(100, 30 + humectantList.length * 15),
    barrierScore: Math.min(100, barrierIngredients.length * 20),
    antiAgingScore: Math.min(100, antiAging.length * 15),
  };
}

function determineCreamType(ingredients: Ingredient[], composition: ReturnType<typeof analyzeCreamComposition>) {
  if (composition.barrierIngredients.length >= 3) return 'barrier-repair';
  if (composition.antiAging.length >= 2) return 'anti-aging';
  if (composition.occlusives >= 3) return 'nourishing';
  if (composition.humectants >= 3) return 'hydrating';
  return 'basic';
}

function calculateAdaptiveWeights(creamType: string) {
  switch (creamType) {
    case 'barrier-repair':
      return { hydration: 0.35, barrier: 0.40, texture: 0.20, antiAging: 0.05, baselineBonus: 5 };
    case 'anti-aging':
      return { hydration: 0.25, barrier: 0.20, texture: 0.20, antiAging: 0.35, baselineBonus: 5 };
    case 'nourishing':
      return { hydration: 0.25, barrier: 0.30, texture: 0.20, antiAging: 0.25, baselineBonus: 3 };
    case 'hydrating':
      return { hydration: 0.45, barrier: 0.20, texture: 0.20, antiAging: 0.15, baselineBonus: 5 };
    default:
      return { hydration: 0.30, barrier: 0.25, texture: 0.20, antiAging: 0.25, baselineBonus: 0 };
  }
}

function analyzeTexture(ingredients: Ingredient[]) {
  let heavyCount = 0;
  let lightCount = 0;
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (['petrolatum', 'beeswax', 'cocoa butter', 'heavy oil'].some(h => name.includes(h))) {
      heavyCount++;
    }
    if (['gel', 'water', 'light oil', 'squalane'].some(l => name.includes(l))) {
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
  profile: UserProfile
): RedFlag[] {
  const flags: RedFlag[] = [];
  
  if (composition.humectants === 0) {
    flags.push({
      id: "no_humectants",
      severity: "warning",
      message: "Нет гумектантов — крем может не увлажнять",
      recommendation: "Добавьте glycerin или hyaluronic acid",
    });
  }
  
  if (profile.skinType === 'oily' && composition.occlusives >= 3) {
    flags.push({
      id: "too_occlusive_for_oily",
      severity: "info",
      message: "Много окклюзивов для жирной кожи",
      recommendation: "Используйте меньшее количество или только на ночь",
    });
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
  profile: UserProfile
): DetailedProductAnalysis["verdict"] {
  
  const typeNames: Record<string, string> = {
    'barrier-repair': 'Восстанавливающий крем',
    'anti-aging': 'Антивозрастной крем',
    'nourishing': 'Питательный крем',
    'hydrating': 'Увлажняющий крем',
    'basic': 'Базовый крем',
  };
  
  return {
    category: typeNames[creamType] || 'Крем',
    oneLiner: creamType === 'barrier-repair' ? 'Восстановление кожного барьера и успокоение' : creamType === 'anti-aging' ? 'Уход с антивозрастными активами' : creamType === 'nourishing' ? 'Насыщенное питание' : 'Ежедневное увлажнение',
    detailedExplanation: `Крем с ${composition.humectants} гумектантами и ${composition.emollients} эмолентами.`,
    bestFor: [
      creamType === 'barrier-repair' ? 'Чувствительная и поврежденная кожа' : '',
      creamType === 'anti-aging' ? 'Зрелая кожа' : '',
      creamType === 'nourishing' ? 'Сухая кожа' : '',
      creamType === 'hydrating' ? 'Все типы кожи' : '',
    ].filter(Boolean),
    avoidIf: [
      textureAnalysis.isHeavy && profile.skinType === 'oily' ? 'Жирная кожа (может утяжелять)' : '',
    ].filter(Boolean),
  };
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateCreamRecommendations(
  creamType: string,
  composition: ReturnType<typeof analyzeCreamComposition>,
  textureAnalysis: ReturnType<typeof analyzeTexture>,
  profile: UserProfile
): string[] {
  const recs: string[] = [];
  
  recs.push("Наносите на влажную кожу после тонера/эссенции");
  recs.push("Утром — за 5-10 минут до макияжа (дать впитаться)");
  
  if (textureAnalysis.isHeavy) {
    recs.push("Тяжелую текстуру лучше использовать на ночь");
  }
  
  if (creamType === 'anti-aging') {
    recs.push("Используйте регулярно — эффект накопительный");
  }
  
  if (profile.skinType === 'dry') {
    recs.push("Можно наносить в 2 слоя на особо сухие зоны");
  }
  
  return recs;
}

export { HUMECTANTS, EMOLLIENTS, OCCLUSIVES };
