import { describe, it, expect } from 'vitest';
import { resolveActiveGloss } from './gloss';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';

/**
 * Глосс роли ингредиента — это то, что человек читает про каждый компонент, и
 * здесь закреплены два правила, найденные живыми прокликами:
 *  • ароматический EU-аллерген не называется «активом» (15.10.2026: LINALOOL —
 *    «Актив — работает на базу формулы»);
 *  • и наоборот: обычное технологическое вещество с функцией `fragrance` в
 *    реестре НЕ получает ярлык «входит в список EU-аллергенов» (16.10.2026:
 *    Isopropyl Myristate с functions `binding, emollient, fragrance` и пустым
 *    аллергофлагом был подписан как отдушка-аллерген, а его настоящая роль —
 *    эмолент — пропала).
 */

const entry = (over: Partial<IngredientDBEntry>): IngredientDBEntry =>
  ({
    name: 'X',
    category: 'emollient',
    functions: [],
    allergenFlag: null,
    ...over,
  }) as unknown as IngredientDBEntry;

// Как лежат данные в реестре — те же значения, что в cosing-compiled.json.
const LINALOOL = entry({
  name: 'LINALOOL',
  category: 'active',
  functions: ['deodorant', 'fragrance'],
  allergenFlag: true,
});
const ISOPROPYL_MYRISTATE = entry({
  name: 'ISOPROPYL MYRISTATE',
  category: 'emollient',
  functions: ['binding', 'emollient', 'fragrance'],
  allergenFlag: null,
});

describe('resolveActiveGloss — роль и аллергенность не склеиваются', () => {
  it('ароматический аллерген EU: роль называется прямо, без «актива»', () => {
    const ru = resolveActiveGloss('linalool', 'ru', LINALOOL);
    expect(ru.startsWith('Ароматический компонент')).toBe(true);
    expect(ru).toContain('EU-аллерген');
    expect(ru).not.toContain('Актив');
  });

  it('эмолент с ароматической функцией: роль остаётся эмолентом, про аллерген молчим', () => {
    const ru = resolveActiveGloss('isopropyl myristate', 'ru', ISOPROPYL_MYRISTATE);
    expect(ru).toContain('Эмолент');
    expect(ru).not.toMatch(/EU-аллерген/);
    expect(ru).not.toMatch(/Ароматический компонент —/);
    // Участие в аромате не отрицается — оно названо отдельным фактом.
    expect(ru).toContain('аромат');
  });

  it('без ароматической функции — базовая роль без ароматической приписки', () => {
    // Имя намеренно не из курированного словаря глоссов: здесь проверяется ровно
    // автофолбэк из реестра (category + functions), а не готовая подпись.
    const ru = resolveActiveGloss(
      'propylheptyl testerate',
      'ru',
      entry({ functions: ['emollient'] }),
    );
    expect(ru).toContain('Эмолент');
    expect(ru).not.toContain('аромат');
  });

  it('английская форма говорит то же самое', () => {
    expect(resolveActiveGloss('linalool', 'en', LINALOOL)).toContain('EU fragrance allergens');
    const en = resolveActiveGloss('isopropyl myristate', 'en', ISOPROPYL_MYRISTATE);
    expect(en).toContain('Emollient');
    expect(en).not.toMatch(/allergen/i);
  });

  it('без записи реестра глосс не выдумывается', () => {
    expect(resolveActiveGloss('not-a-real-ingredient', 'ru', null)).toBe('');
  });

  /**
   * Запрещённое вещество не получает полезную роль: прогон 19.10.2026 показал
   * в строке активов «HYDROQUINONE · Антиоксидант: антиоксидантная защита и
   * осветление» рядом с карточкой «запрещено в ЕС, не наносите».
   */
  it('запрещённому веществу не приписывается польза', () => {
    const banned = entry({
      name: 'HYDROQUINONE',
      category: 'antioxidant',
      functions: ['antioxidant', 'brightening'],
      prohibitedFlag: true,
    });
    const ru = resolveActiveGloss('hydroquinone', 'ru', banned);
    expect(ru).toContain('Annex II');
    expect(ru).not.toMatch(/осветлени|антиоксидантн/i);
    const en = resolveActiveGloss('hydroquinone', 'en', banned);
    expect(en).toContain('Prohibited in EU cosmetics');
    expect(en).not.toMatch(/brightening|antioxidant protection/i);
  });
});
