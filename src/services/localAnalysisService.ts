import {
  AnalysisResult,
  Ingredient,
  AnalysisScale,
  ScoreBreakdownItem,
  UserProfile,
  CosmeticBagItem,
  CosmeticBagAnalysis,
  CosmeticGoal,
  RoutineComparisonResult,
  ShelfAnalysisResult,
  RoutineConflict,
  RoutineSynergy,
  MissingStep,
  RoutineOrderEntry,
} from '../types';
import { IngredientDBEntry } from '../data/ingredientsDatabase';
import { buildUVAnalysis } from './uvAnalysis';
import { resolveIngredientsByNamesSync } from './ingredientDbService';
import {
  normalizeInci,
  extractConcentration,
  parseDeclaredConcentration,
  splitInci,
  stripInciHeader,
} from '../utils/inciParser';
import {
  generateStructuredReport,
  generateProductProfile,
  generateNextSteps,
} from './reportBuilder';
import { useTranslation, Language } from '../i18n';
import { normalizeIngredientFunctions } from '../data/ingestRegistry';
import { isCosingLoaded, loadCosingData } from './cosingLoader';
import { buildAnalysisConfidence } from './analysisConfidence';
import { applyEvidenceAwareScoreCalibration, calculateHeadroomScaledBonus, getFlashVerdictForScore } from './scoring/calibration';
import { computeUniversalOverallScore } from './scoring/universalScore';
import { buildConcentrationAnalysis } from './concentrationService';
import { classifyProductPregnancySafety } from './pregnancySafety';
import { isRetinoid } from './retinoids';
import { getProAnalysis } from './proAnalysisService';
import { isHairProductType } from './hair';
import { assembleProductProfile } from './productProfileAssembly';

// ---- Normalization helpers ----
import { normalizeIngredientName as cleanName } from '../data/ingestRegistry';
import { reportUnknownIngredients, reportThinIngredients } from './verificationQueueService';
import { loadCustomKnowledge } from './ingredientDbService';

function parseConfidenceEnv(name: string, fallback: number): number {
  const env = typeof import.meta.env !== 'undefined' ? import.meta.env : process.env;
  const value = Number(env[name]);
  if (Number.isNaN(value)) {
    return fallback;
  }
  return Math.max(0, Math.min(1, value));
}

const CONFIDENCE = {
  EXACT: 1,
  FUZZY_NAME: parseConfidenceEnv('VITE_INGREDIENT_FUZZY_NAME_CONFIDENCE', 0.7),
  FUZZY_ALIAS: parseConfidenceEnv('VITE_INGREDIENT_FUZZY_ALIAS_CONFIDENCE', 0.6),
  NONE: 0,
  MINIMUM_FOR_MATCH: parseConfidenceEnv('VITE_INGREDIENT_MINIMUM_MATCH_CONFIDENCE', 0.5),
} as const;

// ---- Product-type specific scoring weights ----
const PRODUCT_TYPE_EXPECTATIONS: Record<
  string,
  { required: string[]; nice: string[]; unwanted: string[] }
> = {
  cleanser: {
    required: ['cleansing', 'foaming'],
    nice: ['soothing', 'hydration', 'barrier_repair'],
    unwanted: ['active', 'anti_aging', 'brightening'],
  },
  'face-wash': {
    required: ['cleansing', 'foaming'],
    nice: ['soothing', 'hydration'],
    unwanted: ['active', 'anti_aging', 'brightening'],
  },
  toner: {
    required: ['hydration', 'soothing'],
    nice: ['exfoliation', 'pore_care', 'brightening'],
    unwanted: ['occlusive', 'emollient'],
  },
  serum: {
    required: ['antioxidant', 'anti_aging', 'brightening', 'anti_acne', 'soothing', 'exfoliation'],
    nice: ['anti_aging', 'brightening', 'anti_acne', 'antioxidant', 'hydration'],
    unwanted: ['occlusive', 'emollient', 'thickener'],
  },
  essence: {
    required: ['hydration', 'antioxidant', 'soothing'],
    nice: ['brightening', 'soothing', 'active'],
    unwanted: ['occlusive', 'emollient'],
  },
  ampoule: {
    required: ['antioxidant', 'anti_aging', 'brightening', 'anti_acne', 'soothing', 'exfoliation'],
    nice: ['anti_aging', 'brightening', 'anti_acne'],
    unwanted: ['occlusive', 'emollient', 'thickener'],
  },
  cream: {
    required: ['hydration', 'barrier_repair', 'emollient'],
    nice: ['active', 'anti_aging', 'soothing'],
    unwanted: ['cleansing', 'foaming', 'surfactant'],
  },
  'eye-cream': {
    required: ['hydration', 'barrier_repair', 'soothing', 'antioxidant'],
    nice: ['anti_aging', 'soothing', 'anti_inflammatory'],
    unwanted: ['cleansing', 'foaming', 'fragrance', 'surfactant'],
  },
  mask: {
    required: ['hydration', 'antioxidant', 'soothing', 'exfoliation', 'brightening'],
    nice: ['active', 'exfoliation', 'soothing', 'brightening'],
    unwanted: ['cleansing', 'foaming'],
  },
  spf: {
    required: ['uv_protection'],
    nice: ['soothing', 'antioxidant'],
    unwanted: ['exfoliation', 'active', 'anti_acne'],
  },
  // ═══════════════════════════════════════════════════════════════
  //  HAIR CARE EXPECTATIONS — Phase 4
  // ═══════════════════════════════════════════════════════════════
  shampoo: {
    required: ['cleansing', 'foaming'],
    nice: ['soothing', 'scalp_soothing'],
    unwanted: ['occlusive', 'heavy_silicone'],
  },
  conditioner: {
    required: ['conditioning', 'detangling'],
    nice: ['moisturizing', 'strengthening'],
    unwanted: ['cleansing', 'foaming', 'surfactant'],
  },
  hair_mask: {
    required: ['conditioning', 'protein_treatment', 'moisturizing'],
    nice: ['cuticle_repair', 'strengthening'],
    unwanted: ['cleansing', 'foaming'],
  },
  'hair-oil': {
    required: ['emollient', 'smoothing'],
    nice: ['repair', 'strengthening'],
    unwanted: ['cleansing', 'foaming'],
  },
  'hair-serum': {
    required: ['growth_stimulation', 'strengthening'],
    nice: ['microcirculation', 'soothing'],
    unwanted: ['cleansing', 'foaming'],
  },
  leave_in: {
    required: ['conditioning', 'moisturizing'],
    nice: ['heat_protection', 'frizz_control'],
    unwanted: ['cleansing', 'surfactant'],
  },
  scalp_care: {
    required: ['scalp_soothing', 'moisturizing'],
    nice: ['anti_dandruff', 'hair_growth'],
    unwanted: ['heavy_silicone', 'occlusive'],
  },
  universal: { required: [], nice: [], unwanted: [] },
};

function getProductExpectations(productType: string) {
  // Нормализация: заменяем подчеркивания на дефисы и приводим к lowercase
  const normalizedType = productType.toLowerCase().replace(/_/g, '-');

  // Прямое совпадение с ключом
  if (PRODUCT_TYPE_EXPECTATIONS[normalizedType]) {
    return PRODUCT_TYPE_EXPECTATIONS[normalizedType];
  }

  // Поиск по частичному совпадению (fallback)
  const key = Object.keys(PRODUCT_TYPE_EXPECTATIONS).find(
    (k) => normalizedType.includes(k) || k.includes(normalizedType),
  );

  return PRODUCT_TYPE_EXPECTATIONS[key || 'universal'];
}

// ---- Ingredient mapping from batch DB map ----
function buildIngredient(
  raw: string,
  position: number,
  dbMap: Map<string, IngredientDBEntry>,
  originalRaw?: string,
): Ingredient {
  const cleaned = cleanName(raw);
  const entry = dbMap.get(cleaned) ?? null;
  const confidence = entry ? CONFIDENCE.EXACT : CONFIDENCE.NONE;

  if (!entry || confidence < CONFIDENCE.MINIMUM_FOR_MATCH) {
    return {
      name: raw.trim(),
      russianName: raw.trim(),
      rating: 'neutral',
      functions: [],
      concentration: extractConcentration(originalRaw ?? raw) || '',
      isMarketing: false,
      position,
    };
  }

  const checkRaw = (originalRaw ?? raw).toLowerCase();
  const isMarketing =
    checkRaw.includes('(trace)') ||
    checkRaw.includes('trace amount') ||
    /\b0\.0{2,}\d+%?\b/.test(raw) ||
    entry.typicalConcentration.toLowerCase().includes('trace') ||
    entry.category === 'additive' ||
    (entry.rating === 'warning' && entry.notes.includes('Маркетинг'));

  return {
    name: entry.name,
    russianName: raw.trim(),
    rating: entry.rating,
    functions: normalizeIngredientFunctions(entry.functions),
    // Store only concentrations declared on the analysed product itself.
    concentration: extractConcentration(originalRaw ?? raw) || '',
    isMarketing,
    position,
  };
}

// ---- Position-based concentration estimation (INCI order rule) ----
// INCI lists are ordered by descending concentration. This gives a rough tier:
// Position 1–3: high (>5%), 4–10: medium (1–5%), 11+: trace (<1%)
function estimateConcentrationTier(position: number): 'high' | 'medium' | 'trace' {
  if (position < 3) return 'high'; // 0-indexed: positions 0,1,2
  if (position < 10) return 'medium';
  return 'trace';
}

