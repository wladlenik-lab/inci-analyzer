import { describe, expect, it } from 'vitest';
import compiled from '../data/cosing-compiled.json';
import { buildIndexes, decodeAll, type CompactEntry } from './cosingDecode';

/**
 * Инвариант данных, закрывающий класс дефекта «пустая копия затирает запись».
 *
 * COSING хранит часть веществ дважды: строкой реестра (функции, категория) и
 * строкой Annex с химическим синонимом в имени («2-Phenoxyethanol»). После
 * канонизации имени обе записи называются одинаково, и индекс «последний
 * победил» отдавал пользователю пустую копию: phenoxyethanol терял категорию
 * «консервант», octocrylene — UV-фильтр (замер 23.10.2026: 269 имён задвоены).
 *
 * Тест падает, если из decodeAll убрать склейку дублей или если индексация
 * снова начнёт перезаписывать богатую запись бедной.
 */
const entries = decodeAll(compiled as unknown as CompactEntry[], null);
const { index } = buildIndexes(entries);

describe('COSING: дубли имён склеены, пустые копии не затирают данные', () => {
  it('у каждой записи ровно одно имя (дублей нет)', () => {
    const counts = new Map<string, number>();
    for (const entry of entries) {
      const key = entry.name.toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const duplicates = [...counts.entries()].filter(([, n]) => n > 1).map(([name]) => name);
    expect(duplicates).toEqual([]);
  });

  it('2-Phenoxyethanol (Annex V) ведёт к полному консерванту, а не к пустой копии', () => {
    const entry = index.get('2-phenoxyethanol');
    expect(entry, 'алиас 2-phenoxyethanol не индексируется').toBeDefined();
    expect(entry?.name.toLowerCase()).toBe('phenoxyethanol');
    expect(entry?.category).toBe('preservative');
    expect(entry?.functions).toContain('preservative');
  });

  it('octocrylene после склейки остаётся UV-фильтром с функциями', () => {
    const entry = index.get('octocrylene');
    expect(entry).toBeDefined();
    expect(entry?.category).toBe('uv_filter');
    expect(entry?.functions.length, 'у UV-фильтра пропали функции').toBeGreaterThan(0);
  });

  it('склейка не теряет алиасы бедной копии (запрос по синониму работает)', () => {
    const full = index.get('phenoxyethanol');
    expect(index.get('2-phenoxyethanol')).toBe(full);
    expect(index.get('phenoxyethanol')).toBe(full);
  });
});
