import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import type { CosmeticBagItem } from '../../types';
import { useCatalogPhoto } from '../../hooks/useCatalogPhoto';
import { useProductGlance } from '../../hooks/useProductGlance';
import { GlancePills, Thumb } from '../ui';

export function ItemPhoto({ item }: { item: CosmeticBagItem }) {
  const catalog = useCatalogPhoto(item.catalogProductId);
  return (
    <Thumb
      src={catalog?.img}
      name={item.name}
      brand={catalog?.b}
      category={catalog?.c[0]}
      size="sm"
    />
  );
}

/** Средство с полки: фото, название, балл и ответ «Подходит мне?». */
export function CareProduct({
  item,
  onOpen,
  trailing,
  corner,
  children,
  caption,
  faded = false,
  plain = false,
}: {
  item: CosmeticBagItem;
  onOpen: (item: CosmeticBagItem) => void;
  trailing?: ReactNode;
  /** Кнопка в углу: не сужает метки под названием. */
  corner?: ReactNode;
  children?: ReactNode;
  caption?: ReactNode;
  faded?: boolean;
  /** Без меток: рядом уже написано, что не так. */
  plain?: boolean;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const catalog = useCatalogPhoto(item.catalogProductId);
  const { ref, glance } = useProductGlance<HTMLDivElement>(plain ? null : { item });
  return (
    <div ref={ref} className="bg-surface border-border-main relative rounded-3xl border p-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          data-no-press
          data-testid="care-product-open"
          aria-label={t('care.open', { name: item.name })}
          onClick={() => onOpen(item)}
          className={clsx(
            'flex min-w-0 flex-1 items-center gap-3 text-left',
            faded && 'opacity-55',
          )}
        >
          <Thumb src={catalog?.img} name={item.name} brand={catalog?.b} category={catalog?.c[0]} />
          <span className="min-w-0 flex-1">
            {catalog?.b && (
              <span className="text-text-tertiary block truncate text-[13px]">{catalog.b}</span>
            )}
            <span
              className={clsx(
                'text-text-primary line-clamp-2 text-[15px] leading-snug font-semibold',
                corner && 'pr-7',
              )}
            >
              {item.name}
            </span>
            {caption && <span className="mt-1 block">{caption}</span>}
            {!plain && glance !== null && (
              <span className="mt-1.5 block">
                <GlancePills glance={glance} />
              </span>
            )}
          </span>
        </button>
        {trailing}
        {corner && <span className="absolute top-0.5 right-1">{corner}</span>}
      </div>
      {children && <div className="mt-3 px-1 pb-1">{children}</div>}
    </div>
  );
}
