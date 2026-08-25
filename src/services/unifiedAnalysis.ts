import {
  Ingredient,
  ComedogenicAnalysis,
  SkinTypeFitAnalysis,
  SkinTypeScore,
  EndocrineAnalysis,
  FungalAcneAnalysis,
  MetricConfidence,
} from '../types';
import { IngredientDBEntry } from '../data/ingredientsDatabase';
import { normalizeIngredientName } from '../data/ingestRegistry';

export const cleanName = normalizeIngredientName;

function calculateConfidence(
  recognizedCount: number,
  totalCount: number,
  metricNameRu: string,
  hasHeuristics: boolean = false,
): MetricConfidence {
  if (totalCount === 0) {
    return { level: 'low', source: 'unknown', score: 0, reason: 'Нет данных для анализа' };
  }

  const score = Math.round((recognizedCount / totalCount) * 100);
  let level: 'high' | 'medium' | 'low' = 'low';

  if (score >= 80) level = 'high';
  else if (score >= 50) level = 'medium';
  else level = 'low';

  if (hasHeuristics && level === 'high') {
    level = 'medium'; // Heuristics lower the confidence cap
  }

  const source = hasHeuristics ? 'heuristic' : 'database';
  const reliability =
    level === 'high' ? 'высокая' : level === 'medium' ? 'ограниченно надежна' : 'низкая надежность';

  return {
    level,
    source,
    score,
    reason: `Оценка ${metricNameRu}: ${reliability} (распознано ${score}% состава)`,
  };
}

function getComedogenicPositionWeight(position: number): number {
  if (position < 3) return 3;
  if (position < 6) return 2;
  if (position < 10) return 1;
  return 0.35;
}

function isComedogenicCarrier(ingredientName: string, db?: IngredientDBEntry | null): boolean {
  const name = ingredientName.toLowerCase();

  if (db?.category && ['emollient', 'emulsifier', 'silicone'].includes(db.category)) {
    return true;
  }

  return [
    'oil',
    'butter',
    'wax',
    'palmitate',
    'myristate',
    'oleate',
    'stearate',
    'laurate',
    'triglyceride',
    'lanolin',
  ].some((marker) => name.includes(marker));
}

/**
 * Build unified comedogenic analysis for all product types
 */
