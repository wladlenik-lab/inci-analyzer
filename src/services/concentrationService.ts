/**
 * Concentration Service — provenance-first concentration analysis.
 *
 * Принцип:
 * 1. Явно заявленный % всегда сильнее любой эвристики.
 * 2. Оценка по позиции INCI остается вероятностной, а не "реальным %".
 * 3. Для вывода об эффективности учитывается не только число, но и источник данных.
 */

import { IngredientDBEntry } from "../data/ingredientsDatabase";
import {
  ActiveCoverageSummary,
  ActiveEvidenceSignal,
  ConcentrationAnalysis,
  ConcentrationThresholdVerdict,
  ConfidenceLevel,
  EvidenceSource,
  Ingredient,
  KeyActiveConcentration,
  ParsedConcentration,
} from "../types";
import { extractConcentration, parseDeclaredConcentration } from "../utils/inciParser";
import { isKnownUvFilter } from "./uvAnalysis";
import { isFormulaBaseIngredient, isLowDosePerformanceActive, isPerformanceRelevantActive, scoreActiveEvidence } from "./scoring/activeEvidenceScoring";
import { isSupportiveSignalCategory, scoreProductTypeRelevance } from "./productTypeRelevance";

export interface EstimatedConcentration {
  ingredient: string;
  position: number;
  estimatedPct: number;
  confidence: ConfidenceLevel;
  range: string;
  source: EvidenceSource;
}

type ConcentrationCurve = 'watery' | 'balanced' | 'emulsion' | 'targeted';

