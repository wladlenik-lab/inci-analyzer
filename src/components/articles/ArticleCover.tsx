import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { useCatalogPhoto } from '../../hooks/useCatalogPhoto';
import { chance } from '../../services/interest/taste';
import { COVER_SCENES, type ArticleMeta, type CoverScene } from '../../services/articles/types';
import type { MatchCategoryId } from '../../services/match/productsCompile';
import { CategoryArt } from '../match/CategoryArt';
import { PackArt } from '../match/PackArt';
import { CATEGORY_TILE, TILE, type Tile } from '../ui/tiles';

/** Рисунки обложек: предметы без марок, теми же красками, что и категории. */
const SCENE: Record<CoverScene, ReactNode> = {
  leaf: (
    <>
      <path d="M20 88C14 48 40 20 92 14c6 46-16 78-72 74Z" fill="#6fb698" />
      <path d="M20 88C14 48 40 20 92 14 66 34 40 60 20 88Z" fill="#57a488" />
      <path
        d="M20 92c16-30 38-54 66-72M44 64l26 4M54 52l24 0M38 74l20 6"
        stroke="#fff"
        strokeWidth="2.600"
        fill="none"
        strokeLinecap="round"
        opacity=".75"
      />
    </>
  ),
  molecule: (
    <>
      <path
        d="M30 62 50 44l26 8M50 44l4-24M76 52l14 22M30 62l6 24"
        fill="none"
        stroke="#8f8cc6"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle cx="50" cy="44" r="13" fill="#a9a5e0" />
      <circle cx="28" cy="64" r="9" fill="#6fb698" />
      <circle cx="78" cy="53" r="10" fill="#f4a27a" />
      <circle cx="55" cy="17" r="7" fill="#8cc4e6" />
      <circle cx="92" cy="78" r="8" fill="#f6c667" />
      <circle cx="37" cy="89" r="7" fill="#ec9aa8" />
      <circle cx="46" cy="40" r="4" fill="#fff" opacity=".5" />
    </>
  ),
  drop: (
    <>
      <path d="M52 10c20 26 32 42 32 58a32 32 0 0 1-64 0c0-16 12-32 32-58Z" fill="#8cc4e6" />
      <path
        d="M32 68c0 12 7 20 18 23"
        stroke="#fff"
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
        opacity=".7"
      />
      <path d="M92 22c6 8 9 12 9 17a9 9 0 0 1-18 0c0-5 3-9 9-17Z" fill="#6fb3d9" />
    </>
  ),
  sun: (
    <>
      <circle cx="56" cy="54" r="25" fill="#f6b94d" />
      <circle cx="48" cy="46" r="8" fill="#fff" opacity=".35" />
      <path
        d="M56 18V8M56 100V90M92 54h10M10 54h10M82 28l7-7M23 87l7-7M82 80l7 7M23 21l7 7"
        stroke="#f6b94d"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </>
  ),
  lab: (
    <>
      <ellipse cx="56" cy="95" rx="38" ry="4" fill="#000" opacity=".08" />
      <path
        d="M44 12h24v6h-4v26l25 41c4 6 0 10-7 10H30c-7 0-11-4-7-10l25-41V18h-4Z"
        fill="#dff0fa"
      />
      <path d="M36 66h40l13 19c4 6 0 10-7 10H30c-7 0-11-4-7-10Z" fill="#a9a5e0" />
      <circle cx="48" cy="80" r="5" fill="#fff" opacity=".7" />
      <circle cx="64" cy="74" r="3.500" fill="#fff" opacity=".7" />
      <circle cx="68" cy="86" r="4" fill="#fff" opacity=".5" />
    </>
  ),
  mirror: (
    <>
      <rect x="50" y="76" width="12" height="28" rx="6" fill="#e0a07c" />
      <circle cx="56" cy="46" r="36" fill="#f3c3a5" />
      <circle cx="56" cy="46" r="28" fill="#e6f3fa" />
      <path
        d="M40 52c4-16 14-24 26-26M50 62c4-10 10-16 18-18"
        stroke="#fff"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </>
  ),
  grain: (
    <>
      <path d="M56 100V34" stroke="#c9a05c" strokeWidth="5" strokeLinecap="round" />
      {[34, 50, 66].map((y) => (
        <g key={y}>
          <path
            d={`M55 ${y + 12}C36 ${y + 10} 30 ${y - 4} 32 ${y - 14}c16 2 24 12 23 26Z`}
            fill="#f2cf8f"
          />
          <path d={`M57 ${y + 12}c19-2 25-16 23-26-16 2-24 12-23 26Z`} fill="#e8bd6e" />
        </g>
      ))}
      <path d="M56 32c-10-8-10-18 0-26 10 8 10 18 0 26Z" fill="#f2cf8f" />
    </>
  ),
  sea: (
    <>
      <circle cx="80" cy="28" r="12" fill="#f6c667" />
      <path d="M8 62c16-16 28 10 48 0s30-14 48 0v40H8Z" fill="#8cc4e6" />
      <path d="M8 78c16-12 30 8 48 0s32-10 48 0v24H8Z" fill="#5b9fc4" />
      <path
        d="M22 70c8-6 14 2 22-1M62 88c8-6 14 2 22-1"
        stroke="#fff"
        strokeWidth="3.400"
        fill="none"
        strokeLinecap="round"
        opacity=".7"
      />
    </>
  ),
  honey: (
    <>
      {[
        [56, 32],
        [34, 69],
        [78, 69],
      ].map(([x, y], i) => (
        <path
          key={i}
          d={`M${x} ${y - 21}l19 10.500v21L${x} ${y + 21}l-19-10.500v-21Z`}
          fill={['#f6c667', '#f2b040', '#f7d48a'][i]}
          stroke="#fff"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      ))}
      <path
        d="M50 26c4-3 8-3 12 0"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".8"
      />
    </>
  ),
  moon: (
    <>
      <path d="M72 82A38 38 0 1 1 62 12a30 30 0 1 0 10 70Z" fill="#a9a5e0" />
      <path
        d="m88 20 3 7 7 3-7 3-3 7-3-7-7-3 7-3ZM96 56l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"
        fill="#f6c667"
      />
    </>
  ),
  shield: (
    <>
      <path d="M56 8 94 22c2 36-10 62-38 76C28 84 16 58 18 22Z" fill="#86c7a8" />
      <path d="M56 8v90C28 84 16 58 18 22Z" fill="#6fb698" />
      <path
        d="m38 52 13 13 24-26"
        stroke="#fff"
        strokeWidth="8"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  flower: (
    <>
      {[0, 60, 120, 180, 240, 300].map((angle) => (
        <ellipse
          key={angle}
          cx="56"
          cy="28"
          rx="13"
          ry="21"
          fill={angle % 120 ? '#f3c2c9' : '#ec9aa8'}
          transform={`rotate(${angle} 56 54)`}
        />
      ))}
      <circle cx="56" cy="54" r="11" fill="#f6c667" />
    </>
  ),
};

/** Рисунок сцены отдельно от статьи: им же подписаны карточки компонентов. */
export const SceneArt = ({ id, className }: { id: CoverScene; className?: string }) => (
  <svg viewBox="0 0 112 108" className={className} role="presentation" aria-hidden>
    {SCENE[id]}
  </svg>
);

const TILES: Tile[] = ['sage', 'lilac', 'peach', 'sand', 'sky', 'rose'];
const isScene = (cover: string): cover is CoverScene =>
  (COVER_SCENES as readonly string[]).includes(cover);

/** Цвет обложки держится за статью: она узнаётся и в ленте, и внутри. */
function coverTile(article: Pick<ArticleMeta, 'id' | 'cover' | 'product'>): Tile {
  const own = CATEGORY_TILE[article.cover as MatchCategoryId];
  if (own && !article.product) return own;
  return TILES[Math.floor(chance('tile', article.id) * TILES.length)];
}

/** Обложка: фото средства или рисунок темы. Размер задаёт тот, кто показывает. */
export function ArticleCover({ article, className }: { article: ArticleMeta; className?: string }) {
  const photo = useCatalogPhoto(article.product);
  return (
    <span
      aria-hidden
      className={clsx(
        'flex items-center justify-center overflow-hidden',
        TILE[coverTile(article)],
        className,
      )}
    >
      {photo?.img ? (
        <span className="flex h-[78%] w-[78%] items-center justify-center overflow-hidden rounded-2xl bg-white p-[4%]">
          <img
            src={photo.img}
            alt=""
            loading="lazy"
            decoding="async"
            className="max-h-full max-w-full object-contain"
          />
        </span>
      ) : isScene(article.cover) ? (
        <SceneArt id={article.cover} className="h-[72%] w-[72%]" />
      ) : photo ? (
        <PackArt name={photo.n} brand={photo.b} category={photo.c[0]} className="h-[78%] w-[78%]" />
      ) : (
        <CategoryArt id={article.cover as MatchCategoryId} className="h-[78%] w-[78%]" />
      )}
    </span>
  );
}
