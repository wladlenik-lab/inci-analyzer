import { describe, expect, it } from 'vitest';
import {
  buildHairVerdict,
  createHairScenario,
  createHairVerdictList,
  pickHairVerdictCopy,
  selectHairVerdictScenario,
} from './hairVerdictBuilder';

describe('hairVerdictBuilder', () => {
  it('selects the first matching scenario', () => {
    const scenario = selectHairVerdictScenario(
      [
        createHairScenario(false, { category: 'ignored', oneLiner: 'ignored' }),
        createHairScenario(true, { category: 'repair', oneLiner: 'first match' }),
        createHairScenario(true, { category: 'moisture', oneLiner: 'second match' }),
      ],
      { category: 'fallback', oneLiner: 'fallback' },
    );

    expect(scenario).toEqual({
      category: 'repair',
      oneLiner: 'first match',
    });
  });

  it('falls back when no scenario matches', () => {
    const scenario = selectHairVerdictScenario(
      [createHairScenario(false, { category: 'repair', oneLiner: 'unused' })],
      { category: 'fallback', oneLiner: 'fallback one-liner' },
    );

    expect(scenario).toEqual({
      category: 'fallback',
      oneLiner: 'fallback one-liner',
    });
  });

  it('deduplicates and trims details, bestFor and avoidIf', () => {
    const verdict = buildHairVerdict({
      scenario: { category: 'repair', oneLiner: 'protein-led' },
      parts: [
        '  2 протеина дают repair-направление.  ',
        '',
        '2 протеина дают repair-направление.',
        'Есть риск перегруза.',
        undefined,
      ],
      fallbackDetailedExplanation: 'fallback text',
      bestFor: [' Поврежденные волосы ', 'Поврежденные волосы', false, 'Высокая пористость'],
      avoidIf: [' Тонкие волосы ', undefined, 'Тонкие волосы', 'Низкая пористость'],
    });

    expect(verdict.detailedExplanation).toBe(
      '2 протеина дают repair-направление. Есть риск перегруза.',
    );
    expect(verdict.bestFor).toEqual(['Поврежденные волосы', 'Высокая пористость']);
    expect(verdict.avoidIf).toEqual(['Тонкие волосы', 'Низкая пористость']);
  });

  it('uses fallback explanation, suffix and default bestFor when details are empty', () => {
    const verdict = buildHairVerdict({
      scenario: { category: 'maintenance', oneLiner: 'weekly care' },
      parts: [undefined, '', false],
      fallbackDetailedExplanation: 'Базовый поддерживающий уход.',
      detailSuffix: 'Использовать 1-2 раза в неделю.',
      bestFor: [],
      avoidIf: [],
      defaultBestFor: ['Все типы волос'],
    });

    expect(verdict.detailedExplanation).toBe(
      'Базовый поддерживающий уход. Использовать 1-2 раза в неделю.',
    );
    expect(verdict.bestFor).toEqual(['Все типы волос']);
    expect(verdict.avoidIf).toEqual([]);
  });

  it('builds verdict lists with add and addWhen', () => {
    const parts = createHairVerdictList('  Базовый уход.  ')
      .addWhen(false, 'ignored')
      .addWhen(true, 'Есть увлажнение.')
      .add(undefined, 'Базовый уход.');
    const bestFor = createHairVerdictList('Сухая длина').addWhen(
      true,
      'Сухая длина',
      'Ежедневный уход',
    );
    const avoidIf = createHairVerdictList().addWhen(true, 'Тонкие волосы');

    const verdict = buildHairVerdict({
      scenario: { category: 'moisture', oneLiner: 'hydration support' },
      parts: parts.toArray(),
      fallbackDetailedExplanation: 'fallback',
      bestFor: bestFor.toArray(),
      avoidIf: avoidIf.toArray(),
    });

    expect(verdict.detailedExplanation).toBe('Базовый уход. Есть увлажнение.');
    expect(verdict.bestFor).toEqual(['Сухая длина', 'Ежедневный уход']);
    expect(verdict.avoidIf).toEqual(['Тонкие волосы']);
  });

  it('picks verdict copy by condition', () => {
    expect(
      pickHairVerdictCopy(
        true,
        { category: 'supported', oneLiner: 'strong support' },
        { category: 'limited', oneLiner: 'limited support' },
      ),
    ).toEqual({
      category: 'supported',
      oneLiner: 'strong support',
    });

    expect(
      pickHairVerdictCopy(
        false,
        { category: 'supported', oneLiner: 'strong support' },
        { category: 'limited', oneLiner: 'limited support' },
      ),
    ).toEqual({
      category: 'limited',
      oneLiner: 'limited support',
    });
  });
});
