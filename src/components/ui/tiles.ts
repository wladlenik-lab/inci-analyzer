import type { MatchCategoryId } from '../../services/match/productsCompile';

export type Tile = 'sage' | 'lilac' | 'peach' | 'sand' | 'sky' | 'rose';
export const TILE: Record<Tile, string> = {
  sage: 'bg-tile-sage',
  lilac: 'bg-tile-lilac',
  peach: 'bg-tile-peach',
  sand: 'bg-tile-sand',
  sky: 'bg-tile-sky',
  rose: 'bg-tile-rose',
};

export const CATEGORY_TILE: Record<MatchCategoryId, Tile> = {
  serum: 'peach',
  cream: 'sage',
  spf: 'sand',
  mask: 'lilac',
  toner: 'sky',
  cleanser: 'sage',
  pads: 'rose',
  exfoliant: 'lilac',
  hair: 'sky',
};
