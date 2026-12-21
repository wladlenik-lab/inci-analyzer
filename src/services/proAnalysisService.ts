import ingredientKnowledge from '../data/ingredient-knowledge.json';
import type {
  ActiveCoverageSummary,
  ActiveEvidenceSignal,
  AnalysisResult,
  ConcentrationThresholdVerdict,
  Ingredient,
  MetricConfidence,
} from '../types';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import { getIngredientsCache } from './cosingResolver';
import { normalizeIngredientName } from '../data/ingestRegistry';
import { normalizeIngredientFunctions } from '../data/ingestRegistry';
import {
  isLowDosePerformanceActive,
  isPerformanceRelevantActive,
  scoreActiveEvidence,
} from './scoring/activeEvidenceScoring';
import { buildCoverageSummary } from './concentrationService';
import {
  findFamilyInteractionReason,
  getFamilyBestForLabels,
  getFamilyEffectLabel,
  getFamilyEvidenceNote,
  getFamilyHeroCopy,
  getFamilyKnowledgeOverlayEntry,
  getFamilyProSummary,
  getFamilyRoleSummary,
} from './ingredientFamilyDossiers';

const cleanName = normalizeIngredientName;

export interface ConcentrationAnalysisItem {
  ingredient: string;
  position: number;
  dbEntry?: IngredientDBEntry;
  status: 'effective' | 'low' | 'unknown' | 'marketing';
  estimatedConcentration?: string;
  explanation: string;
  role: string;
  whyItMatters: string;
  intensitySummary: string;
  provenance: string;
  evidenceRank: number;
  evidenceLabel: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface SynergyConflictItem {
  type: 'synergy' | 'conflict';
  ingredients: [string, string];
  description: string;
  benefit?: string;
  severity?: 'low' | 'medium' | 'high';
  target: string;
  whyItMatters: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface FormulaQualityItem {
  category: 'active_backbone' | 'support_system' | 'tolerance' | 'delivery';
  score: number; // 0-10
  ingredients: string[];
  comment: string;
}

export interface ProAnalysisResult {
  concentration: ConcentrationAnalysisItem[];
  weakSignals: ConcentrationAnalysisItem[];
  activeCoverage?: ActiveCoverageSummary;
  synergiesConflicts: SynergyConflictItem[];
  formulaQuality: FormulaQualityItem[];
  suitability: {
    bestFor: string[];
    avoidIf: string[];
  };
  formulaQualityConfidence?: import('../types').MetricConfidence;
  routineOrder: {
    step: number;
    stepName: string;
    instruction: string;
    explanation: string;
  }[];
  activeProfiles: {
    name: string;
    concentration: string;
    effect: string;
    scientificEvidence: string;
    verdict: string;
    source: string;
    confidence: 'high' | 'medium' | 'low';
    tier: 'high' | 'medium' | 'low';
  }[];
  keyActives: {
    name: string;
    concentration: string;
    effect: string;
    scientificEvidence: string;
  }[];
}

interface KnowledgeOverlayEntry {
  descriptionRu?: string;
  workingConcentrations?: {
    min?: number | null;
    max?: number | null;
    typical?: string;
  };
  synergies?: Array<{ with: string; reason: string }>;
  conflicts?: Array<{ with: string; reason: string; severity?: string }>;
}

const KNOWLEDGE_INDEX = ingredientKnowledge as Record<string, KnowledgeOverlayEntry>;
const PRO_ANALYSIS_CACHE = new WeakMap<AnalysisResult, ProAnalysisResult>();

function getKnowledgeEntry(name: string): KnowledgeOverlayEntry | undefined {
  return KNOWLEDGE_INDEX[cleanName(name)];
}

function getIngredientKnowledge(
  name: string,
  dbEntry?: IngredientDBEntry,
): KnowledgeOverlayEntry | undefined {
  return (
    getKnowledgeEntry(name) ||
    (dbEntry ? getKnowledgeEntry(dbEntry.name) : undefined) ||
    getFamilyKnowledgeOverlayEntry(name, dbEntry)
  );
}

function getKnowledgeSummary(name: string, dbEntry?: IngredientDBEntry): string | null {
  const description = getIngredientKnowledge(name, dbEntry)?.descriptionRu?.trim();
  if (!description) return getFamilyProSummary(name, dbEntry) || null;

  const firstSentence = description.split(/(?<=[.!?])\s+/)[0]?.trim();
  return firstSentence || description;
}

function findKnowledgePairReason(
  left: string,
  right: string,
  type: 'synergy' | 'conflict',
): { reason?: string; severity?: 'low' | 'medium' | 'high' } | null {
  const source = getKnowledgeEntry(left);
  if (!source) return null;

  if (type === 'synergy') {
    const hit = source.synergies?.find((item) => cleanName(item.with) === cleanName(right));
    return hit ? { reason: hit.reason } : null;
  }

  const hit = source.conflicts?.find((item) => cleanName(item.with) === cleanName(right));
  if (!hit) return null;
  return {
    reason: hit.reason,
    severity:
      hit.severity === 'high' || hit.severity === 'medium' || hit.severity === 'low'
        ? hit.severity
        : 'medium',
  };
}

function getPairDisplayName(rawName: string, db: Map<string, IngredientDBEntry>): string {
  const entry = db.get(cleanName(rawName));
  return entry?.name || rawName;
}

function pairKey(type: 'synergy' | 'conflict', left: string, right: string): string {
  return `${type}:${[cleanName(left), cleanName(right)].sort().join('::')}`;
}

function mapVerdictToStatus(
  verdict: ConcentrationThresholdVerdict,
): ConcentrationAnalysisItem['status'] {
  if (verdict === 'above_effective_threshold' || verdict === 'possible_working_range') {
    return 'effective';
  }
  if (verdict === 'below_likely_threshold') {
    return 'low';
  }
  return 'unknown';
}

function buildFormulaQualityConfidence(
  analysis: AnalysisResult | Partial<AnalysisResult>,
  ingredients: Ingredient[],
  db: Map<string, IngredientDBEntry>,
): MetricConfidence {
  const recognizedCount = ingredients.filter((ing) => db.has(cleanName(ing.name))).length;
  const recognizedRatio = ingredients.length > 0 ? recognizedCount / ingredients.length : 0;

  const evidenceBackedCount = ingredients.filter((ing) => {
    const entry = db.get(cleanName(ing.name));
    if (!entry) return false;
    return (
      entry.functions.length > 0 ||
      entry.minEffectivePct != null ||
      entry.synergies.length > 0 ||
      entry.conflicts.length > 0
    );
  }).length;
  const evidenceRatio = ingredients.length > 0 ? evidenceBackedCount / ingredients.length : 0;
  const concentrationRatio = analysis?.concentrationAnalysis?.confidenceScore ?? 0;
  const coverageRatio = (getActiveCoverage(analysis)?.coverageScore ?? 0) / 100;

  const score = Math.round(
    (recognizedRatio * 0.45 +
      evidenceRatio * 0.2 +
      concentrationRatio * 0.15 +
      coverageRatio * 0.2) *
      100,
  );

  let level: MetricConfidence['level'] = 'low';
  if (score >= 78) level = 'high';
  else if (score >= 55) level = 'medium';

  return {
    level,
    source: 'database',
    score,
    reason:
      `Распознано ${Math.round(recognizedRatio * 100)}% состава; ` +
      `для ${Math.round(evidenceRatio * 100)}% компонентов есть функциональные данные; ` +
      `надежность концентрационного слоя ${Math.round(concentrationRatio * 100)}%; ` +
      `активное покрытие ${Math.round(coverageRatio * 100)}%.`,
  };
}

function humanizeFunctionTag(tag: string): string {
  const normalized = tag.toLowerCase();

  if (
    normalized.includes('anti_aging') ||
    normalized.includes('wrinkle') ||
    normalized.includes('firming')
  ) {
    return 'антивозрастное действие';
  }
  if (normalized.includes('brightening') || normalized.includes('pigment')) {
    return 'работа с тоном и пигментацией';
  }
  if (normalized.includes('anti_acne') || normalized.includes('sebum')) {
    return 'контроль воспалений и себума';
  }
  if (normalized.includes('hydration') || normalized.includes('humectant')) {
    return 'увлажнение';
  }
  if (normalized.includes('barrier')) {
    return 'поддержка барьера';
  }
  if (normalized.includes('exfoliation') || normalized.includes('cell_renewal')) {
    return 'обновление кожи';
  }
  if (normalized.includes('soothing') || normalized.includes('anti_inflammatory')) {
    return 'успокаивающее действие';
  }

  return 'функциональная поддержка формулы';
}

function buildFunctionSummary(dbEntry?: IngredientDBEntry): string {
  const familyRoleSummary = dbEntry ? getFamilyRoleSummary(dbEntry.name, dbEntry) : undefined;
  if (familyRoleSummary) return familyRoleSummary;

  const functions = (dbEntry?.functions || []).slice(0, 2).map((fn) => humanizeFunctionTag(fn));
  return functions.length > 0 ? functions.join(' + ') : 'роль в формуле описана ограниченно';
}

function buildIntensitySummary(
  verdict: ConcentrationThresholdVerdict,
  source: string,
  minEffectivePct: number | null,
  estimatedPctValue: number | null,
  dbEntry?: IngredientDBEntry,
): string {
  if (verdict === 'above_effective_threshold') {
    if (
      source === 'declared_by_brand' &&
      minEffectivePct != null &&
      estimatedPctValue != null &&
      estimatedPctValue >= minEffectivePct * 2
    ) {
      return 'Эффект может быть выраженным: ингредиент заявлен с хорошим запасом к рабочему порогу.';
    }
    return 'Эффект должен быть заметным: актив выглядит как минимум в рабочем диапазоне.';
  }

  if (verdict === 'possible_working_range') {
    return source === 'declared_by_brand'
      ? 'Эффект может быть заметным, но ближе к нижней рабочей границе.'
      : 'Эффект возможен, но его сила зависит от реальной концентрации и стабильности формулы.';
  }

  if (verdict === 'below_likely_threshold') {
    return 'Скорее вспомогательная роль: актив присутствует, но выраженный эффект маловероятен.';
  }

  if (isLowDosePerformanceActive(dbEntry)) {
    return 'Это low-dose актив: даже низкий диапазон может иметь смысл, но подтверждение остается ограниченным.';
  }

  return 'Надежных данных для уверенного прогноза силы эффекта пока недостаточно.';
}

function buildProvenanceLabel(source: string, confidence: 'high' | 'medium' | 'low'): string {
  const sourceLabel =
    source === 'declared_by_brand'
      ? 'Процент указан брендом'
      : source === 'inci_position_estimate'
        ? 'Оценка по позиции в INCI'
        : 'Источник ограничен';

  const confidenceLabel =
    confidence === 'high'
      ? 'высокая надежность'
      : confidence === 'medium'
        ? 'средняя надежность'
        : 'низкая надежность';

  return `${sourceLabel} · ${confidenceLabel}`;
}

function buildEvidenceLabel(points: number): string {
  if (points >= 24) return 'Сильный сигнал';
  if (points >= 15) return 'Подтвержденный сигнал';
  if (points >= 8) return 'Умеренный сигнал';
  return 'Слабый сигнал';
}

function compactUnique(items: Array<string | null | undefined>): string[] {
  return [...new Set(items.map((item) => item?.trim()).filter((item): item is string => !!item))];
}

function getFormulaAxisMap(
  formulaQuality: FormulaQualityItem[],
): Map<FormulaQualityItem['category'], FormulaQualityItem> {
  return new Map(formulaQuality.map((item) => [item.category, item]));
}

function getSignalSuitabilityWeight(signal: ActiveEvidenceSignal): number {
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

function getBestForLabel(productType: string, normalizedFunction: string): string | null {
  if (
    normalizedFunction.includes('anti_aging') ||
    normalizedFunction.includes('wrinkle') ||
    normalizedFunction.includes('firming')
  ) {
    return productType === 'eye_cream' ? 'Морщины и сухость вокруг глаз' : 'Антивозрастной уход';
  }
  if (normalizedFunction.includes('brightening') || normalizedFunction.includes('pigment')) {
    return 'Тусклый тон и пост-акне';
  }
  if (normalizedFunction.includes('anti_acne') || normalizedFunction.includes('sebum')) {
    return productType === 'cleanser'
      ? 'Очищение жирной и проблемной кожи'
      : 'Жирная кожа и воспаления';
  }
  if (normalizedFunction.includes('hydration') || normalizedFunction.includes('humectant')) {
    if (productType === 'cleanser') return 'Очищение без чувства стянутости';
    if (productType === 'eye_cream') return 'Сухость вокруг глаз';
    return 'Обезвоженная кожа';
  }
  if (normalizedFunction.includes('barrier')) {
    return 'Ослабленный барьер';
  }
  if (normalizedFunction.includes('soothing') || normalizedFunction.includes('anti_inflammatory')) {
    return 'Чувствительная кожа';
  }
  if (normalizedFunction.includes('exfoliation') || normalizedFunction.includes('cell_renewal')) {
    return productType === 'exfoliant' || productType === 'toner'
      ? 'Неровная текстура и тусклая кожа'
      : 'Тусклый тон и неровный рельеф';
  }

  return null;
}

function buildSuitability(
  analysis: AnalysisResult,
  db: Map<string, IngredientDBEntry>,
  activeCoverage: ActiveCoverageSummary | undefined,
  formulaQuality: FormulaQualityItem[],
): ProAnalysisResult['suitability'] {
  const signals = getActiveSignals(analysis);
  const supportedSignals = signals.filter(
    (signal) => signal.role === 'core' || signal.role === 'supportive',
  );
  const axisMap = getFormulaAxisMap(formulaQuality);
  const activeBackbone = axisMap.get('active_backbone')?.score ?? 0;
  const supportSystem = axisMap.get('support_system')?.score ?? 0;
  const tolerance = axisMap.get('tolerance')?.score ?? 0;
  const delivery = axisMap.get('delivery')?.score ?? 0;
  const bestForScores = new Map<string, number>();
  const bestFor: string[] = [];
  const avoidIf: string[] = [];

  const addBestForScore = (label: string | null, weight: number) => {
    if (!label) return;
    bestForScores.set(label, (bestForScores.get(label) ?? 0) + weight);
  };

  for (const signal of supportedSignals) {
    const dbEntry = db.get(cleanName(signal.name));
    const normalizedFunctions = normalizeIngredientFunctions(dbEntry?.functions || []);
    const signalWeight = getSignalSuitabilityWeight(signal);

    for (const familyLabel of getFamilyBestForLabels(signal.name, dbEntry)) {
      addBestForScore(familyLabel, signalWeight + 0.2);
    }

    for (const normalizedFunction of normalizedFunctions) {
      addBestForScore(getBestForLabel(analysis.productType, normalizedFunction), signalWeight);
    }
  }

  const sortedBestFor = Array.from(bestForScores.entries()).sort(
    (left, right) => right[1] - left[1],
  );

  for (const [label, weight] of sortedBestFor) {
    if (
      ((label === 'Антивозрастной уход' ||
        label === 'Упругость и мелкие морщины' ||
        label === 'Морщины и сухость вокруг глаз' ||
        label === 'Тусклый тон и пост-акне' ||
        label === 'Жирная кожа и воспаления' ||
        label === 'Тусклый тон и неровный рельеф' ||
        label === 'Неровная текстура и тусклая кожа') &&
        activeBackbone >= 5 &&
        (activeCoverage?.supportiveActives ?? 0) > 0 &&
        weight >= 1.8) ||
      ((label === 'Обезвоженная кожа' ||
        label === 'Очищение без чувства стянутости' ||
        label === 'Сухость вокруг глаз' ||
        label === 'Ослабленный барьер') &&
        supportSystem >= 5 &&
        weight >= 1.4) ||
      (label === 'Чувствительная кожа' && tolerance >= 6 && supportSystem >= 5 && weight >= 1.2)
    ) {
      bestFor.push(label);
    }
  }

  if (tolerance <= 4) {
    avoidIf.push(
      analysis.productType === 'exfoliant'
        ? 'Чувствительная кожа без постепенной адаптации'
        : 'Чувствительная кожа без адаптации',
    );
  }

  if (
    supportSystem <= 4 &&
    (activeBackbone >= 5 || (activeCoverage?.workingRangeActives ?? 0) > 0)
  ) {
    avoidIf.push('Поврежденный барьер без дополнительной поддержки');
  }

  if (delivery <= 4 && activeBackbone >= 6) {
    avoidIf.push('Ожидание максимально выраженной отдачи от активов');
  }

  if (
    activeCoverage &&
    (activeCoverage.coverageLabel === 'minimal' ||
      activeCoverage.coverageLabel === 'limited' ||
      activeCoverage.weakSignals > activeCoverage.supportiveActives)
  ) {
    avoidIf.push('Ожидание яркого результата при ограниченно подтвержденных концентрациях');
  }

  if (analysis.productType === 'exfoliant' && tolerance <= 5) {
    avoidIf.push('Ежедневное использование без адаптации');
  }

  return {
    bestFor: compactUnique(bestFor).slice(0, 4),
    avoidIf: compactUnique(avoidIf).slice(0, 4),
  };
}

function getActiveSignals(
  analysis: AnalysisResult | Partial<AnalysisResult>,
): ActiveEvidenceSignal[] {
  const structuredSignals = analysis?.concentrationAnalysis?.activeSignals;
  if (structuredSignals && structuredSignals.length > 0) {
    return structuredSignals;
  }

  const legacySignals = analysis?.concentrationAnalysis?.keyActives || [];
  const cache = getIngredientsCache();
  return legacySignals
    .filter((item) => {
      const dbEntry = cache.get(cleanName(item.name));
      return (
        item.source === 'declared_by_brand' ||
        item.minEffectivePct != null ||
        item.verdict !== 'insufficient_data' ||
        isLowDosePerformanceActive(dbEntry)
      );
    })
    .map((item) => {
      const dbEntry = cache.get(cleanName(item.name));
      const scored = scoreActiveEvidence(item, dbEntry);
      const overallEvidenceScore = scored.points;
      const role =
        overallEvidenceScore >= 24 || item.verdict === 'above_effective_threshold'
          ? 'core'
          : overallEvidenceScore >= 15 || item.verdict === 'possible_working_range'
            ? 'supportive'
            : overallEvidenceScore >= 8
              ? 'weak'
              : 'trace';

      return {
        name: item.name,
        concentrationLabel: item.concentrationLabel,
        source: item.source,
        confidence: item.confidence,
        verdict: item.verdict,
        note: item.note,
        minEffectivePct: item.minEffectivePct,
        estimatedPctValue: item.estimatedPctValue,
        overallEvidenceScore,
        categoryRelevanceScore: dbEntry ? 0.72 : 0.4,
        concentrationEvidenceScore:
          item.verdict === 'above_effective_threshold'
            ? 1
            : item.verdict === 'possible_working_range'
              ? 0.72
              : item.verdict === 'below_likely_threshold'
                ? 0.34
                : 0.2,
        functionalEvidenceScore: dbEntry
          ? dbEntry.minEffectivePct != null || dbEntry.functions.length > 0
            ? 0.8
            : 0.45
          : 0.25,
        prominenceScore: item.source === 'declared_by_brand' ? 0.9 : 0.58,
        confidenceComponentScore:
          item.confidence === 'high' ? 1 : item.confidence === 'medium' ? 0.64 : 0.42,
        role,
        tier:
          scored.tier === 'high' || scored.tier === 'medium' || scored.tier === 'low'
            ? scored.tier
            : 'unsupported',
        lowDoseActive: isLowDosePerformanceActive(dbEntry),
        dbBacked: !!dbEntry,
        whyIncluded: dbEntry
          ? 'Сигнал восстановлен из legacy concentrationAnalysis и опирается на данные базы.'
          : 'Сигнал восстановлен из legacy concentrationAnalysis без полной DB-опоры.',
        whyLimited:
          item.verdict === 'insufficient_data'
            ? 'Legacy-формат не содержит полного разложения по доказательной силе.'
            : undefined,
      } satisfies ActiveEvidenceSignal;
    });
}

function getActiveCoverage(
  analysis: AnalysisResult | Partial<AnalysisResult>,
): ActiveCoverageSummary | undefined {
  const structuredCoverage = analysis?.concentrationAnalysis?.coverage;
  if (structuredCoverage) return structuredCoverage;

  const signals = getActiveSignals(analysis);
  if (signals.length === 0) return undefined;

  return buildCoverageSummary(signals);
}

function buildVerdictLabel(verdict: ConcentrationThresholdVerdict): string {
  return verdict === 'above_effective_threshold'
    ? 'Выше рабочего порога'
    : verdict === 'possible_working_range'
      ? 'Возможен рабочий диапазон'
      : verdict === 'below_likely_threshold'
        ? 'Вероятно ниже рабочего порога'
        : 'Данных недостаточно';
}

function buildSourceLabel(source: string): string {
  return source === 'declared_by_brand'
    ? 'Заявлено брендом'
    : source === 'inci_position_estimate'
      ? 'Оценка по INCI'
      : 'Ограниченные данные';
}

function buildHeroActiveCopy(
  ingredientName: string,
  verdict: ConcentrationThresholdVerdict,
  dbEntry?: IngredientDBEntry,
): string | null {
  const normalized = cleanName(ingredientName);
  const functions = normalizeIngredientFunctions(dbEntry?.functions || []);
  const familyCopy = getFamilyHeroCopy(ingredientName, verdict, dbEntry);
  if (familyCopy) return familyCopy;

  if (normalized.includes('niacinamide')) {
    if (verdict === 'above_effective_threshold') {
      return 'Для ниацинамида это уже похоже на рабочий диапазон, где можно ждать заметный вклад в барьер, себум-контроль и выравнивание тона.';
    }
    if (verdict === 'possible_working_range') {
      return 'Для ниацинамида эффект может быть мягким, но все еще осмысленным: чаще это поддержка барьера и умеренный контроль себума.';
    }
    return 'Для ниацинамида такой сигнал больше похож на фоновую поддержку формулы, чем на самостоятельный яркий актив.';
  }

  if (
    normalized.includes('retinol') ||
    normalized.includes('retinal') ||
    normalized.includes('retinyl')
  ) {
    if (verdict === 'above_effective_threshold') {
      return 'Для ретиноидов это уже серьезный рабочий сигнал: можно ждать выраженное обновление кожи, но и нагрузка на переносимость тоже выше.';
    }
    if (verdict === 'possible_working_range') {
      return 'Для ретиноидов диапазон выглядит осторожно рабочим: эффект возможен, но многое зависит от формы, стабильности и частоты использования.';
    }
    return 'Для ретиноидов такой уровень чаще означает слабый или поддерживающий сигнал, а не яркий anti-age эффект.';
  }

  if (
    normalized.includes('salicylic acid') ||
    normalized.includes('glycolic acid') ||
    normalized.includes('lactic acid')
  ) {
    if (verdict === 'above_effective_threshold') {
      return 'Для кислоты это уже может означать заметную рабочую силу: обновление, очищение пор или выравнивание текстуры будут выражены сильнее.';
    }
    if (verdict === 'possible_working_range') {
      return 'Для кислоты эффект возможен, но он может быть мягким и зависеть от реального pH и общей кислотной системы формулы.';
    }
    return 'Для кислоты такой сигнал больше похож на слабую поддержку формулы, чем на полноценный кислотный продукт.';
  }

  if (normalized.includes('hyaluronic') || normalized.includes('sodium hyaluronate')) {
    if (verdict === 'above_effective_threshold' || verdict === 'possible_working_range') {
      return 'Для гиалуроновой кислоты этого уже достаточно, чтобы ждать ощутимое влагоудержание, особенно если формула поддержана другими humectant-компонентами.';
    }
    return 'Для гиалуроновой кислоты сигнал выглядит скорее вспомогательным: базовое увлажнение возможно, но без ярко выраженной насыщенности.';
  }

  if (normalized.includes('panthenol')) {
    if (verdict === 'above_effective_threshold' || verdict === 'possible_working_range') {
      return 'Для пантенола это похоже на осмысленный рабочий диапазон, где можно ждать смягчение, поддержку барьера и лучшую переносимость формулы.';
    }
    return 'Для пантенола это больше похоже на легкую поддерживающую роль без ярко выраженного самостоятельного эффекта.';
  }

  if (normalized.includes('ceramide')) {
    if (verdict === 'above_effective_threshold' || verdict === 'possible_working_range') {
      return 'Для церамидов даже умеренный сигнал может быть значим: обычно они работают как часть барьерного комплекса, а не в одиночку.';
    }
    return 'Для церамидов слабый сигнал не означает бесполезность, но яркого барьерного эффекта только по этому компоненту ждать не стоит.';
  }

  if (
    functions.includes('anti_aging') ||
    functions.includes('brightening') ||
    functions.includes('anti_acne')
  ) {
    if (verdict === 'above_effective_threshold') {
      return 'Сигнал выглядит достаточно сильным, чтобы роль актива в формуле была не декоративной, а функционально заметной.';
    }
    if (verdict === 'possible_working_range') {
      return 'Сигнал выглядит осмысленным, но выраженность эффекта будет зависеть от реальной дозы и технологической сборки формулы.';
    }
  }

  return null;
}

function inferInteractionTarget(reason: string, fallback: string): string {
  const normalized = `${reason} ${fallback}`.toLowerCase();

  if (/(барьер|сухост|увлаж|влаг)/i.test(normalized)) return 'Барьер и увлажнение';
  if (/(себум|акне|воспал|поры)/i.test(normalized)) return 'Контроль себума и воспалений';
  if (/(пигмент|тон|освет|bright)/i.test(normalized)) return 'Тон и пигментация';
  if (/(раздраж|переносим|sensit|irrit)/i.test(normalized)) return 'Переносимость и раздражение';
  if (/(коллаген|морщин|антивозраст|anti-age|anti aging)/i.test(normalized))
    return 'Антивозрастное действие';
  if (/(exfol|кислот|обновл|renewal)/i.test(normalized)) return 'Обновление кожи';
  return 'Общая задача формулы';
}

function buildActiveProfiles(
  analysis: AnalysisResult,
  db: Map<string, IngredientDBEntry>,
): ProAnalysisResult['activeProfiles'] {
  const signals = getActiveSignals(analysis);
  const tierWeight: Record<ProAnalysisResult['activeProfiles'][number]['tier'], number> = {
    high: 3,
    medium: 2,
    low: 1,
  };

  return signals
    .filter((signal) => signal.role === 'core' || signal.role === 'supportive')
    .map((signal) => {
      const dbEntry = db.get(cleanName(signal.name));
      const effect =
        getFamilyEffectLabel(signal.name, dbEntry) ||
        (dbEntry?.functions?.length
          ? humanizeFunctionTag(dbEntry.functions[0])
          : 'функция не подтверждена в базе');
      const familyEvidence = getFamilyEvidenceNote(signal.name, dbEntry);
      const thresholdText =
        signal.minEffectivePct != null
          ? `В базе есть рабочий порог от ${signal.minEffectivePct}%.`
          : 'В базе нет подтвержденного рабочего порога.';
      const sourceText =
        signal.source === 'declared_by_brand'
          ? 'Процент заявлен брендом.'
          : signal.source === 'inci_position_estimate'
            ? 'Концентрация оценена по позиции в INCI.'
            : 'Источник концентрации ограничен.';
      const tier: ProAnalysisResult['activeProfiles'][number]['tier'] =
        signal.tier === 'high' || signal.tier === 'medium' ? signal.tier : 'low';

      return {
        name: dbEntry?.name || signal.name,
        concentration: signal.concentrationLabel,
        effect,
        scientificEvidence:
          `${thresholdText} ${sourceText} ${familyEvidence || ''} ${signal.note} ${signal.whyLimited || signal.whyIncluded}`.trim(),
        verdict: buildVerdictLabel(signal.verdict),
        source: buildSourceLabel(signal.source),
        confidence: signal.confidence,
        tier,
      };
    })
    .sort(
      (a, b) =>
        tierWeight[b.tier] - tierWeight[a.tier] || b.concentration.localeCompare(a.concentration),
    );
}

function mapSignalToConcentrationItem(
  signal: ActiveEvidenceSignal,
  position: number,
  dbEntry?: IngredientDBEntry,
): ConcentrationAnalysisItem {
  const baseStatus = mapVerdictToStatus(signal.verdict);
  const status =
    signal.role === 'trace'
      ? 'marketing'
      : signal.verdict === 'below_likely_threshold' && signal.source !== 'declared_by_brand'
        ? 'marketing'
        : baseStatus;

  return {
    ingredient: signal.name,
    position,
    dbEntry,
    status,
    estimatedConcentration: signal.concentrationLabel,
    explanation: signal.note,
    role: buildFunctionSummary(dbEntry),
    whyItMatters:
      buildHeroActiveCopy(signal.name, signal.verdict, dbEntry) ||
      getKnowledgeSummary(signal.name, dbEntry) ||
      getFamilyProSummary(signal.name, dbEntry) ||
      signal.whyIncluded,
    intensitySummary: buildIntensitySummary(
      signal.verdict,
      signal.source,
      signal.minEffectivePct,
      signal.estimatedPctValue,
      dbEntry,
    ),
    provenance: buildProvenanceLabel(signal.source, signal.confidence),
    evidenceRank: signal.overallEvidenceScore,
    evidenceLabel: buildEvidenceLabel(signal.overallEvidenceScore),
    confidence: signal.confidence,
  };
}

/**
 * PRO-анализ: проверка концентрации активных ингредиентов
 * Использует position-based estimation + minEffectivePct/maxSafePct из базы
 */
export function analyzeConcentration(
  analysis: AnalysisResult,
  db: Map<string, IngredientDBEntry>,
): ConcentrationAnalysisItem[] {
  const ingredients = analysis.ingredients || [];
  const signals = getActiveSignals(analysis);

  if (signals.length > 0) {
    return signals
      .map((signal) => {
        const dbEntry = db.get(cleanName(signal.name));
        const position = ingredients.findIndex(
          (ing) => cleanName(ing.name) === cleanName(signal.name),
        );
        return mapSignalToConcentrationItem(signal, position, dbEntry);
      })
      .filter((item) => item.position >= 0);
  }

  const results: ConcentrationAnalysisItem[] = [];

  for (let i = 0; i < ingredients.length; i++) {
    const ing = ingredients[i];
    const cleaned = cleanName(ing.name);
    const dbEntry = db.get(cleaned);

    let status: ConcentrationAnalysisItem['status'] = 'unknown';
    let explanation = '';
    let estimatedConcentration = '';

    if (i <= 3) {
      estimatedConcentration = '5-20%';
      status = 'effective';
      explanation = dbEntry?.minEffectivePct
        ? `Высокая позиция в INCI. Для эффекта обычно требуется от ${dbEntry.minEffectivePct}% по данным базы.`
        : 'Высокая позиция в INCI — вероятно высокая концентрация.';
    } else if (i <= 10) {
      estimatedConcentration = '1-5%';
      status = dbEntry?.minEffectivePct && dbEntry.minEffectivePct <= 1 ? 'effective' : 'low';
      explanation =
        dbEntry?.minEffectivePct && dbEntry.minEffectivePct <= 1
          ? `Средняя позиция в INCI. Рабочий порог от ${dbEntry.minEffectivePct}% может быть достижим.`
          : dbEntry?.minEffectivePct
            ? `Средняя позиция в INCI. Для уверенного эффекта обычно нужно от ${dbEntry.minEffectivePct}%.`
            : 'Средняя позиция в INCI.';
    } else {
      estimatedConcentration = '<1%';
      status = dbEntry?.minEffectivePct ? 'marketing' : 'low';
      explanation = dbEntry?.minEffectivePct
        ? `Низкая позиция в INCI. Для эффекта обычно нужно от ${dbEntry.minEffectivePct}%, поэтому рабочий уровень маловероятен.`
        : 'Низкая позиция в INCI — вероятно следовые концентрации.';
    }

    results.push({
      ingredient: ing.name,
      position: ing.position,
      dbEntry,
      status,
      estimatedConcentration,
      explanation,
      role: buildFunctionSummary(dbEntry),
      whyItMatters:
        getKnowledgeSummary(ing.name, dbEntry) ||
        'Компонент находится в формуле, но по нему нет достаточно сильной evidence-опоры для более точного разбора.',
      intensitySummary:
        status === 'effective'
          ? 'По позиции INCI вклад может быть заметным, но это не лабораторно подтвержденный процент.'
          : status === 'marketing'
            ? 'По позиции INCI компонент выглядит скорее следовым или маркетинговым.'
            : 'Сигнал по концентрации остается ограниченным.',
      provenance: 'Оценка по позиции в INCI · низкая надежность',
      evidenceRank: status === 'effective' ? 10 : status === 'marketing' ? 2 : 4,
      evidenceLabel: status === 'effective' ? 'Предварительный сигнал' : 'Слабый сигнал',
      confidence: 'low',
    });
  }

  return results;
}

/**
 * PRO-анализ: синергии и конфликты между ингредиентами
 */
export function analyzeSynergiesConflicts(
  analysis: AnalysisResult,
  ingredients: Ingredient[],
  db: Map<string, IngredientDBEntry>,
): SynergyConflictItem[] {
  const results = new Map<string, SynergyConflictItem>();
  const ingredientNames = new Set(ingredients.map((i) => cleanName(i.name)));
  const signals = getActiveSignals(analysis);
  const concentrationEvidence = new Map(signals.map((s) => [cleanName(s.name), s]));

  for (const ing of ingredients) {
    const cleaned = cleanName(ing.name);
    const dbEntry = db.get(cleaned);

    if (!dbEntry) continue;

    if (dbEntry.conflicts && dbEntry.conflicts.length > 0) {
      for (const conflict of dbEntry.conflicts) {
        if (!ingredientNames.has(cleanName(conflict)) || cleanName(conflict) === cleaned) continue;

        // ENG-06: ниацинамид, гиалуронат и церамиды не становятся
        // несовместимыми с кислотами от нахождения в одной готовой формуле.
        // pH готового продукта нельзя вывести по списку INCI, а миф о
        // превращении ниацинамида в ниацин не подтверждён для обычных условий.
        // Реальное раздражение от кислот анализируется отдельными сигналами.
        const conflictName = cleanName(conflict);
        const isUsuallyCompatible = (name: string) =>
          name.includes('niacinamide') ||
          name.includes('hyaluronic acid') ||
          name.includes('ceramide');
        const isPHDependentAcid = (name: string) =>
          /(?:ascorbic|glycolic|lactic|salicylic|mandelic|malic|tartaric|citric) acid|strong acids|vitamin c/.test(
            name,
          );
        if (
          (isUsuallyCompatible(cleaned) && isPHDependentAcid(conflictName)) ||
          (isPHDependentAcid(cleaned) && isUsuallyCompatible(conflictName))
        ) {
          continue;
        }

        const key = pairKey('conflict', ing.name, conflict);
        if (!results.has(key)) {
          const conflictDbEntry = db.get(cleanName(conflict));
          const evidence =
            findKnowledgePairReason(ing.name, conflict, 'conflict') ||
            findKnowledgePairReason(conflict, ing.name, 'conflict') ||
            findFamilyInteractionReason(ing.name, conflict, 'conflict', dbEntry, conflictDbEntry) ||
            findFamilyInteractionReason(conflict, ing.name, 'conflict', conflictDbEntry, dbEntry);

          const concentrationSignalA = concentrationEvidence.get(cleaned);
          const concentrationSignalB = concentrationEvidence.get(cleanName(conflict));

          let description =
            evidence?.reason ||
            'Есть риск, что эта связка усилит раздражение или снизит переносимость.';
          let severity = (evidence?.severity as 'low' | 'medium' | 'high') || 'medium';

          // Expert conflict: Retinol + Acids (High load)
          if (
            (cleaned.includes('retinol') &&
              (conflict.toLowerCase().includes('acid') ||
                conflict.toLowerCase().includes('ascorbic'))) ||
            (conflict.toLowerCase().includes('retinol') &&
              (cleaned.includes('acid') || cleaned.includes('ascorbic')))
          ) {
            const isStrongRet =
              (concentrationSignalA?.estimatedPctValue || 0) >= 0.3 ||
              (concentrationSignalB?.estimatedPctValue || 0) >= 0.3;
            if (isStrongRet) {
              description =
                'Высокая нагрузка: сочетание активного ретинола и кислот может привести к повреждению барьера и дерматиту. Рекомендуется разносить по времени.';
              severity = 'high';
            }
          }

          // Expert conflict: Benzoyl Peroxide + Retinol
          if (
            (cleaned.includes('benzoyl peroxide') && conflict.toLowerCase().includes('retinol')) ||
            (conflict.toLowerCase().includes('benzoyl peroxide') && cleaned.includes('retinol'))
          ) {
            description =
              'Бензоилпероксид может инактивировать классический ретинол при одновременном нанесении. Эффективность ухода снижается.';
            severity = 'medium';
          }

          results.set(key, {
            type: 'conflict',
            ingredients: [getPairDisplayName(ing.name, db), getPairDisplayName(conflict, db)],
            description,
            benefit: evidence?.reason,
            severity,
            target: inferInteractionTarget(description, 'раздражение и переносимость'),
            whyItMatters:
              severity === 'high'
                ? 'Это конфликт высокого приоритета: он может ухудшить переносимость или сделать использование пары нежелательным в данном продукте.'
                : 'Эту пару лучше читать как предупреждение о переносимости: вместе компоненты могут вести себя жестче, особенно в активных концентрациях.',
            confidence: evidence?.reason ? 'high' : 'medium',
          });
        }
      }
    }

    if (dbEntry.synergies && dbEntry.synergies.length > 0) {
      for (const synergy of dbEntry.synergies) {
        if (!ingredientNames.has(cleanName(synergy)) || cleanName(synergy) === cleaned) continue;

        const key = pairKey('synergy', ing.name, synergy);
        if (!results.has(key)) {
          const synergyDbEntry = db.get(cleanName(synergy));
          const evidence =
            findKnowledgePairReason(ing.name, synergy, 'synergy') ||
            findKnowledgePairReason(synergy, ing.name, 'synergy') ||
            findFamilyInteractionReason(ing.name, synergy, 'synergy', dbEntry, synergyDbEntry) ||
            findFamilyInteractionReason(synergy, ing.name, 'synergy', synergyDbEntry, dbEntry);

          const concentrationSignalA = concentrationEvidence.get(cleaned);
          const concentrationSignalB = concentrationEvidence.get(cleanName(synergy));

          let benefit =
            evidence?.reason ||
            'Эта комбинация поддерживает общую задачу формулы, но точный механизм не описан в базе.';
          let description = 'Компоненты работают в одной связке, усиливая эффект друг друга.';

          // Expert synergy: Retinol + Niacinamide
          if (
            (cleaned.includes('retinol') && synergy.toLowerCase().includes('niacinamide')) ||
            (synergy.toLowerCase().includes('retinol') && cleaned.includes('niacinamide'))
          ) {
            benefit =
              'Ниацинамид укрепляет барьер и снижает риск раздражения от ретинола, позволяя коже лучше адаптироваться к активному обновлению.';
          }

          // Expert synergy: Vitamin C + Vitamin E + Ferulic
          const names = [cleaned, cleanName(synergy)];
          const hasVitC = names.some((n) => n.includes('ascorbic'));
          const hasVitE = names.some((n) => n.includes('tocopherol'));
          const hasFerulic = names.some((n) => n.includes('ferulic'));
          if ((hasVitC && hasVitE) || (hasVitC && hasFerulic) || (hasVitE && hasFerulic)) {
            benefit =
              'Классическая антиоксидантная связка: компоненты стабилизируют друг друга и многократно усиливают защиту от фотостарения.';
          }

          // Expert synergy: Niacinamide + Acetyl Glucosamine
          if (
            (cleaned.includes('niacinamide') &&
              synergy.toLowerCase().includes('acetyl glucosamine')) ||
            (synergy.toLowerCase().includes('niacinamide') &&
              cleaned.includes('acetyl glucosamine'))
          ) {
            benefit =
              'Связка Ниацинамид + NAG — один из самых эффективных дуэтов для борьбы с гиперпигментацией и выравнивания тона кожи.';
          }

          // Expert synergy: Ceramides + Cholesterol + Fatty Acids
          if (
            (cleaned.includes('ceramide') &&
              (synergy.toLowerCase().includes('cholesterol') ||
                synergy.toLowerCase().includes('fatty acid'))) ||
            (synergy.toLowerCase().includes('ceramide') &&
              (cleaned.includes('cholesterol') || cleaned.includes('fatty acid')))
          ) {
            benefit =
              'Физиологическая связка липидов: имитирует структуру кожного барьера для максимально быстрого восстановления и защиты.';
          }

          if (
            concentrationSignalA?.verdict === 'above_effective_threshold' &&
            concentrationSignalB?.verdict === 'above_effective_threshold'
          ) {
            description =
              'Мощная синергия: оба компонента присутствуют в рабочих концентрациях, что гарантирует выраженный совместный результат.';
          }

          results.set(key, {
            type: 'synergy',
            ingredients: [getPairDisplayName(ing.name, db), getPairDisplayName(synergy, db)],
            description,
            benefit,
            severity: 'low',
            target: inferInteractionTarget(benefit, 'общая задача формулы'),
            whyItMatters: evidence?.reason
              ? 'Синергия не просто декоративная: она усиливает конкретную задачу формулы и помогает получить более цельный эффект в рамках заявленного ухода.'
              : 'В базе видна совместимость пары, что важно для сбалансированного действия формулы без лишнего стресса для кожи.',
            confidence: evidence?.reason ? 'high' : 'low',
          });
        }
      }
    }
  }

  return Array.from(results.values());
}

/**
 * PRO-анализ: качество формулы
 */
export function analyzeFormulaQuality(
  analysis: AnalysisResult,
  db: Map<string, IngredientDBEntry>,
): FormulaQualityItem[] {
  const ingredients = analysis.ingredients || [];
  const signals = getActiveSignals(analysis);
  const coverage = getActiveCoverage(analysis);
  const concentrationEvidence = new Map(signals.map((signal) => [cleanName(signal.name), signal]));
  const categories: Record<FormulaQualityItem['category'], Map<string, number>> = {
    active_backbone: new Map(),
    support_system: new Map(),
    tolerance: new Map(),
    delivery: new Map(),
  };

  const addToCategory = (
    category: FormulaQualityItem['category'],
    ingredientName: string,
    weight: number,
  ) => {
    const current = categories[category].get(ingredientName) ?? 0;
    categories[category].set(ingredientName, Math.max(current, weight));
  };
  let irritationPressure = 0;
  let supportiveWeight = 0;
  let deliveryWeight = 0;
  let barrierSupportWeight = 0;
  let activeBackboneWeight = 0;

  for (const ing of ingredients) {
    const cleaned = cleanName(ing.name);
    const dbEntry = db.get(cleaned);
    if (!dbEntry) continue;

    const prominenceWeight =
      ing.position < 3 ? 1.7 : ing.position < 6 ? 1.25 : ing.position < 10 ? 0.8 : 0.35;
    const normalizedFunctions = normalizeIngredientFunctions(dbEntry.functions || []);

    if (
      dbEntry.category === 'emollient' ||
      dbEntry.category === 'humectant' ||
      dbEntry.category === 'moisturizer' ||
      dbEntry.category === 'soothing' ||
      normalizedFunctions.includes('barrier_repair') ||
      normalizedFunctions.includes('hydration') ||
      normalizedFunctions.includes('soothing')
    ) {
      const supportWeight =
        normalizedFunctions.includes('barrier_repair') || dbEntry.category === 'soothing'
          ? prominenceWeight + 0.2
          : prominenceWeight;
      addToCategory('support_system', dbEntry.name, supportWeight);
      supportiveWeight += supportWeight;
    }

    if (
      normalizedFunctions.includes('barrier_repair') ||
      cleaned.includes('ceramide') ||
      cleaned.includes('cholesterol')
    ) {
      barrierSupportWeight += prominenceWeight;
    }

    if (
      dbEntry.category === 'emulsifier' ||
      dbEntry.category === 'silicone' ||
      normalizedFunctions.includes('penetration_enhancer') ||
      cleaned.includes('propanediol') ||
      cleaned.includes('butylene glycol') ||
      cleaned.includes('propylene glycol') ||
      cleaned.includes('dimethyl isosorbide')
    ) {
      // WHY: delivery оценивает не "красоту базы", а наличие среды, которая помогает
      // активам распределяться, стабилизироваться и работать заметнее.
      const weight = normalizedFunctions.includes('penetration_enhancer')
        ? prominenceWeight + 0.35
        : prominenceWeight;
      addToCategory('delivery', dbEntry.name, weight);
      deliveryWeight += weight;
    }

    if (
      dbEntry.category === 'fragrance' ||
      dbEntry.allergenFlag ||
      cleaned.includes('alcohol denat') ||
      cleaned.includes('sd alcohol') ||
      cleaned.includes('menthol') ||
      cleaned.includes('peppermint')
    ) {
      irritationPressure += prominenceWeight;
    }

    const evidenceActive =
      isPerformanceRelevantActive(dbEntry) ||
      dbEntry.category === 'peptide' ||
      dbEntry.category === 'antioxidant' ||
      dbEntry.category === 'soothing';
    if (evidenceActive) {
      const concentrationSignal = concentrationEvidence.get(cleaned);
      const concentrationBoost =
        concentrationSignal?.role === 'core'
          ? 0.8
          : concentrationSignal?.role === 'supportive'
            ? 0.5
            : concentrationSignal?.role === 'weak'
              ? 0.22
              : 0;
      const activeWeight =
        dbEntry.minEffectivePct != null || isLowDosePerformanceActive(dbEntry)
          ? Math.max(prominenceWeight + concentrationBoost, 1.1)
          : prominenceWeight + concentrationBoost;
      addToCategory('active_backbone', dbEntry.name, activeWeight);
      activeBackboneWeight += activeWeight;
    }
  }

  const coverageScore = Math.round(((coverage?.coverageScore ?? 0) / 100) * 10);
  const weakPenalty = coverage && coverage.weakSignals > coverage.supportiveActives ? 1 : 0;
  const activeBackboneScore = Math.max(
    0,
    Math.min(
      10,
      Math.round(
        (Math.min(activeBackboneWeight, 4.2) / 4.2) * 4 + coverageScore * 0.6 - weakPenalty,
      ),
    ),
  );
  const supportSystemScore = Math.max(
    0,
    Math.min(
      10,
      Math.round((Math.min(supportiveWeight, 4.8) / 4.8) * 7 + Math.min(3, barrierSupportWeight)),
    ),
  );
  const toleranceScore = Math.max(
    0,
    Math.min(
      10,
      Math.round(
        8.5 +
          Math.min(1.5, supportiveWeight * 0.25) -
          irritationPressure * 1.35 -
          Math.max(0, activeBackboneScore - supportSystemScore) * 0.35,
      ),
    ),
  );
  const deliveryScore = Math.max(
    0,
    Math.min(
      10,
      Math.round(
        (Math.min(deliveryWeight, 3.4) / 3.4) * 7 + Math.min(3, activeBackboneScore * 0.3),
      ),
    ),
  );

  const getCategoryIngredients = (category: FormulaQualityItem['category']): string[] =>
    Array.from(categories[category].entries())
      .sort((left, right) => right[1] - left[1])
      .map(([name]) => name);

  const buildComment = (
    category: FormulaQualityItem['category'],
    score: number,
    _ingredientsForCategory: string[],
  ): string => {
    if (category === 'active_backbone') {
      if (score >= 8) {
        return (
          coverage?.summary ||
          'Активное ядро выглядит мощным: высокие дозы ключевых активов подкреплены доказательной базой.'
        );
      }
      if (score >= 5) {
        return coverage?.gaps[0]
          ? `Активное ядро рабочее, но с нюансами: ${coverage.gaps[0].toLowerCase()}`
          : 'Активное ядро сбалансировано, но для максимального результата может не хватать "ударных" доз.';
      }
      return 'Активное ядро выражено слабо: состав скорее базовый, без ярко выраженных терапевтических доз.';
    }

    if (category === 'support_system') {
      if (score >= 8)
        return 'Система поддержки эталонная: богатый набор липидов и хумектантов нивелирует агрессивное действие активов.';
      if (score >= 5)
        return 'Поддержка барьера на базовом уровне: увлажнения достаточно, но для поврежденной кожи может быть маловато комфорта.';
      return 'Дефицит компонентов поддержки: активная часть формулы может "оголять" барьер, вызывая сухость.';
    }

    if (category === 'tolerance') {
      if (score >= 8)
        return 'Безопасный профиль: риск раздражения минимален даже для реактивной кожи.';
      if (score >= 5)
        return 'Умеренная нагрузка: присутствуют потенциальные раздражители, требующие осторожного ввода.';
      return 'Агрессивная среда: высокая концентрация спирта, отдушек или жестких ПАВ повышает риск сенсибилизации.';
    }

    if (score >= 8) {
      return 'Премиальная доставка: наличие энхансеров и стабильной эмульсии гарантирует глубокое проникновение активов.';
    }
    if (score >= 5) {
      return 'Стандартная доставка: классическая база, обеспечивающая нормальное распределение компонентов.';
    }
    return 'Слабая проникающая способность: активы могут оставаться на поверхности, снижая итоговую эффективность.';
  };

  const scores: Record<FormulaQualityItem['category'], number> = {
    active_backbone: activeBackboneScore,
    support_system: supportSystemScore,
    tolerance: toleranceScore,
    delivery: deliveryScore,
  };

  return (['active_backbone', 'support_system', 'tolerance', 'delivery'] as const).map(
    (category) => {
      const ingredientsForCategory = getCategoryIngredients(category);
      const score = scores[category];
      return {
        category,
        score,
        ingredients: ingredientsForCategory,
        comment: buildComment(category, score, ingredientsForCategory),
      };
    },
  );
}

function buildWeakSignals(
  concentration: ConcentrationAnalysisItem[],
  activeProfiles: ProAnalysisResult['activeProfiles'],
): ConcentrationAnalysisItem[] {
  const highlightedNames = new Set(activeProfiles.map((item) => item.name.toLowerCase()));

  return concentration
    .filter(
      (item) =>
        (item.status === 'low' ||
          item.status === 'marketing' ||
          (item.status === 'unknown' && item.evidenceRank >= 8)) &&
        !highlightedNames.has(item.ingredient.toLowerCase()),
    )
    .sort((left, right) => right.evidenceRank - left.evidenceRank || left.position - right.position)
    .slice(0, 6);
}

/**
 * PRO-анализ: определение порядка нанесения
 */
export function getRoutineOrder(analysis: AnalysisResult) {
  const productType = analysis.productType;

  const stepDefinitions: Record<string, ProAnalysisResult['routineOrder'][number]> = {
    cleanser: {
      step: 1,
      stepName: 'Очищение',
      instruction: 'Используйте утром и вечером как первый шаг',
      explanation:
        'Очищение всегда первый шаг - удаляет загрязнения и готовит кожу к дальнейшему уходу',
    },
    toner: {
      step: 2,
      stepName: 'Тонизирование',
      instruction: 'Используйте после очищения, перед сывороткой',
      explanation: 'Тоник восстанавливает pH и помогает дальнейшим средствам лучше впитываться',
    },
    essence: {
      step: 2.5,
      stepName: 'Эссенция',
      instruction: 'Используйте после тонера, перед сывороткой',
      explanation: 'Эссенции обычно легкие по текстуре и наносятся перед более плотными средствами',
    },
    serum: {
      step: 3,
      stepName: 'Сыворотка',
      instruction: 'Используйте после тонера/эссенции, перед кремом',
      explanation:
        'Сыворотки содержат активы в высоких концентрациях - они должны проникать первыми',
    },
    eye_cream: {
      step: 3.5,
      stepName: 'Крем для век',
      instruction: 'Используйте после сыворотки, перед основным кремом',
      explanation: 'Средства для области вокруг глаз обычно легче и наносятся до основного ухода',
    },
    moisturizer: {
      step: 4,
      stepName: 'Увлажнение',
      instruction: 'Используйте после сыворотки',
      explanation: 'Крем завершает уход, запечатывает влагу и активы',
    },
    cream: {
      step: 4,
      stepName: 'Увлажнение',
      instruction: 'Используйте после сыворотки',
      explanation: 'Крем завершает уход, запечатывает влагу и активы',
    },
    face_oil: {
      step: 5,
      stepName: 'Масло',
      instruction: 'Используйте последним шагом вечернего ухода',
      explanation: 'Масла обычно самые плотные по текстуре - они запечатывают все предыдущие слои',
    },
    spf: {
      step: 6,
      stepName: 'Защита от солнца',
      instruction: 'Используйте последним шагом утреннего ухода',
      explanation: 'SPF всегда последний шаг утром - должен быть на поверхности для защиты',
    },
    mask: {
      step: 99,
      stepName: 'Маска',
      instruction: 'Используйте 1-3 раза в неделю после очищения',
      explanation:
        'Маски - интенсивный уход, используйте по инструкции, обычно перед основным уходом',
    },
  };

  const defaultStep = {
    step: 4,
    stepName: 'Уход',
    instruction: 'Используйте в соответствии с типом средства',
    explanation: 'Средство универсальное, ориентируйтесь на текстуру',
  };

  return [stepDefinitions[productType] || defaultStep];
}

/**
 * Главная функция: запускает весь PRO-анализ
 */
export function getProAnalysis(
  analysis: Partial<AnalysisResult> & Pick<AnalysisResult, 'ingredients' | 'productType'>,
): ProAnalysisResult {
  const cached =
    analysis.id && analysis.id !== 'temp'
      ? PRO_ANALYSIS_CACHE.get(analysis as AnalysisResult)
      : undefined;
  if (cached) {
    return cached;
  }

  const db = getIngredientsCache();
  const ingredients = analysis.ingredients || [];
  const formulaQualityConfidence = buildFormulaQualityConfidence(
    analysis as AnalysisResult,
    ingredients,
    db,
  );
  const activeCoverage = getActiveCoverage(analysis as AnalysisResult);
  const activeProfiles = buildActiveProfiles(analysis as AnalysisResult, db);
  const concentration = analyzeConcentration(analysis as AnalysisResult, db);
  const weakSignals = buildWeakSignals(concentration, activeProfiles);
  const formulaQuality = analyzeFormulaQuality(
    {
      ...analysis,
      ingredients: ingredients.filter((ing) => {
        const entry = db.get(cleanName(ing.name));
        return !entry || isPerformanceRelevantActive(entry) || ing.position < 12;
      }),
    } as AnalysisResult,
    db,
  );
  const result = {
    concentration,
    weakSignals,
    activeCoverage,
    synergiesConflicts: analyzeSynergiesConflicts(analysis as AnalysisResult, ingredients, db),
    formulaQuality,
    suitability: buildSuitability(analysis as AnalysisResult, db, activeCoverage, formulaQuality),
    formulaQualityConfidence,
    routineOrder: getRoutineOrder(analysis as AnalysisResult),
    activeProfiles,
    keyActives: activeProfiles.slice(0, 5).map((item) => ({
      name: item.name,
      concentration: item.concentration,
      effect: item.effect,
      scientificEvidence: item.scientificEvidence,
    })),
  };

  if (analysis.id) {
    PRO_ANALYSIS_CACHE.set(analysis as AnalysisResult, result);
  }
  return result;
}
