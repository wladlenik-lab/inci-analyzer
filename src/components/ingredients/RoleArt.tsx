import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import type { CoverScene } from '../../services/articles/types';
import type { Role } from '../../services/ingredients/types';
import { SceneArt } from '../articles/ArticleCover';
import { TILE, type Tile } from '../ui/tiles';

const OWN = {
  // Долька апельсина
  citrus: (
    <>
      <circle cx="56" cy="54" r="42" fill="#f4a24f" />
      <circle cx="56" cy="54" r="36" fill="#fde7c2" />
      {[0, 60, 120, 180, 240, 300].map((angle) => (
        <path
          key={angle}
          d="M56 50 42 26a30 30 0 0 1 28 0Z"
          fill="#f6b94d"
          transform={`rotate(${angle} 56 54)`}
        />
      ))}
    </>
  ),
  // Цепочка аминокислот
  chain: (
    <>
      <path
        d="M16 74 36 50l22 16 20-26 20 12"
        stroke="#8f8cc6"
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {(
        [
          [16, 74, '#a9a5e0'],
          [36, 50, '#f4a27a'],
          [58, 66, '#6fb698'],
          [78, 40, '#8cc4e6'],
          [98, 52, '#ec9aa8'],
        ] as const
      ).map(([x, y, fill]) => (
        <circle key={x} cx={x} cy={y} r="11" fill={fill} />
      ))}
    </>
  ),
  // Банка, в которой бродит
  jar: (
    <>
      <rect x="34" y="12" width="44" height="12" rx="4" fill="#c99b6a" />
      <path d="M32 26h48v58c0 9-6 14-14 14H46c-8 0-14-5-14-14Z" fill="#e6efe8" />
      <path
        d="M32 48c10-6 18 6 28 0s14-2 20 0v36c0 9-6 14-14 14H46c-8 0-14-5-14-14Z"
        fill="#a9d3b9"
      />
      {(
        [
          [46, 66, 5],
          [60, 78, 6],
          [66, 60, 4],
          [50, 84, 3.5],
        ] as const
      ).map(([x, y, r]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill="#fff" opacity=".75" />
      ))}
    </>
  ),
  // Волна прядей
  strand: (
    <>
      {(
        [
          [0, '#a9a5e0'],
          [16, '#8f8cc6'],
          [32, '#c9c6ee'],
        ] as const
      ).map(([y, stroke]) => (
        <path
          key={y}
          d={`M12 ${38 + y}c16-20 28 18 44 0s28-18 44 0`}
          stroke={stroke}
          strokeWidth="9"
          fill="none"
          strokeLinecap="round"
        />
      ))}
    </>
  ),
  // Капля масла
  oil: (
    <>
      <path d="M56 10c20 26 32 40 32 56a32 32 0 0 1-64 0c0-16 12-30 32-56Z" fill="#f0bf57" />
      <path
        d="M36 66c0 12 7 20 18 23"
        stroke="#fff"
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
        opacity=".75"
      />
    </>
  ),
} satisfies Record<string, ReactNode>;

const LOOK: Partial<Record<Role, [CoverScene | keyof typeof OWN, Tile]>> = {
  active: ['molecule', 'sage'],
  acid: ['lab', 'rose'],
  vitamin: ['citrus', 'sand'],
  antioxidant: ['flower', 'peach'],
  peptide: ['chain', 'lilac'],
  humectant: ['drop', 'sky'],
  lipid: ['shield', 'sage'],
  oil: ['oil', 'sand'],
  extract: ['leaf', 'sage'],
  ferment: ['jar', 'peach'],
  protein: ['strand', 'lilac'],
  uv: ['sun', 'sand'],
  sorbent: ['grain', 'peach'],
  fragrance: ['flower', 'rose'],
};
const PLAIN: [CoverScene, Tile] = ['lab', 'sky'];

/** Рисунок роли на цветной плашке. Размер задаёт тот, кто показывает. */
export function RoleArt({ role, className }: { role: Role; className?: string }) {
  const [art, tile] = LOOK[role] ?? PLAIN;
  return (
    <span
      aria-hidden
      className={clsx('flex shrink-0 items-center justify-center', TILE[tile], className)}
    >
      {art in OWN ? (
        <svg viewBox="0 0 112 108" className="h-[68%] w-[68%]" role="presentation">
          {OWN[art as keyof typeof OWN]}
        </svg>
      ) : (
        <SceneArt id={art as CoverScene} className="h-[68%] w-[68%]" />
      )}
    </span>
  );
}