// ---- Scoring ----
// Weight-based scoring: each ingredient contributes a weight based on its rating.
// Score is normalized against max possible weight to prevent the "water paradox"
// (adding water to a bad product should NOT improve the score).
const RATING_WEIGHT: Record<string, number> = {
  good: 10,
  warning: -5,
  bad: -20,
  neutral: 0,
  unknown: 0,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function toTenPointScore(value: number): number {
  return clamp(Math.round(value / 10), 0, 10);
}

function calculateTransparencyAdjustment(knownRatio: number): number {
  // WHY: прозрачность должна слегка корректировать ожидания, а не каскадно
  // "ломать" итоговый score поверх отдельной confidence-калибровки.
  if (knownRatio >= 0.95) return 2;
  if (knownRatio >= 0.8) return 1;
  if (knownRatio >= 0.6) return 0;
  if (knownRatio >= 0.4) return -2;
  if (knownRatio >= 0.2) return -4;
  return -6;
}

function getDisplayImpact(score: number): 'positive' | 'mixed' | 'negative' {
  if (score < 4) return 'negative';
  if (score < 7) return 'mixed';
  return 'positive';
}

function collectHighConcentrationIrritants(
  ingredients: Ingredient[],
  allDbMatches: (IngredientDBEntry | null)[],
): string[] {
  const highConcIrritants: string[] = [];

  for (let i = 0; i < ingredients.length; i++) {
    const ing = ingredients[i];
    const db = allDbMatches[i];
    if (!db) continue;

    const tier = estimateConcentrationTier(ing.position);

    if (db.category === 'fragrance' && ing.position < 5 && tier !== 'trace') {
      highConcIrritants.push(
        `${ing.name} (позиция ${ing.position + 1}) — высокая концентрация отдушки → риск аллергии`,
      );
    }

    if (
      db.category === 'surfactant' &&
      (db.rating === 'warning' || db.rating === 'bad') &&
      ing.position < 3
    ) {
      highConcIrritants.push(
        `${ing.name} (позиция ${ing.position + 1}) — агрессивный ПАВ в высокой концентрации`,
      );
    }

    if (
      ing.name.toLowerCase().includes('alcohol') &&
      !ing.name.toLowerCase().includes('cetearyl') &&
      !ing.name.toLowerCase().includes('behenyl') &&
      !ing.name.toLowerCase().includes('stearyl') &&
      db.rating === 'bad' &&
      ing.position < 5
    ) {
      highConcIrritants.push(
        `${ing.name} (позиция ${ing.position + 1}) — высокая концентрация спирта → сушит кожу`,
      );
    }
  }

  return highConcIrritants;
}

function estimateScaleIngredientWeight(ingredient: Ingredient): number {
  const declared = parseDeclaredConcentration(ingredient.concentration || '');
  if (declared !== null) {
    if (declared >= 10) return 1.8;
    if (declared >= 2) return 1.2;
    if (declared >= 0.5) return 0.8;
    return 0.35;
  }

  if (ingredient.position < 3) return 1.6;
  if (ingredient.position < 6) return 1.1;
  if (ingredient.position < 10) return 0.7;
  return 0.3;
}

function estimateActiveContribution(ingredient: Ingredient, db: IngredientDBEntry): number {
  const pos = ingredient.position;
  const declared = parseDeclaredConcentration(ingredient.concentration || '');
  const estimatedPct = declared ?? (pos < 3 ? 5 : pos < 6 ? 2 : pos < 10 ? 1 : 0.5);

  if (db.minEffectivePct !== null) {
    if (estimatedPct >= db.minEffectivePct) {
      return pos < 3 ? 1 : pos < 6 ? 0.85 : pos < 10 ? 0.7 : 0.45;
    }
    if (estimatedPct >= db.minEffectivePct * 0.5) {
      return pos < 6 ? 0.55 : 0.35;
    }
    return 0.12;
  }

  if (declared !== null) {
    if (declared >= 10) return 0.95;
    if (declared >= 5) return 0.8;
    if (declared >= 2) return 0.65;
    if (declared >= 0.5) return 0.4;
    return 0.15;
  }

  if (pos < 3) return 0.8;
  if (pos < 6) return 0.6;
  if (pos < 10) return 0.4;
  return 0.15;
}

function buildLegacyScoreBreakdown(
  scales: AnalysisScale[],
  overallScore: number,
  scoreExplanation: string,
): ScoreBreakdownItem[] {
  const dimensionItems = scales.map((scale) => {
    const score = toTenPointScore(scale.score);
    return {
      id: scale.id,
      title: scale.name,
      score,
      impact: getDisplayImpact(score),
      summary: scale.description,
      weight: scale.weight,
    };
  });

  const overallImpact = getDisplayImpact(overallScore);
  return [
    {
      id: 'overall',
      title: 'Общая оценка',
      score: clamp(Math.round(overallScore), 0, 10),
      impact: overallImpact,
      summary: scoreExplanation,
      weight: 1,
    },
    ...dimensionItems,
  ];
}

/**
 * @deprecated Ф8: overallScore больше не считается здесь — используется
 * типонезависимый computeUniversalOverallScore (один INCI → один балл,
 * как в router-ветке). Функция сохранена как документированный fallback.
 */
function calculateOverallScore(
  ingredients: Ingredient[],
  productType: string,
  profile: UserProfile,
  dbMap: Map<string, IngredientDBEntry>,
  t: (key: string, options?: Record<string, any>) => string,
): { score: number; breakdown: ScoreBreakdownItem[] } {
  const expectations = getProductExpectations(productType);
  const breakdown: ScoreBreakdownItem[] = [];

  if (ingredients.length === 0) {
    return { score: 0, breakdown: [] };
  }

  // ===== 1. Ingredient Quality (weight-based) =====
  const dbMatches = ingredients.map((i) => dbMap.get(cleanName(i.name)) ?? null);

  let totalWeight = 0;
  let maxPossibleWeight = 0;
  let goodCount = 0;
  let badCount = 0;
  let warnCount = 0;

  for (const db of dbMatches) {
    if (!db) {
      // Unknown / unmatched → neutral weight
      maxPossibleWeight += 10;
      continue;
    }

    const weight = RATING_WEIGHT[db.rating] ?? 0;
    totalWeight += weight;
    maxPossibleWeight += 10;

    if (db.rating === 'good') goodCount++;
    else if (db.rating === 'bad') badCount++;
    else if (db.rating === 'warning') warnCount++;
  }

  // Normalize: totalWeight ∈ [-20*N, +10*N], maxPossibleWeight = 10*N
  // Shift to [0, 100]: (totalWeight + maxPossibleWeight) / (2 * maxPossibleWeight) * 100
  // This means: all-bad → 0, all-neutral → 50, all-good → 100
  const qualityBase =
    maxPossibleWeight > 0
      ? Math.max(
          0,
          Math.min(100, ((totalWeight + maxPossibleWeight) / (2 * maxPossibleWeight)) * 100),
        )
      : 50;

  let score = qualityBase;

  breakdown.push({
    id: 'ingredient_quality',
    title: 'Качество состава',
    score: Math.round(qualityBase),
    impact: qualityBase >= 60 ? 'positive' : qualityBase >= 40 ? 'mixed' : 'negative',
    summary: `Найдено: ${goodCount} хороших, ${badCount} плохих, ${warnCount} сомнительных`,
  });

  // ===== 2. Product Type Fit (strict penalties) =====
  const allFunctionsLower = ingredients.flatMap((i) => i.functions.map((f) => f.toLowerCase()));
  const hasRequired = expectations.required.filter((r) =>
    allFunctionsLower.includes(r.toLowerCase()),
  ).length;
  const hasUnwanted = expectations.unwanted.filter((u) =>
    allFunctionsLower.includes(u.toLowerCase()),
  ).length;

  if (expectations.required.length > 0) {
    const missingCount = expectations.required.length - hasRequired;
    if (missingCount === expectations.required.length) {
      // ALL required functions missing → -30
      score -= 30;
      breakdown.push({
        id: 'type_fit',
        title: 'Соответствие типу',
        score: 0,
        impact: 'negative',
        summary: `Отсутствуют все необходимые функции (${expectations.required.join(', ')})`,
      });
    } else if (missingCount > 0) {
      // Partially missing → -10 per missing function
      const penalty = missingCount * 10;
      score -= penalty;
      breakdown.push({
        id: 'type_fit',
        title: 'Соответствие типу',
        score: Math.max(0, 15 - penalty),
        impact: 'negative',
        summary: `Не хватает ${missingCount} функций: ${expectations.required.slice(hasRequired).join(', ')}`,
      });
    } else {
      // All required present → +15 bonus
      score += 15;
      breakdown.push({
        id: 'type_fit',
        title: 'Соответствие типу',
        score: 15,
        impact: 'positive',
        summary: `Содержит все ${expectations.required.length} необходимых функций`,
      });
    }
  } else {
    // Universal product type — no baseline bonus
    // score += 0;
    breakdown.push({
      id: 'type_fit',
      title: 'Соответствие типу',
      score: 5,
      impact: 'mixed',
      summary: 'Универсальное средство',
    });
  }

  // Unwanted ingredients → -5 each
  if (hasUnwanted > 0) {
    score -= hasUnwanted * 5;
    breakdown.push({
      id: 'unwanted_ingredients',
      title: 'Нежелательные компоненты',
      score: 0,
      impact: 'negative',
      summary: `Найдено ${hasUnwanted} нежелательных функций`,
    });
  }

  // ===== 3. Pregnancy Safety =====
  let safety = 0;
  if (profile.pregnancy) {
    const pregnancy = classifyProductPregnancySafety(ingredients, dbMap, cleanName);
    if (pregnancy.status === 'unsafe') {
      safety -= 20; // Strict penalty
      breakdown.push({
        id: 'pregnancy_safety',
        title: 'Безопасность при беременности',
        score: 0,
        impact: 'negative',
        summary: `Найдено компонентов не рекомендованных при беременности: ${pregnancy.unsafe.length}`,
      });
    } else if (pregnancy.status === 'unknown') {
      safety -= 5;
      breakdown.push({
        id: 'pregnancy_safety',
        title: 'Безопасность при беременности',
        score: 3,
        impact: 'mixed',
        summary: `Нет данных по ${pregnancy.unknown.length} компонент(ам)`,
      });
    } else {
      // Do not add artificial bonus if just safe
      // safety += 5;
      breakdown.push({
        id: 'pregnancy_safety',
        title: 'Безопасность при беременности',
        score: 5,
        impact: 'mixed',
        summary: 'Все компоненты безопасны',
      });
    }
  }

  // ===== 4. Sensitivity =====
  if (profile.sensitivity === 'high') {
    const irritants = dbMatches.filter(
      (e) =>
        e &&
        (e.rating === 'bad' ||
          e.conflicts.length > 0 ||
          e.category === 'surfactant' ||
          e.category === 'additive'),
    ).length;
    if (irritants > 2) {
      safety -= 15;
      breakdown.push({
        id: 'sensitivity',
        title: t('localAnalysis.sensitivityTitle'),
        score: 0,
        impact: 'negative',
        summary: t('localAnalysis.irritantsSummary', { count: irritants }),
      });
    } else {
      // Do not add artificial bonus
      breakdown.push({
        id: 'sensitivity',
        title: t('localAnalysis.sensitivityTitle'),
        score: 5,
        impact: 'mixed',
        summary: t('localAnalysis.noIrritantsSummary'),
      });
    }
  } else {
    breakdown.push({
      id: 'sensitivity',
      title: t('localAnalysis.sensitivityTitle'),
      score: 5,
      impact: 'mixed',
      summary: t('localAnalysis.standardSensitivitySummary'),
    });
  }
  score += safety;

  // ===== 5. Skin Type Fit (personalized scoring from DB skinTypeFit weights) =====
  // Maps profile skinType to the corresponding DB skinTypeFit key
  const SKIN_TYPE_KEY: Record<string, keyof import('../data/ingredientsDatabase').SkinTypeFit> = {
    oily: 'oily',
    dry: 'dry',
    sensitive: 'sensitive',
    combination: 'oily', // combination skin leans oily for fit scoring
    acne: 'acne',
    // 'normal' → no personalization needed, skipped below
  };

  const SKIN_TYPE_LABEL: Record<string, string> = {
    oily: 'жирной',
    dry: 'сухой',
    sensitive: 'чувствительной',
    combination: 'комбинированной',
    acne: 'проблемной',
  };

  const skinKey = profile.skinType ? SKIN_TYPE_KEY[profile.skinType] : undefined;
  if (skinKey && profile.skinType !== 'normal') {
    let skinFitSum = 0;
    let skinFitCount = 0;
    const badFitIngredients: string[] = [];
    const goodFitIngredients: string[] = [];

    for (const db of dbMatches) {
      if (!db || !db.skinTypeFit) continue;
      let fitValue: number;
      if (profile.skinType === 'combination') {
        fitValue = (db.skinTypeFit.oily + db.skinTypeFit.dry) / 2;
      } else {
        fitValue = db.skinTypeFit[skinKey];
      }
      if (fitValue === undefined || fitValue === null) continue;
      skinFitSum += fitValue;
      skinFitCount++;
      if (fitValue < 0) badFitIngredients.push(db.name);
      else if (fitValue > 0) goodFitIngredients.push(db.name);
    }

    if (skinFitCount > 0) {
      const avgFit = skinFitSum / skinFitCount;
      const skinLabel = SKIN_TYPE_LABEL[profile.skinType] ?? profile.skinType;

      if (avgFit <= -0.3) {
        // Many incompatible ingredients → penalty
        const penalty = Math.min(20, Math.round(Math.abs(avgFit) * 20));
        score -= penalty;
        breakdown.push({
          id: 'skin_type_fit',
          title: 'Соответствие типу кожи',
          score: 0,
          impact: 'negative',
          summary: `Не рекомендуется для ${skinLabel} кожи${badFitIngredients.length > 0 ? ': ' + badFitIngredients.slice(0, 3).join(', ') : ''}`,
        });
      } else if (avgFit >= 0.3) {
        // Many beneficial ingredients → bonus
        const bonus = Math.min(12, Math.round(avgFit * 12));
        score += bonus;
        breakdown.push({
          id: 'skin_type_fit',
          title: 'Соответствие типу кожи',
          score: bonus,
          impact: 'positive',
          summary: `Подходит для ${skinLabel} кожи${goodFitIngredients.length > 0 ? ': ' + goodFitIngredients.slice(0, 3).join(', ') : ''}`,
        });
      } else {
        // Neutral — no penalty/bonus but still show in breakdown
        breakdown.push({
          id: 'skin_type_fit',
          title: 'Соответствие типу кожи',
          score: 5,
          impact: 'mixed',
          summary: `Нейтрально для ${skinLabel} кожи`,
        });
      }
    }
  }

  // ===== 6. Transparency / confidence =====
  const unknownCount = ingredients.filter(
    (i) => i.rating === 'neutral' || i.rating === 'unknown',
  ).length;
  const knownRatio = (ingredients.length - unknownCount) / ingredients.length;
  const transparencyAdjustment = calculateTransparencyAdjustment(knownRatio);
  score += transparencyAdjustment;
  breakdown.push({
    id: 'transparency',
    title: t('localAnalysis.transparencyTitle'),
    score: clamp(Math.round(knownRatio * 10), 0, 10),
    impact: knownRatio >= 0.8 ? 'positive' : knownRatio >= 0.5 ? 'mixed' : 'negative',
    summary: t('localAnalysis.transparencySummary', { percent: Math.round(knownRatio * 100) }),
  });

  // ===== 7. Concentration-Aware Irritant Detection (INCI position heuristic) =====
  // Uses INCI order rule (descending concentration) to flag high-concentration irritants
  const highConcIrritants = collectHighConcentrationIrritants(ingredients, dbMatches);

  if (highConcIrritants.length > 0) {
    const concPenalty = Math.min(20, highConcIrritants.length * 5);
    score -= concPenalty;
    breakdown.push({
      id: 'concentration_irritants',
      title: 'Концентрация раздражителей',
      score: 0,
      impact: 'negative',
      summary: highConcIrritants.slice(0, 3).join('; '),
    });
  }

  // ===== Final clamping (0–100) =====
  score = Math.max(0, Math.min(100, score));

  // Convert to 10-point scale for UI display
  return { score: Math.min(10, Math.round((score / 10) * 10) / 10), breakdown };
}

function hasActiveInAnalysis(
  analysis: AnalysisResult,
  activeName: string,
  dbMap: Map<string, IngredientDBEntry>,
): boolean {
  return analysis.ingredients.some((ing) => {
    const db = dbMap.get(cleanName(ing.name));
    return db?.category === 'active' && db.name === activeName;
  });
}

function hasActiveInBagItem(
  item: CosmeticBagItem,
  activeName: string,
  dbMap: Map<string, IngredientDBEntry>,
): boolean {
  return item.ingredients.some((ing) => {
    const db = dbMap.get(cleanName(ing.name));
    return db?.category === 'active' && db.name === activeName;
  });
}

// ---- Seasonal context helper ----
function getCurrentSeason(): 'winter' | 'spring' | 'summer' | 'autumn' {
  const month = new Date().getMonth(); // 0-indexed: 0=Jan … 11=Dec
  if (month < 3) return 'winter';
  if (month < 6) return 'spring';
  if (month < 9) return 'summer';
  return 'autumn';
}

// ---- Conflict / Synergy detection ----
// Checks if a DB entry matches a conflict/synergy target (exact name + substring + aliases)
function matchesTarget(entry: IngredientDBEntry | undefined | null, target: string): boolean {
  if (!entry) return false;
  const tLower = target.toLowerCase();
  return (
    entry.name.toLowerCase() === tLower ||
    entry.name.toLowerCase().includes(tLower) ||
    tLower.includes(entry.name.toLowerCase()) ||
    (entry.aliases?.some((a) => a.toLowerCase() === tLower) ?? false)
  );
}

function detectConflictsAndSynergies(
  allDbMatches: (IngredientDBEntry | null)[],
  t: (key: string, options?: Record<string, any>) => string,
): { conflicts: string[]; synergies: string[] } {
  const conflicts: string[] = [];
  const synergies: string[] = [];
  const conflictPairs = new Set<string>();
  const synergyPairs = new Set<string>();

  for (let i = 0; i < allDbMatches.length; i++) {
    const a = allDbMatches[i];
    if (!a) continue;

    if (a.conflicts) {
      for (const conflictTarget of a.conflicts) {
        for (let j = 0; j < allDbMatches.length; j++) {
          if (j === i) continue;
          if (matchesTarget(allDbMatches[j], conflictTarget)) {
            const pair = [a.name, allDbMatches[j]!.name].sort().join(' + ');
            if (!conflictPairs.has(pair)) {
              conflictPairs.add(pair);
              conflicts.push(
                `${a.name} + ${allDbMatches[j]!.name}: ${a.name} ${t('localAnalysis.conflictWith')} ${allDbMatches[j]!.name}`,
              );
            }
          }
        }
      }
    }

    if (a.synergies) {
      for (const synergyTarget of a.synergies) {
        for (let j = 0; j < allDbMatches.length; j++) {
          if (j === i) continue;
          if (matchesTarget(allDbMatches[j], synergyTarget)) {
            const pair = [a.name, allDbMatches[j]!.name].sort().join(' + ');
            if (!synergyPairs.has(pair)) {
              synergyPairs.add(pair);
              synergies.push(
                `${a.name} + ${allDbMatches[j]!.name}: ${t('localAnalysis.synergyAction')}`,
              );
            }
          }
        }
      }
    }
  }

  return { conflicts, synergies };
}

// ---- Comedogenic risk analysis ----
function analyzeComedogenicRisk(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  t: (key: string, options?: Record<string, any>) => string,
): { name: string; rating: number; description: string }[] {
  return ingredients
    .map((i) => {
      const db = dbMap.get(cleanName(i.name));
      return db && db.comedogenic !== null && db.comedogenic > 0
        ? {
            name: i.name,
            rating: db.comedogenic,
            description: t('localAnalysis.comedogenicRating', { rating: db.comedogenic }),
          }
        : null;
    })
    .filter(Boolean) as { name: string; rating: number; description: string }[];
}

// ---- Warnings assembly (profile + safety + concentration + seasonal) ----
function buildWarnings(
  ingredients: Ingredient[],
  allDbMatches: (IngredientDBEntry | null)[],
  dbMap: Map<string, IngredientDBEntry>,
  profile: UserProfile,
  productType: string,
): string[] {
  const warnings: string[] = [];
  const dbMatches = allDbMatches.filter(Boolean) as IngredientDBEntry[];

  // Profile-based warnings
  if (profile.pregnancy) {
    const pregnancy = classifyProductPregnancySafety(ingredients, dbMap, cleanName);
    if (pregnancy.status === 'unsafe') {
      warnings.push(
        `Беременность: нельзя (обнаружено: ${pregnancy.unsafe.slice(0, 5).join(', ')})`,
      );
    } else if (pregnancy.status === 'unknown') {
      warnings.push(`Беременность: нет данных по ${pregnancy.unknown.slice(0, 5).join(', ')}`);
    }
  }
  if (
    profile.sensitivity === 'high' &&
    dbMatches.some((d) => d.rating === 'bad' || d.category === 'surfactant')
  ) {
    warnings.push('result.warnSensitive');
  }

  // Comedogenic high-risk warning
  const comedogenicHigh = dbMatches.filter(
    (d) => d.comedogenic !== null && (d.comedogenic as number) >= 4,
  );
  if (comedogenicHigh.length > 0) {
    warnings.push(`result.warnComedogenic:${comedogenicHigh.map((d) => d.name).join(',')}`);
  }

  // Endocrine disruptors
  const endocrineList = dbMatches.filter((d) => d.endocrineDisruptor === true);
  if (endocrineList.length > 0) {
    warnings.push(`result.warnEndocrine:${endocrineList.map((d) => d.name).join(',')}`);
  }

  // Allergens
  const allergenList = dbMatches.filter((d) => d.allergenFlag === true);
  if (allergenList.length > 0) {
    warnings.push(`result.warnAllergen:${allergenList.map((d) => d.name).join(',')}`);
  }

  // Position-based concentration warnings (INCI order heuristic)
  for (let i = 0; i < ingredients.length; i++) {
    const ing = ingredients[i];
    const db = allDbMatches[i];
    if (!db) continue;

    const tier = estimateConcentrationTier(ing.position);

    if (db.category === 'fragrance' && ing.position < 5 && tier !== 'trace') {
      warnings.push(`result.warnHighConcFragrance:${ing.name}:${ing.position + 1}`);
    }
    if (
      db.category === 'surfactant' &&
      (db.rating === 'warning' || db.rating === 'bad') &&
      ing.position < 3
    ) {
      warnings.push(`result.warnHighConcSurfactant:${ing.name}:${ing.position + 1}`);
    }
    const nameLower = ing.name.toLowerCase();
    if (
      nameLower.includes('alcohol') &&
      !nameLower.includes('cetearyl') &&
      !nameLower.includes('behenyl') &&
      !nameLower.includes('stearyl') &&
      db.rating === 'bad' &&
      ing.position < 5
    ) {
      warnings.push(`result.warnHighConcAlcohol:${ing.name}:${ing.position + 1}`);
    }
  }

  // Seasonal recommendations
  addSeasonalWarnings(ingredients, allDbMatches, dbMap, productType, warnings);

  return warnings;
}

// ---- Seasonal recommendations (context-aware advice) ----
function addSeasonalWarnings(
  ingredients: Ingredient[],
  allDbMatches: (IngredientDBEntry | null)[],
  dbMap: Map<string, IngredientDBEntry>,
  productType: string,
  warnings: string[],
): void {
  const season = getCurrentSeason();

  // Summer → SPF reminder if no UV protection in product
  if (season === 'summer' && productType !== 'spf') {
    const hasUVProtection = allDbMatches.some((db) => db && db.functions.includes('uv_protection'));
    if (!hasUVProtection) {
      warnings.push('☀️ Летом обязательно используйте SPF 30+ после этого средства');
    }
  }

  // Winter → exfoliating acids may cause extra dryness
  if (season === 'winter') {
    const hasAcids = ingredients.some((ing) => {
      const db = dbMap.get(cleanName(ing.name));
      return (
        ing.functions.includes('exfoliation') ||
        (db && db.functions.includes('exfoliation')) ||
        ing.name.toLowerCase().includes('acid')
      );
    });
    if (hasAcids) {
      warnings.push(
        '❄️ Зимой кислоты могут вызвать сухость — используйте интенсивный увлажняющий крем',
      );
    }
  }
}

// ---- Analysis scales (safety / efficacy / quality / transparency) ----
function buildAnalysisScales(
  ingredients: Ingredient[],
  allDbMatches: (IngredientDBEntry | null)[],
): AnalysisScale[] {
  const dbMatches = allDbMatches.filter(Boolean) as IngredientDBEntry[];
  const unknownCount = ingredients.filter(
    (i) => i.rating === 'unknown' || i.rating === 'neutral',
  ).length;
  const knownRatio = (ingredients.length - unknownCount) / (ingredients.length || 1);
  const highConcIrritants = collectHighConcentrationIrritants(ingredients, allDbMatches);

  // Efficacy: use strongest supported actives with diminishing returns instead of
  // blindly summing every active, which could overrate long formulas with trace actives.
  const activeContributions: number[] = [];
  for (let i = 0; i < allDbMatches.length; i++) {
    const db = allDbMatches[i];
    if (!db || db.category !== 'active' || db.rating === 'bad') continue;
    activeContributions.push(estimateActiveContribution(ingredients[i], db));
  }
  activeContributions.sort((a, b) => b - a);
  const efficacyWeights = [1, 0.75, 0.5, 0.3];
  const weightedActiveSum = activeContributions
    .slice(0, efficacyWeights.length)
    .reduce((sum, contribution, index) => sum + contribution * efficacyWeights[index], 0);
  const weightedActiveMax = efficacyWeights
    .slice(0, Math.min(activeContributions.length, efficacyWeights.length))
    .reduce((sum, weight) => sum + weight, 0);
  const efficacyScore =
    weightedActiveMax > 0 ? Math.round((weightedActiveSum / weightedActiveMax) * 100) : 0;

  // Quality: evaluate supportive base by weighted prominence, not by raw ingredient count.
  const qualityCategories = new Set([
    'emollient',
    'emulsifier',
    'moisturizer',
    'peptide',
    'humectant',
    'soothing',
    'antioxidant',
  ]);
  const qualityWeighted = ingredients.reduce((sum, ingredient, index) => {
    const db = allDbMatches[index];
    if (!db || !qualityCategories.has(db.category)) return sum;
    return sum + estimateScaleIngredientWeight(ingredient);
  }, 0);
  const qualityScore = clamp(Math.round((Math.min(6, qualityWeighted) / 6) * 100), 0, 100);

  const badCount = dbMatches.filter((d) => d.rating === 'bad').length;
  const warningCount = dbMatches.filter((d) => d.rating === 'warning').length;
  let safetyScore = clamp(
    100 - badCount * 22 - warningCount * 7 - highConcIrritants.length * 10,
    0,
    100,
  );
  if (knownRatio < 0.5) safetyScore = Math.min(safetyScore, 60);
  else if (knownRatio < 0.8) safetyScore = Math.min(safetyScore, 85);

  const transparencyScaleScore = Math.round(knownRatio * 100);

  return [
    {
      id: 'safety',
      name: 'Безопасность',
      score: safetyScore,
      maxScore: 100,
      inverted: false,
      description:
        highConcIrritants.length > 0
          ? 'Учитывает критичные, спорные и высококонцентрированные раздражители'
          : 'Учитывает критичные и спорные ингредиенты',
    },
    {
      id: 'efficacy',
      name: 'Эффективность',
      score: efficacyScore,
      maxScore: 100,
      inverted: false,
      description: 'Оценивает самые сильные активы с учетом вероятной рабочей концентрации',
    },
    {
      id: 'quality',
      name: 'Качество базы',
      score: qualityScore,
      maxScore: 100,
      inverted: false,
      description:
        'Оценивает качество базовых поддерживающих компонентов по их значимости в формуле',
    },
    {
      id: 'transparency',
      name: 'Прозрачность',
      score: transparencyScaleScore,
      maxScore: 100,
      inverted: false,
      description: 'Доля распознанных и уверенно интерпретируемых ингредиентов',
    },
  ];
}

// ---- Product-level comedogenic index calculation ----
function calculateProductComedogenicIndex(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): number {
  let maxScore = 0;

  for (const ing of ingredients) {
    const db = dbMap.get(cleanName(ing.name));
    if (!db || db.comedogenic === null || db.comedogenic === undefined || db.comedogenic === 0)
      continue;

    // Position-based weight: earlier = higher impact
    let weight = 1.0;
    if (ing.position >= 15) weight = 0.5;
    else if (ing.position >= 5) weight = 0.8;

    const impact = db.comedogenic * weight;

    // Additive logic: the worst ingredient defines the base, others add a small penalty
    if (impact > maxScore) {
      maxScore = impact + maxScore * 0.15;
    } else {
      maxScore += impact * 0.15;
    }
  }

  return Math.min(5, Math.round(maxScore * 10) / 10);
}

function classifyComedogenicRisk(
  index: number,
): 'none' | 'low' | 'moderate' | 'high' | 'very_high' {
  if (index <= 1) return 'none';
  if (index <= 2) return 'low';
  if (index <= 3) return 'moderate';
  if (index <= 4) return 'high';
  return 'very_high';
}

function generateScoreExplanation(
  score: number,
  productProfile: any,
  ingredients: Ingredient[],
  _dbMap: Map<string, IngredientDBEntry>,
  workingFormulaGoal?: string,
  translate?: (key: string, params?: Record<string, any>) => string,
): string {
  const badCount = ingredients.filter((i) => i.rating === 'bad').length;
  const goodCount = ingredients.filter((i) => i.rating === 'good').length;
  const archetype = productProfile?.archetypeLabelRu || 'средство';

  // Ensure score is within valid range
  const validScore = Math.max(0, Math.min(10, score));

  // Короткий одноцелевой состав с declared-концентрацией и сильным доминирующим
  // аксисом — не «плохое», а целенаправленное рабочее средство.
  if (workingFormulaGoal && validScore < 5) {
    return translate
      ? translate('scoreExplanation.workingFormulaForGoal', { goal: workingFormulaGoal })
      : `Рабочее средство для цели «${workingFormulaGoal}»`;
  }
  if (validScore >= 9) {
    return `Отличное ${archetype} с ${goodCount} полезными компонентами и научно доказанной эффективностью`;
  }
  if (validScore >= 7) {
    return `Хорошее ${archetype} с качественным составом, подходит для ежедневного использования`;
  }
  if (validScore >= 5) {
    return `Среднее ${archetype}: есть полезные компоненты, но найдено ${badCount} проблемных`;
  }
  if (validScore >= 3) {
    return `Слабое ${archetype}: ${badCount} вредных ингредиентов, есть более качественные аналоги`;
  }
  return `Плохое ${archetype}: ${badCount} критичных компонентов, рекомендуется заменить`;
}

// ---- Main export: single product analysis ----
export async function analyzeProductLocally(
  rawComposition: string,
  productType: string,
  productTypeRu: string,
  profile: UserProfile,
): Promise<AnalysisResult> {
  if (!isCosingLoaded()) {
    await loadCosingData();
  }
  await loadCustomKnowledge();

  // eslint-disable-next-line react-hooks/rules-of-hooks -- useTranslation is a pure translator factory here, not a real React hook
  const { t } = useTranslation(profile.language as Language);
  const rawNames = normalizeInci(rawComposition);
  // Ф4: фильтруем originalTokens тем же предикатом, что и normalizeInci,
  // чтобы индексы rawNames и originalTokens совпадали 1:1 (напр. «(Aqua)» → «»).
  const originalTokens = splitInci(stripInciHeader(rawComposition).replace(/[•·]+/g, ',')).filter(
    (token) => cleanName(token).length > 2,
  );
  const dbMap = resolveIngredientsByNamesSync(rawNames.map(cleanName));
  const ingredients: Ingredient[] = rawNames.map((name, idx) =>
    buildIngredient(name, idx, dbMap, originalTokens[idx] ?? name),
  );
  const concentrationAnalysis = buildConcentrationAnalysis(
    ingredients,
    originalTokens,
    dbMap,
    cleanName,
    productType,
  );

  // Ф8: типонезависимый overallScore — тот же скорер, что в router-ветке
  // (один INCI → один балл; типозависимые штрафы «Product Type Fit» больше
  // не влияют на итоговый балл оффлайн-пути).
  const universalBaseScore =
    ingredients.length === 0
      ? 0
      : computeUniversalOverallScore(ingredients, dbMap, {
          declaredConcentrations: originalTokens.map(
            (token) => extractConcentration(token) || null,
          ),
          activeSignals: concentrationAnalysis.activeSignals,
        });
  const structuredReport = generateStructuredReport(ingredients, productType, profile, dbMap);
  const baseProductProfile = generateProductProfile(ingredients, productType, dbMap);

  // Unfiltered: 1:1 index correspondence with ingredients[]
  const allDbMatches = ingredients.map((i) => dbMap.get(cleanName(i.name)) ?? null);

  const { conflicts, synergies } = detectConflictsAndSynergies(allDbMatches, t);
  const comedogenic = analyzeComedogenicRisk(ingredients, dbMap, t);
  const warnings = buildWarnings(ingredients, allDbMatches, dbMap, profile, productType);
  const pregnancy = classifyProductPregnancySafety(ingredients, dbMap, cleanName);

  // Get Pro Analysis early to use its insights for scoring
  const proAnalysis = getProAnalysis({
    id: 'temp',
    productType,
    ingredients,
    concentrationAnalysis,
  } as any);
  const productProfile = assembleProductProfile({
    fallbackProfile: baseProductProfile,
    ingredients,
    dbMap,
    isHairProduct: isHairProductType(productType),
    activeSignals: concentrationAnalysis.activeSignals,
    activeCoverage: proAnalysis.activeCoverage,
    suitability: proAnalysis.suitability,
    language: profile.language as Language,
  });

  const marketingIngredients = ingredients.filter((i) => i.isMarketing).map((i) => i.name);
  const scales = buildAnalysisScales(ingredients, allDbMatches);

  // Calculate new fields
  const comedogenicIndex = calculateProductComedogenicIndex(ingredients, dbMap);
  const comedogenicRisk = classifyComedogenicRisk(comedogenicIndex);
  const analysisConfidence = buildAnalysisConfidence(ingredients, dbMap, concentrationAnalysis);

  // v2 (WP4): ограниченные корректировки — headroom-масштабирование и убывающая
  // отдача (sqrt) вместо небounded магических чисел (−15/+5/±10).
  let scoreAdjustment = 0;
  const headroomPenalty = (requested: number) =>
    Math.min(requested, Math.max(0, (universalBaseScore - 30) * 0.25));

  // Penalize for high-risk conflicts (bounded, diminishing)
  const highRiskConflicts = proAnalysis.synergiesConflicts.filter(
    (c) => c.type === 'conflict' && c.severity === 'high',
  );
  scoreAdjustment -= headroomPenalty(12 * Math.sqrt(highRiskConflicts.length));

  // Bonus for strong synergies in working doses (headroom-scaled)
  const strongSynergies = proAnalysis.synergiesConflicts.filter(
    (s) => s.type === 'synergy' && s.description.includes('Рабочая доза'),
  );
  scoreAdjustment += calculateHeadroomScaledBonus(
    universalBaseScore,
    6 * Math.sqrt(strongSynergies.length),
    { headroomFraction: 0.25 },
  );

  // Одноцелевая формула с declared-концентрацией и весом доминирующего аксиса ≥ 2
  // не штрафуется за короткий состав: бренд сам подтвердил дозу актива.
  const dominantAction = productProfile.actions[0];
  const isFocusedWorkingFormula =
    (concentrationAnalysis.activeSignals ?? []).some(
      (signal) => signal.source === 'declared_by_brand',
    ) && (dominantAction?.weight ?? 0) >= 2;

  // Bonus/Penalty based on active coverage (bounded)
  if (proAnalysis.activeCoverage) {
    if (proAnalysis.activeCoverage.coverageLabel === 'strong')
      scoreAdjustment += calculateHeadroomScaledBonus(universalBaseScore, 8, {
        headroomFraction: 0.25,
      });
    if (proAnalysis.activeCoverage.coverageLabel === 'minimal' && !isFocusedWorkingFormula)
      scoreAdjustment -= headroomPenalty(8);
  }

  const calibratedScore = applyEvidenceAwareScoreCalibration(
    universalBaseScore + scoreAdjustment,
    analysisConfidence,
    productType,
  );
  const finalScore = Math.max(0, Math.min(10, Math.round(calibratedScore.score / 10)));
  let scoreExplanation = generateScoreExplanation(
    finalScore,
    productProfile,
    ingredients,
    dbMap,
    isFocusedWorkingFormula ? dominantAction?.labelRu : undefined,
    t,
  );
  if (calibratedScore.note) {
    scoreExplanation += ` ${calibratedScore.note}`;
  }
  const scoreBreakdown = buildLegacyScoreBreakdown(scales, finalScore, scoreExplanation);
  structuredReport.flash_verdict = getFlashVerdictForScore(calibratedScore.score);

  // Ensure comedogenicIndex is always a valid number
  const safeComedogenicIndex = Number.isFinite(comedogenicIndex) ? comedogenicIndex : 0;

  return {
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
    productType,
    productTypeRu: productTypeRu || productType,
    rawComposition,
    overallScore: finalScore,
    algorithmVerdict: structuredReport.flash_verdict,
    ingredients,
    scales,
    comedogenic,
    warnings,
    conflicts,
    synergies,
    hasMarketingDoses: marketingIngredients.length > 0,
    marketingIngredients,
    marketingDoseCount: marketingIngredients.length,
    structuredReport,
    scoreBreakdown,
    nextSteps: generateNextSteps(ingredients, productType, profile, dbMap),
    productProfile,
    uvProtection: buildUVAnalysis(ingredients, dbMap),
    concentrationAnalysis,
    analysisConfidence,
    comedogenicIndex: safeComedogenicIndex,
    comedogenicRisk,
    scoreExplanation,
    pregnancySafety: pregnancy.status,
    pregnancyUnsafeIngredients: pregnancy.unsafe,
    pregnancyUnknownIngredients: pregnancy.unknown,
  };
}

// ---- Cosmetic bag analysis ----
export async function analyzeCosmeticBagLocally(
  items: CosmeticBagItem[],
  profile: UserProfile,
): Promise<CosmeticBagAnalysis> {
  if (!isCosingLoaded()) {
    await loadCosingData();
  }
  await loadCustomKnowledge();
  const allNames = items.flatMap((item) => item.ingredients.map((i) => cleanName(i.name)));
  const dbMap = resolveIngredientsByNamesSync(allNames);

  const allConflicts: RoutineConflict[] = [];
  const allSynergies: RoutineSynergy[] = [];
  const missingSteps: MissingStep[] = [];
  const recommendations: string[] = [];

  const itemIngredients = items.map((item) => ({
    item,
    dbEntries: item.ingredients
      .map((i) => dbMap.get(cleanName(i.name)) ?? null)
      .filter(Boolean) as IngredientDBEntry[],
  }));

  const amItems = items.filter((i) => i.timeOfDay === 'am' || i.timeOfDay === 'both');

  for (const item of amItems) {
    // Проверка на ретиноиды с использованием нового модуля
    const hasRetinoid = item.ingredients.some((i) => {
      const dbEntry = dbMap.get(cleanName(i.name));
      return isRetinoid(i.name, dbEntry);
    });
    if (hasRetinoid) {
      allConflicts.push({
        severity: 'critical',
        products: [item.name],
        reason: 'Ретиноиды фоточувствительны — нельзя использовать утром',
        recommendation: 'Перенесите в вечернюю рутину',
      });
    }
  }

  for (let i = 0; i < itemIngredients.length; i++) {
    for (let j = i + 1; j < itemIngredients.length; j++) {
      const a = itemIngredients[i];
      const b = itemIngredients[j];
      for (const ia of a.dbEntries) {
        for (const ib of b.dbEntries) {
          if (
            ia.conflicts.some(
              (c) =>
                ib.name.toLowerCase().includes(c.toLowerCase()) ||
                c.toLowerCase().includes(ib.name.toLowerCase()),
            )
          ) {
            allConflicts.push({
              severity: 'warning',
              products: [a.item.name, b.item.name],
              reason: `${ia.name} конфликтует с ${ib.name}`,
              recommendation: `Не используйте ${a.item.name} и ${b.item.name} в одной рутине. Разнесите на утро/вечер или разные дни.`,
            });
          }
          if (
            ia.synergies.some(
              (s) =>
                ib.name.toLowerCase().includes(s.toLowerCase()) ||
                s.toLowerCase().includes(ib.name.toLowerCase()),
            )
          ) {
            allSynergies.push({
              products: [a.item.name, b.item.name],
              benefit: `Усиление действия ${ia.name} и ${ib.name}`,
              mechanism: 'Синергетическое взаимодействие повышает эффективность обоих компонентов.',
            });
          }
        }
      }
    }
  }

  const hasCleanser = items.some((i) => i.productType === 'cleanser');
  const hasMoisturizer = items.some(
    (i) => i.productType === 'cream' || i.productType === 'essence',
  );
  const hasSPF = items.some(
    (i) =>
      i.productType === 'spf' ||
      i.ingredients.some((ing) => ing.functions.includes('uv_protection')),
  );
  const hasSerum = items.some((i) => i.productType === 'serum' || i.productType === 'ampoule');

  if (!hasCleanser) {
    missingSteps.push({
      step: 'Очищение',
      importance: 'critical',
      reason: 'Без очищения остальные продукты работают хуже',
      suggestedProducts: ['Мягкая пенка', 'Гель для умывания'],
    });
  }
  if (!hasMoisturizer) {
    missingSteps.push({
      step: 'Увлажнение / Крем',
      importance: 'critical',
      reason: 'Барьер кожи нуждается в увлажнении',
      suggestedProducts: ['Увлажняющий крем', 'Эссенция'],
    });
  }
  if (!hasSPF) {
    missingSteps.push({
      step: 'SPF (солнцезащита)',
      importance: 'critical',
      reason: 'Самый эффективный анти-эйдж — SPF каждый день',
      suggestedProducts: ['SPF 30–50'],
    });
  }
  if (!hasSerum) {
    missingSteps.push({
      step: 'Сыворотка / Актив',
      importance: 'recommended',
      reason: 'Для целевого решения проблем кожи',
      suggestedProducts: ['Сыворотка с ниацинамидом', 'Витамин C'],
    });
  }

  const amOrder: RoutineOrderEntry[] = [];
  const pmOrder: RoutineOrderEntry[] = [];

  const orderRules: Record<string, number> = {
    cleanser: 1,
    'face-wash': 1,
    toner: 2,
    essence: 3,
    serum: 4,
    ampoule: 4,
    cream: 5,
    'eye-cream': 5,
    mask: 6,
    spf: 7,
  };

  for (const item of items) {
    const step = orderRules[item.productType] || 4;
    const entry: RoutineOrderEntry = { productId: item.id, step, waitTime: step === 4 ? 120 : 60 };
    if (item.timeOfDay === 'am' || item.timeOfDay === 'both') amOrder.push(entry);
    if (item.timeOfDay === 'pm' || item.timeOfDay === 'both') pmOrder.push(entry);
  }

  amOrder.sort((a, b) => a.step - b.step);
  pmOrder.sort((a, b) => a.step - b.step);

  const activeCounts: Record<string, { count: number; products: string[] }> = {};
  for (const { item, dbEntries } of itemIngredients) {
    for (const db of dbEntries) {
      if (db.category === 'active') {
        if (!activeCounts[db.name]) activeCounts[db.name] = { count: 0, products: [] };
        activeCounts[db.name].count++;
        activeCounts[db.name].products.push(item.name);
      }
    }
  }
  const duplicateActives = Object.entries(activeCounts)
    .filter(([, v]) => v.count > 1)
    .map(([name, v]) => ({ name, count: v.count, products: v.products }));

  if (duplicateActives.length > 0) {
    recommendations.push(
      `Дублирующиеся активы: ${duplicateActives.map((d) => d.name).join(', ')}. Рассмотрите чередование, чтобы избежать перегрузки.`,
    );
  }

  const conflictPenalty =
    allConflicts.filter((c) => c.severity === 'critical').length * 20 +
    allConflicts.filter((c) => c.severity === 'warning').length * 10;
  const synergyBonus = allSynergies.length * 5;
  const missingPenalty = missingSteps.filter((m) => m.importance === 'critical').length * 15;

  const overallScore = Math.max(
    0,
    Math.min(100, 70 - conflictPenalty + synergyBonus - missingPenalty),
  );
  const compatibilityScore = Math.max(0, Math.min(100, 100 - conflictPenalty));

  const allFunctions = items.flatMap((i) => i.ingredients.flatMap((ing) => ing.functions));
  const concernsAddressed: string[] = [];
  const concernsMissed: string[] = [];

  const concernMap: Record<string, string[]> = {
    brightening: ['brightening', 'anti_inflammatory'],
    antiaging: ['anti_aging', 'cell_renewal', 'antioxidant'],
    hydration: ['hydration', 'barrier_repair'],
    acne: ['anti_acne', 'sebum_control', 'anti_inflammatory'],
    pore_minimizing: ['pore_care', 'sebum_control'],
    barrier_repair: ['barrier_repair', 'hydration'],
    even_tone: ['brightening', 'anti_inflammatory'],
    soothing: ['soothing', 'anti_inflammatory'],
    firming: ['anti_aging', 'firming'],
  };

  for (const [concern, needed] of Object.entries(concernMap)) {
    const has = needed.some((n) => allFunctions.includes(n));
    if (has) concernsAddressed.push(concern);
    else concernsMissed.push(concern);
  }

  const goalCoverage =
    concernsAddressed.length / (concernsAddressed.length + concernsMissed.length || 1);

  return {
    overallScore,
    compatibilityScore,
    goalCoverage: Math.round(goalCoverage * 100),
    conflicts: allConflicts,
    synergies: allSynergies,
    missingSteps,
    routineOrder: { am: amOrder, pm: pmOrder },
    weeklySchedule: [],
    skinTypeMatch: (() => {
      const userSkin = (profile.skinType ?? 'normal') as
        | 'oily'
        | 'dry'
        | 'sensitive'
        | 'acne'
        | 'normal';
      const validKeys: Record<
        string,
        keyof { oily: number; dry: number; sensitive: number; acne: number }
      > = {
        oily: 'oily',
        dry: 'dry',
        sensitive: 'sensitive',
        acne: 'acne',
      };
      const fitKey = validKeys[userSkin] ?? null;
      if (!fitKey) return 70;
      const fitEntries = itemIngredients.flatMap((ii) =>
        ii.dbEntries.filter((d) => d.skinTypeFit).map((d) => d.skinTypeFit[fitKey] ?? 0),
      );
      if (fitEntries.length === 0) return 70;
      const avgFit = fitEntries.reduce((a, b) => a + b, 0) / fitEntries.length;
      return Math.round(Math.min(100, Math.max(0, 70 + avgFit * 15)));
    })(),
    concernsAddressed,
    concernsMissed,
    items,
    selectedGoal: 'hydration' as CosmeticGoal,
    goalLabel: 'Увлажнение',
    missingActives: missingSteps.map((m) => ({
      name: m.step,
      importance: m.importance,
      reason: m.reason,
    })),
    duplicateActives,
    recommendations,
  };
}

// ---- Raw composition parser (async because it now resolves against DB) ----
export async function parseRawCompositionLocally(
  rawComposition: string,
  _productType?: string,
): Promise<{ ingredients: Ingredient[]; summary: { total: number; known: number } }> {
  if (!isCosingLoaded()) {
    await loadCosingData();
  }
  await loadCustomKnowledge();
  const rawNames = normalizeInci(rawComposition);
  // Тот же «умный» сплит, что и в analyzeProductLocally: наивный split по запятым
  // рвал «30,000 ppm» и «1,2-Hexanediol», из-за чего индексы разъезжались
  // и extractConcentration читал чужой токен.
  const originalTokens = splitInci(stripInciHeader(rawComposition).replace(/[•·]+/g, ','));
  const dbMap = resolveIngredientsByNamesSync(rawNames.map(cleanName));
  const ingredients: Ingredient[] = rawNames.map((name, idx) =>
    buildIngredient(name, idx, dbMap, originalTokens[idx] ?? name),
  );
  // Шаг 12: неизвестные базе INCI уходят в очередь верификации
  // (локальный агрегат; в БД — только после логина).
  const unknownNames = ingredients.filter((i) => i.rating === 'unknown').map((i) => i.name);
  if (unknownNames.length > 0) reportUnknownIngredients(unknownNames);
  // Волна 1: распознанные, но не экспертные (registry_only/class_inferred) — сигнал
  // к курированию по реальной встречаемости. Тот же bounded-агрегат, flush на логине.
  const thinNames = ingredients
    .filter((i) => i.rating !== 'unknown')
    .filter((i) => {
      const db = dbMap.get(cleanName(i.name));
      return !!db && db.evidenceTier !== 'expert';
    })
    .map((i) => i.name);
  if (thinNames.length > 0) reportThinIngredients(thinNames);
  return {
    ingredients,
    summary: {
      total: ingredients.length,
      known: ingredients.filter((i) => i.rating !== 'unknown' && i.rating !== 'neutral').length,
    },
  };
}

// ---- Inline routine analysis (fast, sync, works on parsed ingredients) ----
// NOTE: reason/recommendation/step/benefit/mechanism values are i18n keys
// prefixed with "cosmeticBag." — resolved in the rendering layer via t().
export function analyzeRoutineInline(
  items: CosmeticBagItem[],
): import('../types').InlineRoutineAnalysis {
  const conflicts: RoutineConflict[] = [];
  const synergies: RoutineSynergy[] = [];
  const missingSteps: MissingStep[] = [];
  const duplicateActivesMap = new Map<string, string[]>();

  // Simple active detection by name heuristics (no DB needed for speed)
  const activeKeywords = [
    'retinol',
    'tretinoin',
    'adapalene',
    'tazarotene',
    'acid',
    'aha',
    'bha',
    'pha',
    'salicylic',
    'glycolic',
    'lactic',
    'mandelic',
    'vitamin c',
    'ascorbic',
    'niacinamide',
    'azelaic',
    'peptide',
    'bakuchiol',
    'benzoyl peroxide',
  ];

  const itemActives = items.map((item) => ({
    item,
    actives: item.ingredients
      .map((i) => i.name.toLowerCase())
      .filter((name) => activeKeywords.some((kw) => name.includes(kw))),
  }));

  // Detect conflicts between items
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      const aNames = a.ingredients.map((ing) => ing.name.toLowerCase());
      const bNames = b.ingredients.map((ing) => ing.name.toLowerCase());

      // Retinol + Acid
      const aHasRetinol = aNames.some(
        (n) =>
          n.includes('retinol') ||
          n.includes('tretinoin') ||
          n.includes('adapalene') ||
          n.includes('tazarotene'),
      );
      const bHasAcid = bNames.some(
        (n) =>
          (n.includes('acid') && !n.includes('hyaluronic') && !n.includes('amino')) ||
          n.includes('aha') ||
          n.includes('bha') ||
          n.includes('salicylic') ||
          n.includes('glycolic'),
      );
      if (aHasRetinol && bHasAcid) {
        conflicts.push({
          severity: 'warning',
          products: [a.name, b.name],
          reason: 'cosmeticBag.conflictRetinoidAcidReason',
          recommendation: 'cosmeticBag.conflictRetinoidAcidRec',
        });
      }

      // Benzoyl peroxide + Retinol
      const aHasBPO = aNames.some((n) => n.includes('benzoyl peroxide'));
      const bHasBPO = bNames.some((n) => n.includes('benzoyl peroxide'));
      const bHasRetinol = bNames.some(
        (n) => n.includes('retinol') || n.includes('tretinoin') || n.includes('adapalene'),
      );
      if ((aHasBPO && bHasRetinol) || (aHasRetinol && bHasBPO)) {
        conflicts.push({
          severity: 'warning',
          products: [a.name, b.name],
          reason: 'cosmeticBag.conflictBpoRetinolReason',
          recommendation: 'cosmeticBag.conflictBpoRetinolRec',
        });
      }

      // Vitamin C + Niacinamide (mild warning)
      const aHasVC = aNames.some((n) => n.includes('vitamin c') || n.includes('ascorbic'));
      const bHasNiacinamide = bNames.some((n) => n.includes('niacinamide'));
      if (aHasVC && bHasNiacinamide) {
        conflicts.push({
          severity: 'info',
          products: [a.name, b.name],
          reason: 'cosmeticBag.conflictVcNiacinamideReason',
          recommendation: 'cosmeticBag.conflictVcNiacinamideRec',
        });
      }

      // Synergies
      const aHasNiacinamide = aNames.some((n) => n.includes('niacinamide'));
      const bHasHA = bNames.some((n) => n.includes('hyaluronic'));
      if (aHasNiacinamide && bHasHA) {
        synergies.push({
          products: [a.name, b.name],
          benefit: 'cosmeticBag.synergyNiacinamideHaReason',
          mechanism: 'cosmeticBag.synergyNiacinamideHaMechanism',
        });
      }

      const aHasPeptide = aNames.some((n) => n.includes('peptide'));
      const bHasRetinol2 = bNames.some((n) => n.includes('retinol') || n.includes('tretinoin'));
      if (aHasPeptide && bHasRetinol2) {
        synergies.push({
          products: [a.name, b.name],
          benefit: 'cosmeticBag.synergyPeptideRetinolReason',
          mechanism: 'cosmeticBag.synergyPeptideRetinolMechanism',
        });
      }
    }
  }

  // Duplicate actives
  for (const { item, actives } of itemActives) {
    for (const active of actives) {
      const existing = duplicateActivesMap.get(active) || [];
      if (!existing.includes(item.name)) {
        existing.push(item.name);
      }
      duplicateActivesMap.set(active, existing);
    }
  }
  const duplicateActives = Array.from(duplicateActivesMap.entries())
    .filter(([, products]) => products.length > 1)
    .map(([name, products]) => ({ name, products }));

  // Missing steps
  const hasCleanser = items.some((i) => i.productType === 'cleanser');
  const hasMoisturizer = items.some(
    (i) => i.productType === 'cream' || i.productType === 'essence',
  );
  const hasSPF = items.some(
    (i) =>
      i.productType === 'spf' ||
      i.ingredients.some((ing) => ing.functions?.includes('uv_protection')),
  );
  const hasSerum = items.some((i) => i.productType === 'serum' || i.productType === 'ampoule');

  // Hair checks
  const hasShampoo = items.some((i) => i.productType === 'shampoo');
  const hasConditioner = items.some(
    (i) => i.productType === 'conditioner' || i.productType === 'hair_mask',
  );

  const hasHairProducts = items.some((i) =>
    [
      'shampoo',
      'conditioner',
      'hair_mask',
      'hair_oil',
      'hair_serum',
      'leave_in',
      'scalp_care',
      'hair_spf',
      'styling',
      'scalp_scrub',
    ].includes(i.productType),
  );

  if (!hasCleanser && !hasHairProducts) {
    missingSteps.push({
      step: 'cosmeticBag.missingCleanserStep',
      importance: 'critical',
      reason: 'cosmeticBag.missingCleanserReason',
      suggestedProducts: [],
    });
  }

  if (hasHairProducts) {
    if (!hasShampoo) {
      missingSteps.push({
        step: 'Шампунь',
        importance: 'critical',
        reason: 'Основа ухода за волосами — очищение кожи головы.',
        suggestedProducts: [],
      });
    }
    if (!hasConditioner) {
      missingSteps.push({
        step: 'Кондиционер или Маска',
        importance: 'critical',
        reason: 'Необходимо закрывать чешуйки волоса после мытья для предотвращения повреждений.',
        suggestedProducts: [],
      });
    }
  }

  if (!hasMoisturizer && !hasHairProducts) {
    missingSteps.push({
      step: 'cosmeticBag.missingMoisturizerStep',
      importance: 'critical',
      reason: 'cosmeticBag.missingMoisturizerReason',
      suggestedProducts: [],
    });
  }
  if (!hasSPF) {
    missingSteps.push({
      step: 'cosmeticBag.missingSpfStep',
      importance: 'critical',
      reason: 'cosmeticBag.missingSpfReason',
      suggestedProducts: ['SPF 30–50'],
    });
  }
  if (!hasSerum) {
    missingSteps.push({
      step: 'cosmeticBag.missingSerumStep',
      importance: 'recommended',
      reason: 'cosmeticBag.missingSerumReason',
      suggestedProducts: [],
    });
  }

  // Determine health
  const criticalConflicts = conflicts.filter((c) => c.severity === 'critical').length;
  const warningConflicts = conflicts.filter((c) => c.severity === 'warning').length;
  const hasSynergies = synergies.length > 0;
  const hasMissingCritical = missingSteps.some((m) => m.importance === 'critical');

  let health: 'green' | 'yellow' | 'red' = 'green';
  // healthLabel stores an i18n key + optional count param, resolved by the UI
  let healthLabel = 'cosmeticBag.healthLabelGreen';
  let healthLabelCount: number | undefined;

  if (criticalConflicts > 0 || hasMissingCritical) {
    health = 'red';
    if (criticalConflicts > 0) {
      healthLabel = 'cosmeticBag.healthLabelCriticalConflict';
      healthLabelCount = criticalConflicts;
    } else {
      healthLabel = 'cosmeticBag.healthLabelMissingSteps';
    }
  } else if (warningConflicts > 0 || duplicateActives.length > 0) {
    health = 'yellow';
    if (warningConflicts > 0) {
      healthLabel = 'cosmeticBag.healthLabelWarnings';
      healthLabelCount = warningConflicts;
    } else {
      healthLabel = 'cosmeticBag.healthLabelDuplicates';
      healthLabelCount = duplicateActives.length;
    }
  } else if (hasSynergies) {
    healthLabel = 'cosmeticBag.healthLabelSynergies';
    healthLabelCount = synergies.length;
  }

  return {
    health,
    healthLabel,
    healthLabelCount,
    conflicts,
    synergies,
    missingSteps,
    duplicateActives,
  };
}

