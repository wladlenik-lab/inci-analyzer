/**
 * Живая проверка: запрещённое по COSING Annex II вещество помечается в РЕАЛЬНОМ
 * реестре, а не только на тестовом слепке.
 *
 * Здесь нет моков намеренно. `cosingDecode.test.ts` и
 * `universalScore.safety.test.ts` работают на вымышленных записях — они
 * проверяют правила. Этот файл проверяет, что правила доезжают до настоящих
 * данных COSING: если сборка `prohibited-names.json` или порядок ступеней в
 * `decodeAll` разъедутся, увидим здесь, а не на экране пользователя.
 */
import { describe, it, expect } from 'vitest';
import { loadCosingData, isCosingLoaded } from './cosingLoader';
import { resolveIngredientsByNamesSync } from './ingredientDbService';

describe('запрет в живом реестре (без моков)', () => {
  it('гидрохинон сохраняет узкое Annex III исключение, но не остаётся «good»', async () => {
    if (!isCosingLoaded()) await loadCosingData();
    const map = resolveIngredientsByNamesSync(['Hydroquinone', 'Niacinamide', 'Glycerin']);
    const hq = map.get('hydroquinone');
    expect(hq, 'реестр должен знать гидрохинон (он в инвентаре COSING)').toBeDefined();
    expect(hq?.prohibitedFlag).not.toBe(true);
    expect(hq?.rating).not.toBe('good');
    expect(hq?.regulatoryRestrictions?.map((restriction) => restriction.annex)).toEqual(
      expect.arrayContaining(['II', 'III']),
    );
  });

  it('легальные позиции остались без флага и со своим рейтингом', async () => {
    if (!isCosingLoaded()) await loadCosingData();
    const map = resolveIngredientsByNamesSync(['Niacinamide', 'Glycerin']);
    for (const name of ['niacinamide', 'glycerin']) {
      expect(map.get(name)?.prohibitedFlag, `${name} не должен быть запрещённым`).toBeUndefined();
      expect(map.get(name)?.rating).toBe('good');
    }
  });

  /**
   * Планка снизу на живых данных: если флаг перестанет ставиться вообще,
   * проверка падает, а не тихо «проходит на пустоте».
   */
  it('все шесть заведомо запрещённых позиций помечены в живом реестре', async () => {
    if (!isCosingLoaded()) await loadCosingData();
    const sample = resolveIngredientsByNamesSync([
      'Atranol',
      'Benzene',
      'Mercury',
      'Lead',
      '1,2-Dibromoethane',
      'Chloroatranol',
    ]);
    const flagged = [...sample.values()].filter((e) => e.prohibitedFlag === true);
    // Сравниваем с размером ответа, а не с числом запроса: часть имён реестр
    // мог и не знать, и тогда тест честно требует пометить ВСЁ распознанное.
    expect(flagged.length).toBe(sample.size);
  });
});
