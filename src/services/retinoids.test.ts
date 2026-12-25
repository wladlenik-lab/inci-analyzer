import { describe, it, expect } from 'vitest';
import {
  isPregnancyCautionIngredient,
  isPregnancyUnsafeIngredient,
  isRetinoidName,
} from './retinoids';

describe('retinoids & pregnancy classification', () => {
  it('marks pure D4 (Cyclotetrasiloxane), retinoids, and hydroquinone as pregnancy unsafe', () => {
    expect(isPregnancyUnsafeIngredient('Cyclotetrasiloxane')).toBe(true);
    expect(isPregnancyUnsafeIngredient('Retinol')).toBe(true);
    expect(isPregnancyUnsafeIngredient('Hydroquinone')).toBe(true);
    expect(isRetinoidName('Retinyl Palmitate')).toBe(true);
  });

  it('marks Cyclomethicone as pregnancy caution (NOT unsafe), even with stale dbEntry', () => {
    expect(isPregnancyUnsafeIngredient('Cyclomethicone')).toBe(false);
    expect(isPregnancyCautionIngredient('Cyclomethicone')).toBe(true);
    expect(isPregnancyUnsafeIngredient('Cyclomethicone', { pregnancySafe: false })).toBe(false);
    expect(isPregnancyCautionIngredient('Cyclomethicone', { pregnancySafe: false })).toBe(true);
  });

  it('keeps D5/D6 and purged false positives (Acetic Acid, Melia Leaf, Laurus Leaf) pregnancy safe', () => {
    for (const safeName of [
      'Cyclopentasiloxane',
      'Cyclohexasiloxane',
      'Acetic Acid',
      'Melia Azadirachta Leaf Extract',
      'Laurus Nobilis Leaf Extract',
      'Laurus Nobilis Leaf Oil',
    ]) {
      expect(isPregnancyUnsafeIngredient(safeName, { pregnancySafe: true }), safeName).toBe(false);
      expect(isPregnancyCautionIngredient(safeName, { pregnancySafe: true }), safeName).toBe(false);
    }
  });
});