// ---- Product comparison ----
export async function compareProductsLocally(
  a: AnalysisResult,
  b: AnalysisResult,
): Promise<RoutineComparisonResult> {
  if (!isCosingLoaded()) {
    await loadCosingData();
  }
  await loadCustomKnowledge();
  const allNames = [
    ...a.ingredients.map((i) => cleanName(i.name)),
    ...b.ingredients.map((i) => cleanName(i.name)),
  ];
  const dbMap = resolveIngredientsByNamesSync(allNames);

  const conflicts: string[] = [];
  const synergies: string[] = [];
  const aDb = a.ingredients
    .map((i) => dbMap.get(cleanName(i.name)))
    .filter(Boolean) as IngredientDBEntry[];
  const bDb = b.ingredients
    .map((i) => dbMap.get(cleanName(i.name)))
    .filter(Boolean) as IngredientDBEntry[];

  for (const ia of aDb) {
    for (const ib of bDb) {
      if (
        ia.conflicts.some(
          (c) =>
            ib.name.toLowerCase().includes(c.toLowerCase()) ||
            c.toLowerCase().includes(ib.name.toLowerCase()),
        )
      ) {
        conflicts.push(
          `${ia.name} (в ${a.productTypeRu}) конфликтует с ${ib.name} (в ${b.productTypeRu})`,
        );
      }
      if (
        ia.synergies.some(
          (s) =>
            ib.name.toLowerCase().includes(s.toLowerCase()) ||
            s.toLowerCase().includes(ib.name.toLowerCase()),
        )
      ) {
        synergies.push(`${ia.name} + ${ib.name}: усиление действия`);
      }
    }
  }

  const hasRetinoidA = a.ingredients.some(
    (i) =>
      i.name.toLowerCase().includes('retinol') ||
      i.name.toLowerCase().includes('tretinoin') ||
      i.name.toLowerCase().includes('adapalene'),
  );
  const hasAcidB = b.ingredients.some(
    (i) =>
      (i.name.toLowerCase().includes('acid') &&
        !i.name.toLowerCase().includes('hyaluronic') &&
        !i.name.toLowerCase().includes('amino')) ||
      i.name.toLowerCase().includes('aha') ||
      i.name.toLowerCase().includes('bha'),
  );
  if (hasRetinoidA && hasAcidB) {
    conflicts.push(
      `Ретиноид в "${a.productTypeRu}" + кислота в "${b.productTypeRu}": не используйте в одной рутине`,
    );
  }

  const score = Math.max(0, 100 - conflicts.length * 15 + synergies.length * 5);
  let label = 'Отличная совместимость';
  if (score < 50) label = 'Плохая совместимость';
  else if (score < 80) label = 'Средняя совместимость';

  return {
    overallCompatibility: score,
    compatibilityLabel: label,
    conflicts,
    synergies,
    aiConclusion:
      conflicts.length > 0
        ? `Обнаружены ${conflicts.length} конфликтов между продуктами. Рекомендуется разнести их на разное время суток или чередовать дни.`
        : `Продукты совместимы. ${synergies.length > 0 ? `Обнаружено ${synergies.length} синергий — эффект усилится.` : 'Нет явных конфликтов.'}`,
    actionPlan:
      conflicts.length > 0
        ? [
            'Разнесите продукты на утро/вечер',
            'Не используйте в один день',
            'Следите за реакцией кожи',
          ]
        : ['Можно использовать вместе', 'Подождите 1–2 минуты между нанесением'],
  };
}

