/**
 * searchHistory.test.ts — последние запросы поиска: локально, коротко, без мусора.
 *
 * Отдельный модуль — отдельная ответственность: приватность (только localStorage),
 * отсутствие мёртвых записей (пустая выдача не запоминается) и устойчивость к
 * сломанному/недоступному хранилищу.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSearchHistory, readSearchHistory, rememberSearch } from './searchHistory';

const KEY = 'inci-match-search-history-v1';

describe('searchHistory', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('starts empty and survives junk in storage', () => {
    expect(readSearchHistory()).toEqual([]);
    localStorage.setItem(KEY, 'not json');
    expect(readSearchHistory()).toEqual([]);
    localStorage.setItem(KEY, JSON.stringify([1, '', 'ок', null]));
    expect(readSearchHistory()).toEqual(['ок']);
  });

  it('remembers fresh queries first and dedupes case-insensitively', () => {
    rememberSearch('корейская умывалка', 3);
    rememberSearch('крем с ретинолом', 5);
    expect(readSearchHistory()).toEqual(['крем с ретинолом', 'корейская умывалка']);
    rememberSearch('  Корейская   умывалка  ', 3);
    expect(readSearchHistory()).toEqual(['Корейская умывалка', 'крем с ретинолом']);
  });

  it('does not remember a query that found nothing', () => {
    rememberSearch('несуществующая марка', 0);
    expect(readSearchHistory()).toEqual([]);
  });

  it('keeps the list short', () => {
    for (let i = 0; i < 10; i++) rememberSearch(`запрос ${i}`, 2);
    const list = readSearchHistory();
    expect(list).toHaveLength(6);
    expect(list[0]).toBe('запрос 9');
  });

  it('clears', () => {
    rememberSearch('тоник', 4);
    clearSearchHistory();
    expect(readSearchHistory()).toEqual([]);
  });

  it('works when storage throws (private mode)', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceeded');
    });
    expect(() => rememberSearch('мицеллярная вода', 7)).not.toThrow();
    vi.mocked(Storage.prototype.setItem).mockRestore();
    expect(() => clearSearchHistory()).not.toThrow();
  });
});
