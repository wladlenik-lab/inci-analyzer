import React from 'react';
import { ChevronRight, Sparkles } from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { ProductImage } from '../match/ProductImage';
import { reasonLabels } from './similarProductsReasons';
import type { GoalResult } from '../../services/match/goalEngine';

/**
 * «Также вам может подойти» — 2–3 средства с той же полки и общими активами,
 * от других марок, с фото.
 *
 * Список строит `similarForAnalysis()` (тот же рекоммендер, что и «Мэтч»), а не
 * отдельный движок: иначе через месяц два экрана советовали бы разное на одном
 * и том же составе.
 *
 * Порог «меньше двух — не показываем» живёт здесь: один товар рядом со словом
 * «также» обещает подборку и не является ею, а молча добивать список случайным
 * средством мы не будем.
 */
export function SimilarProductsSection({
  items,
  onOpenProduct,
  onSeeMore,
}: {
  items: GoalResult[];
  onOpenProduct: (productId: string) => void;
  onSeeMore: () => void;
}) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  if (items.length < 2) return null;

  return (
    <section
      className="bg-surface border-border-main mx-4 mt-4 rounded-3xl border p-5 shadow-sm"
      data-testid="also-like"
    >
      <div className="flex items-center gap-2">
        <Sparkles size={16} className="text-primary" />
        <h3 className="text-text-primary font-serif text-[17px] font-bold">
          {t('result.alsoLike.title')}
        </h3>
      </div>
      <p className="text-text-tertiary mt-1 font-sans text-[11px] leading-snug">
        {t('result.alsoLike.note')}
      </p>

      <div className="mt-3 flex flex-col gap-1">
        {items.map((r) => {
          const why = reasonLabels(t, profile.language, r.product, r.matched);
          return (
            <button
              key={r.product.i}
              type="button"
              onClick={() => onOpenProduct(r.product.i)}
              data-testid={`also-like-item-${r.product.i}`}
              className="hover:bg-surface-secondary flex min-h-[56px] items-center gap-3 rounded-2xl px-1 py-2 text-left transition-colors"
            >
              {/* Размер задаёт обёртка: ProductImage рендерит img с h-full w-full
                  и растягивается по родителю, а не по своим классам. */}
              <span className="bg-surface-secondary h-11 w-11 shrink-0 overflow-hidden rounded-xl">
                <ProductImage
                  src={r.product.img}
                  alt={r.product.n}
                  brand={r.product.b}
                  category={r.product.c[0]}
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="text-text-tertiary block truncate font-sans text-[10px] font-semibold tracking-wide uppercase">
                  {r.product.b}
                </span>
                <span className="text-text-primary line-clamp-2 font-sans text-[13px] leading-snug">
                  {r.product.n}
                </span>
                {why.length > 0 && (
                  <span className="mt-1 flex flex-wrap gap-1">
                    {why.map((label) => (
                      <span
                        key={label}
                        className="bg-primary-light text-primary rounded-full px-2 py-0.5 font-sans text-[10px] font-medium"
                      >
                        {label}
                      </span>
                    ))}
                  </span>
                )}
              </span>
              <ChevronRight size={16} className="text-text-tertiary shrink-0" />
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onSeeMore}
        data-testid="also-like-see-more"
        className="border-border-main text-primary mt-3 flex min-h-11 w-full items-center justify-center gap-1 rounded-2xl border py-2.5 font-sans text-[13px] font-semibold transition-colors hover:opacity-80"
      >
        {t('result.alsoLike.seeMore')}
        <ChevronRight size={14} />
      </button>
    </section>
  );
}
