/**
 * Serum Analyzer — специфичный анализатор для сывороток
 * 
 * Проверяет:
 * 1. Концентрацию активов (minEffectivePct)
 * 2. Совместимость активов (конфликты/синергии)
 * 3. Наличие пенетрантов
 * 4. Стабильность формулы
 */

import { Ingredient, UserProfile } from "../../types";
import { IngredientDBEntry } from "../../data/ingredientsDatabase";
import { parseDeclaredConcentration } from "../../utils/inciParser";
import { 
  SerumProfile, 
  RedFlag, 
  DetailedProductAnalysis,
  ProductDimension 
} from "../../types/productAnalysis";

// Локальная копия cleanName для избежания циклических зависимостей
function cleanName(name: string): string {
  return name
    .replace(/\([^)]*\)/g, "")
    .replace(/\d+[\.,]?\d*\s*%/g, "")
    .replace(/\*/g, "")
    .trim()
    .toLowerCase();
}

// ═══════════════════════════════════════════════════════════════
//  POSITION / CONCENTRATION WEIGHTING
// ═══════════════════════════════════════════════════════════════

function getPositionWeight(position: number, concentration?: string): number {
  let weight = 0.3;
  if (position < 3) weight = 3;
  else if (position < 6) weight = 2;
  else if (position < 10) weight = 1;

  if (concentration) {
    const declared = parseDeclaredConcentration(concentration);
    if (declared !== null) {
      if (declared >= 50) weight *= 2.5;
      else if (declared >= 10) weight *= 1.8;
      else if (declared >= 1) weight *= 1.3;
      else if (declared >= 0.1) weight *= 0.8;
    }
  }

  return weight;
}

// ═══════════════════════════════════════════════════════════════
//  КОНСТАНТЫ ДЛЯ АНАЛИЗА (Fallback)
// ═══════════════════════════════════════════════════════════════

/** @deprecated Используйте dbEntry.conflicts */
// Активы, которые не должны быть вместе в одном продукте
const ACTIVES_CONFLICTS: Record<string, string[]> = {
  "retinol": ["vitamin c", "ascorbic acid", "l-ascorbic acid", "aha", "bha", "benzoyl peroxide"],
  "l-ascorbic acid": ["niacinamide", "retinol", "copper peptides"],
  "aha": ["retinol", "copper peptides"],
  "bha": ["retinol", "copper peptides"],
  "benzoyl peroxide": ["retinol", "vitamin c", "peptides"],
  "copper peptides": ["vitamin c", "aha", "bha", "retinol"],
};

/** @deprecated Используйте dbEntry.synergies */
// Активы, которые усиливают друг друга
const ACTIVES_SYNERGIES: Record<string, string[]> = {
  "niacinamide": ["zinc pca", "hyaluronic acid", "ceramides", "peptides"],
  "vitamin c": ["vitamin e", "ferulic acid"],
  "retinol": ["ceramides", "peptides", "hyaluronic acid"],
  "hyaluronic acid": ["niacinamide", "ceramides", "peptides"],
};

/** @deprecated Используйте dbEntry.functions.includes('penetration_enhancer') */
// Пенетранты (усилители проникновения)
const PENETRATION_ENHANCERS = [
  "propylene glycol",
  "propanediol",
  "butylene glycol",
  "ethylhexylglycerin",
  "dimethyl isosorbide",
  "lecithin",
  "phospholipids",
  "propylene glycol alginate",
];

/** @deprecated Используйте dbEntry.notes */
// Нестабильные активы и их стабилизаторы
const UNSTABLE_ACTIVES: Record<string, { stabilizers: string[]; enemies: string[] }> = {
  "l-ascorbic acid": {
    stabilizers: ["vitamin e", "ferulic acid", "sodium metabisulfite"],
    enemies: ["water", "metal ions", "high ph"],
  },
  "retinol": {
    stabilizers: ["vitamin e", "bht", "bha"],
    enemies: ["oxygen", "light", "high temperature"],
  },
  "retinal": {
    stabilizers: ["vitamin e", "antioxidants"],
    enemies: ["oxygen", "light"],
  },
};