// ---- Shelf / history analysis ----
export async function analyzeHistoryShelfLocally(
  items: AnalysisResult[],
): Promise<ShelfAnalysisResult> {
  if (!isCosingLoaded()) {
    await loadCosingData();
  }
  await loadCustomKnowledge();
  const allNames = items.flatMap((it) => it.ingredients.map((i) => cleanName(i.name)));
  const dbMap = resolveIngredientsByNamesSync(allNames);

  const allIngredients = items.flatMap((it) => it.ingredients);
  const dbEntries = allIngredients
    .map((i) => dbMap.get(cleanName(i.name)))
    .filter(Boolean) as IngredientDBEntry[];

  const conflicts: string[] = [];
  const synergies: string[] = [];
  const activeClasses = new Set<string>();

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const aDb = items[i].ingredients
        .map((ing) => dbMap.get(cleanName(ing.name)))
        .filter(Boolean) as IngredientDBEntry[];
      const bDb = items[j].ingredients
        .map((ing) => dbMap.get(cleanName(ing.name)))
        .filter(Boolean) as IngredientDBEntry[];
      for (const ia of aDb) {
        for (const ib of bDb) {
          if (
            ia.conflicts.some(
              (c) =>
                ib.name.toLowerCase().includes(c.toLowerCase()) ||
                c.toLowerCase().includes(ib.name.toLowerCase()),
            )
          ) {
            conflicts.push(
              `${items[i].productTypeRu} + ${items[j].productTypeRu}: ${ia.name} конфликтует с ${ib.name}`,
            );
          }
          if (
            ia.synergies.some(
              (s) =>
                ib.name.toLowerCase().includes(s.toLowerCase()) ||
                s.toLowerCase().includes(ib.name.toLowerCase()),
            )
          ) {
            synergies.push(
              `${items[i].productTypeRu} + ${items[j].productTypeRu}: ${ia.name} + ${ib.name}`,
            );
          }
        }
      }
    }
  }

  for (const db of dbEntries) {
    if (db.category === 'active') activeClasses.add(db.name);
  }

  const duplicateActives = Array.from(activeClasses).filter(
    (name) => items.filter((it) => hasActiveInAnalysis(it, name, dbMap)).length > 1,
  );

  const missingSteps: string[] = [];
  if (!items.some((i) => i.productType === 'cleanser')) missingSteps.push('Очищение');
  if (!items.some((i) => i.productType === 'spf')) missingSteps.push('SPF');
  if (!items.some((i) => i.productType === 'cream' || i.productType === 'essence'))
    missingSteps.push('Увлажнение');

  return {
    shelfScore: Math.max(
      0,
      100 - conflicts.length * 10 + synergies.length * 5 - missingSteps.length * 10,
    ),
    summary: `Анализ полки: ${items.length} средств. ${conflicts.length} конфликтов, ${synergies.length} синергий.`,
    conflicts,
    synergies,
    duplicateActives,
    missingSteps,
    recommendations: [
      ...missingSteps.map((s) => `Добавьте: ${s}`),
      ...duplicateActives.map((a) => `Дублируется ${a} — рассмотрите чередование.`),
    ],
  };
}

