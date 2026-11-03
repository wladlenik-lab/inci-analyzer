import { describe, expect, it, vi } from 'vitest';
import { pickCuratedQueueNames } from './queueRecheck';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';

const entry = (evidenceTier: IngredientDBEntry['evidenceTier']) =>
  ({ evidenceTier }) as unknown as IngredientDBEntry;

describe('pickCuratedQueueNames', () => {
  it('убирает только строки, чья запись уже expert', () => {
    const resolve = vi.fn(
      () =>
        new Map<string, IngredientDBEntry>([
          ['camellia sinensis leaf water', entry('expert')],
          ['polyether-1', entry('registry_only')],
        ]),
    );

    expect(pickCuratedQueueNames(['CAMELLIA SINENSIS LEAF WATER', 'polyether-1'], resolve)).toEqual(
      ['CAMELLIA SINENSIS LEAF WATER'],
    );
  });

  it('резолвит всю пачку одним вызовом (не по одному на строку)', () => {
    const resolve = vi.fn(() => new Map<string, IngredientDBEntry>());

    pickCuratedQueueNames(['dextrin', 'agar', 'sea water'], resolve);

    expect(resolve).toHaveBeenCalledTimes(1);
    expect(resolve).toHaveBeenCalledWith(['dextrin', 'agar', 'sea water']);
  });

  it('схлопывает дубли по нормализованному ключу и не теряет исходное написание', () => {
    const resolve = vi.fn(() => new Map([['dextrin', entry('expert')]]));

    expect(pickCuratedQueueNames(['Dextrin', 'dextrin '], resolve)).toEqual(['Dextrin']);
    expect(resolve).toHaveBeenCalledWith(['dextrin']);
  });

  it('пустой список не дергает резолвер', () => {
    const resolve = vi.fn(() => new Map<string, IngredientDBEntry>());

    expect(pickCuratedQueueNames([], resolve)).toEqual([]);
    expect(resolve).not.toHaveBeenCalled();
  });
});
