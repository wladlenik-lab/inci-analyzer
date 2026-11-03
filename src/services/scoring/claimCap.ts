/**
 * Потолок за неподтверждённое обещание.
 *
 * WHY: 24.10.2026 экран COSRX AHA/BHA одновременно показывал «9/10 · Смело в
 * рутину» и карточку «Заявлено одно — по составу другое»: кислоты в
 * субрабочих дозах. Оценка формулы может оставаться высокой, но «отлично»
 * (9–10) — это утверждение, что средство делает то, ради чего его покупают.
 *
 * HOW: если `claimCheck.verdict` не `confirmed`, итог ограничивается 8.
 * Строка потолка добавляется в `scoreParts`, поэтому разбор балла продолжает
 * складываться ровно в показанное число. Балл ниже 8 не трогаем: слабые
 * формулы уже наказаны своими факторами.
 */

import type { AnalysisResult } from '../../types';

export const CLAIM_SCORE_CAP = 8;

/**
 * Мутирует результат и возвращает true, если потолок применился.
 * Чистая логика без I/O — тестируется отдельно от роутера.
 */
export function applyClaimScoreCap(result: AnalysisResult, cap = CLAIM_SCORE_CAP): boolean {
  const verdict = result.claimCheck?.verdict;
  if (!verdict || verdict === 'confirmed') return false;
  if (result.overallScore <= cap) return false;

  const delta = Math.round((cap - result.overallScore) * 10) / 10;
  result.overallScore = cap;
  if (result.scoreParts && result.scoreParts.length > 0) {
    result.scoreParts = [
      ...result.scoreParts,
      { id: 'claimCap', labelKey: 'scorePart.claimCap', points: delta },
    ];
  }
  return true;
}
