/**
 * ProductImage — фото товара из каталога в едином стандарте (белый студийный фон,
 * как в Золотом Яблоке).
 *
 * Два честных состояния:
 *   1) фото нет (или отсеяно как нестудийное «на ладони») → рисунок упаковки
 *      подходящей формы с инициалами бренда на этикетке;
 *   2) фото есть, но сеть/сервер не ответили → иконка сбоя загрузки.
 */
import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { clsx } from 'clsx';
import { PackArt } from './PackArt';

interface ProductImageProps {
  src: string;
  alt: string;
  /** Бренд карточки — его инициалы стоят на рисунке, когда фото нет в данных. */
  brand?: string;
  /** Название средства, если `alt` пуст: по нему и по категории выбирается форма упаковки. */
  name?: string;
  category?: string;
  /** Если у товара несколько студийных ракурсов — показываем счётчик. */
  photoCount?: number;
  className?: string;
}

export function ProductImage({
  src,
  alt,
  brand,
  name,
  category,
  photoCount,
  className,
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src) {
    return (
      <span
        role="img"
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
        data-testid="product-image-missing"
        className={clsx(
          'bg-surface-subtle flex h-full w-full items-center justify-center font-sans select-none',
          className,
        )}
      >
        <PackArt
          name={name ?? alt}
          brand={brand || alt || name || ''}
          category={category}
          className="h-full w-full p-[5%]"
        />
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
