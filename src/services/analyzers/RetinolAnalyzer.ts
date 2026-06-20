/**
 * Retinol Analyzer — специфичный анализатор для ретиноловых средств
 * 
 * Проверяет:
 * 1. Концентрацию ретинола (0.1% / 0.3% / 0.5% / 1%+)
 * 2. Наличие энкапсуляции
 * 3. Стабилизаторы (витамин E, BHT)
 * 4. Отсутствие конфликтующих ингредиентов (кислоты, отдушки)
 * 5. pH совместимость
 */

import { Ingredient, UserProfile } from "../../types";
import { IngredientDBEntry } from "../../data/ingredientsDatabase";
import { 
  RetinolProfile, 
  RedFlag, 
  DetailedProductAnalysis,
  ProductDimension 
} from "../../types/productAnalysis";

// ═══════════════════════════════════════════════════════════════
//  КОНСТАНТЫ ДЛЯ АНАЛИЗА (Fallback)
// ═══════════════════════════════════════════════════════════════

/** @deprecated Используйте dbEntry.category === 'active' && dbEntry.functions.includes('anti_aging') */
const RETINOL_FORMS = [
  'retinol',
  'retinal',
  'retinaldehyde', 
  'retinyl palmitate',
  'retinyl acetate',
  'hydroxypinacolone retinoate',
  'hpr',
  'tretinoin',
  'adapalene',
  'tazarotene',
  'isotretinoin'
];

/** @deprecated Используйте dbEntry.category === 'antioxidant' */
const RETINOL_STABILIZERS = [
  'tocopherol',
  'vitamin e',
  'bht',
  'butylated hydroxytoluene',
  'bha',
  'butylated hydroxyanisole'
];

/** @deprecated Используйте dbEntry.category === 'antioxidant' */
const RETINOL_PROTECTORS = [
  'ferulic acid',
  'ascorbyl palmitate',
  'sodium metabisulfite'
];

/** @deprecated Используйте dbEntry.conflicts */
const RETINOL_CONFLICTS = [
  'glycolic acid',
  'lactic acid',
  'salicylic acid',
  'mandelic acid',
  'citric acid',
  'vitamin c',
  'l-ascorbic acid',
  'benzoyl peroxide'
];

/** @deprecated Используйте dbEntry.category === 'fragrance' или dbEntry.scalpIrritant */
const IRRITANTS = [
  'parfum',
  'parfum.',
  'perfume',
  'fragrance',
  'essential oil',
  'menthol',
  'peppermint',
  'eucalyptus',
  'limonene',
  'linalool',
  'geraniol',
  'citronellol',
  'eugenol'
];

/** @deprecated Используйте dbEntry.functions.includes('penetration_enhancer') */
const PENETRATION_ENHANCERS = [
  'dimethyl isosorbide',
  'propylene glycol',
  'ethylhexylglycerin',
  'lecithin'
];

export interface RetinolAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

