/**
 * Serum Analyzer — специфичный анализатор для сывороток
 *
 * Проверяет:
 * 1. Концентрацию активов (minEffectivePct)
 * 2. Совместимость активов (конфликты/синергии)
 * 3. Наличие пенетрантов
 * 4. Стабильность формулы
 */

import {
  ConcentrationAnalysis,
  Ingredient,
  KeyActiveConcentration,
  UserProfile,
} from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { parseDeclaredConcentration } from '../../utils/inciParser';
import {
  SerumProfile,
  RedFlag,
  DetailedProductAnalysis,
  ProductDimension,
} from '../../types/productAnalysis';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { calculateHeadroomScaledBonus } from '../scoring/calibration';
import {
  isLowDosePerformanceActive,
  scoreActiveEvidence,
  isFormulaBaseIngredient,
} from '../scoring/activeEvidenceScoring';
import {
  isRetinoid,
  isPregnancyUnsafeIngredient,
  isPregnancyCautionIngredient,
} from '../retinoids';
import { normalizeIngredientFunctions } from '../../data/ingestRegistry';
import { getFamilyBestForLabels } from '../ingredientFamilyDossiers';
import { formulaScopedFlags } from '../profileContextAnalysis';

import { normalizeIngredientName as cleanName } from '../../data/ingestRegistry';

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
  retinol: ['vitamin c', 'ascorbic acid', 'l-ascorbic acid', 'aha', 'bha', 'benzoyl peroxide'],
  'l-ascorbic acid': ['niacinamide', 'retinol', 'copper peptides'],
  aha: ['retinol', 'copper peptides'],
  bha: ['retinol', 'copper peptides'],
  'benzoyl peroxide': ['retinol', 'vitamin c', 'peptides'],
  'copper peptides': ['vitamin c', 'aha', 'bha', 'retinol'],
};

/** @deprecated Используйте dbEntry.synergies */
// Активы, которые усиливают друг друга
const ACTIVES_SYNERGIES: Record<string, string[]> = {
  niacinamide: ['zinc pca', 'hyaluronic acid', 'ceramides', 'peptides'],
  'vitamin c': ['vitamin e', 'ferulic acid'],
  retinol: ['ceramides', 'peptides', 'hyaluronic acid'],
  'hyaluronic acid': ['niacinamide', 'ceramides', 'peptides'],
};

/** @deprecated Используйте dbEntry.functions.includes('penetration_enhancer') */
// Пенетранты (усилители проникновения)
const PENETRATION_ENHANCERS = [
  'propylene glycol',
  'propanediol',
  'butylene glycol',
  'ethylhexylglycerin',
  'dimethyl isosorbide',
  'lecithin',
  'phospholipids',
  'propylene glycol alginate',
];

/** @deprecated Используйте dbEntry.notes */
// Нестабильные активы и их стабилизаторы
const UNSTABLE_ACTIVES: Record<string, { stabilizers: string[]; enemies: string[] }> = {
  'l-ascorbic acid': {
    stabilizers: ['vitamin e', 'ferulic acid', 'sodium metabisulfite'],
    enemies: ['water', 'metal ions', 'high ph'],
  },
  retinol: {
    stabilizers: ['vitamin e', 'bht', 'bha'],
    enemies: ['oxygen', 'light', 'high temperature'],
  },
  retinal: {
    stabilizers: ['vitamin e', 'antioxidants'],
    enemies: ['oxygen', 'light'],
  },
};

// ═══════════════════════════════════════════════════════════════
//  GOAL-DRIVEN SCORING — Serum
// ═══════════════════════════════════════════════════════════════

type SerumGoal =
  | 'anti_aging'
  | 'anti_acne'
  | 'brightening'
  | 'barrier_repair'
  | 'hydration'
  | 'general';

const GOAL_MARKERS: Record<string, string[]> = {
  anti_aging: [
    'retinol',
    'retinal',
    'retinyl palmitate',
    'granactive retinoid',
    'hpr',
    'peptide',
    'matrixyl',
    'argireline',
    'copper peptide',
    'growth factor',
    'bakuchiol',
    'adenosine',
  ],
  anti_acne: [
    'salicylic acid',
    'bha',
    'benzoyl peroxide',
    'azelaic acid',
    'tea tree',
    'zinc pca',
    'sulfur',
    'centella',
  ],
  brightening: [
    'vitamin c',
    'ascorbic acid',
    'niacinamide',
    'alpha arbutin',
    'tranexamic acid',
    'kojic acid',
    'licorice',
    'azelaic acid',
  ],
  barrier_repair: [
    'ceramide',
    'squalane',
    'panthenol',
    'cholesterol',
    'phytosphingosine',
    'fatty acid',
    'centella',
    'madecassoside',
    'allantoin',
  ],
  hydration: [
    'hyaluronic acid',
    'glycerin',
    'beta-glucan',
    'urea',
    'sodium pca',
    'polyglutamic acid',
    'panthenol',
  ],
};

interface GoalScores {
  goal: SerumGoal;
  scores: Record<string, number>;
}

type SerumSignal = NonNullable<ConcentrationAnalysis['activeSignals']>[number];
type SerumEvidenceItem = KeyActiveConcentration | SerumSignal;

function getStructuredSignals(concentrationAnalysis?: ConcentrationAnalysis): SerumSignal[] {
  return concentrationAnalysis?.activeSignals || [];
}

function buildSignalMap(concentrationAnalysis?: ConcentrationAnalysis): Map<string, SerumSignal> {
  return new Map(
    getStructuredSignals(concentrationAnalysis).map((item) => [cleanName(item.name), item]),
  );
}

