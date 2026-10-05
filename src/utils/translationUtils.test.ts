/**
 * translationUtils Tests — pure localization/normalization helpers shared by
 * ResultScreen, History and the Cosmetic Bag. No mocks needed: the translate
 * function `t` is passed in, mirroring the real i18n contract (returns the key
 * itself on a miss).
 */

import { describe, it, expect } from 'vitest';
import {
  normalizeBagProductType,
  formatAnalysesCount,
  formatWeeklyPlanProductName,
  getProductTypeLabel,
  resolveTranslationKey,
} from './translationUtils';

/** A t() that returns the key on miss (mirrors src/i18n.ts behavior). */
function makeT(map: Record<string, string>) {
  return (key: string): unknown => map[key] ?? key;
}

describe('normalizeBagProductType', () => {
  it.each([
    'cleanser',
    'toner',
    'serum',
    'cream',
    'mask',
    'spf',
    'essence',
    'ampoule',
    'eye_cream',
    'shampoo',
    'conditioner',
    'hair_mask',
    'hair_oil',
    'hair_serum',
    'leave_in',
    'scalp_care',
    'hair_spf',
    'styling',
    'scalp_scrub',
    'pads',
    'other',
  ])('passes through a canonical type: %s', (type) => {
    expect(normalizeBagProductType(type)).toBe(type);
  });

  it('maps aliases to canonical types', () => {
    expect(normalizeBagProductType('eye-cream')).toBe('eye_cream');
    expect(normalizeBagProductType('face-wash')).toBe('cleanser');
    expect(normalizeBagProductType('moisturizer')).toBe('cream');
    expect(normalizeBagProductType('retinol')).toBe('serum');
    expect(normalizeBagProductType('spot_treatment')).toBe('serum');
    expect(normalizeBagProductType('exfoliant')).toBe('toner');
    expect(normalizeBagProductType('face_oil')).toBe('other');
  });

  it('falls back to "other" for unknown or empty values', () => {
    expect(normalizeBagProductType('')).toBe('other');
    expect(normalizeBagProductType('zzz-unknown')).toBe('other');
  });
});

describe('formatAnalysesCount', () => {
  it('uses English singular/plural', () => {
    expect(formatAnalysesCount(1, 'en')).toBe('1 analysis');
    expect(formatAnalysesCount(2, 'en')).toBe('2 analyses');
    expect(formatAnalysesCount(0, 'en')).toBe('0 analyses');
  });

  it('uses the correct Russian plural form (one/few/many)', () => {
    expect(formatAnalysesCount(1, 'ru')).toBe('1 анализ'); // mod10 = 1
    expect(formatAnalysesCount(2, 'ru')).toBe('2 анализа'); // mod10 = 2..4
    expect(formatAnalysesCount(5, 'ru')).toBe('5 анализов'); // mod10 = 5..9/0
    expect(formatAnalysesCount(11, 'ru')).toBe('11 анализов'); // mod100 = 11..14 → many
    expect(formatAnalysesCount(14, 'ru')).toBe('14 анализов');
    expect(formatAnalysesCount(21, 'ru')).toBe('21 анализ');
    expect(formatAnalysesCount(22, 'ru')).toBe('22 анализа');
    expect(formatAnalysesCount(25, 'ru')).toBe('25 анализов');
    expect(formatAnalysesCount(100, 'ru')).toBe('100 анализов');
    expect(formatAnalysesCount(101, 'ru')).toBe('101 анализ');
    expect(formatAnalysesCount(111, 'ru')).toBe('111 анализов'); // mod100 = 11 → many
  });
});

