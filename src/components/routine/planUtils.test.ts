import { describe, it, expect } from 'vitest';
import { localizePlanParams, type TranslateFn } from './planUtils';

// RU mentor copy: «раз/раза/раз».
const ruT: TranslateFn = (key) => {
  const map: Record<string, string> = {
    'cosmeticBag.mentor.timesWord.one': 'раз',
    'cosmeticBag.mentor.timesWord.few': 'раза',
    'cosmeticBag.mentor.timesWord.many': 'раз',
  };
  return map[key] ?? key; // miss → returns the key (mirrors real t())
};

describe('localizePlanParams — timesWord pluralization', () => {
  it('declines «раз/раза/раз» by the Russian rule', () => {
    expect(localizePlanParams(ruT, { timesPerWeek: 1 })?.timesWord).toBe('раз');
    expect(localizePlanParams(ruT, { timesPerWeek: 2 })?.timesWord).toBe('раза');
    expect(localizePlanParams(ruT, { timesPerWeek: 4 })?.timesWord).toBe('раза');
    expect(localizePlanParams(ruT, { timesPerWeek: 5 })?.timesWord).toBe('раз');
    expect(localizePlanParams(ruT, { timesPerWeek: 11 })?.timesWord).toBe('раз');
    expect(localizePlanParams(ruT, { timesPerWeek: 22 })?.timesWord).toBe('раза');
  });

  it('does not inject a raw key when the translation is missing', () => {
    const missT: TranslateFn = (key) => key;
    const out = localizePlanParams(missT, { timesPerWeek: 3 });
    expect(out?.timesWord).toBeUndefined();
  });

  it('leaves params without timesPerWeek untouched', () => {
    expect(localizePlanParams(ruT, { product: 'X' })?.timesWord).toBeUndefined();
  });
});
