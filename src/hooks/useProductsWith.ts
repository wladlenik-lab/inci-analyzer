import { useEffect, useState } from 'react';
import { chance } from '../services/interest/taste';
import { useInterest } from '../services/interest/interestStore';
import { pickFit } from '../services/match/fitFirst';
import { loadProductDb } from '../services/match/productDb';
import { productIngredientNames } from '../services/match/recommend';
import type { MatchProduct } from '../services/match/types';
import { glanceProfileKey } from '../services/productGlance';
import { useAppStore } from '../store';

const SHOWN = 10;
/** Дальше десятого места компонент обычно стоит для этикетки. */
const NOTICEABLE = 10;
const TRIED = 60;

/** Средства, где компонента заметно много и которые подходят этому человеку. */
export function useProductsWith(
  names: readonly string[] | null,
  /** Второй компонент: нужны средства, где есть оба. */
  also?: readonly string[],
): MatchProduct[] | null {
  const profile = useAppStore((s) => s.profile);
  const key = names && `${names.join()}|${also?.join() ?? ''}|${glanceProfileKey(profile)}`;
  const [found, setFound] = useState<{ key: string; products: MatchProduct[] } | null>(null);

  useEffect(() => {
    if (!names || !key) return;
    let alive = true;
    (async () => {
      const db = await loadProductDb();
      const wanted = new Set(names);
      const day = new Date().toDateString();
      const hidden = useInterest.getState().products;
      const candidates = db.products
        .flatMap((product) => {
          const inside = productIngredientNames(product);
          const place = inside.findIndex((inci) => wanted.has(inci));
          if (place < 0 || hidden[product.i]?.hidden) return [];
          if (also && !inside.some((inci) => also.includes(inci))) return [];
          const score =
            (place < NOTICEABLE ? 1 - place / 20 : 0) +
            (product.img ? 0.25 : 0) +
            0.5 * chance(day, product.i);
          return [{ product, score }];
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, TRIED);
      const good: MatchProduct[] = [];
      const brands = new Map<string, number>();
      for (const { product } of candidates) {
        if (good.length === SHOWN || !alive) break;
        const brand = product.b.toLowerCase();
        if ((brands.get(brand) ?? 0) >= 2) continue;
        const fit = await pickFit(product, profile);
        // Два актива сразу встречаются редко: берём и с оговоркой, она написана на карточке.
        if (!fit || (fit.level === 'caution' && !also)) continue;
        brands.set(brand, (brands.get(brand) ?? 0) + 1);
        good.push(product);
      }
      if (alive) setFound({ key, products: good });
    })().catch(() => alive && setFound({ key, products: [] }));
    return () => {
      alive = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return found?.key === key ? found.products : null;
}