export function analyzeRetinol(input: RetinolAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile, productName } = input;

  // 1. Находим форму ретинола и оцениваем концентрацию
  const retinolInfo = findRetinolForm(ingredients, dbMap);
  
  // 2. Проверяем стабилизацию
  const stabilization = analyzeStabilization(ingredients, dbMap);
  
  // 3. Проверяем раздражители
  const irritantLevel = analyzeIrritants(ingredients, dbMap);
  
  // 4. Проверяем конфликты
  const conflicts = analyzeRetinolConflicts(ingredients, dbMap);
  
  // 5. Проверяем пенетранты
  const penetration = analyzePenetration(ingredients);
  
  // 6. Собираем red flags
  const redFlags = collectRetinolRedFlags(
    retinolInfo,
    stabilization,
    irritantLevel,
    conflicts,
    ingredients
  );

  // 7. Формируем измерения
  const dimensions: ProductDimension[] = [
    {
      id: "retinol_concentration",
      name: "Концентрация ретинола",
      score: estimateConcentrationScore(retinolInfo.estimatedLevel),
      maxScore: 100,
      description: retinolInfo.form 
        ? `Форма: ${retinolInfo.form}, уровень: ${retinolInfo.estimatedLevel}` 
        : "Ретинол не обнаружен",
      impact: retinolInfo.form ? "positive" : "negative",
    },
    {
      id: "stabilization",
      name: "Стабилизация формулы",
      score: stabilization.score,
      maxScore: 100,
      description: stabilization.summary,
      impact: stabilization.score > 70 ? "positive" : "neutral",
    },
    {
      id: "gentleness",
      name: "Мягкость формулы",
      score: 100 - irritantLevel.score, // Инвертируем - чем меньше раздражителей, тем лучше
      maxScore: 100,
      description: irritantLevel.irritantsFound.length === 0 
        ? "Нет раздражителей — отлично для чувствительной кожи"
        : `${irritantLevel.irritantsFound.length} потенциальных раздражителей`,
      impact: irritantLevel.irritantsFound.length > 2 ? "negative" : "positive",
    },
    {
      id: "compatibility",
      name: "Совместимость компонентов",
      score: conflicts.score,
      maxScore: 100,
      description: conflicts.summary,
      impact: conflicts.conflictsFound.length > 0 ? "negative" : "positive",
    },
  ];

  // 8. Общий score
  const overallScore = Math.round(
    dimensions[0].score * 0.30 + // Концентрация
    dimensions[1].score * 0.25 +   // Стабилизация
    dimensions[2].score * 0.25 +   // Мягкость
    dimensions[3].score * 0.20    // Совместимость
  );

  // 9. Формируем профиль
  const typeSpecificProfile: RetinolProfile = {
    retinolConcentration: {
      estimatedLevel: retinolInfo.estimatedLevel,
      hasEncapsulation: hasEncapsulation(ingredients),
      score: dimensions[0].score,
    },
    stabilization: {
      score: stabilization.score,
      stabilizersFound: stabilization.stabilizersFound,
      antioxidantsFound: stabilization.protectorsFound,
      summary: stabilization.summary,
    },
    irritantLevel: {
      score: irritantLevel.score,
      irritantsFound: irritantLevel.irritantsFound,
      fragranceFree: !ingredients.some(i => 
        ['parfum', 'fragrance', 'perfume'].some(f => i.name.toLowerCase().includes(f))
      ),
      alcoholFree: !ingredients.some(i => 
        i.name.toLowerCase().includes('alcohol denat') || i.name.toLowerCase().includes('sd alcohol')
      ),
    },
    pHCompatibility: {
      optimal: true, // По умолчанию, без лабораторного анализа не определить
      bufferIngredients: findBufferIngredients(ingredients),
    },
  };

  // 10. Вердикт
  const verdict = generateRetinolVerdict(retinolInfo, stabilization, irritantLevel, conflicts);
  
  // 11. Рекомендации
  const nextSteps = generateRetinolRecommendations(retinolInfo, stabilization, irritantLevel, conflicts, profile);

  return {
    productType: "retinol",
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

function findRetinolForm(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>
): { form: string | null; estimatedLevel: 'low' | 'medium' | 'high' | 'very_high' | 'none' } {
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    const dbEntry = dbMap.get(name);
    
    const isRetinoid = RETINOL_FORMS.some(rf => name.includes(rf)) || 
                      (dbEntry?.category === 'active' && dbEntry?.functions?.includes('anti_aging') && 
                       (name.includes('retin') || name.includes('hpr') || name.includes('tretinoin')));
    
    if (isRetinoid) {
      const form = dbEntry?.name || name;
      // Оценка концентрации по позиции в составе
      const pos = ing.position;
      let level: 'low' | 'medium' | 'high' | 'very_high';
      
      if (pos < 3) level = 'high';
      else if (pos < 6) level = 'medium';
      else if (pos < 10) level = 'low';
      else level = 'low';
      
      // Корректировка для производных
      if (name.includes('hpr') || name.includes('hydroxypinacolone') || name.includes('palmitate')) {
        level = (name.includes('palmitate')) ? 'low' : 'medium';
      }
      
      return { form, estimatedLevel: level };
    }
  }
  
  return { form: null, estimatedLevel: 'none' };
}

