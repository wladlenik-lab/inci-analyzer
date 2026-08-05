/**
 * Блок 2 «один INCI → один балл»: один и тот же состав должен получать
 * ИДЕНТИЧНЫЙ overallScore независимо от типа продукта (toner/serum/cream).
 *
 * Использует реальную БД (как goldenDataset.test.ts), без моков парсера.
 */
import { describe, expect, it } from 'vitest';
import { analyzeProductWithRouter } from '../ProductAnalyzerRouter';

const CENTELLA_COMPOSITION =
  'Water, Glycerin, Butylene Glycol, Centella Asiatica Extract(30,000 ppm), 1,2-Hexanediol, Cellulose Gum, Ethylhexylglycerin';

async function analyzeAs(typeId: string) {
  const profile = { skinType: 'normal', concerns: [], allergies: [] } as any;
  return analyzeProductWithRouter({
    rawComposition: CENTELLA_COMPOSITION,
    productType: { id: typeId, title: typeId, description: '', icon: '', type: 'face' },
    profile,
  });
}

describe('Унификация скоринга: один INCI → один балл', () => {
  it('один и тот же состав даёт РАВНЫЙ overallScore как toner, serum и cream', async () => {
    const toner = await analyzeAs('toner');
    const serum = await analyzeAs('serum');
    const cream = await analyzeAs('cream');

    // Точное равенство (не диапазон): балл не должен зависеть от типа продукта.
    expect(toner.overallScore).toBe(serum.overallScore);
    expect(serum.overallScore).toBe(cream.overallScore);

    // Состав с рабочим успокаивающим активом — не «пустая вода»: балл осмысленный.
    expect(toner.overallScore).toBeGreaterThanOrEqual(5);
  });
});
