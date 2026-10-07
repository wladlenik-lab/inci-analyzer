/**
 * shoppingPreferences — различие «человек назвал бюджет» и «сработал default».
 *
 * `readShoppingPreferences()` отдаёт 3000, когда в хранилище ничего нет: по
 * одной цифре невозможно понять, хотел ли человек до 3000 ₽ или молчал. Для
 * поиска это безразлично, для подбора рутины — нет: молча наложенный лимит
 * превращает шаги в «не найдено».
 */
import { describe, expect, it, beforeEach } from 'vitest';
import {
  readExplicitShoppingBudget,
  readShoppingPreferences,
  saveShoppingPreferences,
} from './shoppingPreferences';

describe('readExplicitShoppingBudget', () => {
  beforeEach(() => localStorage.clear());

  it('не называли бюджет — undefined, а не дефолтные 3000', () => {
    expect(readExplicitShoppingBudget()).toBeUndefined();
    // Тот же пустой магазин: общий читатель продолжает отдавать default.
    expect(readShoppingPreferences().budget).toBe(3000);
  });

  it('названный бюджет доезжает числом', () => {
    saveShoppingPreferences(1500, []);
    expect(readExplicitShoppingBudget()).toBe(1500);
  });

  it('«любая цена» отличается от «не выбирал»', () => {
    saveShoppingPreferences(null, []);
    expect(readExplicitShoppingBudget()).toBe('unlimited');
  });

  it('битое значение не превращается в лимит', () => {
    localStorage.setItem('inci-match-shopping-v1', '{ this is not json');
    expect(readExplicitShoppingBudget()).toBeUndefined();

    localStorage.setItem('inci-match-shopping-v1', JSON.stringify({ budget: -5 }));
    expect(readExplicitShoppingBudget()).toBeUndefined();
  });
});