// ═══════════════════════════════════════════════════════════════
//  GOAL-DRIVEN SCORING — Serum
// ═══════════════════════════════════════════════════════════════

type SerumGoal = 'anti_aging' | 'anti_acne' | 'brightening' | 'barrier_repair' | 'hydration' | 'general';

const GOAL_MARKERS: Record<string, string[]> = {
  anti_aging: ['retinol', 'retinal', 'retinyl palmitate', 'granactive retinoid', 'hpr', 'peptide', 'matrixyl', 'argireline', 'copper peptide', 'growth factor', 'bakuchiol', 'adenosine'],
  anti_acne: ['salicylic acid', 'bha', 'benzoyl peroxide', 'azelaic acid', 'tea tree', 'zinc pca', 'sulfur'],
  brightening: ['vitamin c', 'ascorbic acid', 'niacinamide', 'alpha arbutin', 'tranexamic acid', 'kojic acid', 'licorice', 'azelaic acid'],
  barrier_repair: ['ceramide', 'squalane', 'panthenol', 'cholesterol', 'phytosphingosine', 'fatty acid', 'centella', 'madecassoside', 'allantoin'],
  hydration: ['hyaluronic acid', 'glycerin', 'beta-glucan', 'urea', 'sodium pca', 'polyglutamic acid', 'panthenol'],
};

interface SerumWeights {
  concentration: number;
  compatibility: number;
  penetration: number;
  stability: number;
  baselineBonus: number; // 0–15 points added to overall
}

interface GoalScores {
  goal: SerumGoal;
  scores: Record<string, number>;
}

function determineSerumGoal(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>): GoalScores {
  const scores: Record<string, number> = {};
  
  for (const [goal, markers] of Object.entries(GOAL_MARKERS)) {
    scores[goal] = 0;
    for (const marker of markers) {
      for (const ing of ingredients) {
        const name = cleanName(ing.name);
        if (name.includes(marker)) {
          scores[goal] += getPositionWeight(ing.position, ing.concentration);
        }
      }
    }
    // Also check dbMap category/functions for additional hits
    for (const ing of ingredients) {
      const db = dbMap.get(cleanName(ing.name));
      if (!db) continue;
      const funcs = (db.functions || []).map(f => f.toLowerCase());
      const name = cleanName(ing.name);
      
      if (goal === 'anti_aging' && (funcs.some(f => f.includes('anti_aging') || f.includes('collagen') || f.includes('wrinkle')))) scores[goal] += getPositionWeight(ing.position, ing.concentration) * 1.5;
      if (goal === 'anti_acne' && (funcs.some(f => f.includes('acne') || f.includes('antimicrobial')))) scores[goal] += getPositionWeight(ing.position, ing.concentration) * 1.5;
      if (goal === 'brightening' && (funcs.some(f => f.includes('brightening') || f.includes('pigment')))) scores[goal] += getPositionWeight(ing.position, ing.concentration) * 1.5;
      if (goal === 'barrier_repair' && (funcs.some(f => f.includes('barrier') || f.includes('repair')))) scores[goal] += getPositionWeight(ing.position, ing.concentration) * 1.5;
      if (goal === 'hydration' && (funcs.some(f => f.includes('hydration') || f.includes('humectant')))) scores[goal] += getPositionWeight(ing.position, ing.concentration) * 1.5;
    }
  }
  
  let bestGoal: SerumGoal = 'general';
  let bestScore = 0;
  
  for (const [goal, score] of Object.entries(scores)) {
    if (score > bestScore) {
      bestScore = score;
      bestGoal = goal as SerumGoal;
    }
  }
  
  return {
    goal: bestScore >= 1.5 ? bestGoal : 'general',
    scores,
  };
}

