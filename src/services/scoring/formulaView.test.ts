import { beforeAll, describe, expect, it } from 'vitest';
import type { UserProfile } from '../../types';
import { analyzeCatalogProduct } from '../match/catalogAnalysis';
import { loadProductDb } from '../match/productDb';
import { formulaView } from './formulaView';
import { evaluatePersonalFit } from './personalFit';

const base = {
  language: 'ru',
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
  personalized: true,
} as unknown as UserProfile;
const people: Array<[string, UserProfile]> = [
  ['беременность', { ...base, pregnancy: true }],
  ['чувствительная кожа', { ...base, sensitivity: 'high' }],
];

describe('балл состава не зависит от того, кто смотрит', () => {
  let ids: string[] = [];
  beforeAll(async () => {
    const { products } = await loadProductDb();
    ids = products.filter((_, i) => i % 40 === 2).map((p) => p.i);
  });

  it.each(people)('%s: балл формулы тот же, а снижение ушло в ответ', async (_, profile) => {
    let lowered = 0;
    for (const id of ids) {
      const plain = await analyzeCatalogProduct(id, base);
      const own = await analyzeCatalogProduct(id, profile);
      const shown = formulaView(own!.analysis);
      expect(shown.overallScore, id).toBe(plain!.analysis.overallScore);
      expect(shown.scoreParts, id).toEqual(plain!.analysis.scoreParts);
      if (own!.analysis.formula) {
        lowered++;
        const fit = evaluatePersonalFit(own!.analysis, profile, 'ru', true);
        expect(fit.status, id).not.toBe('good');
      }
    }
    expect(lowered).toBeGreaterThan(0);
  });
});
