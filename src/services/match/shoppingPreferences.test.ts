/**
 * shoppingPreferences — различие «человек выбрал класс цены» и «ничего не выбирал».
 *
 * Рублёвый default (3000 ₽) ушёл вместе с ценами: цену мы видели у 14 карточек
 * из 1427, и молча наложенный лимит превращал шаги рутины в «не найдено». Теперь
 * хранилище держит класс цены, а `readExplicitPriceClass` различает три состояния:
 * не выбирал (`undefined`), выбрал «любой» (`null`) и выбрал конкретный класс.
 */
import { describe, expect, it, beforeEach } from 'vitest';
import {
  readExplicitPriceClass,
  readShoppingPreferences,
  saveShoppingPreferences,
} from './shoppingPreferences';

const KEY = 'inci-match-shopping-v1';

describe('readExplicitPriceClass', () => {
  beforeEach(() => localStorage.clear());

  it('не выбирали класс — undefined, а не «любой»', () => {
    expect(readExplicitPriceClass()).toBeUndefined();
    // Общий читатель в том же пустом магазине отдаёт «любой класс» — это
    // безопасное состояние UI, а не молчаливый фильтр для движка.
    expect(readShoppingPreferences().priceClass).toBeNull();
  });

  it('выбранный класс доезжает числом', () => {
    saveShoppingPreferences(2, []);
    expect(readExplicitPriceClass()).toBe(2);
  });

  it('«любой класс» отличается от «не выбирал»', () => {
    saveShoppingPreferences(null, []);
    expect(readExplicitPriceClass()).toBeNull();
  });

  it('битое значение не превращается в фильтр', () => {
    localStorage.setItem(KEY, '{ this is not json');
    expect(readExplicitPriceClass()).toBeUndefined();

    localStorage.setItem(KEY, JSON.stringify({ priceClass: -5 }));
    expect(readExplicitPriceClass()).toBeUndefined();

    // Ключ есть, значение не класс и не null → состояния нет, а не «любой».
    localStorage.setItem(KEY, JSON.stringify({ priceClass: 'cheap' }));
    expect(readExplicitPriceClass()).toBeUndefined();
  });

  it('старая запись в рублях читается как класс, «любая цена» — как null', () => {
    localStorage.setItem(KEY, JSON.stringify({ budget: 3000 }));
    expect(readExplicitPriceClass()).toBe(1);
    localStorage.setItem(KEY, JSON.stringify({ budget: null }));
    expect(readExplicitPriceClass()).toBeNull();
  });
});
