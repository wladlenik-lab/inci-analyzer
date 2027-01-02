import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { Heart } from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { useSeen } from '../../hooks/useSeen';
import { useInterest } from '../../services/interest/interestStore';
import { useProductGlance } from '../../hooks/useProductGlance';
import { canonicalBrandOf } from '../../services/match/brandCatalog';
import type { MatchProduct } from '../../services/match/types';
import { GlancePills, Thumb } from '../ui';

/** Сердечко «хочу купить». */
export function WishButton({
  product,
  on,
  onToggle,
  className,
}: {
  product: MatchProduct;
  on: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  return (
    <button
      type="button"
      data-testid={`match-wishlist-${product.i}`}
      aria-pressed={on}
      aria-label={`${t(on ? 'match.results.inWishlist' : 'match.results.addWishlist')}: ${product.n}`}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className={clsx(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
        className,
      )}
    >
      <Heart
        size={20}
        aria-hidden
        className={on ? 'text-status-danger' : 'text-text-tertiary'}
        fill={on ? 'currentColor' : 'none'}
      />
    </button>
  );
}

/** Невидимая метка поверх карточки: посмотрел — в следующий раз покажем другое. */
function SeenProbe({ id }: { id: string }) {
  const note = useInterest((s) => s.note);
  const ref = useSeen<HTMLSpanElement>(id, (seen) => note('products', seen, 'shown'));
  return <span ref={ref} className="pointer-events-none absolute inset-0" aria-hidden />;
}

/** Средство каталога строкой: фото, бренд, название, балл и «Подходит мне?». */
export function CatalogLine({
  product,
  onOpen,
  trailing,
  children,
  lead,
  note,
  testId,
}: {
  product: MatchProduct;
  onOpen: () => void;
  trailing?: ReactNode;
  children?: ReactNode;
  /** Место в топе или другая короткая отметка перед фото. */
  lead?: ReactNode;
  note?: ReactNode;
  testId?: string;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const { ref, glance } = useProductGlance<HTMLElement>({ catalogId: product.i });
  // Кнопка в углу не сужает метки под названием.
  const edge = trailing && 'pr-9';
  return (
    <article
      ref={ref}
      data-testid={testId}
      className="bg-surface border-border-main relative rounded-3xl border p-3"
    >
      <SeenProbe id={product.i} />
      <div className="flex items-start gap-3">
        <button
          type="button"
          data-no-press
          data-testid={`match-details-${product.i}`}
          aria-label={t('care.open', { name: `${product.b} ${product.n}` })}
          onClick={onOpen}
          // Нажимается вся карточка, а не только название; кнопки лежат выше.
          className="flex min-w-0 flex-1 items-start gap-3 text-left after:absolute after:inset-0 after:rounded-3xl"
        >
          <span className="relative">
            <Thumb src={product.img} name={product.n} brand={product.b} category={product.c[0]} />
            {lead}
          </span>
          <span className="min-w-0 flex-1">
            <span className={clsx('text-text-tertiary block truncate text-[13px]', edge)}>
              {canonicalBrandOf(product)}
            </span>
            <span
              className={clsx(
                'text-text-primary line-clamp-2 text-[15px] leading-snug font-semibold',
                edge,
              )}
            >
              {product.n}
            </span>
            <span className="mt-1.5 flex min-h-6 items-center">
              <GlancePills glance={glance} />
            </span>
          </span>
        </button>
        {trailing && <span className="absolute top-1 right-1 z-10">{trailing}</span>}
      </div>
      {note && (
        <div className="text-text-secondary mt-2.5 px-1 text-[14px] leading-snug">{note}</div>
      )}
      {children && (
        <div className="pointer-events-none relative z-10 [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_input]:pointer-events-auto">
          {children}
        </div>
      )}
    </article>
  );
}

/** То же средство плиткой для ленты, которую листают вбок. */
export function CatalogTile({
  product,
  onOpen,
  wished,
  onToggleWish,
  lead,
  footer,
  selected = false,
  testId,
}: {
  product: MatchProduct;
  onOpen: () => void;
  wished: boolean;
  onToggleWish: () => void;
  lead?: ReactNode;
  /** Подошва карточки: почему средство здесь или кнопка выбора. */
  footer?: ReactNode;
  selected?: boolean;
  testId?: string;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const { ref, glance } = useProductGlance<HTMLElement>({ catalogId: product.i });
  return (
    <article
      ref={ref}
      data-testid={testId}
      className={clsx(
        'bg-surface relative flex shrink-0 flex-col overflow-hidden rounded-3xl border',
        selected ? 'border-primary ring-primary ring-1' : 'border-border-main',
        footer ? 'w-44' : 'w-40',
      )}
    >
      <button
        type="button"
        data-no-press
        aria-label={t('care.open', { name: `${product.b} ${product.n}` })}
        onClick={onOpen}
        className="flex w-full flex-1 flex-col p-2.5 text-left"
      >
        <Thumb
          src={product.img}
          name={product.n}
          brand={product.b}
          category={product.c[0]}
          size="lg"
        />
        <span className="text-text-tertiary mt-2 block w-full truncate text-[13px]">
          {canonicalBrandOf(product)}
        </span>
        <span className="text-text-primary mb-2 line-clamp-2 min-h-10 text-[14px] leading-snug font-semibold">
          {product.n}
        </span>
        <span className="mt-auto block min-h-[50px]">
          <GlancePills glance={glance} />
        </span>
      </button>
      {footer}
      {lead}
      <WishButton
        product={product}
        on={wished}
        onToggle={onToggleWish}
        className="absolute top-1 right-1"
      />
    </article>
  );
}
