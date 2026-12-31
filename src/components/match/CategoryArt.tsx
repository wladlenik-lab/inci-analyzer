import type { ReactNode } from 'react';
import type { MatchCategoryId } from '../../services/match/productsCompile';

const DRAWING: Record<MatchCategoryId, ReactNode> = {
  serum: (
    <>
      <rect x="21" y="28" width="22" height="28" rx="6" />
      <path d="M27 28v-6h10v6M32 22v-6" />
      <path d="M29 9h6v7h-6z" />
      <path d="M21 43h22" />
    </>
  ),
  cream: (
    <>
      <rect x="12" y="32" width="40" height="22" rx="7" />
      <rect x="10" y="22" width="44" height="11" rx="4" />
      <path d="M22 43h20" />
    </>
  ),
  spf: (
    <>
      <path d="M22 22h20l3 32H19z" />
      <path d="M25 54h14v5H25z" />
      <circle cx="32" cy="38" r="5" />
      <path d="M32 29v-2M32 49v-2M41 38h2M21 38h2" />
    </>
  ),
  mask: (
    <>
      <path d="M15 20c10-7 24-7 34 0 1 18-5 32-17 37C20 52 14 38 15 20Z" />
      <path d="M22 31c2-2 5-2 7 0M35 31c2-2 5-2 7 0M27 44c3 2 7 2 10 0" />
    </>
  ),
  toner: (
    <>
      <rect x="21" y="22" width="22" height="35" rx="6" />
      <path d="M26 22v-9h12v9" />
      <path d="M21 41c4-3 7 3 11 0s7-3 11 0" />
    </>
  ),
  cleanser: (
    <>
      <rect x="19" y="26" width="26" height="31" rx="7" />
      <path d="M32 26v-9M25 17h14M39 17l6 4" />
      <circle cx="28" cy="42" r="3.5" />
      <circle cx="36" cy="46" r="2.5" />
    </>
  ),
  pads: (
    <>
      <ellipse cx="32" cy="24" rx="18" ry="6.5" />
      <path d="M14 24v24c0 4 8 7 18 7s18-3 18-7V24" />
      <path d="M14 36c0 4 8 7 18 7s18-3 18-7" />
    </>
  ),
  exfoliant: (
    <>
      <path d="M23 20h18l4 36H19z" />
      <path d="M26 20v-7h12v7" />
      <path d="M28 33h.1M36 36h.1M30 43h.1M37 47h.1M27 50h.1" strokeWidth="4" />
    </>
  ),
  hair: (
    <>
      <rect x="18" y="24" width="28" height="33" rx="6" />
      <path d="M25 24v-8h14v8" />
      <path d="M26 34c5 3-3 7 2 10s-2 5 1 7M35 34c5 3-3 7 2 10s-2 5 1 7" />
    </>
  ),
};

/** Рисунок категории: одна линия, без фотографий чужих упаковок. */
export const CategoryArt = ({ id, className }: { id: MatchCategoryId; className?: string }) => (
  <svg
    viewBox="0 0 64 64"
    aria-hidden
    role="presentation"
    className={className}
    fill="var(--color-surface)"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {DRAWING[id]}
  </svg>
);
