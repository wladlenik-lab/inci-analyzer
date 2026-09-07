/**
 * High-Dose Safety Service — предупреждения о слишком высоких дозах реактивных активов.
 *
 * Принцип (из плана):
 * 1. Кураторский реестр `irritantDoseRegistry` — единственный источник правды о том,
 *    у каких активов высокая доза реально вызывает реакцию. Успокаивающие/увлажняющие
 *    (центелла, глицерин, ГК) туда не входят, поэтому 60% центеллы НЕ предупреждается.
 * 2. Заявленный брендом % трактуется утвердительно; оценка по позиции — только при
 *    надежности не ниже medium и с запасом к порогу (чтобы не было ложных срабатываний).
 * 3. Rinse-off (смываемые) средства снижают тяжесть: короткое время контакта.
 * 4. Чувствительная кожа повышает тяжесть на одну ступень.
 *
 * Функция чистая: работает поверх уже посчитанного AnalysisResult, ничего не пересчитывая.
 */

import type {
  AnalysisResult,
  ConfidenceLevel,
  DoseWarning,
  EvidenceSource,
  UserProfile,
} from '../types';
import {
  type DoseSeverity,
  escalateSeverity,
  findIrritantDoseEntry,
  reduceSeverity,
} from '../data/irritantDoseRegistry';
import { findScalpDoseEntry } from '../data/scalpDoseRegistry';
import { normalizeIngredientName } from '../data/ingestRegistry';
import { isHairProductType } from './hair/curlAnalysisService';

/** Категории, которые смываются (короткое время контакта с кожей/кожей головы). */
const RINSE_OFF_TYPES = new Set([
  'cleanser',
  'shampoo',
  'scalp_scrub',
  'conditioner',
  'hair_mask',
]);

/**
 * Позиционная оценка должна превысить порог с этим запасом, чтобы мы рискнули
 * предупредить без заявленного процента. Снижает ложные срабатывания на шуме INCI.
 */
const POSITION_GATE_MULTIPLIER = 1.3;

/**
 * Максимальная 0-based позиция, на которой мы ещё доверяем позиционной оценке для
 * вывода о «высокой дозе». Позиционная кривая систематически ЗАВЫШАЕТ низкодозные
 * активы в середине списка (стандартные 2% BHA на 3-й позиции выглядят как ~9%),
 * поэтому без заявленного % мы предупреждаем только когда актив стоит в самом верху
 * INCI — там высокая оценка правдоподобна.
 */
const POSITION_GATE_MAX_INDEX = 1;

const SEVERITY_RANK: Record<DoseSeverity, number> = { high: 3, warning: 2, info: 1 };

function isSensitiveProfile(profile?: UserProfile): boolean {
  if (!profile) return false;
  return profile.skinType === 'sensitive' || profile.sensitivity === 'high';
}

/**
 * Обнаружить предупреждения о высоких дозах реактивных активов.
 *
 * @param analysis результат разбора (нужны concentrationAnalysis.activeSignals)
 * @param profile  опционально — для эскалации на чувствительной коже
 */
export function detectHighDoseWarnings(
  analysis: AnalysisResult,
  profile?: UserProfile,
): DoseWarning[] {
  // Волна 2: волосяные категории используют скальп-реестр доз (findScalpDoseEntry)
  // вместо face-реестра. Раньше волосяные продукты полностью пропускались, поэтому
  // кетоконазол/цинк-пиритион/сульфид селена в высокой дозе не предупреждались.
  const isHair = isHairProductType(analysis.productType);
  const findDoseEntry = isHair ? findScalpDoseEntry : findIrritantDoseEntry;

  const signals = analysis.concentrationAnalysis?.activeSignals ?? [];
  if (signals.length === 0) return [];

  const ingredients = analysis.ingredients ?? [];
  const rinseOff = RINSE_OFF_TYPES.has(analysis.productType);
  const sensitive = isSensitiveProfile(profile);

  const warnings: DoseWarning[] = [];
  const seen = new Set<string>();

  for (const signal of signals) {
    const entry = findDoseEntry(signal.name);
    if (!entry) continue;
    if (signal.estimatedPctValue == null) continue;

    // Один актив — одно предупреждение (берём первое/самое сильное совпадение).
    const key = entry.name.toLowerCase();
    if (seen.has(key)) continue;

    const pct = signal.estimatedPctValue;
    const declared = signal.source === 'declared_by_brand';

    // Порог срабатывания зависит от источника дозы.
    if (declared) {
      if (pct < entry.cautionPct) continue;
    } else {
      if (signal.confidence === 'low') continue;
      // Позиционной оценке доверяем только в самом верху INCI (см. POSITION_GATE_MAX_INDEX).
      const signalKey = normalizeIngredientName(signal.name);
      const position = ingredients.find(
        (i) => normalizeIngredientName(i.name) === signalKey,
      )?.position;
      if (position == null || position > POSITION_GATE_MAX_INDEX) continue;
      if (pct < entry.cautionPct * POSITION_GATE_MULTIPLIER) continue;
    }

    let severity: DoseSeverity =
      entry.hardCeilingPct != null && pct >= entry.hardCeilingPct ? 'high' : entry.severity;

    // Смываемое средство → меньше реального риска раздражения.
    if (entry.rinseOffReduced && rinseOff) {
      severity = reduceSeverity(severity);
    }

    // Чувствительная/реактивная кожа → выше осторожность.
    if (sensitive) {
      severity = escalateSeverity(severity);
    }

    seen.add(key);
    warnings.push({
      ingredient: signal.name,
      estimatedPct: pct,
      source: signal.source as EvidenceSource,
      confidence: signal.confidence as ConfidenceLevel,
      cautionPct: entry.cautionPct,
      severity,
      assertive: declared,
      reactionRu: entry.reactionRu,
      reactionEn: entry.reactionEn,
    });
  }

  return warnings.sort(
    (a, b) =>
      SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || b.estimatedPct - a.estimatedPct,
  );
}
