/**
 * Ступень 7: Левенштейн-подсказка «возможно это X».
 * Изолированный файл (своя копия модуля), чтобы фикстура не пересекалась с
 * real-data тестами cosingResolver.test.ts.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import {
  suggestIngredient,
  findIngredientByName,
  initializeIngredientsCache,
} from './cosingResolver';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';

const fixture = (name: string) => ({ name, aliases: [] }) as unknown as IngredientDBEntry;

describe('suggestIngredient (Ступень 7 — «возможно это X»)', () => {
  beforeAll(() => {
    initializeIngredientsCache([
      fixture('Niacinamide'),
      fixture('Retinol'),
      fixture('Glycerin'),
      fixture('Salicylic Acid'),
    ]);
  });

  it('находит опечатку с одной правкой (retinoll → Retinol)', () => {
    const s = suggestIngredient('retinoll');
    expect(s.length).toBeGreaterThan(0);
    expect(s[0].entry.name).toBe('Retinol');
    expect(s[0].distance).toBe(1);
  });

  it('не предлагает для коротких запросов (< 4 символов)', () => {
    expect(suggestIngredient('abc')).toEqual([]);
  });

  it('не предлагает при большом расхождении', () => {
    expect(suggestIngredient('zzzzzzzzzzzz')).toEqual([]);
  });

  it('findIngredientByName использует Левенштейн-фолбэк для опечатки', async () => {
    const found = await findIngredientByName('retinoll');
    expect(found?.name).toBe('Retinol');
  });
});
