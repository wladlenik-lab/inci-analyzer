import type { ReactNode } from 'react';
import { brandInitials } from './brandInitials';
import { packColors, packShape, type PackShape } from './packShape';

interface Shape {
  /** Крышка и мелкие части: цвет темнее корпуса. */
  cap: ReactNode;
  /** Корпус красится одним цветом. */
  body: string;
  shine: string;
  /** Этикетка: x, y, ширина, высота. */
  label: readonly [number, number, number, number];
}

const SHAPES: Record<PackShape, Shape> = {
  dropper: {
    cap: (
      <>
        <path d="M36 14c0-5 1.500-8 4-8s4 3 4 8v6h-8Z" />
        <rect x="33" y="19" width="14" height="10" rx="2.500" />
      </>
    ),
    body: 'M34 29h12v4c0 2 1 3 4 4 4 2 6 5 6 9v18c0 6-3 9-8 9H32c-5 0-8-3-8-9V46c0-4 2-7 6-9 3-1 4-2 4-4Z',
    shine: 'M24 48c0-4 1-6 4-8v32c-3-1-4-3-4-7Z',
    label: [28, 46, 24, 18],
  },
  jar: {
    cap: <rect x="13" y="26" width="54" height="15" rx="4.500" />,
    body: 'M15 41h50v21c0 7-4 11-11 11H26c-7 0-11-4-11-11Z',
    shine: 'M15 41h7v31c-5-1-7-4-7-10Z',
    label: [25, 47, 30, 18],
  },
  tube: {
    cap: <rect x="30" y="61" width="20" height="12" rx="3" />,
    body: 'M21 8h38l-5 54H26Z',
    shine: 'M21 8h8l3 54h-6Z',
    label: [28, 23, 24, 20],
  },
  bottle: {
    cap: <rect x="32" y="7" width="16" height="13" rx="3" />,
    body: 'M30 20h20c4 0 6 4 6 9v35c0 6-3 9-8 9H32c-5 0-8-3-8-9V29c0-5 2-9 6-9Z',
    shine: 'M24 30c0-5 2-9 5-10v52c-3-1-5-4-5-8Z',
    label: [28, 35, 24, 22],
  },
  pump: {
    cap: (
      <>
        <path d="M43 20v-7H27c-2 0-3-1-3-4h22c4 0 6 2 6 5v6Z" />
        <rect x="33" y="18" width="16" height="9" rx="2.500" />
      </>
    ),
    body: 'M33 27h15c6 0 9 5 9 11v26c0 6-3 9-8 9H32c-5 0-8-3-8-9V38c0-6 3-11 9-11Z',
    shine: 'M24 39c0-6 2-10 6-11v44c-4-1-6-4-6-8Z',
    label: [28, 41, 25, 20],
  },
  spray: {
    cap: (
      <>
        <rect x="33" y="14" width="14" height="10" rx="3" />
        <path
          d="M25 15h.1M19 11h.1M19 19h.1M12 15h.1M12 7h.1M12 23h.1"
          strokeWidth="3.200"
          strokeLinecap="round"
          stroke="currentColor"
          opacity=".55"
        />
      </>
    ),
    body: 'M34 24h12c6 1 9 5 9 11v31c0 5-2 7-7 7H32c-5 0-7-2-7-7V35c0-6 3-10 9-11Z',
    shine: 'M25 36c0-6 2-10 6-11v47c-4 0-6-2-6-6Z',
    label: [28, 39, 24, 20],
  },
  stick: {
    cap: <path d="M30 24V13c0-4 4-7 10-7s10 3 10 7v11Z" />,
    body: 'M27 24h26v43c0 4-2 6-6 6H33c-4 0-6-2-6-6Z',
    shine: 'M27 24h6v49c-4 0-6-2-6-6Z',
    label: [29, 36, 22, 20],
  },
  pouch: {
    cap: <rect x="16" y="8" width="48" height="8" rx="2" />,
    body: 'M16 16h48v53c0 3-1 4-4 4H20c-3 0-4-1-4-4Z',
    shine: 'M16 16h7v57h-3c-3 0-4-1-4-4Z',
    label: [25, 31, 30, 22],
  },
  bar: {
    cap: <path d="M14 47h52v13c0 7-4 11-11 11H25c-7 0-11-4-11-11Z" />,
    body: 'M25 27h30c7 0 11 4 11 11v10c0 7-4 11-11 11H25c-7 0-11-4-11-11V38c0-7 4-11 11-11Z',
    shine: 'M25 27h4v32h-4c-7 0-11-4-11-11V38c0-7 4-11 11-11Z',
    label: [26, 34, 28, 18],
  },
};

/** Средство без фото: упаковка нужной формы в цвете марки, с её инициалами на этикетке. */
export function PackArt({
  name,
  brand,
  category,
  className,
}: {
  name: string;
  brand: string;
  category?: string;
  className?: string;
}) {
  const { cap, body, shine, label } = SHAPES[packShape(name, category)];
  const [main, dark] = packColors(brand);
  const [x, y, width, height] = label;
  return (
    <svg viewBox="0 0 80 80" role="presentation" className={className}>
      <ellipse cx="40" cy="74" rx="24" ry="3" fill="#000" opacity=".08" />
      <g fill={dark} color={dark}>
        {cap}
      </g>
      <path d={body} fill={main} />
      <path d={shine} fill="#fff" opacity=".28" />
      <rect x={x} y={y} width={width} height={height} rx="3" fill="#fff" opacity=".94" />
      <text
        x={x + width / 2}
        y={y + height / 2}
        dominantBaseline="central"
        textAnchor="middle"
        fontSize="11.500"
        fontWeight="700"
        fill={dark}
        fontFamily="inherit"
      >
        {brandInitials(brand)}
      </text>
    </svg>
  );
}