function analyzeStabilization(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>
): { score: number; stabilizersFound: string[]; protectorsFound: string[]; summary: string } {
  
  const stabilizersFound: string[] = [];
  const protectorsFound: string[] = [];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    const dbEntry = dbMap.get(name);
    
    if (RETINOL_STABILIZERS.some(s => name.includes(s)) || dbEntry?.category === 'antioxidant') {
      stabilizersFound.push(ing.name);
    }
    if (RETINOL_PROTECTORS.some(p => name.includes(p)) || dbEntry?.category === 'antioxidant') {
      protectorsFound.push(ing.name);
    }
  }
  
  let score = 50; // Базовый
  if (stabilizersFound.length > 0) score += 25;
  if (protectorsFound.length > 0) score += 25;
  
  let summary: string;
  if (stabilizersFound.length === 0 && protectorsFound.length === 0) {
    summary = "Нет специфичных стабилизаторов — используйте быстро";
  } else if (stabilizersFound.length > 0 && protectorsFound.length > 0) {
    summary = `Отличная защита: ${stabilizersFound.length} стабилизаторов, ${protectorsFound.length} антиоксидантов`;
  } else {
    summary = `${stabilizersFound.length} стабилизаторов, ${protectorsFound.length} антиоксидантов`;
  }
  
  return { score, stabilizersFound, protectorsFound, summary };
}

function analyzeIrritants(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>
): { score: number; irritantsFound: string[]; fragranceFree: boolean; alcoholFree: boolean } {
  
  const irritantsFound: string[] = [];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    const dbEntry = dbMap.get(name);

    if (IRRITANTS.some(irr => name.includes(irr)) || dbEntry?.category === 'fragrance' || dbEntry?.scalpIrritant) {
      irritantsFound.push(ing.name);
    }
  }
  
  const score = Math.min(100, irritantsFound.length * 15);
  
  const fragranceFree = !ingredients.some(i => 
    ['parfum', 'fragrance', 'perfume'].some(f => i.name.toLowerCase().includes(f))
  );
  
  const alcoholFree = !ingredients.some(i => 
    i.name.toLowerCase().includes('alcohol denat') || i.name.toLowerCase().includes('sd alcohol')
  );
  
  return { score, irritantsFound, fragranceFree, alcoholFree };
}

function analyzeRetinolConflicts(
  ingredients: Ingredient[],
  _dbMap: Map<string, IngredientDBEntry>
): { score: number; conflictsFound: string[]; summary: string } {
  
  const conflictsFound: string[] = [];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (RETINOL_CONFLICTS.some(c => name.includes(c))) {
      conflictsFound.push(ing.name);
    }
  }
  
  const score = Math.max(0, 100 - conflictsFound.length * 25);
  
  const summary = conflictsFound.length === 0
    ? "Нет конфликтующих компонентов"
    : `${conflictsFound.length} конфликта: ${conflictsFound.slice(0, 3).join(', ')} — используйте в разное время`;
  
  return { score, conflictsFound, summary };
}

function analyzePenetration(ingredients: Ingredient[]): {
  hasPenetrationEnhancers: boolean;
  enhancersFound: string[];
  summary: string;
} {
  const enhancersFound: string[] = [];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (PENETRATION_ENHANCERS.some(pe => name.includes(pe))) {
      enhancersFound.push(ing.name);
    }
  }
  
  const hasPenetrationEnhancers = enhancersFound.length > 0;
  const summary = hasPenetrationEnhancers
    ? `Пенетранты: ${enhancersFound.join(', ')}`
    : "Нет пенетрантов — наносите на влажную кожу";
  
  return { hasPenetrationEnhancers, enhancersFound, summary };
}

