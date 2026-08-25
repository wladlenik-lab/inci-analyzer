/**
 * Programmatic RU/EN parity checks for the tip pools in src/i18n.ts:
 * - home tips arrays (top-level `tips`) must have equal length and pairwise
 *   non-empty entries;
 * - contextual pools (`tipsContext`) must share the same keys and pool sizes.
 */
import { describe, it, expect } from 'vitest';
import { translations } from './i18n';

const ru = translations.ru as any;
const en = translations.en as any;

function expectArrayParity(ruArr: string[], enArr: string[], label: string) {
  expect(Array.isArray(ruArr), `${label}: RU must be an array`).toBe(true);
  expect(Array.isArray(enArr), `${label}: EN must be an array`).toBe(true);
  expect(ruArr.length, `${label}: RU/EN length mismatch (${ruArr.length} vs ${enArr.length})`).toBe(
    enArr.length,
  );
  for (let i = 0; i < ruArr.length; i += 1) {
    expect(
      typeof ruArr[i] === 'string' && ruArr[i].trim().length > 0,
      `${label} #${i} RU is empty`,
    ).toBe(true);
    expect(
      typeof enArr[i] === 'string' && enArr[i].trim().length > 0,
      `${label} #${i} EN is empty`,
    ).toBe(true);
  }
}

describe('home tips RU/EN parity', () => {
  it('has at least 80 tips per language', () => {
    expect(ru.tips.length).toBeGreaterThanOrEqual(80);
    expect(en.tips.length).toBeGreaterThanOrEqual(80);
  });

  it('has pairwise non-empty RU/EN entries with equal length', () => {
    expectArrayParity(ru.tips, en.tips, 'tips');
  });

  it('has no duplicate tips within a language', () => {
    expect(new Set(ru.tips).size).toBe(ru.tips.length);
    expect(new Set(en.tips).size).toBe(en.tips.length);
  });
});

describe('tipsContext RU/EN parity', () => {
  it('has identical pool keys', () => {
    expect(Object.keys(ru.tipsContext).sort()).toEqual(Object.keys(en.tipsContext).sort());
    expect(Object.keys(ru.tipsContext.byGoal).sort()).toEqual(
      Object.keys(en.tipsContext.byGoal).sort(),
    );
    expect(Object.keys(ru.tipsContext.bySkinType).sort()).toEqual(
      Object.keys(en.tipsContext.bySkinType).sort(),
    );
    expect(Object.keys(ru.tipsContext.byFocus).sort()).toEqual(
      Object.keys(en.tipsContext.byFocus).sort(),
    );
    expect(Object.keys(ru.tipsContext.byProductType).sort()).toEqual(
      Object.keys(en.tipsContext.byProductType).sort(),
    );
  });

  it('has parity for every byGoal pool', () => {
    for (const goal of Object.keys(ru.tipsContext.byGoal)) {
      expectArrayParity(
        ru.tipsContext.byGoal[goal],
        en.tipsContext.byGoal[goal],
        `tipsContext.byGoal.${goal}`,
      );
      expect(ru.tipsContext.byGoal[goal].length).toBeGreaterThanOrEqual(2);
    }
  });

  it('has parity for every bySkinType pool', () => {
    for (const skinType of Object.keys(ru.tipsContext.bySkinType)) {
      expectArrayParity(
        ru.tipsContext.bySkinType[skinType],
        en.tipsContext.bySkinType[skinType],
        `tipsContext.bySkinType.${skinType}`,
      );
    }
  });

  it('has non-empty byFocus tips for every focus mode', () => {
    for (const focus of Object.keys(ru.tipsContext.byFocus)) {
      expect(
        typeof ru.tipsContext.byFocus[focus] === 'string' &&
          ru.tipsContext.byFocus[focus].trim().length > 0,
      ).toBe(true);
      expect(
        typeof en.tipsContext.byFocus[focus] === 'string' &&
          en.tipsContext.byFocus[focus].trim().length > 0,
      ).toBe(true);
    }
  });

  it('has non-empty byProductType tips for every product type', () => {
    for (const type of Object.keys(ru.tipsContext.byProductType)) {
      expect(
        typeof ru.tipsContext.byProductType[type] === 'string' &&
          ru.tipsContext.byProductType[type].trim().length > 0,
      ).toBe(true);
      expect(
        typeof en.tipsContext.byProductType[type] === 'string' &&
          en.tipsContext.byProductType[type].trim().length > 0,
      ).toBe(true);
    }
  });
});

describe('analysis.context RU/EN parity', () => {
  const contextKeys = [
    'pregnancyUnsafe',
    'pregnancyUnsafeRecommendation',
    'pregnancyUnknown',
    'pregnancyUnknownRecommendation',
    'allergenMatch',
    'allergenRecommendation',
  ];

  it('has non-empty RU and EN values for every analysis.context key', () => {
    for (const key of contextKeys) {
      const ruValue = ru.analysis?.context?.[key];
      const enValue = en.analysis?.context?.[key];
      expect(
        typeof ruValue === 'string' && ruValue.trim().length > 0,
        `analysis.context.${key} RU missing`,
      ).toBe(true);
      expect(
        typeof enValue === 'string' && enValue.trim().length > 0,
        `analysis.context.${key} EN missing`,
      ).toBe(true);
    }
  });

  it('templated keys keep the same placeholders in RU and EN', () => {
    expect(ru.analysis.context.pregnancyUnsafe).toContain('{{ingredients}}');
    expect(en.analysis.context.pregnancyUnsafe).toContain('{{ingredients}}');
    expect(ru.analysis.context.allergenMatch).toContain('{{ingredient}}');
    expect(en.analysis.context.allergenMatch).toContain('{{ingredient}}');
  });
});
