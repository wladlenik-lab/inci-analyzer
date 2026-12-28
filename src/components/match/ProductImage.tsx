/**
 * ProductImage — фото товара из каталога в едином стандарте (белый студийный фон,
 * как в Золотом Яблоке).
 *
 * Два честных состояния:
 *   1) фото нет (или отсеяно как нестудийное «на ладони») → аккуратная
 *      минималистичная монограмма бренда;
 *   2) фото есть, но сеть/сервер не ответили → иконка сбоя загрузки.
 */
import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { clsx } from 'clsx';
import { brandInitials } from './brandInitials';

interface ProductImageProps {
  src: string;
  alt: string;
  /** Бренд карточки — нужен для монограммы, когда фото нет в данных. */
  brand?: string;
  /** Если у товара несколько студийных ракурсов — показываем счётчик. */
  photoCount?: number;
  className?: string;
}

export function ProductImage({ src, alt, brand, photoCount, className }: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src) {
    return (
      <span
        role="img"
        aria-label={alt}
        data-testid="product-image-missing"
        className={clsx(
          'bg-surface-subtle text-text-tertiary flex h-full w-full flex-col items-center',
          'justify-center font-sans text-[14px] font-bold tracking-wide select-none',
          className,
        )}
      >
        <span>{brandInitials(brand ?? alt)}</span>
      </span>
    );
  }

  if (failed) {
    return (
      <span
        className={clsx(
          'bg-surface-subtle text-text-tertiary flex h-full w-full items-center justify-center',
          className,
        )}
        aria-label={alt}
        data-testid="product-image-failed"
      >
        <ImageOff size={20} />
      </span>
    );
  }

  return (
    <span className="relative flex h-full w-full items-center justify-center bg-white p-1.5">
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className={clsx('h-full w-full object-contain', className)}
      />
      {photoCount != null && photoCount > 1 && (
        <span
          aria-hidden="true"
          className="absolute right-1 bottom-1 rounded-full bg-black/55 px-1.5 py-0.5 font-sans text-[9px] leading-none font-semibold text-white backdrop-blur-xs"
        >
          1/{photoCount}
        </span>
      )}
    </span>
  );
}
