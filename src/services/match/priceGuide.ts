/**
 * Сколько обычно стоит такое средство.
 *
 * Магазинной цены каталог не знает, зато знает класс марки и тип средства:
 * сыворотка премиальной марки и её же умывалка стоят по-разному. Этих двух
 * признаков хватает, чтобы «до 2000 ₽» отсекало заведомо дорогое. Числа —
 * ориентир по российским магазинам, поэтому в интерфейсе цену карточки мы не
 * называем, а говорим, что фильтруем по обычной цене марки.
 */
import type { BudgetTier, MatchCategoryId } from './productsCompile';
import type { MatchProduct } from './types';

type PriceRow = readonly [budget: number, mid: number, premium: number, luxury: number];

const TYPICAL: Record<MatchCategoryId, PriceRow> = {
  serum: [750, 1900, 4800, 12000],
  cream: [650, 1700, 4500, 13000],
  spf: [800, 1800, 3600, 8000],
  mask: [350, 1200, 3200, 9000],
  toner: [550, 1500, 3200, 8000],
  cleanser: [450, 1300, 2800, 7000],
  pads: [850, 1800, 3400, 8000],
  exfoliant: [600, 1600, 3400, 8000],
  hair: [450, 1200, 2800, 6000],
};

/** От частного к общему: у санскрина-крема цена санскрина, у пэдов — пэдов. */
const ORDER: MatchCategoryId[] = [
  'hair',
  'pads',
  'spf',
  'exfoliant',
  'serum',
  'mask',
  'toner',
  'cream',
  'cleanser',
];

export function typicalPrice(product: MatchProduct): number {
  const shelf = ORDER.find((category) => product.c.includes(category)) ?? 'cream';
  return TYPICAL[shelf][product.t as BudgetTier];
}

/** Суммы, которые предлагаем одним касанием. Свою можно вписать. */
export const BUDGET_PRESETS = [1000, 2000, 4000] as const;

const MIN_BUDGET = 100;
const MAX_BUDGET = 100_000;

/** «2 000» — с неразрывным пробелом, чтобы сумма не рвалась между строк. */
export const formatRub = (sum: number): string =>
  String(Math.trunc(sum)).replace(/\B(?=(\d{3})+$)/g, '\u00a0');

/** Набранное человеком → рубли. undefined — суммы пока нет, null — поле очистили. */
export function parseRub(text: string): number | null | undefined {
  const digits = text.replace(/\D/g, '');
  if (!digits) return null;
  const sum = Number(digits);
  return sum >= MIN_BUDGET && sum <= MAX_BUDGET ? sum : undefined;
}
