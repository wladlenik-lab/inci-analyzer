import type { ReactNode } from 'react';

export type ToolId = 'compare' | 'glossary' | 'wishlist' | 'advice';

const DRAWING: Record<ToolId, ReactNode> = {
  // Два флакона рядом: что выбрать
  compare: (
    <>
      <ellipse cx="60" cy="86" rx="46" ry="5" fill="#000" opacity=".08" />
      <g>
        <rect x="27" y="14" width="12" height="12" rx="3" fill="#f6f2ea" />
        <path
          d="M22 38c0-7 4-12 10-12h2c6 0 10 5 10 12v40c0 4-3 7-7 7h-8c-4 0-7-3-7-7Z"
          fill="#5fa98d"
        />
        <path d="M22 38c0-5 2-9 6-11v57c-4 0-6-3-6-6Z" fill="#fff" opacity=".25" />
        <rect x="26" y="46" width="14" height="20" rx="3" fill="#fff" opacity=".92" />
      </g>
      <g>
        <rect x="78" y="22" width="20" height="10" rx="3" fill="#f6f2ea" />
        <rect x="72" y="32" width="32" height="53" rx="9" fill="#a6a2dd" />
        <path d="M72 41c0-5 3-9 8-9v53c-5 0-8-4-8-8Z" fill="#fff" opacity=".25" />
        <rect x="79" y="46" width="18" height="22" rx="3" fill="#fff" opacity=".92" />
      </g>
      <circle cx="58" cy="52" r="13" className="fill-surface" />
      <path
        d="M52 49h12m-3-3 3 3-3 3M64 56H52m3-3-3 3 3 3"
        className="stroke-primary"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  // Лист под лупой: из чего сделано
  glossary: (
    <>
      <path d="M24 74C20 46 36 24 72 18c6 30-10 54-48 56Z" fill="#6fb698" />
      <path
        d="M24 78c6-18 18-34 36-46M38 56l16 2M46 45l15 0"
        stroke="#fff"
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
        opacity=".75"
      />
      <path d="m84 70 14 14" stroke="#e0a07c" strokeWidth="9" strokeLinecap="round" />
      <circle cx="70" cy="56" r="21" fill="#dff0fa" opacity=".72" />
      <circle cx="70" cy="56" r="21" fill="none" stroke="#f3c3a5" strokeWidth="5" />
      <circle cx="64" cy="53" r="4.5" fill="#4c9a7e" />
      <circle cx="76" cy="60" r="3.5" fill="#4c9a7e" />
      <circle cx="74" cy="48" r="2.5" fill="#4c9a7e" />
      <path d="m64 53 12 7M64 53l10-5" stroke="#4c9a7e" strokeWidth="1.8" />
    </>
  ),
  // Баночка с сердцем
  wishlist: (
    <>
      <ellipse cx="60" cy="85" rx="40" ry="5" fill="#000" opacity=".08" />
      <path d="M26 48h68v24c0 8-6 13-14 13H40c-8 0-14-5-14-13Z" fill="#f3c2c9" />
      <path d="M26 48h9v36c-6-2-9-6-9-12Z" fill="#fff" opacity=".35" />
      <rect x="22" y="34" width="76" height="16" rx="6" fill="#fbf7f0" />
      <path
        d="M60 77c-9-6-14-10-14-15a7 7 0 0 1 14-3 7 7 0 0 1 14 3c0 5-5 9-14 15Z"
        fill="#d9596b"
      />
      <path
        d="M88 26c-4-3-6-5-6-7a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 2-2 4-6 7Z"
        fill="#d9596b"
        opacity=".7"
      />
      <path
        d="M34 24c-3-2-5-4-5-6a2.600 2.600 0 0 1 5-1 2.600 2.600 0 0 1 5 1c0 2-2 4-5 6Z"
        fill="#d9596b"
        opacity=".45"
      />
    </>
  ),
  // Капля и солнце: что любит кожа
  advice: (
    <>
      <circle cx="84" cy="34" r="15" fill="#f6c667" />
      <path
        d="M84 11v-5M84 62v-5M107 34h5M56 34h5M100 18l4-4M100 50l4 4"
        stroke="#f6c667"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path d="M50 20c14 17 24 29 24 42a24 24 0 0 1-48 0c0-13 10-25 24-42Z" fill="#8cc4e6" />
      <path
        d="M36 62c0 9 5 15 13 17"
        stroke="#fff"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
        opacity=".7"
      />
      <path d="M44 58h.1M58 58h.1" stroke="#1f4f6b" strokeWidth="4.5" strokeLinecap="round" />
      <path
        d="M45 67c4 4 8 4 12 0"
        stroke="#1f4f6b"
        strokeWidth="2.6"
        fill="none"
        strokeLinecap="round"
      />
    </>
  ),
};

export const ToolArt = ({ id, className }: { id: ToolId; className?: string }) => (
  <svg viewBox="0 0 120 92" className={className} role="presentation" aria-hidden>
    {DRAWING[id]}
  </svg>
);