export function buildComedogenicAnalysis(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): ComedogenicAnalysis {
  let weightedRiskLoad = 0;
  let weightedCoverage = 0;
  let lipophilicFrontCoverage = 0;
  let lipophilicFrontKnown = 0;
  let peakRisk = 0;
  let recognizedCount = 0;

  const flaggedIngredients: ComedogenicAnalysis['flaggedIngredients'] = [];
  for (const ing of ingredients) {
    const db = dbMap.get(cleanName(ing.name));
    const positionWeight = getComedogenicPositionWeight(ing.position);
    const carrier = isComedogenicCarrier(ing.name, db);

    if (carrier && ing.position < 10) {
      lipophilicFrontCoverage += positionWeight;
      if (db?.comedogenic != null) {
        lipophilicFrontKnown += positionWeight;
      }
    }

    if (db && db.comedogenic != null) {
      recognizedCount++;
      weightedRiskLoad += db.comedogenic * positionWeight;
      weightedCoverage += positionWeight;
      peakRisk = Math.max(peakRisk, db.comedogenic * (ing.position < 6 ? 1 : 0.7));

      if (db.comedogenic >= 3) {
        flaggedIngredients.push({
          name: ing.name,
          rating: db.comedogenic,
        });
      }
    }
  }

  const weightedAverage = weightedCoverage > 0 ? weightedRiskLoad / weightedCoverage : 0;
  const productIndex = Math.round((weightedAverage * 0.7 + peakRisk * 0.3) * 10) / 10;

  // Classify risk
  let riskLevel: ComedogenicAnalysis['riskLevel'] = 'none';
  if (productIndex < 0.8) riskLevel = 'none';
  else if (productIndex < 1.6) riskLevel = 'low';
  else if (productIndex < 2.6) riskLevel = 'moderate';
  else if (productIndex < 3.5) riskLevel = 'high';
  else riskLevel = 'very_high';

  const coverageRatio =
    lipophilicFrontCoverage > 0
      ? lipophilicFrontKnown / lipophilicFrontCoverage
      : ingredients.length > 0
        ? recognizedCount / ingredients.length
        : 0;

  const confidence = calculateConfidence(Math.round(coverageRatio * 100), 100, 'комедогенности');

  if (coverageRatio < 0.45) {
    confidence.level = 'low';
    confidence.source = 'heuristic';
    confidence.reason =
      'У значимой части жирной/эмолентной части формулы нет подтвержденных комедогенных оценок, поэтому вывод ограниченно надежен.';
  } else if (coverageRatio < 0.7 && confidence.level === 'high') {
    confidence.level = 'medium';
    confidence.reason =
      'Покрытие по потенциально комедогенным носителям неплохое, но не полное; оценка не лабораторная.';
  }

  let summary = '';
  if (coverageRatio < 0.45 && flaggedIngredients.length === 0) {
    summary =
      'Данных для уверенной оценки комедогенности мало: явных high-risk компонентов не видно, но покрытие базы неполное.';
  } else if (riskLevel === 'none') {
    summary = 'Явной комедогенной нагрузки по доступным данным не видно.';
  } else if (riskLevel === 'low') {
    summary = 'Есть отдельные pore-clogging факторы, но общая нагрузка выглядит низкой.';
  } else if (riskLevel === 'moderate') {
    summary =
      'Комедогенная нагрузка заметна: для кожи с акне и закрытыми комедонами нужен запас осторожности.';
  } else {
    summary =
      'Риск комедогенности высокий: в формуле есть выраженные pore-clogging носители или масла.';
  }

  return {
    productIndex,
    riskLevel,
    flaggedIngredients,
    summary,
    confidence,
  };
}

/**
 * Build unified skin type fit analysis for all product types
 */
export function buildSkinTypeFitAnalysis(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): SkinTypeFitAnalysis {
  const skinTypes: Array<'oily' | 'dry' | 'sensitive' | 'acne'> = [
    'oily',
    'dry',
    'sensitive',
    'acne',
  ];
  let totalRecognizedSkinFit = 0;

  // Count how many ingredients have ANY skin type fit data
  for (const ing of ingredients) {
    const db = dbMap.get(cleanName(ing.name));
    if (db && db.skinTypeFit) {
      totalRecognizedSkinFit++;
    }
  }

  const analyzeSkinType = (type: 'oily' | 'dry' | 'sensitive' | 'acne'): SkinTypeScore => {
    let score = 0;
    let count = 0;
    const contributors: SkinTypeScore['contributors'] = [];

    for (const ing of ingredients) {
      const db = dbMap.get(cleanName(ing.name));
      if (!db || !db.skinTypeFit) continue;

      const fitValue = db.skinTypeFit[type];
      if (fitValue === undefined || fitValue === null) continue;

      score += fitValue;
      count++;

      let reason = '';
      if (fitValue > 0) {
        reason = 'Подходит для этого типа кожи';
      } else if (fitValue < 0) {
        reason = 'Может не подходить для этого типа кожи';
      }

      contributors.push({
        ingredient: ing.name,
        impact: fitValue,
        reason,
      });
    }

    const avgScore = count > 0 ? score / count : 0;

    let rating: SkinTypeScore['rating'] = 'neutral';
    if (avgScore >= 0.5) rating = 'excellent';
    else if (avgScore >= 0.3) rating = 'good';
    else if (avgScore <= -0.5) rating = 'avoid';
    else if (avgScore <= -0.3) rating = 'poor';

    return {
      skinType: type,
      score: avgScore,
      rating,
      contributors,
    };
  };

  const confidence = calculateConfidence(
    totalRecognizedSkinFit,
    ingredients.length,
    'совместимости с типом кожи',
  );

  return {
    oily: analyzeSkinType('oily'),
    dry: analyzeSkinType('dry'),
    sensitive: analyzeSkinType('sensitive'),
    acne: analyzeSkinType('acne'),
    confidence,
  };
}