function calculateSerumWeights(goal: SerumGoal): SerumWeights {
  switch (goal) {
    case 'anti_aging':
      return { concentration: 0.35, compatibility: 0.10, penetration: 0.30, stability: 0.25, baselineBonus: 5 };
    case 'anti_acne':
      return { concentration: 0.35, compatibility: 0.20, penetration: 0.25, stability: 0.20, baselineBonus: 5 };
    case 'brightening':
      return { concentration: 0.35, compatibility: 0.15, penetration: 0.25, stability: 0.25, baselineBonus: 5 };
    case 'barrier_repair':
      return { concentration: 0.20, compatibility: 0.30, penetration: 0.15, stability: 0.35, baselineBonus: 5 };
    case 'hydration':
      return { concentration: 0.25, compatibility: 0.25, penetration: 0.15, stability: 0.35, baselineBonus: 5 };
    case 'general':
    default:
      return { concentration: 0.35, compatibility: 0.30, penetration: 0.20, stability: 0.15, baselineBonus: 0 };
  }
}

export interface SerumAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

export function analyzeSerum(input: SerumAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile, productName } = input;
  
  // Находим все активы
  const actives = ingredients.filter(ing => {
    const db = dbMap.get(cleanName(ing.name));
    return db?.category === "active" && db.rating !== "bad";
  });
  
  // 1. Анализ концентрации активов
  const activesConcentration = analyzeActivesConcentration(actives, dbMap);
  
  // 2. Анализ совместимости активов
  const activesCompatibility = analyzeActivesCompatibility(actives, dbMap);
  
  // 3. Анализ пенетрантов
  const penetrationSupport = analyzePenetrationSupport(ingredients, dbMap);
  
  // 4. Анализ стабильности
  const formulaStability = analyzeFormulaStability(actives, ingredients, dbMap);
  
  // 5. Сбор red flags
  const redFlags = collectSerumRedFlags(
    actives, 
    ingredients, 
    activesCompatibility, 
    formulaStability, 
    penetrationSupport,
    dbMap
  );
  
  // Определяем цель продукта и адаптивные веса
  const goalResult = determineSerumGoal(ingredients, dbMap);
  const goal = goalResult.goal;
  const goalScores = goalResult.scores;
  const weights = calculateSerumWeights(goal);

  // 6. Формируем измерения (dimensions)
  const dimensions: ProductDimension[] = [
    {
      id: "actives_concentration",
      name: "Концентрация активов",
      score: activesConcentration.score,
      maxScore: 100,
      description: activesConcentration.summary,
      impact: activesConcentration.score > 70 ? "positive" : activesConcentration.score < 40 ? "negative" : "neutral",
    },
    {
      id: "actives_compatibility",
      name: "Совместимость активов",
      score: activesCompatibility.score,
      maxScore: 100,
      description: activesCompatibility.summary,
      impact: activesCompatibility.conflicts.length > 0 ? "negative" : activesCompatibility.synergies.length > 0 ? "positive" : "neutral",
    },
    {
      id: "penetration",
      name: "Проникновение",
      score: penetrationSupport.score,
      maxScore: 100,
      description: penetrationSupport.summary,
      impact: penetrationSupport.hasPenetrationEnhancers ? "positive" : actives.length > 0 ? "negative" : "neutral",
    },
    {
      id: "stability",
      name: "Стабильность формулы",
      score: formulaStability.score,
      maxScore: 100,
      description: formulaStability.summary,
      impact: formulaStability.unstableActives.length > 0 && formulaStability.stabilizersFound.length === 0 ? "negative" : "positive",
    },
  ];
  
  // 7. Общий score (взвешенный, goal-driven)
  const rawScore = Math.round(
    activesConcentration.score * weights.concentration +
    activesCompatibility.score * weights.compatibility +
    penetrationSupport.score * weights.penetration +
    formulaStability.score * weights.stability +
    weights.baselineBonus
  );
  const overallScore = Math.min(100, rawScore);
  
  // 8. Формируем вердикт
  const verdict = generateSerumVerdict(
    actives, 
    activesConcentration, 
    activesCompatibility, 
    formulaStability,
    redFlags,
    goalScores
  );
  
  // 9. Рекомендации
  const nextSteps = generateSerumRecommendations(
    actives, 
    activesCompatibility, 
    formulaStability, 
    penetrationSupport,
    redFlags
  );
  
  return {
    productType: "serum",
    overallScore,
    dimensions,
    redFlags,
    typeSpecificProfile: {
      activesConcentration,
      activesCompatibility,
      penetrationSupport,
      formulaStability,
    } as SerumProfile,
    verdict,
    nextSteps,
  };
}

