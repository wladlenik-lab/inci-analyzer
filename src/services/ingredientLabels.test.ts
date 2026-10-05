import { describe, it, expect } from 'vitest';
import {
  detectLang,
  resolveLang,
  labels,
  categoryLabel,
  functionLabel,
  concernLabel,
  concernOrFunctionLabel,
  productTypeLabel,
  RATING_EMOJI,
} from './ingredientLabels';

describe('detectLang', () => {
  it('returns the fallback for empty text', () => {
    expect(detectLang('')).toBe('ru');
    expect(detectLang('', 'en')).toBe('en');
  });

  it('detects Cyrillic text as ru', () => {
    expect(detectLang('что такое ретинол')).toBe('ru');
  });

  it('detects Latin text as en', () => {
    expect(detectLang('what is retinol')).toBe('en');
  });

  it('returns the fallback when there are no letters (digits/punctuation only)', () => {
    expect(detectLang('123 !?*', 'en')).toBe('en');
    expect(detectLang('50% +')).toBe('ru');
  });

  it('resolves a tie toward ru (cyr >= lat)', () => {
    expect(detectLang('ab вг')).toBe('ru'); // 2 latin, 2 cyrillic → tie → ru
  });

  it('picks the dominant script in mixed text', () => {
    expect(detectLang('hello мир')).toBe('en'); // 5 latin > 3 cyrillic
    expect(detectLang('привет world')).toBe('ru'); // 6 cyrillic > 5 latin
  });
});

describe('resolveLang', () => {
  it('honors an explicit profile language over detection', () => {
    expect(resolveLang('en', 'привет мир')).toBe('en');
    expect(resolveLang('ru', 'hello world')).toBe('ru');
  });

  it('falls back to detectLang for undefined or invalid profile language', () => {
    expect(resolveLang(undefined, 'hello world')).toBe('en');
    expect(resolveLang('fr', 'привет мир')).toBe('ru');
  });
});

describe('labels', () => {
  it('returns the RU set for lang=ru and the EN set for lang=en', () => {
    expect(labels('ru').functions).toBe('Функции');
    expect(labels('en').functions).toBe('Functions');
  });

  it('RU and EN label sets expose identical keys (parity)', () => {
    expect(Object.keys(labels('ru')).sort()).toEqual(Object.keys(labels('en')).sort());
  });

  it('builder labels interpolate values in both languages', () => {
    expect(labels('en').comedogenicScore(3)).toBe('Comedogenicity: 3/5');
    expect(labels('ru').comedogenicScore(3)).toContain('3/5');
    expect(labels('en').typically('5%')).toBe('(typically 5%)');
    expect(labels('ru').compatibilityAB('A', 'B')).toContain('A + B');
    expect(labels('en').summary(1, 2, 3)).toContain('1 good, 2 questionable, 3 problematic');
  });
});

describe('LabelSet integrity', () => {
  it('every builder label returns a non-empty string in BOTH languages', () => {
    const ru = labels('ru') as unknown as Record<string, unknown>;
    const en = labels('en') as unknown as Record<string, unknown>;
    const sample: unknown[] = ['X', 'Y', 3, true];
    const builders = Object.entries(ru).filter(([, v]) => typeof v === 'function');
    expect(builders.length).toBeGreaterThan(20); // sanity: the set exposes many builders
    for (const [key, val] of builders) {
      const fn = val as (...a: unknown[]) => unknown;
      const args = sample.slice(0, fn.length);
      const ruOut = fn(...args);
      const enOut = (en[key] as (...a: unknown[]) => unknown)(...args);
      expect(typeof ruOut, `ru.${key}`).toBe('string');
      expect((ruOut as string).length, `ru.${key} is empty`).toBeGreaterThan(0);
      expect(typeof enOut, `en.${key}`).toBe('string');
      expect((enOut as string).length, `en.${key} is empty`).toBeGreaterThan(0);
    }
  });
});

describe('categoryLabel', () => {
  it('maps known category keys per language', () => {
    expect(categoryLabel('ru', 'humectant')).toBe('увлажнитель');
    expect(categoryLabel('en', 'humectant')).toBe('humectant');
    expect(categoryLabel('ru', 'uv_filter')).toBe('УФ-фильтр');
    expect(categoryLabel('en', 'uv_filter')).toBe('UV filter');
  });

  it('humanizes unknown keys (underscores → spaces)', () => {
    expect(categoryLabel('en', 'some_new_cat')).toBe('some new cat');
  });
});

describe('functionLabel', () => {
  it('maps known function keys per language', () => {
    expect(functionLabel('ru', 'barrier_repair')).toBe('восстановление барьера');
    expect(functionLabel('en', 'anti_aging')).toBe('anti-aging');
  });

  it('humanizes unknown function keys', () => {
    expect(functionLabel('en', 'unknown_fn_key')).toBe('unknown fn key');
  });
});

describe('concernLabel', () => {
  it('maps known concern keys per language', () => {
    expect(concernLabel('ru', 'oily')).toBe('жирная кожа');
    expect(concernLabel('en', 'dark spots')).toBe('dark spots');
  });

  it('humanizes unknown concern keys', () => {
    expect(concernLabel('en', 'some_concern')).toBe('some concern');
  });
});

describe('productTypeLabel', () => {
  it('maps known product-type keys per language', () => {
    expect(productTypeLabel('ru', 'serum')).toBe('сыворотка');
    expect(productTypeLabel('en', 'sunscreen')).toBe('sunscreen');
  });

  it('returns the raw key (not humanized) when unknown', () => {
    expect(productTypeLabel('en', 'unknown_type')).toBe('unknown_type');
  });
});

describe('RATING_EMOJI', () => {
  it('maps ratings to their emoji', () => {
    expect(RATING_EMOJI.good).toBe('✅');
    expect(RATING_EMOJI.warning).toBe('⚠️');
    expect(RATING_EMOJI.bad).toBe('🔴');
    expect(RATING_EMOJI.unknown).toBe('❓');
  });
});

describe('concernOrFunctionLabel (bestFor/avoidIf chips)', () => {
  it('resolves concern tokens in RU and EN', () => {
    expect(concernOrFunctionLabel('ru', 'acne')).toBe('акне');
    expect(concernOrFunctionLabel('en', 'sensitive')).toBe('sensitive skin');
  });
  it('falls back to the function map for function-keyed tokens (barrier_repair)', () => {
    expect(concernOrFunctionLabel('ru', 'barrier_repair')).toBe('восстановление барьера');
    expect(concernOrFunctionLabel('en', 'barrier_repair')).toBe('barrier repair');
  });
  it('never leaks the raw snake_case key for a known token', () => {
    for (const key of ['hyperpigmentation', 'aging', 'sebum_control', 'growth_stimulation']) {
      expect(concernOrFunctionLabel('ru', key)).not.toBe(key);
      expect(concernOrFunctionLabel('ru', key)).not.toContain('_');
    }
  });
  it('humanizes truly unknown tokens instead of showing raw underscores', () => {
    expect(concernOrFunctionLabel('en', 'some_new_thing')).toBe('some new thing');
  });
});
