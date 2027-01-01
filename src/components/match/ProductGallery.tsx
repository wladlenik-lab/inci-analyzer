import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Expand, X } from 'lucide-react';
import { clsx } from 'clsx';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import { ProductImage } from './ProductImage';

interface ProductGalleryProps {
  img: string;
  imgs?: string[];
  alt: string;
  brand?: string;
  category?: string;
  className?: string;
  /** Лента миниатюр под фото. В карточке средства её место занимают оценки. */
  thumbnails?: boolean;
}

/**
 * Multi-angle studio product gallery on a unified crisp white canvas
 * (Golden Apple style): supports swipe, arrows, thumbnails, and tap-to-zoom.
 */
export function ProductGallery({
  img,
  imgs,
  alt,
  brand,
  category,
  className,
  thumbnails = true,
}: ProductGalleryProps) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const photos = useMemo(() => {
    const list = [img, ...(imgs ?? [])].filter((u): u is string => Boolean(u && u.trim()));
    return Array.from(new Set(list));
  }, [img, imgs]);

  const [index, setIndex] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const safeIdx = index < photos.length ? index : 0;
  const activeSrc = photos[safeIdx] ?? '';
  const hasMultiple = photos.length > 1;

  const prev = () => setIndex((i) => (i - 1 + photos.length) % photos.length);
  const next = () => setIndex((i) => (i + 1) % photos.length);

  if (photos.length === 0) {
    return (
      <div
        className={clsx(
          'border-border-light bg-surface-subtle flex h-44 w-full items-center justify-center overflow-hidden rounded-2xl border',
          className,
        )}
      >
        <ProductImage src="" alt={alt} brand={brand} category={category} />
      </div>
    );
  }

  // Фото всегда на белом, поэтому кнопки поверх него тёмные и в тёмной теме.
  return (
    <div className={clsx('space-y-2.5', className)} data-testid="product-gallery">
      <div
        className="border-border-light relative flex h-60 w-full items-center justify-center overflow-hidden rounded-2xl border bg-white sm:h-64"
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (!hasMultiple || touchStartX.current == null) return;
          const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
          touchStartX.current = null;
          if (Math.abs(dx) > 40) {
            if (dx < 0) next();
            else prev();
          }
        }}
      >
        <button
          type="button"
          onClick={() => setZoomOpen(true)}
          aria-label={alt}
          data-no-press
          className="flex h-full w-full items-center justify-center bg-white p-4"
        >
          <img
            src={activeSrc}
            alt={alt}
            decoding="async"
            className="max-h-full max-w-full object-contain transition-opacity duration-200"
          />
        </button>

        <button
          type="button"
          onClick={() => setZoomOpen(true)}
          aria-label={String(t('gallery.zoom'))}
          className="absolute top-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full border border-black/10 bg-white/90 text-[#2c3e50] shadow-xs backdrop-blur-xs"
        >
          <Expand size={14} />
        </button>

        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label={String(t('gallery.previous'))}
              className="absolute top-1/2 left-2.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-black/10 bg-white/90 text-[#2c3e50] shadow-sm"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label={String(t('gallery.next'))}
              className="absolute top-1/2 right-2.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-black/10 bg-white/90 text-[#2c3e50] shadow-sm"
            >
              <ChevronRight size={18} />
            </button>
            <div className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 backdrop-blur-xs">
              {photos.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  data-no-press
                  aria-label={String(t('gallery.photo', { n: idx + 1 }))}
                  onClick={() => setIndex(idx)}
                  className={clsx(
                    'h-1.5 rounded-full transition-all',
                    idx === safeIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/55',
                  )}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {hasMultiple && thumbnails && (
        <div className="scrollbar-hide flex items-center gap-2 overflow-x-auto pb-0.5">
          {photos.map((url, idx) => (
            <button
              key={url}
              type="button"
              onClick={() => setIndex(idx)}
              className={clsx(
                'h-14 w-14 shrink-0 overflow-hidden rounded-xl border bg-white p-1 transition-all',
                idx === safeIdx
                  ? 'border-primary ring-primary/30 ring-2'
                  : 'border-border-light opacity-75 hover:opacity-100',
              )}
            >
              <img
                src={url}
                alt={`${alt} ${idx + 1}`}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-contain"
              />
            </button>
          ))}
        </div>
      )}

      {zoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          className="fixed inset-0 z-[160] flex flex-col items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label={String(t('common.close'))}
            className="absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white"
          >
            <X size={22} />
          </button>
          <div
            className="relative flex max-h-[82vh] w-full max-w-xl items-center justify-center rounded-3xl bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={activeSrc}
              alt={alt}
              decoding="async"
              className="max-h-[72vh] max-w-full object-contain"
            />
            {hasMultiple && (
              <>
                <button
                  type="button"
                  onClick={prev}
                  aria-label={String(t('gallery.previous'))}
                  className="text-text-primary absolute top-1/2 left-3 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-black/10 bg-white shadow-md"
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  onClick={next}
                  aria-label={String(t('gallery.next'))}
                  className="text-text-primary absolute top-1/2 right-3 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-black/10 bg-white shadow-md"
                >
                  <ChevronRight size={20} />
                </button>
              </>
            )}
          </div>
          {hasMultiple && (
            <p className="mt-3 font-sans text-[12px] font-medium text-white/80">
              {safeIdx + 1} / {photos.length}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