function hasEncapsulation(ingredients: Ingredient[]): boolean {
  // Энкапсуляция обычно указывается в названии или описании
  // В реальности трудно определить без данных производителя
  const encapsulationKeywords = ['encapsulated', 'liposome', 'niosome', 'microsponge'];
  return ingredients.some(ing => 
    encapsulationKeywords.some(kw => ing.name.toLowerCase().includes(kw))
  );
}

function findBufferIngredients(ingredients: Ingredient[]): string[] {
  const buffers = ['citric acid', 'sodium hydroxide', 'triethanolamine', 'tromethamine'];
  return ingredients
    .filter(ing => buffers.some(b => ing.name.toLowerCase().includes(b)))
    .map(ing => ing.name);
}

function estimateConcentrationScore(level: string): number {
  switch (level) {
    case 'none': return 0;
    case 'low': return 60;
    case 'medium': return 85;
    case 'high': return 95;
    case 'very_high': return 100;
    default: return 50;
  }
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function collectRetinolRedFlags(
  retinolInfo: { form: string | null; estimatedLevel: string },
  stabilization: { stabilizersFound: string[]; protectorsFound: string[] },
  irritantLevel: { irritantsFound: string[]; score: number },
  conflicts: { conflictsFound: string[]; score: number },
  ingredients: Ingredient[]
): RedFlag[] {
  const flags: RedFlag[] = [];
  
  // Нет ретинола
  if (!retinolInfo.form) {
    flags.push({
      id: "no_retinol",
      severity: "critical",
      message: "Ретинол не обнаружен в составе",
      recommendation: "Это не ретиноловое средство",
    });
    return flags;
  }
  
  // Высокая концентрация без стабилизаторов
  if ((retinolInfo.estimatedLevel === 'high' || retinolInfo.estimatedLevel === 'very_high') 
      && stabilization.stabilizersFound.length === 0) {
    flags.push({
      id: "high_unstable",
      severity: "warning",
      message: `Высокая концентрация ${retinolInfo.form} без стабилизаторов`,
      recommendation: "Храните в холодильнике, используйте в течение 3 месяцев",
    });
  }
  
  // Конфликты с кислотами
  if (conflicts.conflictsFound.length > 0) {
    flags.push({
      id: "acid_conflict",
      severity: "critical",
      message: `Конфликт: ${conflicts.conflictsFound.slice(0, 2).join(', ')}`,
      recommendation: "Не используйте с кислотами в одной рутине. Разделите на утро/вечер",
    });
  }
  
  // Много раздражителей
  if (irritantLevel.irritantsFound.length > 3) {
    flags.push({
      id: "many_irritants",
      severity: "warning",
      message: `${irritantLevel.irritantsFound.length} потенциальных раздражителя`,
      recommendation: "Может вызвать сенсибилизацию при частом использовании",
    });
  }
  
  // Отдушки в высокой концентрации
  const fragrance = ingredients.find(i => 
    ['parfum', 'fragrance', 'perfume'].some(f => i.name.toLowerCase().includes(f))
  );
  if (fragrance && fragrance.position < 5 && retinolInfo.estimatedLevel === 'high') {
    flags.push({
      id: "fragrance_high_retinol",
      severity: "warning",
      message: "Отдушка в первых 5 ингредиентах + высокий ретинол",
      recommendation: "Риск раздражения. Рекомендуется fragrance-free для высоких концентраций",
    });
  }
  
  return flags;
}

// ═══════════════════════════════════════════════════════════════
//  ВЕРДИКТ
// ═══════════════════════════════════════════════════════════════

function generateRetinolVerdict(
  retinolInfo: { form: string | null; estimatedLevel: string },
  stabilization: { stabilizersFound: string[]; protectorsFound: string[] },
  irritantLevel: { irritantsFound: string[]; fragranceFree: boolean },
  conflicts: { conflictsFound: string[] }
): DetailedProductAnalysis["verdict"] {
  
  if (!retinolInfo.form) {
    return {
      category: "Не ретиноловое средство",
      oneLiner: "В составе не обнаружен ретинол или его производные",
      detailedExplanation: "Продукт не содержит ретиноидов. Для антивозрастного эффекта добавьте ретинол в рутину отдельно.",
      bestFor: ["Базовый уход без активов"],
      avoidIf: ["Ожидание антивозрастного эффекта ретинола"],
    };
  }
  
  let category: string;
  let oneLiner: string;
  
  const concentrationLabel = retinolInfo.estimatedLevel === 'low' ? 'мягкий' :
                              retinolInfo.estimatedLevel === 'medium' ? 'средний' :
                              retinolInfo.estimatedLevel === 'high' ? 'сильный' : 'очень сильный';
  
  category = `Ретинол ${concentrationLabel}`;
  oneLiner = `${retinolInfo.form} — ${concentrationLabel} антивозрастной уход`;
  
  // Детальное описание
  const parts: string[] = [];
  parts.push(`Содержит ${retinolInfo.form}.`);
  
  if (stabilization.stabilizersFound.length > 0) {
    parts.push(`Защищен стабилизаторами.`);
  }
  
  if (irritantLevel.fragranceFree) {
    parts.push(`Без отдушек — подходит для чувствительной кожи.`);
  }
  
  if (conflicts.conflictsFound.length > 0) {
    parts.push(`Требует осторожности при совместном использовании.`);
  }
  
  return {
    category,
    oneLiner,
    detailedExplanation: parts.join(" "),
    bestFor: [
      "Антивозрастной уход",
      "Сокращение морщин",
      "Выравнивание тона",
      retinolInfo.estimatedLevel === 'low' ? "Начинающие с ретинолом" : "Опытные пользователи"
    ],
    avoidIf: [
      "Беременность",
      "Кормление грудью",
      conflicts.conflictsFound.length > 0 ? "Одновременное использование с кислотами" : "",
      retinolInfo.estimatedLevel === 'high' ? "Новички без адаптации" : ""
    ].filter(Boolean),
  };
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateRetinolRecommendations(
  retinolInfo: { form: string | null; estimatedLevel: string },
  stabilization: { stabilizersFound: string[] },
  irritantLevel: { irritantsFound: string[] },
  conflicts: { conflictsFound: string[] },
  profile: UserProfile
): string[] {
  const recommendations: string[] = [];
  
  if (!retinolInfo.form) return recommendations;
  
  // Базовые рекомендации
  recommendations.push("Используйте только вечером (фоточувствительность)");
  recommendations.push("Обязательно наносите SPF 30+ утром");
  
  // По концентрации
  if (retinolInfo.estimatedLevel === 'low') {
    recommendations.push("Можно использовать ежедневно после адаптации");
  } else if (retinolInfo.estimatedLevel === 'medium') {
    recommendations.push("Начните с 2-3 раз в неделю, постепенно увеличивая частоту");
  } else {
    recommendations.push("Начните с 1 раза в неделю, медленно наращивая частоту");
  }
  
  // При конфликтах
  if (conflicts.conflictsFound.length > 0) {
    recommendations.push(`Не используйте одновременно с: ${conflicts.conflictsFound.slice(0, 2).join(', ')}`);
  }
  
  // Для чувствительной кожи
  if (profile.skinType === 'sensitive' || irritantLevel.irritantsFound.length > 0) {
    recommendations.push("Для чувствительной кожи: наносите через увлажняющий крем (сэндвич-метод)");
  }
  
  // Хранение
  if (stabilization.stabilizersFound.length === 0) {
    recommendations.push("Храните в прохладном темном месте для сохранения стабильности");
  }
  
  return recommendations;
}

export { RETINOL_FORMS, RETINOL_STABILIZERS, RETINOL_CONFLICTS };