function buildEvidenceMap(
  concentrationAnalysis?: ConcentrationAnalysis,
): Map<string, SerumEvidenceItem> {
  const evidenceMap = new Map<string, SerumEvidenceItem>();

  for (const item of concentrationAnalysis?.keyActives || []) {
    evidenceMap.set(cleanName(item.name), item);
  }

  // WHY: structured activeSignals are the richer evidence-core source and must win
  // over legacy keyActives whenever both are present for the same ingredient.
  for (const item of getStructuredSignals(concentrationAnalysis)) {
    evidenceMap.set(cleanName(item.name), item);
  }

  return evidenceMap;
}

function getSignalSupportWeight(signal?: SerumSignal): number {
  if (!signal) return 1;
  if (signal.role === 'core') return 1.65;
  if (signal.role === 'supportive') return 1.28;
  if (signal.role === 'weak') return 1.08;
  return 0.8;
}

function getSignalSupportLevel(signal?: SerumSignal): 'high' | 'medium' | 'low' {
  if (!signal) return 'low';
  if (signal.role === 'core' || signal.overallEvidenceScore >= 24) return 'high';
  if (signal.role === 'supportive' || signal.overallEvidenceScore >= 15) return 'medium';
  return 'low';
}

function isDeliverySensitiveActive(
  ingredient: Ingredient,
  dbEntry: IngredientDBEntry | undefined,
  signal?: SerumSignal,
): boolean {
  if (signal?.role === 'trace') return false;

  const normalizedName = cleanName(ingredient.name);
  const functions = (dbEntry?.functions || []).map((fn) => fn.toLowerCase());

  return (
    isRetinoid(ingredient.name, dbEntry) ||
    dbEntry?.category === 'peptide' ||
    normalizedName.includes('ascorbic acid') ||
    normalizedName.includes('vitamin c') ||
    normalizedName.includes('bakuchiol') ||
    functions.some((fn) =>
      ['anti_aging', 'cell_renewal', 'brightening', 'anti_acne'].some((marker) =>
        fn.includes(marker),
      ),
    )
  );
}

function dedupeStrings(items: string[]): string[] {
  return [...new Set(items)];
}

function getVerdictSignalWeight(signal?: SerumSignal): number {
  if (!signal) return 0;

  const roleWeight =
    signal.role === 'core'
      ? 2.4
      : signal.role === 'supportive'
        ? 1.7
        : signal.role === 'weak'
          ? 0.8
          : 0.35;
  const verdictWeight =
    signal.verdict === 'above_effective_threshold'
      ? 0.8
      : signal.verdict === 'possible_working_range'
        ? 0.35
        : 0;
  const confidenceWeight =
    signal.confidence === 'high' ? 0.25 : signal.confidence === 'medium' ? 0.1 : 0;

  return roleWeight + verdictWeight + confidenceWeight;
}

function getSerumBestForLabel(normalizedFunction: string): string | null {
  if (
    normalizedFunction.includes('anti_aging') ||
    normalizedFunction.includes('wrinkle') ||
    normalizedFunction.includes('firming')
  ) {
    return 'Антивозрастной уход';
  }
  if (normalizedFunction.includes('brightening') || normalizedFunction.includes('pigment')) {
    return 'Тусклый тон и пост-акне';
  }
  if (normalizedFunction.includes('anti_acne') || normalizedFunction.includes('sebum')) {
    return 'Жирная кожа и воспаления';
  }
  if (normalizedFunction.includes('hydration') || normalizedFunction.includes('humectant')) {
    return 'Обезвоженная кожа';
  }
  if (normalizedFunction.includes('barrier')) {
    return 'Ослабленный барьер';
  }
  if (normalizedFunction.includes('soothing') || normalizedFunction.includes('anti_inflammatory')) {
    return 'Чувствительная кожа';
  }
  if (normalizedFunction.includes('exfoliation') || normalizedFunction.includes('cell_renewal')) {
    return 'Тусклый тон и неровный рельеф';
  }

  return null;
}

function buildVerdictBestFor(
  actives: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  concentrationAnalysis?: ConcentrationAnalysis,
  goalScores?: Record<string, number>,
): string[] {
  const supportedSignals = getStructuredSignals(concentrationAnalysis).filter(
    (signal) => signal.role === 'core' || signal.role === 'supportive',
  );
  const weightedLabels = new Map<string, number>();
  const addLabel = (label: string | null, weight: number) => {
    if (!label || weight <= 0) return;
    weightedLabels.set(label, (weightedLabels.get(label) ?? 0) + weight);
  };

  for (const signal of supportedSignals) {
    const dbEntry = dbMap.get(cleanName(signal.name));
    const signalWeight = getVerdictSignalWeight(signal);

    for (const familyLabel of getFamilyBestForLabels(signal.name, dbEntry)) {
      addLabel(familyLabel, signalWeight + 0.2);
    }

    for (const normalizedFunction of normalizeIngredientFunctions(dbEntry?.functions || [])) {
      addLabel(getSerumBestForLabel(normalizedFunction), signalWeight);
    }
  }

  const sortedEvidenceLabels = Array.from(weightedLabels.entries()).sort(
    (left, right) => right[1] - left[1],
  );
  const targetedBestFor: string[] = [];
  const supportBestFor: string[] = [];

  for (const [label, weight] of sortedEvidenceLabels) {
    const isTargetedLabel =
      label === 'Антивозрастной уход' ||
      label === 'Упругость и мелкие морщины' ||
      label === 'Тусклый тон и пост-акне' ||
      label === 'Жирная кожа и воспаления' ||
      label === 'Тусклый тон и неровный рельеф';
    const isSupportLabel =
      label === 'Обезвоженная кожа' ||
      label === 'Ослабленный барьер' ||
      label === 'Чувствительная кожа';

    if (isTargetedLabel && weight >= 1.8) {
      targetedBestFor.push(label);
    } else if (isSupportLabel && weight >= 1.4) {
      supportBestFor.push(label);
    }
  }

  const bestForFromEvidence = [...targetedBestFor, ...supportBestFor];
  if (bestForFromEvidence.length > 0) {
    return dedupeStrings(bestForFromEvidence).slice(0, 4);
  }

  const fallbackBestFor: string[] = [];
  const threshold = 3;

  if (goalScores && (goalScores['anti_aging'] || 0) >= threshold) {
    fallbackBestFor.push('Антивозрастной уход');
  }
  if (goalScores && (goalScores['brightening'] || 0) >= threshold) {
    fallbackBestFor.push('Осветление пигментации');
  }
  if (goalScores && (goalScores['anti_acne'] || 0) >= threshold) {
    fallbackBestFor.push('Противовоспалительный уход');
  }
  if (goalScores && (goalScores['hydration'] || 0) >= threshold) {
    fallbackBestFor.push('Увлажнение');
  }
  if (goalScores && (goalScores['barrier_repair'] || 0) >= threshold) {
    fallbackBestFor.push('Восстановление барьера');
  }

  if (fallbackBestFor.length > 0) {
    return fallbackBestFor;
  }

  if (
    actives.some((item) =>
      normalizeIngredientFunctions(item.functions || []).includes('anti_aging'),
    )
  ) {
    return ['Антивозрастной уход'];
  }

  return ['Универсальный уход'];
}