function analyzeActivesConcentration(
  actives: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>
): SerumProfile["activesConcentration"] {
  const activesFound: string[] = [];
  const activesBelowThreshold: string[] = [];
  
  let totalScore = 0;
  
  actives.forEach(active => {
    const db = dbMap.get(cleanName(active.name));
    if (!db) return;
    
    activesFound.push(db.name);
    
    // Проверяем концентрацию
    // В реальности здесь должен быть анализ позиции в составе + typicalConcentration
    // Сейчас упрощённая версия: если minEffectivePct указан и позиция высокая — ок
    if (db.minEffectivePct !== null && db.minEffectivePct !== undefined) {
      // Если актив в первых 5 позициях, считаем что концентрация достаточная
      const position = active.position;
      const likelyConcentration = position < 3 ? 5 : position < 6 ? 2 : 1;
      
      if (likelyConcentration >= db.minEffectivePct) {
        totalScore += 25; // Полный балл за этот актив
      } else {
        totalScore += 10; // Частичный балл
        activesBelowThreshold.push(`${db.name} (нужно ${db.minEffectivePct}%, вероятно меньше)`);
      }
    } else {
      // Если minEffectivePct неизвестен, даём средний балл
      totalScore += 15;
    }
  });
  
  // Нормализуем score к 0-100
  const maxPossibleScore = actives.length * 25 || 100;
  const normalizedScore = Math.min(100, Math.round((totalScore / maxPossibleScore) * 100));
  
  let summary: string;
  if (actives.length === 0) {
    summary = "Активные компоненты не обнаружены";
  } else if (activesBelowThreshold.length === 0) {
    summary = `${actives.length} активов в достаточной концентрации`;
  } else {
    summary = `${actives.length} активов, ${activesBelowThreshold.length} ниже оптимальной концентрации`;
  }
  
  return {
    score: normalizedScore,
    activesFound,
    activesBelowThreshold,
    summary,
  };
}

function analyzeActivesCompatibility(
  actives: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>
): SerumProfile["activesCompatibility"] {
  const conflicts: string[] = [];
  const synergies: string[] = [];
  
  const activeNames = actives.map(a => {
    const db = dbMap.get(cleanName(a.name));
    return db?.name?.toLowerCase() || a.name.toLowerCase();
  });
  
  // Проверяем конфликты и синергии по DB
  actives.forEach((active, _i) => {
    const name = cleanName(active.name);
    const db = dbMap.get(name);
    if (!db) return;

    // Синергии из БД
    if (db.synergies) {
      db.synergies.forEach(synergy => {
        if (activeNames.some(an => an.includes(synergy.toLowerCase()) || synergy.toLowerCase().includes(an))) {
          synergies.push(`${db.name} + ${synergy} (усиление из БД)`);
        }
      });
    }

    // Конфликты из БД
    if (db.conflicts) {
      db.conflicts.forEach(conflict => {
        if (activeNames.some(an => an.includes(conflict.toLowerCase()) || conflict.toLowerCase().includes(an))) {
          conflicts.push(`${db.name} + ${conflict} (конфликт из БД)`);
        }
      });
    }
  });

  // Fallback на жесткие списки
  activeNames.forEach((name1, i) => {
    activeNames.forEach((name2, j) => {
      if (i >= j) return;
      
      if (ACTIVES_CONFLICTS[name1]?.includes(name2) || ACTIVES_CONFLICTS[name2]?.includes(name1)) {
        conflicts.push(`${name1} + ${name2} (legacy)`);
      }
      
      if (ACTIVES_SYNERGIES[name1]?.includes(name2) || ACTIVES_SYNERGIES[name2]?.includes(name1)) {
        synergies.push(`${name1} + ${name2} (legacy усиление)`);
      }
    });
  });
  
  // Удаляем дубли
  const uniqueConflicts = [...new Set(conflicts)];
  const uniqueSynergies = [...new Set(synergies)];
  
  // Score: каждый конфликт -20, каждая синергия +15
  let score = 70; // Базовый score
  score -= uniqueConflicts.length * 20;
  score += uniqueSynergies.length * 15;
  score = Math.max(0, Math.min(100, score));
  
  let summary: string;
  if (uniqueConflicts.length === 0 && uniqueSynergies.length === 0) {
    summary = "Нет явных конфликтов или усилений между активами";
  } else if (uniqueConflicts.length === 0) {
    summary = `${uniqueSynergies.length} усилений между активами`;
  } else if (uniqueSynergies.length === 0) {
    summary = `${uniqueConflicts.length} конфликтов между активами`;
  } else {
    summary = `${uniqueConflicts.length} конфликтов, ${uniqueSynergies.length} усилений`;
  }
  
  return {
    score,
    conflicts: uniqueConflicts,
    synergies: uniqueSynergies,
    summary,
  };
}

