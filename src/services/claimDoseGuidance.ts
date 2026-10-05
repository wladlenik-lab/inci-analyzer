import type { ClaimCheck, ClaimEvidenceIngredient } from '../types';

/**
 * Контекстная подсказка по дозе для ПОДТВЕРЖДЁННОГО обещания (Guidance).
 *
 * Проблема: карточка «Заявлено vs фактически» показывает зелёное «Обещание
 * подтверждается», но пользователь не понимает, насколько сильная доза — стартовая
 * (низ рабочего диапазона) или выраженная (верх). Здесь мы НЕ пересчитываем
 * концентрации и НЕ заводим параллельную шкалу: берём уже готовые verdict +
 * рабочую границу (minEffectivePct/maxSafePct) и числовую оценку дозы
 * (estimatedPctValue) из claimCheck.evidence и определяем положение дозы в диапазоне.
 *
 * Не дублирует doseWarnings: те предупреждают о ВЫСОКИХ дозах реактивных активов,
 * а эта подсказка объясняет, КОМУ подходит подтверждённая доза и чего ждать.
 */
export type DoseGuidanceLevel = 'low' | 'medium' | 'high';

export interface DoseGuidance {
  level: DoseGuidanceLevel;
  /** Ключевой рабочий актив, по которому определён уровень. */
  ingredientName: string;
  estimatedPctValue: number | null;
  minEffectivePct: number | null;
  maxSafePct: number | null;
}

/** Положение дозы в рабочем диапазоне [min, max] → low/medium/high (по третям). */
function doseLevel(e: ClaimEvidenceIngredient): DoseGuidanceLevel | null {
  const est = e.estimatedPctValue;
  const min = e.minEffectivePct;
  // Нужны числовая оценка и рабочий порог, иначе позиционировать нечем.
  if (est == null || min == null || min <= 0) return null;

  const max = e.maxSafePct;
  if (max != null && max > min) {
    // Оценка ВЫШЕ верхней границы рабочего/безопасного диапазона: позиционировать
    // дозу «в диапазоне» уже нельзя, а называть это «максимальной эффективностью»
    // научно неверно (превышение потолка ≠ усиление эффекта; чаще это артефакт
    // позиционной оценки). Честный исход — подсказки нет.
    if (est > max) return null;
    // Есть верхняя граница → позиция в диапазоне [min, max] по третям.
    const pos = (est - min) / (max - min);
    if (pos <= 0.34) return 'low';
    if (pos <= 0.67) return 'medium';
    return 'high';
  }

  // Нет верхней границы (напр. re-reconcile карточки без dbMap, либо актив без
  // workingConcentrations.max) → оцениваем по кратности рабочего порога min.
  const ratio = est / min;
  if (ratio < 2) return 'low';
  if (ratio < 5) return 'medium';
  return 'high';
}

/**
 * Подсказка по дозе для подтверждённого обещания, либо null — если обещание не
 * подтверждено или нет рабочего актива с полной дозовой информацией (оценка + границы).
 */
export function resolveDoseGuidance(claimCheck?: ClaimCheck | null): DoseGuidance | null {
  if (!claimCheck || claimCheck.verdict !== 'confirmed') return null;
  // Низкая уверенность сверки (напр. оценка только по позиции без данных БД) —
  // недостаточное основание, чтобы раскладывать дозу на шкалу «кому подойдёт».
  if (claimCheck.confidence === 'low') return null;

  const working = claimCheck.evidence.filter(
    (e) => e.verdict === 'above_effective_threshold' || e.verdict === 'possible_working_range',
  );
  if (working.length === 0) return null;

  // evidence отсортирован по позиции: берём первый рабочий актив, по которому
  // можно определить уровень (есть числовая оценка и обе границы диапазона).
  for (const e of working) {
    const level = doseLevel(e);
    if (level) {
      return {
        level,
        ingredientName: e.name,
        estimatedPctValue: e.estimatedPctValue ?? null,
        minEffectivePct: e.minEffectivePct ?? null,
        maxSafePct: e.maxSafePct ?? null,
      };
    }
  }
  return null;
}
