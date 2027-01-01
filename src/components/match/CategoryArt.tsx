import type { ReactNode } from 'react';
import type { MatchCategoryId } from '../../services/match/productsCompile';

const shine = (d: string) => <path d={d} fill="#fff" opacity=".28" />;
const ground = <ellipse cx="40" cy="73" rx="24" ry="3" fill="#000" opacity=".08" />;

const DRAWING: Record<MatchCategoryId, ReactNode> = {
  serum: (
    <>
      {ground}
      <path d="M36 12c0-4 2-6 4-6s4 2 4 6v10h-8Z" fill="#fbf7f0" />
      <rect x="33" y="20" width="14" height="11" rx="2.500" fill="#f0e9dd" />
      <path
        d="M34 31h12v3c0 2 1 3 4 4 4 2 6 5 6 9v18c0 5-3 8-8 8H32c-5 0-8-3-8-8V47c0-4 2-7 6-9 3-1 4-2 4-4Z"
        fill="#57a488"
      />
      {shine('M24 49c0-4 1-6 4-8v31c-3-1-4-3-4-7Z')}
      <rect x="30" y="47" width="20" height="17" rx="3" fill="#fff" opacity=".93" />
      <path
        d="M40 50c2.500 3 3.500 4.500 3.500 6.500a3.500 3.500 0 0 1-7 0c0-2 1-3.500 3.500-6.500Z"
        fill="#7fc0a6"
      />
    </>
  ),
  cream: (
    <>
      {ground}
      <path d="M14 42h52v19c0 7-4 12-11 12H25c-7 0-11-5-11-12Z" fill="#f2cf8f" />
      {shine('M14 42h8v30c-5-1-8-5-8-11Z')}
      <ellipse cx="40" cy="42" rx="26" ry="5" fill="#f8e6c0" />
      <path
        d="M20 41c1-9 9-11 16-10-3-6 2-10 8-10-2 4 1 6 5 7 6 2 11 6 11 13-11 5-29 5-40 0Z"
        fill="#fffaf3"
      />
      <path
        d="M28 38c7 2 17 2 25-1M35 32c5 1 9 1 13 0"
        stroke="#ead8c6"
        strokeWidth="1.600"
        fill="none"
        strokeLinecap="round"
      />
      <rect x="30" y="54" width="20" height="8" rx="2.500" fill="#fff" opacity=".8" />
    </>
  ),
  spf: (
    <>
      {ground}
      <circle cx="58" cy="20" r="9" fill="#f6b94d" />
      <path
        d="M58 6V3M58 37v-3M72 20h3M41 20h3M68 10l2-2M68 30l2 2M48 10l-2-2"
        stroke="#f6b94d"
        strokeWidth="2.600"
        strokeLinecap="round"
      />
      <path d="M20 20h28l-4 42H24Z" fill="#f4a27a" />
      <path d="M18 15h32v6H18Z" fill="#e08c62" />
      {shine('M20 21h6l3 41h-5Z')}
      <rect x="25" y="62" width="18" height="11" rx="3" fill="#fbf7f0" />
      <circle cx="34" cy="40" r="8" fill="#fff" opacity=".93" />
      <circle cx="34" cy="40" r="3.600" fill="#f6b94d" />
    </>
  ),
  mask: (
    <>
      <path d="M14 22c16-10 36-10 52 0 2 26-8 44-26 52C22 66 12 48 14 22Z" fill="#a9a5e0" />
      <path d="M14 22c5-3 10-5 16-6-6 20-4 40 6 56C21 64 12 47 14 22Z" fill="#fff" opacity=".2" />
      <path
        d="M24 36c3-4 9-4 12 0-3 3-9 3-12 0ZM44 36c3-4 9-4 12 0-3 3-9 3-12 0Z"
        fill="#fff"
        opacity=".95"
      />
      <path d="M33 56c4-3 10-3 14 0-4 4-10 4-14 0Z" fill="#fff" opacity=".95" />
      <path d="M40 40v8" stroke="#8884c9" strokeWidth="2.400" strokeLinecap="round" />
    </>
  ),
  toner: (
    <>
      {ground}
      <rect x="32" y="7" width="16" height="13" rx="3" fill="#fbf7f0" />
      <path
        d="M30 20h20c4 0 6 4 6 9v35c0 6-3 9-8 9H32c-5 0-8-3-8-9V29c0-5 2-9 6-9Z"
        fill="#bfe0f2"
      />
      <path d="M24 46c5-4 11 4 16 0s11 4 16 0v18c0 6-3 9-8 9H32c-5 0-8-3-8-9Z" fill="#6fb3d9" />
      {shine('M24 30c0-5 2-9 5-10v52c-3-1-5-4-5-8Z')}
      <rect x="31" y="29" width="18" height="11" rx="2.500" fill="#fff" opacity=".9" />
    </>
  ),
  cleanser: (
    <>
      {ground}
      <path d="M39 20v-7H25c-2 0-3-1-3-4h20c4 0 6 2 6 5v6Z" fill="#fbf7f0" />
      <rect x="33" y="18" width="17" height="9" rx="2.500" fill="#f0e9dd" />
      <path
        d="M34 27h15c6 0 9 5 9 11v26c0 6-3 9-8 9H33c-5 0-8-3-8-9V38c0-6 3-11 9-11Z"
        fill="#86c7a8"
      />
      {shine('M25 39c0-6 2-10 6-11v44c-4-1-6-4-6-8Z')}
      <rect x="32" y="39" width="20" height="18" rx="3" fill="#fff" opacity=".92" />
      <circle cx="17" cy="52" r="6" fill="#fff" opacity=".9" />
      <circle cx="15" cy="50" r="1.800" fill="#bfe0f2" />
      <circle cx="68" cy="42" r="4.500" fill="#fff" opacity=".85" />
      <circle cx="66" cy="30" r="2.800" fill="#fff" opacity=".8" />
    </>
  ),
  pads: (
    <>
      {ground}
      <path d="M16 34v27c0 7 11 12 24 12s24-5 24-12V34Z" fill="#ec9aa8" />
      {shine('M16 34h7v35c-5-2-7-5-7-8Z')}
      <rect x="27" y="48" width="26" height="14" rx="3" fill="#fff" opacity=".9" />
      <ellipse cx="40" cy="34" rx="24" ry="9" fill="#f7c9d1" />
      <ellipse cx="40" cy="32" rx="19" ry="6.500" fill="#fff" />
      <ellipse cx="40" cy="29" rx="19" ry="6.500" fill="#fdf3f0" />
      <ellipse cx="44" cy="22" rx="17" ry="6" fill="#fff" transform="rotate(-10 44 22)" />
      <path
        d="M35 23h.1M43 20h.1M51 21h.1M41 25h.1M49 25h.1"
        stroke="#f0b6bf"
        strokeWidth="2.400"
        strokeLinecap="round"
      />
    </>
  ),
  exfoliant: (
    <>
      {ground}
      <path d="M20 38h40l-3 27c-1 5-4 8-9 8H32c-5 0-8-3-9-8Z" fill="#c9a07c" />
      {shine('M20 38h8l3 35c-5 0-7-3-8-8Z')}
      <ellipse cx="40" cy="38" rx="20" ry="5.500" fill="#e9cfb4" />
      <path d="M23 37c3-9 10-12 17-12s14 3 17 12c-9 5-25 5-34 0Z" fill="#fbe9d6" />
      <path
        d="M31 34h.1M38 30h.1M45 33h.1M51 35h.1M40 37h.1M34 37h.1M46 28h.1"
        stroke="#b98a62"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M60 9c3 4 5 6.500 5 9.500a5 5 0 0 1-10 0C55 15.500 57 13 60 9Z" fill="#8cc4e6" />
      <path
        d="M50 11c1.700 2.400 2.700 3.800 2.700 5.400a2.700 2.700 0 0 1-5.400 0c0-1.600 1-3 2.700-5.400Z"
        fill="#8cc4e6"
        opacity=".7"
      />
      <rect x="31" y="50" width="18" height="12" rx="3" fill="#fff" opacity=".88" />
    </>
  ),
  hair: (
    <>
      {ground}
      <path d="M26 15h17v9H26Z" fill="#fbf7f0" />
      <path d="M38 15v-5h13c3 0 4 2 4 4H43v5Z" fill="#f0e9dd" />
      <rect x="17" y="24" width="34" height="49" rx="9" fill="#5b9fc4" />
      {shine('M17 33c0-5 3-9 7-9v49c-4 0-7-4-7-9Z')}
      <rect x="23" y="36" width="22" height="24" rx="3" fill="#fff" opacity=".93" />
      <path
        d="M29 41c4 3-2 5 1 8s-2 4 0 7M34 41c4 3-2 5 1 8s-2 4 0 7M39 41c4 3-2 5 1 8s-2 4 0 7"
        stroke="#5b9fc4"
        strokeWidth="1.900"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M57 35h11v34a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5Z" fill="#a9a5e0" />
      <rect x="58" y="28" width="9" height="8" rx="2" fill="#fbf7f0" />
    </>
  ),
};

/** Рисунок категории: предмет без марки, своими цветами в обеих темах. */
export const CategoryArt = ({ id, className }: { id: MatchCategoryId; className?: string }) => (
  <svg viewBox="0 0 80 80" aria-hidden role="presentation" className={className}>
    {DRAWING[id]}
  </svg>
);
