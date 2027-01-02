import { useEffect, useRef, useState } from 'react';
import type { FormulaTopsQuery } from '../services/match/formulaTops';
import { rankedTop, type RankedTop } from '../services/match/rankedTops';
import type { MatchProduct } from '../services/match/types';
import { glanceProfileKey } from '../services/productGlance';
import { useAppStore } from '../store';
import { scrollParent } from '../utils/scrollParent';

/** Считает топ, когда секция подошла к экрану: десяток лент разом телефону тяжело. */
export function useRankedTop(
  products: MatchProduct[],
  query: FormulaTopsQuery,
  /** Имя правила `only`: функцию в ключ не положить. */
  set = '',
) {
  const profile = useAppStore((s) => s.profile);
  const ref = useRef<HTMLElement>(null);
  const { category, properties, active, mine, limit } = query;
  const key = JSON.stringify([
    category,
    properties,
    active,
    mine?.map(({ id }) => id),
    limit,
    set,
    glanceProfileKey(profile),
  ]);
  const [ready, setReady] = useState<{ key: string; top: RankedTop } | null>(null);

  useEffect(() => {
    let alive = true;
    const run = () =>
      void rankedTop(products, query, profile, () => alive).then(
        (top) => alive && top && setReady({ key, top }),
      );
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      run();
      return () => {
        alive = false;
      };
    }
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        watcher.disconnect();
        run();
      },
      { root: scrollParent(node), rootMargin: '300px' },
    );
    watcher.observe(node);
    return () => {
      alive = false;
      watcher.disconnect();
    };
  }, [products, key]); // eslint-disable-line react-hooks/exhaustive-deps

  return { ref, top: ready?.key === key ? ready.top : null };
}
