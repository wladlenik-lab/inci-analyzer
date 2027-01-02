import { describe, expect, it } from 'vitest';
import type { CosmeticBagItem } from '../../types';
import { fullLabel, needsFullLabel } from './bagCatalog';
import { findCatalogProduct } from './catalogAnalysis';
import { currentId } from './productAlias';
import aliases from '../../data/product-aliases.json';

const saved = (catalogProductId: string, more: Partial<CosmeticBagItem> = {}) =>
  ({
    id: 'моё',
    name: 'Как назвал человек',
    productType: 'serum',
    ingredients: [],
    rawComposition: 'Aqua',
    catalogProductId,
    compositionComplete: false,
    addedAt: '2026-12-01',
    timeOfDay: 'pm',
    ...more,
  }) as CosmeticBagItem;

describe('средства из прежнего каталога', () => {
  it('получают полный состав, имя и время остаются человека', async () => {
    const item = saved('seed:cosrx-snail-96');
    expect(needsFullLabel(item)).toBe(true);
    const fresh = { ...item, ...(await fullLabel(item)) };
    expect(fresh.ingredients.length).toBeGreaterThan(8);
    expect(fresh).toMatchObject({ name: 'Как назвал человек', timeOfDay: 'pm' });
    expect(needsFullLabel(fresh)).toBe(false);
  }, 30_000);

  it('ушедшее из каталога остаётся как есть, вместе с пометкой', async () => {
    expect(await fullLabel(saved('obf:нет-такого'))).toBeNull();
  });

  it('набранное вручную не трогаем', () => {
    expect(needsFullLabel(saved('', { catalogProductId: undefined }))).toBe(false);
  });

  it('код склеенного дубля открывает оставленную карточку', async () => {
    const [[old, kept]] = Object.entries(aliases);
    expect(currentId(old)).toBe(kept);
    expect((await findCatalogProduct(old))?.i).toBe(kept);
    for (const id of Object.values(aliases)) expect(await findCatalogProduct(id), id).toBeTruthy();
  }, 30_000);
});