function resolveConcentrationCurve(productType?: string): ConcentrationCurve {
  switch ((productType || '').toLowerCase()) {
    case 'toner':
    case 'essence':
    case 'scalp_care':
      return 'watery';
    case 'cream':
    case 'moisturizer':
    case 'eye_cream':
    case 'conditioner':
    case 'hair_mask':
      return 'emulsion';
    case 'serum':
    case 'retinol':
    case 'exfoliant':
    case 'spot_treatment':
    case 'hair_serum':
      return 'targeted';
    default:
      return 'balanced';
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeFunctions(functions: string[] | null | undefined): string[] {
  return (functions || []).map((fn) => fn.toLowerCase());
}

function isSignalCandidate(
  db: IngredientDBEntry | null | undefined,
  estimation: EstimatedConcentration,
): boolean {
  if (isFormulaBaseIngredient(db, estimation.ingredient)) return false;
  if (estimation.source === 'declared_by_brand') {
    return !!db || estimation.position > 0;
  }
  if (!db) return false;

  if (db.minEffectivePct != null) return true;
  if (isKnownUvFilter(db.name) || isKnownUvFilter(estimation.ingredient)) return true;
  if (isPerformanceRelevantActive(db)) return true;

  return isSupportiveSignalCategory(db) && estimation.position < 10;
}

function buildFunctionalEvidenceScore(db: IngredientDBEntry | null | undefined): number {
  if (!db) return 0.2;

  const functions = normalizeFunctions(db.functions);
  if (db.minEffectivePct != null) return 1;
  if (isLowDosePerformanceActive(db)) return 0.92;
  if (db.category === 'peptide' || db.category === 'active' || db.category === 'antioxidant') return 0.82;
  if (db.category === 'soothing' || db.category === 'humectant' || db.category === 'moisturizer') return 0.65;
  if (functions.length >= 2) return 0.62;
  if (functions.length > 0) return 0.5;
  return 0.3;
}

function buildProminenceScore(estimation: EstimatedConcentration): number {
  if (estimation.source === 'declared_by_brand') {
    if (estimation.estimatedPct >= 5) return 1;
    if (estimation.estimatedPct >= 2) return 0.85;
    if (estimation.estimatedPct >= 0.5) return 0.68;
    return 0.52;
  }

  const position = estimation.position + 1;
  if (position <= 3) return 0.92;
  if (position <= 6) return 0.76;
  if (position <= 10) return 0.58;
  if (position <= 15) return 0.38;
  return 0.22;
}

function buildConcentrationEvidenceScore(
  verdict: ConcentrationThresholdVerdict,
  source: EvidenceSource,
  confidence: ConfidenceLevel,
): number {
  const confidenceWeight =
    confidence === 'high' ? 1 : confidence === 'medium' ? 0.72 : 0.48;

  const base =
    verdict === 'above_effective_threshold' ? 1 :
    verdict === 'possible_working_range' ? 0.78 :
    verdict === 'below_likely_threshold' ? 0.34 :
    0.22;

  const sourceWeight = source === 'declared_by_brand' ? 1 : source === 'inci_position_estimate' ? 0.82 : 0.55;
  return clamp(base * confidenceWeight * sourceWeight, 0, 1);
}

function buildConfidenceComponentScore(
  source: EvidenceSource,
  confidence: ConfidenceLevel,
): number {
  if (source === 'declared_by_brand') return 1;
  if (confidence === 'high') return 0.82;
  if (confidence === 'medium') return 0.64;
  return 0.42;
}

function buildSignalRole(overallEvidenceScore: number, verdict: ConcentrationThresholdVerdict): ActiveEvidenceSignal['role'] {
  if (overallEvidenceScore >= 24 || verdict === 'above_effective_threshold') return 'core';
  if (overallEvidenceScore >= 15 || verdict === 'possible_working_range') return 'supportive';
  if (overallEvidenceScore >= 8) return 'weak';
  return 'trace';
}

function buildWhyIncluded(
  db: IngredientDBEntry | null | undefined,
  signal: {
    source: EvidenceSource;
    minEffectivePct: number | null;
    lowDoseActive: boolean;
    role: ActiveEvidenceSignal['role'];
  },
): string {
  if (!db) {
    return signal.source === 'declared_by_brand'
      ? 'Компонент оставлен в PRO-разборе, потому что бренд явно указал концентрацию, хотя база подтверждает его ограниченно.'
      : 'Компонент показывает сигнал по составу, но DB-опора остается ограниченной.';
  }
  if (signal.minEffectivePct != null) {
    return 'Для компонента есть рабочий порог или иная evidence-опора в базе, поэтому его вклад оценивается формально, а не только по имени.';
  }
  if (signal.lowDoseActive) {
    return 'Компонент распознан как low-dose актив: даже при малом диапазоне он может быть осмысленным и не должен теряться в шуме.';
  }
  if (signal.role === 'supportive' || signal.role === 'core') {
    return 'Компонент поддерживает функциональную задачу продукта и выглядит заметным в формуле по совокупности сигналов.';
  }
  return 'Компонент оставлен как слабый сигнал, потому что он может иметь смысл, но доказательная опора ограничена.';
}

function buildWhyLimited(
  db: IngredientDBEntry | null | undefined,
  verdict: ConcentrationThresholdVerdict,
  source: EvidenceSource,
  confidence: ConfidenceLevel,
): string | undefined {
  if (!db) return 'В базе нет надежной записи для строгой оценки роли компонента.';
  if (verdict === 'insufficient_data' && db.minEffectivePct == null && !isLowDosePerformanceActive(db)) {
    return 'У компонента нет подтвержденного рабочего порога, поэтому сила сигнала ограничена.';
  }
  if (source !== 'declared_by_brand' && confidence === 'low') {
    return 'Вывод опирается только на позднюю позицию в INCI, поэтому надежность остается низкой.';
  }
  if (verdict === 'below_likely_threshold') {
    return 'Оценка указывает, что компонент, вероятно, присутствует ниже рабочего диапазона.';
  }
  return undefined;
}

export function buildCoverageSummary(signals: ActiveEvidenceSignal[]): ActiveCoverageSummary {
  if (signals.length === 0) {
    return {
      recognizedActives: 0,
      evidenceBackedActives: 0,
      workingRangeActives: 0,
      supportiveActives: 0,
      weakSignals: 0,
      coverageScore: 0,
      coverageLabel: 'minimal',
      gaps: ['Не видно активов с достаточной доказательной опорой для уверенного PRO-разбора.'],
      summary: 'Активное покрытие формулы выглядит минимальным.',
    };
  }

  const recognizedActives = signals.length;
  const evidenceBackedActives = signals.filter((signal) => signal.dbBacked).length;
  const workingRangeActives = signals.filter((signal) =>
    signal.verdict === 'above_effective_threshold' || signal.verdict === 'possible_working_range',
  ).length;
  const supportiveActives = signals.filter((signal) => signal.role === 'core' || signal.role === 'supportive').length;
  const supportedLowDoseActives = signals.filter((signal) =>
    signal.lowDoseActive && (signal.role === 'core' || signal.role === 'supportive'),
  ).length;
  const weakSignals = signals.filter((signal) =>
    signal.role === 'trace' ||
    (signal.role === 'weak' && signal.verdict !== 'possible_working_range') ||
    (signal.verdict === 'below_likely_threshold' && signal.source !== 'declared_by_brand'),
  ).length;
  const sortedSignals = [...signals].sort((left, right) => right.overallEvidenceScore - left.overallEvidenceScore);
  const topSignals = sortedSignals.slice(0, 4);
  const avgEvidence = topSignals.reduce((sum, signal) => sum + signal.overallEvidenceScore, 0) / Math.max(1, topSignals.length);
  const roleCoverage = clamp((signals.filter((signal) => signal.role === 'core').length * 1.2 + supportiveActives * 0.8 + weakSignals * 0.25) / 4, 0, 1);
  const dbSupportRatio = evidenceBackedActives / Math.max(1, recognizedActives);
  const workingRangeRatio = workingRangeActives / Math.max(1, recognizedActives);
  let coverageScore = Math.round(
    clamp(
      (avgEvidence / 32) * 0.35 +
      roleCoverage * 0.25 +
      dbSupportRatio * 0.2 +
      workingRangeRatio * 0.2,
      0,
      1,
    ) * 100,
  );
  if (workingRangeActives === 0) {
    coverageScore = Math.min(
      coverageScore,
      supportedLowDoseActives >= 2 ? 72 : supportiveActives > 0 ? 64 : 48,
    );
  }
  const coverageLabel =
    coverageScore >= 75 ? 'strong' :
    coverageScore >= 55 ? 'moderate' :
    coverageScore >= 35 ? 'limited' :
    'minimal';
  const gaps: string[] = [];

  if (workingRangeActives === 0) {
    gaps.push('Нет активов с убедительным сигналом рабочего диапазона.');
  }
  if (evidenceBackedActives < Math.ceil(recognizedActives / 2)) {
    gaps.push('У заметной части сигналов нет сильной DB-опоры или рабочих порогов.');
  }
  if (weakSignals > supportiveActives) {
    gaps.push('Слабых и следовых сигналов пока больше, чем хорошо подтвержденных активов.');
  }

  const summary =
    workingRangeActives === 0 && supportedLowDoseActives >= 2
      ? 'В формуле нет уверенно подтвержденных рабочих доз, но есть несколько убедительных low-dose сигналов, типичных для пептидов или постбиотических ферментов.'
      : workingRangeActives === 0 && supportiveActives > 0
      ? 'В формуле есть заметные активные сигналы, но уверенно подтвержденных рабочих доз пока не видно.'
      : coverageLabel === 'strong'
        ? 'Активная часть формулы выглядит хорошо покрытой и подтвержденной.'
        : coverageLabel === 'moderate'
          ? 'Активная часть формулы выглядит осмысленной, но часть сигналов остается ограниченно подтвержденной.'
          : coverageLabel === 'limited'
            ? 'В формуле есть полезные сигналы, но доказательная опора по активам пока неравномерна.'
            : 'Активное покрытие формулы выглядит слабым или фрагментарным.';

  return {
    recognizedActives,
    evidenceBackedActives,
    workingRangeActives,
    supportiveActives,
    weakSignals,
    coverageScore,
    coverageLabel,
    gaps,
    summary,
  };
}

/**
 * Оценка концентрации ингредиентов.
 * Приоритет: 1) явно заявленная концентрация из состава, 2) позиция в INCI-списке
 */
export function estimateConcentrationByPosition(
  ingredients: Ingredient[],
  totalCount: number,
  dbMap: Map<string, IngredientDBEntry>,
  cleanName: (name: string) => string,
  productType?: string,
): EstimatedConcentration[] {
  const curve = resolveConcentrationCurve(productType);

  return ingredients.map((ing) => {
    const pos = ing.position + 1; // 1-based position
    const db = dbMap.get(cleanName(ing.name));
    const lowDoseActive = isLowDosePerformanceActive(db);
    let estimatedPct = 0;
    let confidence: 'high' | 'medium' | 'low' = 'low';
    let range = '';

    // 1. Если есть явно заявленная концентрация — используем её (высокая точность)
    const declared = parseDeclaredConcentration(ing.concentration);
    if (declared !== null) {
      estimatedPct = declared;
      confidence = 'high';
      // Build range from value
      if (declared >= 50) range = '>50%';
      else if (declared >= 10) range = '10-30%';
      else if (declared >= 3) range = '3-10%';
      else if (declared >= 1) range = '1-5%';
      else range = '<1%';
      return {
        ingredient: ing.name,
        position: ing.position,
        estimatedPct,
        confidence,
        range,
        source: 'declared_by_brand',
      };
    }

    // 2. Fallback: эвристика по позиции в INCI-списке.
    // Low-dose actives degrade slower across the INCI list than bulk humectants/oils.
    if (lowDoseActive) {
      if (pos <= 3) {
        estimatedPct = 0.3;
        confidence = 'medium';
        range = '0.1-1%';
      } else if (pos <= 8) {
        estimatedPct = 0.12;
        confidence = 'medium';
        range = '0.03-0.3%';
      } else if (pos <= 14) {
        estimatedPct = 0.05;
        confidence = 'low';
        range = '0.01-0.1%';
      } else {
        estimatedPct = 0.02;
        confidence = 'low';
        range = '<0.05%';
      }
    } else if (pos === 1) {
      estimatedPct = curve === 'watery' ? 80 : curve === 'emulsion' ? 55 : 70;
      confidence = 'high';
      range = '>50%';
    } else if (pos <= 3) {
      estimatedPct = curve === 'emulsion' ? 10 : curve === 'targeted' ? 18 : 15;
      confidence = 'medium';
      range = curve === 'emulsion' ? '5-15%' : '10-25%';
    } else if (pos <= 5) {
      estimatedPct = curve === 'watery' ? 4.5 : curve === 'targeted' ? 8 : 6;
      confidence = 'medium';
      range = curve === 'watery' ? '2-8%' : '3-10%';
    } else if (pos <= 8) {
      estimatedPct = curve === 'targeted' ? 3.5 : curve === 'emulsion' ? 1.8 : 2.5;
      confidence = 'medium';
      range = curve === 'targeted' ? '1.5-6%' : '1-5%';
    } else if (pos <= 12) {
      estimatedPct = curve === 'watery' ? 0.6 : 0.8;
      confidence = 'low';
      range = curve === 'watery' ? '0.2-1%' : '0.3-1.5%';
    } else if (pos > totalCount - 5 || pos > 15) {
      estimatedPct = 0.2;
      confidence = 'medium';
      range = '<0.5%';
    } else {
      estimatedPct = 0.4;
      confidence = 'low';
      range = '0.1-1%';
    }

    return {
      ingredient: ing.name,
      position: ing.position,
      estimatedPct,
      confidence,
      range,
      source: 'inci_position_estimate',
    };
  });
}

function mapDeclaredVerdict(
  declaredPct: number,
  minEffectivePct: number | null,
): ConcentrationThresholdVerdict {
  if (minEffectivePct == null) {
    // Страховка для активов без рабочего порога в базе: явно заявленный
    // брендом высокий % — сам по себе сильный сигнал, поэтому возвращаем
    // консервативный позитивный вердикт вместо insufficient_data.
    if (declaredPct >= 3) return 'above_effective_threshold';
    if (declaredPct >= 1) return 'possible_working_range';
    return 'insufficient_data';
  }
  if (declaredPct >= minEffectivePct) return 'above_effective_threshold';
  if (declaredPct >= minEffectivePct * 0.5) return 'possible_working_range';
  return 'below_likely_threshold';
}

function mapEstimatedVerdict(
  estimatedPct: number,
  minEffectivePct: number | null,
  confidence: ConfidenceLevel,
  position?: number,
): ConcentrationThresholdVerdict {
  if (minEffectivePct == null) return 'insufficient_data';

  if (estimatedPct >= minEffectivePct) {
    // Верх INCI + большой запас к порогу → вероятнее рабочая, а не «может быть».
    if (
      position != null &&
      position <= 4 &&
      estimatedPct >= minEffectivePct * 2 &&
      confidence !== 'low'
    ) {
      return 'above_effective_threshold';
    }
    return 'possible_working_range';
  }

  if (confidence === 'high' || estimatedPct < minEffectivePct * 0.5) {
    return 'below_likely_threshold';
  }

  return 'insufficient_data';
}

function buildAssessmentNote(
  source: EvidenceSource,
  verdict: ConcentrationThresholdVerdict,
  minEffectivePct: number | null,
  range: string,
  isLowDoseActive: boolean,
): string {
  const thresholdText = minEffectivePct != null ? `Порог эффективности в базе: от ${minEffectivePct}%` : 'В базе нет надежного рабочего порога';

  if (source === 'declared_by_brand') {
    if (verdict === 'above_effective_threshold') {
      return `Процент заявлен брендом. ${thresholdText}.`;
    }
    if (verdict === 'possible_working_range') {
      return `Процент заявлен брендом, но находится близко к нижней границе. ${thresholdText}.`;
    }
    if (verdict === 'below_likely_threshold') {
      return `Процент заявлен брендом и выглядит ниже рабочего уровня. ${thresholdText}.`;
    }
    return `Процент заявлен брендом, но в базе нет достаточных данных для уверенной оценки эффекта.`;
  }

  if (verdict === 'possible_working_range') {
    return `Оценка сделана по позиции в INCI. Вероятный диапазон: ${range}. Возможен рабочий уровень, но это не подтвержденный %.`;
  }
  if (verdict === 'below_likely_threshold') {
    return `Оценка сделана по позиции в INCI. Вероятный диапазон: ${range}. Актив может быть ниже рабочего порога.`;
  }

  if (isLowDoseActive) {
    return `Это low-dose актив. По позиции в INCI вероятен диапазон ${range}, но без заявленного % или строгого порога из базы вывод остается ограниченно надежным.`;
  }

  return `Доступна только осторожная оценка по позиции в INCI (${range}). Для уверенного вывода данных недостаточно.`;
}

function calculateConfidenceScore(
  detected: ParsedConcentration[],
  signals: ActiveEvidenceSignal[],
): number {
  if (detected.length === 0 && signals.length === 0) return 0;

  const detectedWeight = detected.length * 1;
  const keyWeight = signals.length * 0.75;
  const totalWeight = detectedWeight + keyWeight;

  if (totalWeight === 0) return 0;

  const confidenceSum =
    detected.length * 1 +
    signals.reduce((sum, item) => {
      return sum + item.confidenceComponentScore;
    }, 0);

  return Math.max(0, Math.min(1, confidenceSum / totalWeight));
}

export function buildConcentrationAnalysis(
  ingredients: Ingredient[],
  originalTokens: string[],
  dbMap: Map<string, IngredientDBEntry>,
  cleanName: (name: string) => string,
  productType?: string,
): ConcentrationAnalysis {
  const estimatedConcentrations = estimateConcentrationByPosition(
    ingredients,
    ingredients.length,
    dbMap,
    cleanName,
    productType,
  );

  const detected = ingredients
    .map((ingredient, idx) => {
      const rawDeclared = extractConcentration(originalTokens[idx] ?? '');
      if (!rawDeclared) return null;

      const numericValue = parseDeclaredConcentration(rawDeclared);
      const unit = rawDeclared.toLowerCase().endsWith('ppm')
        ? 'ppm'
        : rawDeclared.toLowerCase().endsWith('mg/g')
          ? 'mg/g'
          : '%';

      return {
        ingredient: ingredient.name,
        rawValue: rawDeclared,
        numericValue,
        unit,
        confidence: 'high' as const,
        source: 'declared_by_brand' as const,
        note: 'Концентрация явно указана производителем.',
      } as ParsedConcentration;
    })
    .filter((item): item is ParsedConcentration => item !== null);

  const activeSignals = estimatedConcentrations
    .filter((estimation) => {
      const db = dbMap.get(cleanName(estimation.ingredient));
      return isSignalCandidate(db, estimation);
    })
    .map((estimation) => {
      const db = dbMap.get(cleanName(estimation.ingredient));
      const lowDoseActive = isLowDosePerformanceActive(db);
      const minEffectivePct = db?.minEffectivePct ?? null;
      const declaredPct = estimation.source === 'declared_by_brand' ? estimation.estimatedPct : null;
      const verdict =
        estimation.source === 'declared_by_brand'
          ? mapDeclaredVerdict(estimation.estimatedPct, minEffectivePct)
          : mapEstimatedVerdict(estimation.estimatedPct, minEffectivePct, estimation.confidence, estimation.position + 1);
      const concentrationLabel = estimation.source === 'declared_by_brand'
        ? `${estimation.estimatedPct}%`
        : estimation.range;
      const keyActive = {
        name: estimation.ingredient,
        concentrationLabel,
        source: estimation.source,
        confidence: estimation.confidence,
        verdict,
        note: buildAssessmentNote(estimation.source, verdict, minEffectivePct, estimation.range, lowDoseActive),
        minEffectivePct,
        estimatedPctValue: declaredPct ?? (estimation.source === 'inci_position_estimate' ? estimation.estimatedPct : null),
      } satisfies KeyActiveConcentration;
      const scored = scoreActiveEvidence(keyActive, db);
      const categoryRelevanceScore = scoreProductTypeRelevance(productType, db);
      const functionalEvidenceScore = buildFunctionalEvidenceScore(db);
      const prominenceScore = buildProminenceScore(estimation);
      const concentrationEvidenceScore = buildConcentrationEvidenceScore(verdict, estimation.source, estimation.confidence);
      const confidenceComponentScore = buildConfidenceComponentScore(estimation.source, estimation.confidence);
      const overallEvidenceScore = clamp(
        Math.round(
          scored.points * 0.65 +
          categoryRelevanceScore * 6 +
          functionalEvidenceScore * 5 +
          prominenceScore * 4
        ),
        0,
        32,
      );
      const role = buildSignalRole(overallEvidenceScore, verdict);

      return {
        ...keyActive,
        overallEvidenceScore,
        categoryRelevanceScore,
        concentrationEvidenceScore,
        functionalEvidenceScore,
        prominenceScore,
        confidenceComponentScore,
        role,
        tier: scored.tier === 'high' || scored.tier === 'medium' || scored.tier === 'low' ? scored.tier : 'unsupported',
        lowDoseActive,
        dbBacked: !!db,
        whyIncluded: buildWhyIncluded(db, { source: estimation.source, minEffectivePct, lowDoseActive, role }),
        whyLimited: buildWhyLimited(db, verdict, estimation.source, estimation.confidence),
      } satisfies ActiveEvidenceSignal;
    })
    .sort((left, right) =>
      right.overallEvidenceScore - left.overallEvidenceScore ||
      right.categoryRelevanceScore - left.categoryRelevanceScore ||
      right.confidenceComponentScore - left.confidenceComponentScore,
    );

  const keyActives = activeSignals
    .filter((signal) =>
      signal.role === 'core' ||
      signal.role === 'supportive' ||
      (signal.source === 'declared_by_brand' && signal.role === 'weak'),
    )
    .map((signal) => ({
      name: signal.name,
      concentrationLabel: signal.concentrationLabel,
      source: signal.source,
      confidence: signal.confidence,
      verdict: signal.verdict,
      note: signal.note,
      minEffectivePct: signal.minEffectivePct,
      estimatedPctValue: signal.estimatedPctValue,
    } satisfies KeyActiveConcentration));

  const coverage = buildCoverageSummary(activeSignals);

  return {
    detected,
    keyActives,
    activeSignals,
    coverage,
    confidenceScore: calculateConfidenceScore(detected, activeSignals),
  };
}

/**
 * Проверка, достаточно ли концентрации актива для эффекта
 * 
 * @param estimatedPct Оцененный %
 * @param minEffectivePct Минимальный эффективный % из БД
 */
export function isConcentrationEffective(
  estimatedPct: number,
  minEffectivePct: number | null | undefined
): boolean | null {
  if (minEffectivePct === null || minEffectivePct === undefined) return null;
  return estimatedPct >= minEffectivePct;
}

/**
 * Получить текстовое описание вероятной концентрации
 */
export function getConcentrationLabel(pos: number, total: number): string {
  if (pos === 0) return 'Основа (>50%)';
  if (pos < 3) return 'Высокая (10-30%)';
  if (pos < 7) return 'Средняя (2-10%)';
  if (pos > total - 5) return 'Следовая (<1%)';
  return 'Низкая (1-2%)';
}
