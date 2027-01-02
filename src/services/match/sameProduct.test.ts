import { beforeAll, describe, expect, it } from 'vitest';
import { catalogComposition, catalogTitle } from './catalogAnalysis';
import { loadProductDb, type MatchDb } from './productDb';
import { findSameProduct } from './sameProduct';

describe('findSameProduct', () => {
  let db: MatchDb;
  beforeAll(async () => {
    db = await loadProductDb();
  });

  it('узнаёт средство по названию и по составу, даже если строку дописали', () => {
    const product = db.products.find(({ ci, img }) => ci.length > 14 && img)!;
    expect(findSameProduct(db, { name: catalogTitle(product) })?.n).toBe(product.n);
    const typed = `${catalogComposition(product)}, Parfum.`;
    const found = findSameProduct(db, { rawComposition: typed })!;
    expect(catalogComposition(found)).toBe(catalogComposition(product));
  });

  it('короткий или чужой состав не получает чужого фото', () => {
    expect(findSameProduct(db, { rawComposition: 'Aqua, Glycerin, Niacinamide' })).toBeNull();
    const mixed =
      'Aqua, Glycerin, Niacinamide, Urea, Kaolin, Menthol, Caffeine, Honey, Salicylic Acid';
    expect(findSameProduct(db, { rawComposition: mixed })).toBeNull();
    expect(findSameProduct(db, { name: 'Мой крем' })).toBeNull();
  });
});