/**
 * Build unified endocrine disruptor analysis for all product types
 */
export function buildEndocrineAnalysis(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): EndocrineAnalysis {
  const disruptors: EndocrineAnalysis['disruptors'] = [];
  let recognizedCount = 0;

  for (const ing of ingredients) {
    const db = dbMap.get(cleanName(ing.name));
    if (db) {
      recognizedCount++;
      if (db.endocrineDisruptor) {
        disruptors.push({
          name: ing.name,
          severity: 'medium', // TODO: Get severity from DB if available
          note: 'Потенциальный эндокринный дизраптор',
        });
      }
    }
  }

  const hasDisruptors = disruptors.length > 0;
  const severityScore = hasDisruptors ? Math.min(10, Math.max(1, disruptors.length * 3)) : 0;

  const summary = hasDisruptors
    ? `Обнаружены эндокринные дизрапторы: ${disruptors.map((d) => d.name).join(', ')}`
    : 'Эндокринные дизрапторы не обнаружены';

  const confidence = calculateConfidence(
    recognizedCount,
    ingredients.length,
    'эндокринных дизрапторов',
  );

  return {
    hasDisruptors,
    disruptors,
    severityScore,
    summary,
    confidence,
  };
}

/**
 * Build unified fungal acne (Malassezia) safe analysis for all product types
 */
export function buildFungalAcneAnalysis(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): FungalAcneAnalysis {
  const flaggedIngredients: FungalAcneAnalysis['flaggedIngredients'] = [];
  let knownSafetyCount = 0;
  let heuristicFlags = 0;

  for (const ing of ingredients) {
    const db = dbMap.get(cleanName(ing.name));
    const nameLower = ing.name.toLowerCase();
    const heuristicTriggers = [
      'coconut oil',
      'isopropyl palmitate',
      'isopropyl myristate',
      'oleic acid',
      'lauric acid',
      'myristic acid',
    ];

    if (db?.fungalAcneSafe === false) {
      flaggedIngredients.push({
        name: ing.name,
        reason: 'Помечен в базе как потенциально нежелательный при склонности к Malassezia',
      });
      knownSafetyCount++;
      continue;
    }

    if (db?.fungalAcneSafe === true) {
      knownSafetyCount++;
      continue;
    }

    if (heuristicTriggers.some((trigger) => nameLower.includes(trigger))) {
      heuristicFlags++;
      flaggedIngredients.push({
        name: ing.name,
        reason: 'Высоковероятный триггер по эвристике; точного флага в базе нет',
      });
    }
  }

  const isSafe = flaggedIngredients.length === 0;
  let summary = '';

  if (isSafe) {
    summary =
      knownSafetyCount > 0
        ? 'По доступным данным явных триггеров Malassezia не найдено'
        : 'Недостаточно подтвержденных данных для уверенного вывода о совместимости с Malassezia';
  } else if (knownSafetyCount > 0 && heuristicFlags === 0) {
    summary = `В базе отмечены потенциальные триггеры Malassezia: ${flaggedIngredients.map((i) => i.name).join(', ')}`;
  } else {
    summary = `Найдены возможные триггеры Malassezia (${flaggedIngredients.map((i) => i.name).join(', ')}), часть вывода основана на эвристике`;
  }

  const confidence = calculateConfidence(
    knownSafetyCount,
    ingredients.length,
    'Fungal Acne',
    heuristicFlags > 0,
  );

  return {
    isSafe,
    flaggedIngredients,
    summary,
    confidence,
  };
}
