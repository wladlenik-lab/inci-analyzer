import { clsx } from 'clsx';
import { Crown } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { canonicalBrandOf } from '../../services/match/brandCatalog';
import type { RankedEntry } from '../../services/match/rankedTops';
import type { MatchProduct } from '../../services/match/types';
import { useAppStore } from '../../store';
import { ProductImage } from '../match/ProductImage';
import { Move } from './Move';

/** Второе место слева, первое в центре и выше, третье справа. */
const ORDER = [1, 0, 2] as const;
const STEP = ['bg-tile-sand pt-5 pb-7', 'bg-tile-sky pt-3 pb-4', 'bg-tile-peach pt-3 pb-4'];

export function Podium({
  entries,
  onOpen,
}: {
  entries: RankedEntry[];
  onOpen: (product: MatchProduct) => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  if (entries.length < 3) return null;
  return (
    <div className="grid grid-cols-3 items-end gap-2 pt-4" data-testid="tops-podium">
      {ORDER.map((place) => {
        const { product, rank, move } = entries[place];
        const first = place === 0;
        return (
          <button
            key={product.i}
            type="button"
            data-testid={`tops-podium-${rank}`}
            aria-label={`${rank}. ${product.b} ${product.n}`}
            onClick={() => onOpen(product)}
            className={clsx(
              'relative flex min-w-0 flex-col items-center rounded-3xl px-2 text-center',
              STEP[place],
            )}
          >
            <span
              className={clsx(
                'metric-value absolute -top-3.5 flex h-7 items-center gap-1 rounded-full px-2.5 text-[14px] font-bold',
                first
                  ? 'bg-primary text-text-on-primary'
                  : 'bg-surface text-text-primary shadow-sm',
              )}
            >
              {first && <Crown size={14} aria-hidden />}
              {rank}
            </span>
            <span
              className={clsx(
                'flex w-full items-center justify-center overflow-hidden rounded-2xl bg-white',
                first ? 'h-28' : 'h-21',
              )}
            >
              <ProductImage
                src={product.img}
                alt=""
                name={product.n}
                brand={product.b}
                category={product.c[0]}
              />
            </span>
            <span className="text-text-secondary mt-2 w-full truncate text-[12px]">
              {canonicalBrandOf(product)}
            </span>
            <span className="text-text-primary line-clamp-2 min-h-8.5 w-full text-[13px] leading-[1.3] font-semibold [overflow-wrap:anywhere]">
              {product.n}
            </span>
            <Move value={move} label={String(t('match.tops.moveNew'))} className="mt-1.5" />
          </button>
        );
      })}
    </div>
  );
}
