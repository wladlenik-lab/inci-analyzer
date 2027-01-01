import type { MatchCategoryId } from '../../services/match/productsCompile';

/** Какой бывает упаковка: по ней рисуется средство, у которого в каталоге нет фото. */
export type PackShape =
  | 'dropper'
  | 'jar'
  | 'tube'
  | 'bottle'
  | 'pump'
  | 'spray'
  | 'stick'
  | 'pouch'
  | 'bar';

/** Слово в названии точнее полки: «солнцезащитный стик» лежит в SPF, но это стик. */
const BY_NAME: readonly [RegExp, PackShape][] = [
  [/\bstick\b|стик(?!\p{L})|lip ?balm|roll-?on|бальзам для губ/iu, 'stick'],
  [/spray|mist\b|brume|spr[üu]h|спрей|мист(?!\p{L})|a[ée]rosol|aerosol|dry shampoo/iu, 'spray'],
  [/\bbar\b|\bsoap\b|savon|seife|solid|мыло|solide/iu, 'bar'],
  [/sheet|tuchmaske|masque tissu|тканев|патч|patch/iu, 'pouch'],
  [/pump|mousse|foam(?!ing cream)|schaum|мусс|пенка/iu, 'pump'],
  [/hand ?cr|handcreme|cr[èe]me mains|для рук|\btube\b|lotion|лосьон|gel\b|гель/iu, 'tube'],
];

const BY_CATEGORY: Record<MatchCategoryId, PackShape> = {
  serum: 'dropper',
  cream: 'jar',
  spf: 'tube',
  mask: 'tube',
  toner: 'bottle',
  cleanser: 'pump',
  pads: 'jar',
  exfoliant: 'bottle',
  hair: 'bottle',
};

export function packShape(name: string, category?: string): PackShape {
  // Шампунь-гель остаётся бутылкой: тюбиком он почти не бывает.
  const named = BY_NAME.find(([words]) => words.test(name))?.[1];
  if (named && !(category === 'hair' && (named === 'tube' || named === 'pump'))) return named;
  return BY_CATEGORY[category as MatchCategoryId] ?? 'bottle';
}

/** Пары «корпус — крышка». Оттенок держится за марку: её средства узнаются как одна линия. */
export const PACK_COLORS: readonly (readonly [string, string])[] = [
  ['#86c7a8', '#4f9a7f'],
  ['#8cc4e6', '#5b9fc4'],
  ['#f2cf8f', '#d9a94f'],
  ['#f4a27a', '#d97f55'],
  ['#ec9aa8', '#cf7384'],
  ['#a9a5e0', '#817cc4'],
  ['#d8b899', '#b48a63'],
  ['#9fb7c9', '#6f8ca1'],
];

export function packColors(brand: string): readonly [string, string] {
  let hash = 0;
  for (const char of brand.trim().toLowerCase()) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return PACK_COLORS[hash % PACK_COLORS.length];
}
