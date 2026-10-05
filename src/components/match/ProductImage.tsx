/**
 * ProductImage — фото товара из каталога.
 *
 * Раньше два разных состояния сливались в одно «битое изображение» (ImageOff):
 *   1) фото в данных просто нет (`img === ''` — так выглядит 40 из 71 seed-
 *      карточки: COSRX, Round Lab, Etude House… их почти нет в Open Beauty
 *      Facts) — это не поломка, поэтому показываем монограмму бренда;
 *   2) фото есть, но не загрузилось (офлайн, 404, CSP) — вот здесь честно
 *      выглядит ImageOff.
 * Выдумывать URL для первого случая нельзя: каталог живёт на провенансе.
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
  className?: string;
}

export function ProductImage({ src, alt, brand, className }: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  // Фото нет в каталоге — спокойная плашка с инициалами, без «ошибки».
  if (!src) {
    return (
      <span
        role="img"
        aria-label={alt}
        data-testid="product-image-missing"
        className={clsx(
          'bg-surface-secondary text-text-tertiary flex h-full w-full items-center',
          'justify-center font-sans text-[13px] font-semibold tracking-wide select-none',
          className,
        )}
      >
        {brandInitials(brand ?? alt)}
      </span>
    );
  }

  // Фото есть, но пришло с ошибкой — это реальный сбой загрузки.
  if (failed) {
    return (
      <span
        className={clsx(
          'text-text-tertiary flex h-full w-full items-center justify-center',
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
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={clsx('h-full w-full object-contain', className)}
    />
  );
}
