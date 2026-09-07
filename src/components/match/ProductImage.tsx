/**
 * ProductImage — remote product photo with graceful offline/404 degradation:
 * on error the <img> is swapped for a neutral placeholder (PWA offline case).
 */
import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { clsx } from 'clsx';

interface ProductImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function ProductImage({ src, alt, className }: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <span
        className={clsx(
          'text-text-tertiary flex h-full w-full items-center justify-center',
          className,
        )}
        aria-label={alt}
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
