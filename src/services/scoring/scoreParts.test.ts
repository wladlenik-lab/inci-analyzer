/**
 * Разбор балла обязан складываться в показанное число.
 *
 * Отдельный модуль нужен потому, что t() при опечатке в ключе возвращает сам
 * ключ: без проверки пользователь увидел бы «scorePart.irritants» вместо
 * подписи строки.
 */
import { describe, expect, it } from 'vitest';
import { allScorePartLabelKeys, buildScoreParts, SCORE_ADJUSTMENT_LABELS } from './scoreParts';
import { translations } from '../../i18n';

const resolve = (obj: unknown, key: string) =>
  key.split('.').reduce<unknown>((acc, k) => {
    if (acc == null || typeof acc !== 'object') return undefined;
    return (acc as Record<string, unknown>)[k];
  }, obj);

const sum = (parts: { points: number }[]) =>
  Math.round(parts.reduce((a, p) => a + p.points, 0) * 10) / 10;

describe('buildScoreParts', () => {
  it('строки складываются ровно в показанный балл', () => {
    const parts = buildScoreParts(
      { base: 50, actives: 24, support: 12, irritants: -9, unknown: -3 },
      [{ id: 'washOff', labelKey: SCORE_ADJUSTMENT_LABELS.washOff, delta: -8 }],
      7,
    );
    // 50+24+12-9-3-8 = 66 → 6.6, а итог 7 → остаток 0.4 должен быть строкой.
    expect(sum(parts)).toBe(7);
    expect(parts.find((p) => p.id === 'rounding')?.points).toBeCloseTo(0.4, 1);
  });

  it('нулевые слагаемые не показываются', () => {
    const parts = buildScoreParts({ base: 50, uv: 0, gentle: 0 }, [], 5);
    expect(parts.map((p) => p.id)).toEqual(['base']);
  });

  it('положительные строки идут перед отрицательными', () => {
    const parts = buildScoreParts({ base: 50, actives: 20, irritants: -15 }, [], 5);
    const signs = parts.map((p) => Math.sign(p.points));
    expect(signs.slice(0, 2)).toEqual([1, 1]);
    expect(signs[signs.length - 1]).toBe(-1);
  });

  it('неизвестное слагаемое не теряется', () => {
    const parts = buildScoreParts({ base: 50, mystery: 5 }, [], 5);
    const row = parts.find((p) => p.id === 'mystery');
    expect(row?.labelKey).toBe('scorePart.other');
    expect(row?.points).toBe(0.5);
  });

  it('остаток ≤ 0.5 балла — обычное округление итога до целого', () => {
    const parts = buildScoreParts({ base: 50, actives: 16 }, [], 7);
    // 66 → 6.6, показываем 7: строка округления добавляет 0.4.
    expect(parts.find((p) => p.id === 'rounding')?.points).toBeCloseTo(0.4, 1);
    expect(parts.some((p) => p.id === 'unaccounted')).toBe(false);
  });

  it('расхождение больше 0.5 балла показывается строкой unaccounted, а не круглением', () => {
    const parts = buildScoreParts({ base: 50 }, [], 8);
    const row = parts.find((p) => p.id === 'unaccounted');
    expect(row?.points).toBeCloseTo(3, 1);
  });
});

describe('подписи разбора балла', () => {
  it('каждая подпись есть в ru и в en', () => {
    const keys = allScorePartLabelKeys();
    expect(keys.length).toBeGreaterThanOrEqual(20);
    const missing: string[] = [];
    for (const key of keys) {
      if (typeof resolve(translations.ru, key) !== 'string') missing.push(`ru:${key}`);
      if (typeof resolve(translations.en, key) !== 'string') missing.push(`en:${key}`);
    }
    expect(missing).toEqual([]);
  });
});
