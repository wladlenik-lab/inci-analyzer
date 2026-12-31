import { useEffect, useState } from 'react';
import { getProductDbSync, loadProductDb, type MatchDb } from '../services/match/productDb';
import type { MatchProduct } from '../services/match/types';

const indexes = new WeakMap<MatchDb, Map<string, MatchProduct>>();
function lookup(db: MatchDb, id: string): MatchProduct | null {
  let index = indexes.get(db);
  if (!index) {
    index = new Map(db.products.map((product) => [product.i, product]));
    indexes.set(db, index);
  }
  return index.get(id) ?? null;
}

/** Запись каталога для средства с полки: в самой косметичке фото и бренд не хранятся. */
export function useCatalogPhoto(id: string | undefined): MatchProduct | null {
  const [product, setProduct] = useState<MatchProduct | null>(() => {
    const db = id ? getProductDbSync() : null;
    return db && id ? lookup(db, id) : null;
  });
  useEffect(() => {
    if (!id) return setProduct(null);
    let alive = true;
    loadProductDb()
      .then((db) => {
        if (alive) setProduct(lookup(db, id));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [id]);
  return product;
}