function determineSerumGoal(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  concentrationAnalysis?: ConcentrationAnalysis,
): GoalScores {
  const scores: Record<string, number> = {};
  const evidenceByName = new Map(
    (concentrationAnalysis?.activeSignals || []).map((item) => [cleanName(item.name), item]),
  );

  for (const [goal, markers] of Object.entries(GOAL_MARKERS)) {
    scores[goal] = 0;
    for (const marker of markers) {
      for (const ing of ingredients) {
        const name = cleanName(ing.name);
        if (name.includes(marker)) {
          const signal = evidenceByName.get(name);
          const evidenceWeight =
            signal?.role === 'core'
              ? 1.7
              : signal?.role === 'supportive'
                ? 1.35
                : signal?.role === 'weak'
                  ? 1.1
                  : 1;
          scores[goal] += getPositionWeight(ing.position, ing.concentration) * evidenceWeight;
        }
      }
    }
    // Also check dbMap category/functions for additional hits
    for (const ing of ingredients) {
      if (!dbMap) continue;
      const db = dbMap.get(cleanName(ing.name));
      if (!db) continue;
      const funcs = (db.functions || []).map((f) => f.toLowerCase());
      const signal = evidenceByName.get(cleanName(ing.name));
      const evidenceWeight =
        signal?.role === 'core'
          ? 1.6
          : signal?.role === 'supportive'
            ? 1.25
            : signal?.role === 'weak'
              ? 1.05
              : 1;

      if (
        goal === 'anti_aging' &&
        funcs.some(
          (f) => f.includes('anti_aging') || f.includes('collagen') || f.includes('wrinkle'),
        )
      )
        scores[goal] += getPositionWeight(ing.position, ing.concentration) * 1.5 * evidenceWeight;
      if (
        goal === 'anti_acne' &&
        funcs.some((f) => f.includes('acne') || f.includes('antimicrobial'))
      )
        scores[goal] += getPositionWeight(ing.position, ing.concentration) * 1.5 * evidenceWeight;
      if (
        goal === 'brightening' &&
        funcs.some((f) => f.includes('brightening') || f.includes('pigment'))
      )
        scores[goal] += getPositionWeight(ing.position, ing.concentration) * 1.5 * evidenceWeight;
      if (
        goal === 'barrier_repair' &&
        funcs.some((f) => f.includes('barrier') || f.includes('repair'))
      )
        scores[goal] += getPositionWeight(ing.position, ing.concentration) * 1.5 * evidenceWeight;
      if (
        goal === 'hydration' &&
        funcs.some((f) => f.includes('hydration') || f.includes('humectant'))
      )
        scores[goal] += getPositionWeight(ing.position, ing.concentration) * 1.5 * evidenceWeight;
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

// calculateSerumWeights удалена в пользу analyzerManifest

export interface SerumAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
  concentrationAnalysis?: ConcentrationAnalysis;
}

export function analyzeSerum(input: SerumAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, concentrationAnalysis } = input;

  // Находим все активы
  const actives = ingredients.filter((ing) => {
    const db = dbMap.get(cleanName(ing.name));
    if (isFormulaBaseIngredient(db, ing.name)) return false;
    if (!db || db.rating === 'bad') return false;

    const category = db.category?.toLowerCase?.() || '';
    const functions = (db.functions || []).map((fn) => fn.toLowerCase());
    const isEvidenceBackedFunctional =
      db.minEffectivePct != null &&
      functions.some((fn) =>
        [
          'anti_aging',
          'brightening',
          'anti_acne',
          'exfoliation',
          'cell_renewal',
          'firming',
          'anti_inflammatory',
          'barrier_repair',
          'hydration',
          'soothing',
        ].some((marker) => fn.includes(marker)),
      );

    return (
      ['active', 'peptide', 'antioxidant', 'soothing', 'botanical'].includes(category) ||
      isEvidenceBackedFunctional
    );
  });

  // 1. Анализ концентрации активов
  const activesConcentration = analyzeActivesConcentration(actives, dbMap, concentrationAnalysis);

  // 2. Анализ совместимости активов
  const activesCompatibility = analyzeActivesCompatibility(actives, dbMap, concentrationAnalysis);

  // 3. Анализ пенетрантов
  const penetrationSupport = analyzePenetrationSupport(ingredients, dbMap, concentrationAnalysis);

  // 4. Анализ стабильности
  const formulaStability = analyzeFormulaStability(
    actives,
    ingredients,
    dbMap,
    concentrationAnalysis,
  );

  // 5. Сбор red flags
  const redFlags = collectSerumRedFlags(
    actives,
    ingredients,
    activesCompatibility,
    formulaStability,
    penetrationSupport,
    dbMap,
  );

  // 5b. Pregnancy safety checks
  if (input.profile?.pregnancy) {
    const pregnancyUnsafe = ingredients.filter((ing) => {
      const db = dbMap.get(cleanName(ing.name));
      return isPregnancyUnsafeIngredient(ing.name, db);
    });
    if (pregnancyUnsafe.length > 0) {
      redFlags.push({
        id: 'pregnancy_unsafe_ingredients',
        severity: 'critical',
        message: `Небезопасно при беременности: ${pregnancyUnsafe.map((i) => i.name).join(', ')}`,
        recommendation:
          'Избегайте ретиноидов и гидрохинона во время беременности. Проконсультируйтесь с врачом.',
      });
    }
    const pregnancyCaution = ingredients.filter((ing) => {
      const db = dbMap.get(cleanName(ing.name));
      return isPregnancyCautionIngredient(ing.name, db);
    });
    if (pregnancyCaution.length > 0) {
      redFlags.push({
        id: 'pregnancy_caution_ingredients',
        severity: 'warning',
        message: `Требует осторожности при беременности: ${pregnancyCaution.map((i) => i.name).join(', ')}`,
        recommendation:
          'Салициловая кислота и бензоилпероксид в низких концентрациях обычно допустимы, но проконсультируйтесь с врачом.',
      });
    }
  }

  // Определяем цель продукта и адаптивные веса
  const goalResult = determineSerumGoal(ingredients, dbMap, concentrationAnalysis);
  const goal = goalResult.goal;
  const goalScores = goalResult.scores;

  // 6. Формируем измерения (dimensions)
  const dimensions: ProductDimension[] = [
    {
      id: 'actives_concentration',
      name: 'Концентрация активов',
      score: activesConcentration.score,
      maxScore: 100,
      description: activesConcentration.summary,
      impact:
        activesConcentration.score > 70
          ? 'positive'
          : activesConcentration.score < 40
            ? 'negative'
            : 'neutral',
    },
    {
      id: 'actives_compatibility',
      name: 'Совместимость активов',
      score: activesCompatibility.score,
      maxScore: 100,
      description: activesCompatibility.summary,
      impact:
        activesCompatibility.conflicts.length > 0
          ? 'negative'
          : activesCompatibility.synergies.length > 0
            ? 'positive'
            : 'neutral',
    },
    {
      id: 'penetration',
      name: 'Проникновение',
      score: penetrationSupport.score,
      maxScore: 100,
      description: penetrationSupport.summary,
      impact: penetrationSupport.hasPenetrationEnhancers
        ? 'positive'
        : actives.length > 0
          ? 'negative'
          : 'neutral',
    },
    {
      id: 'stability',
      name: 'Стабильность формулы',
      score: formulaStability.score,
      maxScore: 100,
      description: formulaStability.summary,
      impact:
        formulaStability.unstableActives.length > 0 &&
        formulaStability.stabilizersFound.length === 0
          ? 'negative'
          : 'positive',
    },
  ];

  // 7. Общий score (взвешенный, goal-driven)
  const { overallScore: rawScore } = calculateScoreFromManifest('serum', goal, [
    { id: 'concentration', score: activesConcentration.score },
    { id: 'compatibility', score: activesCompatibility.score },
    { id: 'penetration', score: penetrationSupport.score },
    { id: 'stability', score: formulaStability.score },
  ]);
  const concentrationBonus =
    activesConcentration.score >= 80 ? 5 : activesConcentration.score >= 70 ? 3 : 0;
  const scaledConcentrationBonus = calculateHeadroomScaledBonus(rawScore, concentrationBonus, {
    maxBonus: 4,
    headroomFraction: 0.2,
  });
  const overallScore = Math.min(100, rawScore + scaledConcentrationBonus);

  // 8. Формируем вердикт
  const verdict = generateSerumVerdict(
    actives,
    activesConcentration,
    activesCompatibility,
    penetrationSupport,
    formulaStability,
    redFlags,
    goalScores,
    concentrationAnalysis,
    dbMap,
  );

  // 9. Рекомендации
  const nextSteps = generateSerumRecommendations(
    actives,
    activesCompatibility,
    formulaStability,
    penetrationSupport,
    redFlags,
  );

  return {
    productType: 'serum',
    overallScore,
    dimensions,
    redFlags,
    concentrationAnalysis,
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
  dbMap: Map<string, IngredientDBEntry>,
  concentrationAnalysis?: ConcentrationAnalysis,
): SerumProfile['activesConcentration'] {
  const activesFound: string[] = [];
  const activesBelowThreshold: string[] = [];
  const stronglySupported: string[] = [];

  let totalScore = 0;

  const evidenceByName = buildEvidenceMap(concentrationAnalysis);

  actives.forEach((active) => {
    const db = dbMap.get(cleanName(active.name));
    if (!db) return;

    activesFound.push(db.name);

    const evidence = evidenceByName.get(cleanName(active.name));
    if (evidence) {
      const evidenceScore = scoreActiveEvidence(evidence, db);
      const structuredSignal = 'overallEvidenceScore' in evidence ? evidence : undefined;
      totalScore += Math.max(evidenceScore.points, structuredSignal?.overallEvidenceScore ?? 0);

      if (
        evidenceScore.tier === 'high' ||
        evidenceScore.tier === 'medium' ||
        structuredSignal?.role === 'core' ||
        structuredSignal?.role === 'supportive'
      ) {
        stronglySupported.push(db.name);
      }

      if (evidence.verdict === 'below_likely_threshold') {
        activesBelowThreshold.push(
          evidence.source === 'declared_by_brand' &&
            evidence.estimatedPctValue != null &&
            evidence.minEffectivePct != null
            ? `${db.name} (${evidence.estimatedPctValue}% при минимуме ${evidence.minEffectivePct}%)`
            : `${db.name} (${evidence.concentrationLabel}, вероятно ниже рабочего порога${evidence.minEffectivePct != null ? ` ${evidence.minEffectivePct}%` : ''})`,
        );
      }

      return;
    }

    const declaredPct = parseDeclaredConcentration(active.concentration);
    if (declaredPct !== null) {
      if (db.minEffectivePct != null && declaredPct < db.minEffectivePct) {
        totalScore += declaredPct >= db.minEffectivePct * 0.5 ? 12 : 7;
        activesBelowThreshold.push(
          `${db.name} (${declaredPct}% при минимуме ${db.minEffectivePct}%)`,
        );
        return;
      }

      totalScore += declaredPct >= 1 ? 18 : 12;
      stronglySupported.push(db.name);
      return;
    }

    // Если structured evidence нет и порог в базе не задан, не раздуваем score.
    // Low-dose классы получают умеренный кредит, прочие — минимальный.
    totalScore += db.minEffectivePct != null ? 8 : isLowDosePerformanceActive(db) ? 9 : 4;
  });

  let normalizedScore = 19;
  if (actives.length === 0) {
    normalizedScore = 15;
  } else {
    normalizedScore += totalScore + Math.min(14, stronglySupported.length * 4);
    // Несколько подтверждённых активов без «ниже порога» — типичный паттерн сильной сыворотки.
    if (activesBelowThreshold.length === 0 && stronglySupported.length >= 2) {
      normalizedScore += Math.min(14, stronglySupported.length * 6);
    }
  }
  normalizedScore = Math.min(100, normalizedScore);

  let summary: string;
  if (actives.length === 0) {
    summary = 'Активные компоненты не обнаружены';
  } else if (activesBelowThreshold.length === 0) {
    summary =
      stronglySupported.length > 0
        ? `${stronglySupported.length} активов получают рабочую evidence-поддержку по порогам, роли и источнику`
        : `${actives.length} активов обнаружено, но без сильного подтверждения рабочих концентраций`;
  } else {
    summary = `${actives.length} активов, из них ${activesBelowThreshold.length} выглядят ниже рабочего порога`;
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
  dbMap: Map<string, IngredientDBEntry>,
  concentrationAnalysis?: ConcentrationAnalysis,
): SerumProfile['activesCompatibility'] {
  const conflicts: string[] = [];
  const synergies: string[] = [];

  const signalMap = buildSignalMap(concentrationAnalysis);
  let conflictPenalty = 0;
  let synergyBonus = 0;

  for (let i = 0; i < actives.length; i++) {
    for (let j = i + 1; j < actives.length; j++) {
      const left = actives[i];
      const right = actives[j];
      const leftName = cleanName(left.name);
      const rightName = cleanName(right.name);
      const leftDb = dbMap.get(leftName);
      const rightDb = dbMap.get(rightName);
      const leftDisplay = leftDb?.name || left.name;
      const rightDisplay = rightDb?.name || right.name;
      const pairSupport = Math.max(
        getSignalSupportWeight(signalMap.get(leftName)),
        getSignalSupportWeight(signalMap.get(rightName)),
      );

      const dbConflict =
        leftDb?.conflicts?.find(
          (item) => rightName.includes(cleanName(item)) || cleanName(item).includes(rightName),
        ) ||
        rightDb?.conflicts?.find(
          (item) => leftName.includes(cleanName(item)) || cleanName(item).includes(leftName),
        );
      if (dbConflict) {
        conflicts.push(`${leftDisplay} + ${rightDisplay} (конфликт из БД)`);
        conflictPenalty += 18 * pairSupport;
        continue;
      }

      const dbSynergy =
        leftDb?.synergies?.find(
          (item) => rightName.includes(cleanName(item)) || cleanName(item).includes(rightName),
        ) ||
        rightDb?.synergies?.find(
          (item) => leftName.includes(cleanName(item)) || cleanName(item).includes(leftName),
        );
      if (dbSynergy) {
        synergies.push(`${leftDisplay} + ${rightDisplay} (синергия из БД)`);
        synergyBonus += 11 * pairSupport;
        continue;
      }

      // WHY: legacy lists остаются только как safety net, когда БД или overlay еще
      // не покрывают конкретную пару. Основной источник истины — DB/structured evidence.
      if (
        ACTIVES_CONFLICTS[leftName]?.includes(rightName) ||
        ACTIVES_CONFLICTS[rightName]?.includes(leftName)
      ) {
        conflicts.push(`${leftDisplay} + ${rightDisplay} (legacy fallback)`);
        conflictPenalty += 14 * pairSupport;
        continue;
      }

      if (
        ACTIVES_SYNERGIES[leftName]?.includes(rightName) ||
        ACTIVES_SYNERGIES[rightName]?.includes(leftName)
      ) {
        synergies.push(`${leftDisplay} + ${rightDisplay} (legacy fallback)`);
        synergyBonus += 9 * pairSupport;
      }
    }
  }

  const uniqueConflicts = dedupeStrings(conflicts);
  const uniqueSynergies = dedupeStrings(synergies);

  let score = 64;
  score -= Math.round(conflictPenalty);
  score += Math.round(synergyBonus);
  if (uniqueConflicts.length === 0 && actives.length > 0) {
    score += 6;
  }
  score = Math.max(0, Math.min(100, score));

  let summary: string;
  if (uniqueConflicts.length === 0 && uniqueSynergies.length === 0) {
    summary =
      'Явных конфликтов между активами не видно, а совместимость формулы выглядит нормальной.';
  } else if (uniqueConflicts.length === 0) {
    summary = `${uniqueSynergies.length} синергий между активами поддерживают задачу сыворотки.`;
  } else if (uniqueSynergies.length === 0) {
    summary = `${uniqueConflicts.length} конфликтов между активами ограничивают стройность формулы.`;
  } else {
    summary = `${uniqueConflicts.length} конфликтов и ${uniqueSynergies.length} синергий одновременно: формула активная, но не идеально собранная.`;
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
  dbMap: Map<string, IngredientDBEntry>,
  concentrationAnalysis?: ConcentrationAnalysis,
): SerumProfile['penetrationSupport'] {
  const enhancersFound: string[] = [];
  const signalMap = buildSignalMap(concentrationAnalysis);
  const deliverySensitiveActives: string[] = [];

  ingredients.forEach((ing) => {
    const name = ing.name.toLowerCase();
    const db = dbMap.get(cleanName(ing.name));
    const hasDbEnhancer = (db?.functions || []).some(
      (fn) => fn === 'penetration_enhancer' || fn === 'penetration enhancer',
    );
    const signal = signalMap.get(cleanName(ing.name));

    if (PENETRATION_ENHANCERS.some((pe) => name.includes(pe)) || hasDbEnhancer) {
      enhancersFound.push(ing.name);
    }

    if (db && isDeliverySensitiveActive(ing, db, signal)) {
      deliverySensitiveActives.push(db.name);
    }
  });

  const uniqueEnhancers = dedupeStrings(enhancersFound);
  const uniqueDeliverySensitiveActives = dedupeStrings(deliverySensitiveActives);
  const hasPenetrationEnhancers = uniqueEnhancers.length > 0;
  const needsDeliverySupport = uniqueDeliverySensitiveActives.length > 0;

  let score = 58;
  if (hasPenetrationEnhancers) score += 22;
  if (uniqueEnhancers.length > 1) score += 6;
  if (needsDeliverySupport && hasPenetrationEnhancers) score += 8;
  if (needsDeliverySupport && !hasPenetrationEnhancers) score -= 18;
  score = Math.max(0, Math.min(100, score));

  const summary = hasPenetrationEnhancers
    ? needsDeliverySupport
      ? `Есть поддержка доставки (${uniqueEnhancers.join(', ')}), что полезно для активов вроде ${uniqueDeliverySensitiveActives.slice(0, 2).join(', ')}.`
      : `Пенетранты найдены: ${uniqueEnhancers.join(', ')}.`
    : needsDeliverySupport
      ? `Явной поддержки доставки не видно, хотя формула содержит активы, которым это полезно: ${uniqueDeliverySensitiveActives.slice(0, 2).join(', ')}.`
      : 'Явной системы усиления проникновения не видно, но для этой формулы это не выглядит критичным.';

  return {
    score,
    hasPenetrationEnhancers,
    enhancersFound: uniqueEnhancers,
    summary,
  };
}

function analyzeFormulaStability(
  actives: Ingredient[],
  allIngredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  concentrationAnalysis?: ConcentrationAnalysis,
): SerumProfile['formulaStability'] {
  const unstableActives: string[] = [];
  const stabilizersFound: string[] = [];
  const signalMap = buildSignalMap(concentrationAnalysis);
  let stabilityPenalty = 0;
  let stabilitySupport = 0;

  // Проверяем нестабильные активы
  actives.forEach((active) => {
    const name = cleanName(active.name);
    const signal = signalMap.get(name);
    const unstableEntry = Object.entries(UNSTABLE_ACTIVES).find(([key]) => name.includes(key));

    if (unstableEntry) {
      const [activeName, data] = unstableEntry;
      unstableActives.push(activeName);
      stabilityPenalty +=
        getSignalSupportLevel(signal) === 'high'
          ? 28
          : getSignalSupportLevel(signal) === 'medium'
            ? 20
            : 12;

      // Ищем стабилизаторы
      allIngredients.forEach((ing) => {
        const ingName = cleanName(ing.name);
        const dbEntry = dbMap.get(ingName);
        const hasDbAntioxidantSupport =
          dbEntry?.category === 'antioxidant' ||
          (dbEntry?.functions || []).some((fn) => fn.toLowerCase().includes('antioxidant'));
        if (data.stabilizers.some((stab) => ingName.includes(stab)) || hasDbAntioxidantSupport) {
          stabilizersFound.push(`${ing.name} (для ${activeName})`);
          stabilitySupport += hasDbAntioxidantSupport ? 10 : 8;
        }
      });
    }
  });

  const uniqueUnstableActives = dedupeStrings(unstableActives);
  const uniqueStabilizers = dedupeStrings(stabilizersFound);
  let score: number;
  if (unstableActives.length === 0) {
    score = 82;
  } else if (uniqueStabilizers.length > 0) {
    score = 70 + Math.min(10, Math.round(stabilitySupport * 0.25));
  } else {
    score = 82 - stabilityPenalty;
  }
  score = Math.max(0, Math.min(100, score));

  let summary: string;
  if (unstableActives.length === 0) {
    summary = 'Нестабильных активов с выраженным evidence-сигналом не видно.';
  } else if (uniqueStabilizers.length > 0) {
    summary = `${uniqueUnstableActives.length} потенциально нестабильных активов выглядят частично защищенными стабилизаторами и антиоксидантами.`;
  } else {
    summary = `${uniqueUnstableActives.length} нестабильных активов выглядят уязвимыми: явной системы стабилизации почти не видно.`;
  }

  return {
    score,
    unstableActives: uniqueUnstableActives,
    stabilizersFound: uniqueStabilizers,
    summary,
  };
}

function collectSerumRedFlags(
  actives: Ingredient[],
  ingredients: Ingredient[],
  compatibility: SerumProfile['activesCompatibility'],
  stability: SerumProfile['formulaStability'],
  penetration: SerumProfile['penetrationSupport'],
  dbMap: Map<string, IngredientDBEntry>,
): RedFlag[] {
  const flags: RedFlag[] = [];

  // Критические конфликты
  compatibility.conflicts.forEach((conflict: string) => {
    flags.push({
      id: `conflict_${conflict.replace(/\s+/g, '_')}`,
      severity: 'critical',
      message: `Конфликт активов: ${conflict}`,
      recommendation: 'Используйте эти активы в разных продуктах или в разное время суток',
    });
  });

  // Нестабильные активы без защиты
  if (stability.unstableActives.length > 0 && stability.stabilizersFound.length === 0) {
    stability.unstableActives.forEach((active: string) => {
      flags.push({
        id: `unstable_${active}`,
        severity: 'warning',
        message: `${active} может окислиться без стабилизаторов`,
        recommendation:
          'Храните в холодильнике, используйте быстро или выберите продукт со стабилизаторами',
      });
    });
  }

  // Активы без пенетрантов
  if (actives.length > 0 && !penetration.hasPenetrationEnhancers) {
    const deepActives = actives.filter((a) => {
      const db = dbMap.get(cleanName(a.name));
      return db?.name && (db.name.includes('retinol') || db.name.includes('peptide'));
    });

    if (deepActives.length > 0) {
      flags.push({
        id: 'no_penetration',
        severity: 'info',
        message: 'Нет пенетрантов для глубокого проникновения активов',
        recommendation:
          'Для лучшего результата наносите на влажную кожу или используйте после тонера с пенетрантами',
      });
    }
  }

  // Слишком много активов
  if (actives.length > 5) {
    flags.push({
      id: 'too_many_actives',
      severity: 'warning',
      message: `${actives.length} активных компонентов — риск раздражения`,
      recommendation: 'При чувствительной коже вводите по одному активу в неделю',
    });
  }

  // BHT — спорный синтетический антиоксидант
  // Detect all INCI variants: "BHT", "Butylated Hydroxytoluene", "Butylhydroxytoluene"
  const bht = ingredients.find((ing) => {
    const name = cleanName(ing.name);
    return (
      name === 'bht' ||
      name.includes('butylated hydroxytoluene') ||
      name.includes('butylhydroxytoluene')
    );
  });
  if (bht) {
    const bhtPosition = bht.position;
    const isHighConcentration = bhtPosition !== undefined && bhtPosition < 5;
    flags.push({
      id: 'bht_preservative',
      severity: isHighConcentration ? 'warning' : 'medium',
      message: isHighConcentration
        ? `Содержит BHT на ${bhtPosition + 1}-й позиции — высокое содержание синтетического антиоксиданта с потенциальными рисками при длительном использовании.`
        : 'Содержит BHT — синтетический антиоксидант с потенциальными рисками при длительном использовании.',
      recommendation: isHighConcentration
        ? 'При чувствительной коже избегайте ежедневного использования, чередуйте с продуктами без BHT.'
        : 'При чувствительной коже обратите внимание на реакцию.',
    });
  }

  // Потенциальные раздражители (консерванты, fragrance) для чувствительной кожи
  const potentialIrritants = ingredients.filter((ing) => {
    const db = dbMap.get(cleanName(ing.name));
    return (
      db?.allergenFlag === true || db?.category === 'fragrance' || db?.category === 'preservative'
    );
  });
  if (potentialIrritants.length > 0) {
    flags.push({
      id: 'potential_irritants',
      severity: 'info',
      message: `Содержит потенциальные раздражители: ${potentialIrritants
        .slice(0, 3)
        .map((i) => i.name)
        .join(', ')}`,
      recommendation: 'При чувствительной коже протестируйте на небольшом участке',
    });
  }

  return flags;
}

function generateSerumVerdict(
  actives: Ingredient[],
  concentration: SerumProfile['activesConcentration'],
  compatibility: SerumProfile['activesCompatibility'],
  penetration: SerumProfile['penetrationSupport'],
  stability: SerumProfile['formulaStability'],
  redFlags: RedFlag[],
  goalScores?: Record<string, number>,
  concentrationAnalysis?: ConcentrationAnalysis,
  dbMap?: Map<string, IngredientDBEntry>,
): DetailedProductAnalysis['verdict'] {
  // Категория вердикта описывает ФОРМУЛУ. Safety-советы из профиля
  // (беременность/аллергены) в этот подсчёт не входят: иначе один и тот же
  // состав оказывался «Проблемной формулой» только у части читателей.
  const formulaFlags = formulaScopedFlags(redFlags);
  const criticalFlags = formulaFlags.filter((f) => f.severity === 'critical');
  const warningFlags = formulaFlags.filter((f) => f.severity === 'warning');

  let category: string;

  // One-liner options by situation
  const oneLinerOptions: Record<string, string[]> = {
    critical: [
      'Сыворотка содержит конфликтующие активы',
      'Формула с несовместимыми компонентами',
      'Некоторые активы могут конфликтовать',
    ],
    noActives: [
      'Базовая увлажняющая сыворотка без активов',
      'Легкая сыворотка для ежедневного увлажнения',
      'Простая увлажняющая формула',
    ],
    singleActive: [
      `Целевая сыворотка с ${actives[0]?.name}`,
      `Направленный уход с ${actives[0]?.name}`,
      `Эффективная сыворотка с ${actives[0]?.name}`,
    ],
    synergies: [
      `Многофункциональная сыворотка с ${actives.length} активами`,
      `Комплексная сыворотка с синергиями`,
      `Усиленная формула с ${actives.length} активами`,
    ],
    default: [
      `Сыворотка с ${actives.length} активными компонентами`,
      `Активная формула с ${actives.length} компонентами`,
      `Направленная сыворотка с ${actives.length} активами`,
    ],
  };

  let key: string;
  if (criticalFlags.length > 0) key = 'critical';
  else if (actives.length === 0) key = 'noActives';
  else if (actives.length === 1) key = 'singleActive';
  else if (compatibility.synergies.length > 0 && warningFlags.length === 0) key = 'synergies';
  else key = 'default';

  const options = oneLinerOptions[key];

  if (criticalFlags.length > 0) {
    category = 'Проблемная формула';
  } else if (actives.length === 0) {
    category = 'Увлажняющая сыворотка';
  } else if (actives.length === 1) {
    const activeName = actives[0].name;
    category = `Сыворотка с ${activeName}`;
  } else if (compatibility.synergies.length > 0 && warningFlags.length === 0) {
    category = 'Комплексная сыворотка';
  } else {
    category = 'Активная сыворотка';
  }

  // WHY: вердикт должен быть детерминированным. Случайный выбор фразы мешает
  // регрессионным тестам и делает экран результата менее честным и повторяемым.
  const oneLiner = options[0];

  // Detailed explanation
  const parts: string[] = [];

  if (actives.length > 0) {
    parts.push(
      `Содержит ${actives.length} активных компонентов, а концентрационный слой оценивается так: ${concentration.summary.toLowerCase()}.`,
    );
  }

  if (concentration.activesBelowThreshold.length > 0) {
    parts.push(
      `${concentration.activesBelowThreshold.length} активов выглядят ниже оптимального рабочего уровня.`,
    );
  }

  if (compatibility.synergies.length > 0) {
    parts.push(
      `Есть ${compatibility.synergies.length} синергии, которые делают формулу более цельной.`,
    );
  }

  if (compatibility.conflicts.length > 0) {
    parts.push(
      `${compatibility.conflicts.length} конфликтов между активами ограничивают стройность формулы.`,
    );
  }

  if (stability.unstableActives.length > 0) {
    parts.push(
      `${stability.unstableActives.length} нестабильных активов ${stability.stabilizersFound.length > 0 ? 'получают частичную стабилизацию' : 'выглядят уязвимыми к окислению'}.`,
    );
  }

  if (
    !penetration.hasPenetrationEnhancers &&
    compatibility.conflicts.length === 0 &&
    actives.length > 0
  ) {
    parts.push(
      'При этом у формулы ограничена система доставки, поэтому часть активов может работать мягче ожидаемого.',
    );
  }

  const detailedExplanation = parts.join(' ') || 'Базовая увлажняющая сыворотка.';

  // Best for / avoid if — weighted by position/concentration
  const bestFor = buildVerdictBestFor(
    actives,
    dbMap || new Map<string, IngredientDBEntry>(),
    concentrationAnalysis,
    goalScores,
  );
  const avoidIf: string[] = [];

  if (criticalFlags.length > 0) {
    avoidIf.push('Использование всех активов одновременно');
  }
  if (warningFlags.some((f) => f.id.includes('too_many_actives'))) {
    avoidIf.push('Чувствительная кожа без адаптации');
  }

  return {
    category,
    oneLiner,
    detailedExplanation,
    bestFor,
    avoidIf: avoidIf.length > 0 ? avoidIf : ['Нет специфических противопоказаний'],
  };
}

function generateSerumRecommendations(
  actives: Ingredient[],
  compatibility: SerumProfile['activesCompatibility'],
  stability: SerumProfile['formulaStability'],
  penetration: SerumProfile['penetrationSupport'],
  _redFlags: RedFlag[],
): string[] {
  const recommendations: string[] = [];

  // Рекомендации по использованию
  if (actives.some((a) => a.name.toLowerCase().includes('retinol'))) {
    recommendations.push('Используйте только вечером, обязательно наносите SPF утром');
  }

  if (
    actives.some(
      (a) =>
        a.functions.includes('exfoliation') ||
        a.functions.includes('aha') ||
        a.functions.includes('bha'),
    )
  ) {
    recommendations.push('Начните с 2-3 раз в неделю, постепенно увеличивая частоту');
  }

  if (compatibility.conflicts.length > 0) {
    recommendations.push('Разделите конфликтующие активы на утро/вечер или разные дни');
  }

  if (stability.unstableActives.length > 0 && stability.stabilizersFound.length === 0) {
    recommendations.push(
      'Храните в прохладном темном месте, используйте в течение 3 месяцев после вскрытия',
    );
  }

  if (!penetration.hasPenetrationEnhancers && actives.length > 0) {
    recommendations.push('Наносите на слегка влажную кожу для лучшего проникновения');
  }

  if (recommendations.length === 0) {
    recommendations.push('Можно использовать ежедневно утром и/или вечером');
  }

  return recommendations;
}

// Экспорт для использования в других анализаторах
export { ACTIVES_CONFLICTS, ACTIVES_SYNERGIES, PENETRATION_ENHANCERS, UNSTABLE_ACTIVES };