function analyzePenetrationSupport(
  ingredients: Ingredient[],
  _dbMap: Map<string, IngredientDBEntry>
): SerumProfile["penetrationSupport"] {
  const enhancersFound: string[] = [];
  
  ingredients.forEach(ing => {
    const name = ing.name.toLowerCase();
    if (PENETRATION_ENHANCERS.some(pe => name.includes(pe))) {
      enhancersFound.push(ing.name);
    }
  });
  
  const hasPenetrationEnhancers = enhancersFound.length > 0;
  
  // Score: есть пенетранты = 85, нет = 50
  const score = hasPenetrationEnhancers ? 85 : 50;
  
  const summary = hasPenetrationEnhancers 
    ? `Пенетранты найдены: ${enhancersFound.join(", ")}`
    : "Пенетранты не обнаружены — актины могут работать поверхностно";
  
  return {
    score,
    hasPenetrationEnhancers,
    enhancersFound,
    summary,
  };
}

function analyzeFormulaStability(
  actives: Ingredient[],
  allIngredients: Ingredient[],
  _dbMap: Map<string, IngredientDBEntry>
): SerumProfile["formulaStability"] {
  const unstableActives: string[] = [];
  const stabilizersFound: string[] = [];
  
  // Проверяем нестабильные активы
  actives.forEach(active => {
    const name = active.name.toLowerCase();
    const unstableEntry = Object.entries(UNSTABLE_ACTIVES).find(
      ([key]) => name.includes(key)
    );
    
    if (unstableEntry) {
      const [activeName, data] = unstableEntry;
      unstableActives.push(activeName);
      
      // Ищем стабилизаторы
      allIngredients.forEach(ing => {
        const ingName = ing.name.toLowerCase();
        if (data.stabilizers.some(stab => ingName.includes(stab))) {
          stabilizersFound.push(`${ing.name} (для ${activeName})`);
        }
      });
    }
  });
  
  // Score: нет нестабильных = 90, есть но со стабилизаторами = 75, есть без стабилизаторов = 40
  let score: number;
  if (unstableActives.length === 0) {
    score = 90;
  } else if (stabilizersFound.length > 0) {
    score = 75;
  } else {
    score = 40;
  }
  
  let summary: string;
  if (unstableActives.length === 0) {
    summary = "Нестабильных активов не обнаружено";
  } else if (stabilizersFound.length > 0) {
    summary = `${unstableActives.length} нестабильных активов со стабилизаторами`;
  } else {
    summary = `${unstableActives.length} нестабильных активов без стабилизаторов — риск окисления`;
  }
  
  return {
    score,
    unstableActives,
    stabilizersFound,
    summary,
  };
}

