/**
 * «Как сложился балл»: раскладка итогового балла на слагаемые.
 *
 * Нужна потому, что итоговый балл считает единый типонезависимый скорер
 * (computeUniversalOverallScoreBreakdown), а полоски профиля средства — это
 * измерения типоспецифичного анализатора. Раньше раздел «Из чего сложилась
 * оценка» показывал вторые так, будто из них складывается первый: на 19 из 64
 * реальных средств полоски расходились с числом больше чем на 2.5 балла.
 *
 * Здесь строки складываются в итог ровно: остаток от округления шагов —
 * отдельная строка, а не молчаливая потеря.
 */

import type { ScoreAdjustment, ScorePart } from '../../types';

/** Подписи слагаемых универсального скорера. Порядок = порядок вывода. */
const PART_LABELS: Record<string, string> = {
  base: 'scorePart.base',
  actives: 'scorePart.actives',
  support: 'scorePart.support',
  barrier: 'scorePart.barrier',
  mildSystem: 'scorePart.mildSystem',
  uv: 'scorePart.uv',
  gentle: 'scorePart.gentle',
  irritants: 'scorePart.irritants',
  unknown: 'scorePart.unknown',
  uvPenalty: 'scorePart.uvPenalty',
  bonusCompression: 'scorePart.bonusCompression',
};

/** Ключ, которого нет в PART_LABELS: не теряем, а показываем отдельной строкой. */
const OTHER_LABEL = 'scorePart.other';

/**
 * Подписи шагов пост-обработки. Роутер обязан брать строки отсюда, а не
 * писать ключи руками: тогда тест проверит присутствие каждого ключа в ru и en
 * (t() возвращает сам ключ при опечатке — пользователь увидел бы «scorePart.x»). */
export const SCORE_ADJUSTMENT_LABELS = {
  carcinogenCap: 'scorePart.carcinogenCap',
  restrictedCap: 'scorePart.restrictedCap',
  // Живая проверка 19.10.2026: потолок за запрещённое вещество физически срабатывал,
  // а в разборе балла подписывался общим «максимум 9,5 из 10» — человек видел
  // «−3.6» без причины. Подпись обязана называть причину.
  prohibitedCap: 'scorePart.prohibitedCap',
  regionalBanCap: 'scorePart.regionalBanCap',
  categoryFitCap: 'scorePart.categoryFitCap',
  ceiling: 'scorePart.ceiling',
  washOff: 'scorePart.washOff',
  typeSafetyCap: 'scorePart.typeSafetyCap',
  // Заявленное назначение не подтверждено составом: отличной (9–10) такая
  // формула быть не может, и потолок обязан называть свою причину.
  claimCap: 'scorePart.claimCap',
  // Шаги локальной (offline/каталожной) ветки.
  conflicts: 'scorePart.conflicts',
  synergies: 'scorePart.synergies',
  coverage: 'scorePart.activeCoverage',
  evidence: 'scorePart.evidenceCap',
  rounding: 'scorePart.rounding',
  unaccounted: 'scorePart.unaccounted',
} as const;

/** Все подписи, которые могут попасть в UI, — для теста полноты переводов. */
export function allScorePartLabelKeys(): string[] {
  return [...Object.values(PART_LABELS), OTHER_LABEL, ...Object.values(SCORE_ADJUSTMENT_LABELS)];
}

/**
 * Собирает строки разбора.
 *
 * @param parts      parts из UniversalScoreBreakdown (100-балльный масштаб)
 * @param adjustments шаги пост-обработки: потолки, wash-off, потолок по
 *                    доказательности (100-балльный масштаб)
 * @param headline    итог по 10-балльной шкале — ровно то число, что видит
 *                    пользователь; строки обязаны дать в сумме его
 */
export function buildScoreParts(
  parts: Record<string, number>,
  adjustments: ScoreAdjustment[],
  headline: number,
): ScorePart[] {
  // Все вычисления в десятых долях балла: 100-балльный масштаб = десятки
  // пунктов показа, поэтому перевод без потерь точности.
  const rows: Array<{ id: string; labelKey: string; tenths: number }> = [];

  for (const [id, value] of Object.entries(parts)) {
    const tenths = Math.round(value);
    if (tenths === 0) continue;
    rows.push({ id, labelKey: PART_LABELS[id] ?? OTHER_LABEL, tenths });
  }
  for (const adj of adjustments) {
    const tenths = Math.round(adj.delta);
    if (tenths === 0) continue;
    rows.push({ id: adj.id, labelKey: adj.labelKey, tenths });
  }

  const target = Math.round(headline * 10);
  const residual = target - rows.reduce((sum, r) => sum + r.tenths, 0);
  // Итог показывается целым числом из 10, поэтому собственные округления дают
  // не больше ±0.5 балла. Больший остаток значит, что в цепочке есть шаг, о
  // котором мы не знаем; молча прятать его в «округление» нельзя.
  const unaccounted = Math.abs(residual) >= 6;
  rows.push({
    id: unaccounted ? 'unaccounted' : 'rounding',
    labelKey: unaccounted ? SCORE_ADJUSTMENT_LABELS.unaccounted : SCORE_ADJUSTMENT_LABELS.rounding,
    tenths: residual,
  });

  rows.sort((a, b) => b.tenths - a.tenths || a.id.localeCompare(b.id));
  return rows
    .filter((r) => r.tenths !== 0)
    .map((r) => ({ id: r.id, labelKey: r.labelKey, points: r.tenths / 10 }));
}
