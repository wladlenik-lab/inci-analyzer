import { describe, it, expect } from 'vitest';
import { computeIngredientFrequency } from './mine-ingredient-frequency';

describe('computeIngredientFrequency (Волна 1)', () => {
  it('агрегирует частоту, взвешенную популярность и категории; детерминированно сортирует', () => {
    const rows = computeIngredientFrequency([
      { ci: ['water', 'glycerin'], pop: 10, c: ['serum'] },
      { ci: ['water', 'niacinamide'], pop: 5, c: ['toner'] },
      { ci: ['Water', 'glycerin'], pop: 1, c: ['cream'] },
    ]);

    const water = rows.find((r) => r.name === 'water');
    expect(water?.count).toBe(3);
    expect(water?.weightedPop).toBe(16);
    expect(water?.categories).toEqual(['cream', 'serum', 'toner']);

    const glycerin = rows.find((r) => r.name === 'glycerin');
    expect(glycerin?.count).toBe(2);

    // Сортировка по убыванию частоты: water (3) первый.
    expect(rows[0].name).toBe('water');
  });

  it('нормализует регистр и дедуплицирует в пределах одного продукта', () => {
    const rows = computeIngredientFrequency([
      { ci: ['Glycerin', 'glycerin', 'GLYCERIN'], pop: 2, c: [] },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('glycerin');
    expect(rows[0].count).toBe(1);
  });

  it('игнорирует пустые и слишком короткие токены', () => {
    const rows = computeIngredientFrequency([{ ci: ['', 'x', '  ', 'glycerin'], pop: 1, c: [] }]);
    expect(rows.map((r) => r.name)).toEqual(['glycerin']);
  });

  it('не считает текст ограничения ингредиентом', () => {
    // Реальная находка аудита покрытия 16.10.2026: OBF отдаёт выдержку из Annex
    // III как «название вещества», и без фильтра она попадала бы в кураторский
    // список «пополнить реестр» как выдуманное имя.
    const leak =
      'furocoumarines (e.g. trioxysalen (inn), 8-methoxypsoralen) except for normal content in natural essences used. \r\nin sun protection and in bronzing products, furocoumarines shall be below 1 mg/kg';
    const rows = computeIngredientFrequency([{ ci: ['glycerin', leak], pop: 3, c: ['cream'] }]);
    expect(rows.map((r) => r.name)).toEqual(['glycerin']);
  });

  it('детерминирован: одинаковый вход → идентичный выход (стабильный тай-брейк по имени)', () => {
    const products = [
      { ci: ['beta', 'alpha'], pop: 1, c: [] },
      { ci: ['alpha', 'beta'], pop: 1, c: [] },
    ];
    const first = computeIngredientFrequency(products);
    const second = computeIngredientFrequency(products);
    expect(first).toEqual(second);
    // alpha и beta имеют равные count/weightedPop → тай-брейк по имени: 'alpha' первый.
    expect(first.map((r) => r.name)).toEqual(['alpha', 'beta']);
  });
});