function collectSerumRedFlags(
  actives: Ingredient[],
  ingredients: Ingredient[],
  compatibility: SerumProfile["activesCompatibility"],
  stability: SerumProfile["formulaStability"],
  penetration: SerumProfile["penetrationSupport"],
  dbMap: Map<string, IngredientDBEntry>
): RedFlag[] {
  const flags: RedFlag[] = [];
  
  // Критические конфликты
  compatibility.conflicts.forEach((conflict: string) => {
    flags.push({
      id: `conflict_${conflict.replace(/\s+/g, '_')}`,
      severity: "critical",
      message: `Конфликт активов: ${conflict}`,
      recommendation: "Используйте эти активы в разных продуктах или в разное время суток",
    });
  });
  
  // Нестабильные активы без защиты
  if (stability.unstableActives.length > 0 && stability.stabilizersFound.length === 0) {
    stability.unstableActives.forEach((active: string) => {
      flags.push({
        id: `unstable_${active}`,
        severity: "warning",
        message: `${active} может окислиться без стабилизаторов`,
        recommendation: "Храните в холодильнике, используйте быстро или выберите продукт со стабилизаторами",
      });
    });
  }
  
  // Активы без пенетрантов
  if (actives.length > 0 && !penetration.hasPenetrationEnhancers) {
    const deepActives = actives.filter(a => {
      const db = dbMap.get(cleanName(a.name));
      return db?.name && (db.name.includes("retinol") || db.name.includes("peptide"));
    });
    
    if (deepActives.length > 0) {
      flags.push({
        id: "no_penetration",
        severity: "info",
        message: "Нет пенетрантов для глубокого проникновения активов",
        recommendation: "Для лучшего результата наносите на влажную кожу или используйте после тонера с пенетрантами",
      });
    }
  }
  
  // Слишком много активов
  if (actives.length > 5) {
    flags.push({
      id: "too_many_actives",
      severity: "warning",
      message: `${actives.length} активных компонентов — риск раздражения`,
      recommendation: "При чувствительной коже вводите по одному активу в неделю",
    });
  }

  // BHT — спорный синтетический антиоксидант
  // Detect all INCI variants: "BHT", "Butylated Hydroxytoluene", "Butylhydroxytoluene"
  const bht = ingredients.find(ing => {
    const name = cleanName(ing.name);
    return name === 'bht' || name.includes('butylated hydroxytoluene') || name.includes('butylhydroxytoluene');
  });
  if (bht) {
    const bhtPosition = bht.position;
    const isHighConcentration = bhtPosition !== undefined && bhtPosition < 5;
    flags.push({
      id: "bht_preservative",
      severity: isHighConcentration ? "warning" : "medium",
      message: isHighConcentration
        ? `Содержит BHT на ${bhtPosition + 1}-й позиции — высокое содержание синтетического антиоксиданта с потенциальными рисками при длительном использовании.`
        : "Содержит BHT — синтетический антиоксидант с потенциальными рисками при длительном использовании.",
      recommendation: isHighConcentration
        ? "При чувствительной коже избегайте ежедневного использования, чередуйте с продуктами без BHT."
        : "При чувствительной коже обратите внимание на реакцию.",
    });
  }

  // Потенциальные раздражители (консерванты, fragrance) для чувствительной кожи
  const potentialIrritants = ingredients.filter(ing => {
    const db = dbMap.get(cleanName(ing.name));
    return db?.allergenFlag === true || db?.category === 'fragrance' || db?.category === 'preservative';
  });
  if (potentialIrritants.length > 0) {
    flags.push({
      id: "potential_irritants",
      severity: "info",
      message: `Содержит потенциальные раздражители: ${potentialIrritants.slice(0, 3).map(i => i.name).join(", ")}`,
      recommendation: "При чувствительной коже протестируйте на небольшом участке",
    });
  }

  return flags;
}