describe('formatWeeklyPlanProductName', () => {
  it('returns the name unchanged when the suffix is empty or whitespace', () => {
    expect(formatWeeklyPlanProductName('Serum', '')).toBe('Serum');
    expect(formatWeeklyPlanProductName('Serum', '   ')).toBe('Serum');
  });

  it('strips the placeholder suffix and trims', () => {
    expect(formatWeeklyPlanProductName('Serum (placeholder)', '(placeholder)')).toBe('Serum');
  });

  it('falls back to the original name when stripping would empty it', () => {
    expect(formatWeeklyPlanProductName('(placeholder)', '(placeholder)')).toBe('(placeholder)');
  });
});

describe('getProductTypeLabel', () => {
  it('returns the cosmetic-bag label when present', () => {
    const t = makeT({ 'cosmeticBag.productType.serum': 'Сыворотка' });
    expect(getProductTypeLabel(t, 'serum')).toBe('Сыворотка');
  });

  it('falls back to the category title when the bag label misses', () => {
    const t = makeT({ 'categories.serum.title': 'Serum category' });
    expect(getProductTypeLabel(t, 'serum')).toBe('Serum category');
  });

  it('returns the raw type when both lookups miss', () => {
    expect(getProductTypeLabel(makeT({}), 'serum')).toBe('serum');
  });

  it('ignores a non-string bag label and falls through to the category', () => {
    const t = (key: string): unknown => {
      if (key === 'cosmeticBag.productType.serum') return { nested: true };
      if (key === 'categories.serum.title') return 'Cat';
      return key;
    };
    expect(getProductTypeLabel(t, 'serum')).toBe('Cat');
  });
});

describe('resolveTranslationKey', () => {
  it('returns an empty string for an empty key', () => {
    expect(resolveTranslationKey(makeT({}), '')).toBe('');
  });

  it('resolves a standard key that translates', () => {
    expect(resolveTranslationKey(makeT({ 'some.key': 'Значение' }), 'some.key')).toBe('Значение');
  });

  it('falls back to the cosmeticBag. prefix when the bare key misses', () => {
    expect(resolveTranslationKey(makeT({ 'cosmeticBag.title': 'Косметичка' }), 'title')).toBe(
      'Косметичка',
    );
  });

  it('returns the key when neither bare nor prefixed resolves', () => {
    expect(resolveTranslationKey(makeT({}), 'missing.key')).toBe('missing.key');
  });

  it('does not double-prefix a key already starting with cosmeticBag.', () => {
    expect(resolveTranslationKey(makeT({}), 'cosmeticBag.missing')).toBe('cosmeticBag.missing');
  });

  it('substitutes {{concern}}/{{missing}} for concernMissingTip keys', () => {
    const t = makeT({
      'cosmeticBag.concernMissingTip': 'Нет {{concern}} — замени на {{missing}}',
    });
    expect(resolveTranslationKey(t, 'cosmeticBag.concernMissingTip:acne:salicylic')).toBe(
      'Нет acne — замени на salicylic',
    );
  });

  it('substitutes {{count}}/{{items}} for other parameterized keys', () => {
    const t = makeT({ 'cosmeticBag.summary': 'Всего {{count}} ({{items}})' });
    expect(resolveTranslationKey(t, 'cosmeticBag.summary:5')).toBe('Всего 5 (5)');
  });

  it('tries the cosmeticBag. prefix for a parameterized base key that misses', () => {
    const t = makeT({ 'cosmeticBag.tip': 'Совет: {{count}}' });
    expect(resolveTranslationKey(t, 'tip:3')).toBe('Совет: 3');
  });

  it('parameterized key whose base and prefix both miss returns the ORIGINAL key (no fabricated prefix leak)', () => {
    // baseKey 'a' misses → 'cosmeticBag.a' also misses → not resolved → fall through →
    // return the original 'a:b' (consistent with the standard miss contract), NOT 'cosmeticBag.a'.
    expect(resolveTranslationKey(makeT({}), 'a:b')).toBe('a:b');
  });

  it('parameterized cosmeticBag.* key that misses returns the original key', () => {
    expect(resolveTranslationKey(makeT({}), 'cosmeticBag.nope:x')).toBe('cosmeticBag.nope:x');
  });
});