export async function analyzeShelfLocally(items: CosmeticBagItem[]): Promise<ShelfAnalysisResult> {
  if (!isCosingLoaded()) {
    await loadCosingData();
  }
  await loadCustomKnowledge();
  const allNames = items.flatMap((i) => i.ingredients.map((ing) => cleanName(ing.name)));
  const dbMap = resolveIngredientsByNamesSync(allNames);

  const activeClasses = new Set<string>();
  for (const item of items) {
    for (const ing of item.ingredients) {
      const db = dbMap.get(cleanName(ing.name));
      if (db && db.category === 'active') activeClasses.add(db.name);
    }
  }

  const conflicts: string[] = [];
  const synergies: string[] = [];

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i].ingredients
        .map((ing) => dbMap.get(cleanName(ing.name)))
        .filter(Boolean) as IngredientDBEntry[];
      const b = items[j].ingredients
        .map((ing) => dbMap.get(cleanName(ing.name)))
        .filter(Boolean) as IngredientDBEntry[];
      for (const ia of a) {
        for (const ib of b) {
          if (
            ia.conflicts.some(
              (c) =>
                ib.name.toLowerCase().includes(c.toLowerCase()) ||
                c.toLowerCase().includes(ib.name.toLowerCase()),
            )
          ) {
            conflicts.push(
              `${items[i].name} + ${items[j].name}: ${ia.name} конфликтует с ${ib.name}`,
            );
          }
          if (
            ia.synergies.some(
              (s) =>
                ib.name.toLowerCase().includes(s.toLowerCase()) ||
                s.toLowerCase().includes(ib.name.toLowerCase()),
            )
          ) {
            synergies.push(`${items[i].name} + ${ib.name}: ${ia.name} + ${ib.name}`);
          }
        }
      }
    }
  }

  const missingSteps: string[] = [];
  if (!items.some((i) => i.productType === 'cleanser')) missingSteps.push('Очищение');
  if (!items.some((i) => i.productType === 'spf')) missingSteps.push('SPF');
  if (!items.some((i) => i.productType === 'cream' || i.productType === 'essence'))
    missingSteps.push('Увлажнение');

  const duplicateActives = Array.from(activeClasses).filter(
    (a) => items.filter((it) => hasActiveInBagItem(it, a, dbMap)).length > 1,
  );

  return {
    shelfScore: Math.max(
      0,
      100 - conflicts.length * 10 + synergies.length * 5 - missingSteps.length * 10,
    ),
    summary: `Анализ косметички: ${items.length} средств. ${conflicts.length} конфликтов, ${synergies.length} синергий.`,
    conflicts,
    synergies,
    duplicateActives,
    missingSteps,
    recommendations: [
      ...missingSteps.map((s) => `Добавьте: ${s}`),
      ...duplicateActives.map((a) => `У вас дублируется ${a} — рассмотрите чередование.`),
    ],
  };
}