function generateSerumVerdict(
  actives: Ingredient[],
  concentration: SerumProfile["activesConcentration"],
  compatibility: SerumProfile["activesCompatibility"],
  stability: SerumProfile["formulaStability"],
  redFlags: RedFlag[],
  goalScores?: Record<string, number>
): DetailedProductAnalysis["verdict"] {
  const criticalFlags = redFlags.filter(f => f.severity === "critical");
  const warningFlags = redFlags.filter(f => f.severity === "warning");
  
  let category: string;
  let oneLiner: string;
  
  if (criticalFlags.length > 0) {
    category = "Проблемная формула";
    oneLiner = "Сыворотка содержит конфликтующие активы";
  } else if (actives.length === 0) {
    category = "Увлажняющая сыворотка";
    oneLiner = "Базовая увлажняющая сыворотка без активов";
  } else if (actives.length === 1) {
    const activeName = actives[0].name;
    category = `Сыворотка с ${activeName}`;
    oneLiner = `Целевая сыворотка с ${activeName}`;
  } else if (compatibility.synergies.length > 0 && warningFlags.length === 0) {
    category = "Комплексная сыворотка";
    oneLiner = `Многофункциональная сыворотка с ${actives.length} активами`;
  } else {
    category = "Активная сыворотка";
    oneLiner = `Сыворотка с ${actives.length} активными компонентами`;
  }
  
  // Detailed explanation
  const parts: string[] = [];
  
  if (actives.length > 0) {
    parts.push(`Содержит ${actives.length} активных компонентов.`);
  }
  
  if (concentration.activesBelowThreshold.length > 0) {
    parts.push(`${concentration.activesBelowThreshold.length} активов ниже оптимальной концентрации.`);
  }
  
  if (compatibility.synergies.length > 0) {
    parts.push(`Обнаружены усиления между ${compatibility.synergies.length} парами активов.`);
  }
  
  if (stability.unstableActives.length > 0) {
    parts.push(`${stability.unstableActives.length} нестабильных активов ${stability.stabilizersFound.length > 0 ? 'защищены стабилизаторами' : 'требуют особых условий хранения'}.`);
  }
  
  const detailedExplanation = parts.join(" ") || "Базовая увлажняющая сыворотка.";
  
  // Best for / avoid if — weighted by position/concentration
  const bestFor: string[] = [];
  const avoidIf: string[] = [];
  
  const threshold = 3; // minimum weighted score to claim a benefit
  
  if (goalScores && (goalScores['anti_aging'] || 0) >= threshold) {
    bestFor.push("Антивозрастной уход");
  }
  if (goalScores && (goalScores['brightening'] || 0) >= threshold) {
    bestFor.push("Осветление пигментации");
  }
  if (goalScores && (goalScores['anti_acne'] || 0) >= threshold) {
    bestFor.push("Противовоспалительный уход");
  }
  if (goalScores && (goalScores['hydration'] || 0) >= threshold) {
    bestFor.push("Увлажнение");
  }
  if (goalScores && (goalScores['barrier_repair'] || 0) >= threshold) {
    bestFor.push("Восстановление барьера");
  }
  
  if (criticalFlags.length > 0) {
    avoidIf.push("Использование всех активов одновременно");
  }
  if (warningFlags.some(f => f.id.includes("too_many_actives"))) {
    avoidIf.push("Чувствительная кожа без адаптации");
  }
  
  return {
    category,
    oneLiner,
    detailedExplanation,
    bestFor: bestFor.length > 0 ? bestFor : ["Универсальный уход"],
    avoidIf: avoidIf.length > 0 ? avoidIf : ["Нет специфических противопоказаний"],
  };
}

function generateSerumRecommendations(
  actives: Ingredient[],
  compatibility: SerumProfile["activesCompatibility"],
  stability: SerumProfile["formulaStability"],
  penetration: SerumProfile["penetrationSupport"],
  _redFlags: RedFlag[]
): string[] {
  const recommendations: string[] = [];
  
  // Рекомендации по использованию
  if (actives.some(a => a.name.toLowerCase().includes("retinol"))) {
    recommendations.push("Используйте только вечером, обязательно наносите SPF утром");
  }
  
  if (actives.some(a => a.functions.includes("exfoliation") || a.functions.includes("aha") || a.functions.includes("bha"))) {
    recommendations.push("Начните с 2-3 раз в неделю, постепенно увеличивая частоту");
  }
  
  if (compatibility.conflicts.length > 0) {
    recommendations.push("Разделите конфликтующие активы на утро/вечер или разные дни");
  }
  
  if (stability.unstableActives.length > 0 && stability.stabilizersFound.length === 0) {
    recommendations.push("Храните в прохладном темном месте, используйте в течение 3 месяцев после вскрытия");
  }
  
  if (!penetration.hasPenetrationEnhancers && actives.length > 0) {
    recommendations.push("Наносите на слегка влажную кожу для лучшего проникновения");
  }
  
  if (recommendations.length === 0) {
    recommendations.push("Можно использовать ежедневно утром и/или вечером");
  }
  
  return recommendations;
}

// Экспорт для использования в других анализаторах
export { 
  ACTIVES_CONFLICTS, 
  ACTIVES_SYNERGIES, 
  PENETRATION_ENHANCERS,
  UNSTABLE_ACTIVES 
};
