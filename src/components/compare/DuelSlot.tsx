import { clsx } from 'clsx';
import { Loader2, Plus, RefreshCw, Trophy } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useTranslation } from '../../i18n';
import type { DuelSide, SideKey } from '../../services/comparison/duel';
import type { FitStatus } from '../../services/scoring/personalFit';
import { useAppStore } from '../../store';
import { GlancePills } from '../ui';
import { ProductImage } from '../match/ProductImage';

const LOOK: Record<SideKey, string> = { a: 'bg-tile-sage', b: 'bg-tile-lilac' };

/** Половина дуэли: само средство или место, куда его поставить. */
export function DuelSlot({
  at,
  side,
  loading,
  score,
  fit,
  best,
  onPick,
}: {
  at: SideKey;
  side: DuelSide | null;
  loading: boolean;
  score: number | null;
  fit: FitStatus;
  best: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const navigate = useNavigate();
  const setCurrentAnalysis = useAppStore((s) => s.setCurrentAnalysis);

  if (loading)
    return (
      <div
        aria-busy
        className={clsx('flex min-h-66 items-center justify-center rounded-[28px]', LOOK[at])}
      >
        <Loader2 size={26} className="text-primary animate-spin" aria-hidden />
      </div>
    );

  if (!side)
    return (
      <button
        type="button"
        data-testid={`compare-slot-${at}`}
        onClick={onPick}
        className="border-border-main flex min-h-66 flex-col items-center justify-center gap-3 rounded-[28px] border-2 border-dashed px-3 text-center"
      >
        <span className={clsx('flex h-14 w-14 items-center justify-center rounded-full', LOOK[at])}>
          <Plus size={26} className="text-primary" aria-hidden />
        </span>
        <span className="text-text-primary text-[16px] leading-tight font-semibold">
          {t(at === 'a' ? 'comparison.pickFirst' : 'comparison.pickSecond')}
        </span>
      </button>
    );

  const { product, name, brand, analysis } = side;
  return (
    <article
      data-testid={`compare-side-${at}`}
      data-best={best || undefined}
      className={clsx(
        'relative flex min-h-66 flex-col rounded-[28px] border-2 p-3',
        LOOK[at],
        best ? 'border-primary' : 'border-transparent',
      )}
    >
      {best && (
        <span className="bg-primary text-text-on-primary absolute -top-3.5 left-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] leading-none font-semibold">
          <Trophy size={13} aria-hidden /> {t('comparison.best')}
        </span>
      )}
      <button
        type="button"
        data-no-press
        aria-label={`${t('care.open', { name })}`}
        onClick={() => {
          if (product) return navigate(`/product/${encodeURIComponent(product.i)}`);
          setCurrentAnalysis(analysis);
          navigate('/result');
        }}
        className="flex flex-1 flex-col text-left"
      >
        <span className="flex h-34 w-full items-center justify-center overflow-hidden rounded-2xl bg-white">
          <ProductImage
            src={product?.img ?? ''}
            alt=""
            name={name}
            brand={brand ?? name}
            category={product?.c[0]}
          />
        </span>
        {brand && (
          <span className="text-text-secondary mt-2.5 block truncate text-[13px]">{brand}</span>
        )}
        <span
          className={clsx(
            'text-text-primary line-clamp-3 text-[15px] leading-snug font-semibold',
            !brand && 'mt-2.5',
          )}
        >
          {name}
        </span>
        <span className="mt-auto block pt-2.5">
          <GlancePills glance={{ score, fit, because: null }} />
        </span>
      </button>
      <button
        type="button"
        data-testid={`compare-change-${at}`}
        aria-label={String(t('comparison.change'))}
        title={String(t('comparison.change'))}
        onClick={onPick}
        className="bg-surface/90 text-text-primary absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full shadow-sm"
      >
        <RefreshCw size={17} aria-hidden />
      </button>
    </article>
  );
}
