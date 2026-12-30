import type { AnalysisResult } from '../../types';

/**
 * Разбор с баллом самой формулы. Берите его там, где рядом есть «Подходит мне?»:
 * иначе беременность снизит балл состава и второй раз прозвучит в ответе. Без такого
 * ответа рядом показывайте обычный `overallScore`, он осторожнее.
 */
export const formulaView = <T extends AnalysisResult | null | undefined>(analysis: T): T =>
  analysis?.formula ? { ...analysis, ...analysis.formula } : analysis;
