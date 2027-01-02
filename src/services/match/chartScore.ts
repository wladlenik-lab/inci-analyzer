/**
 * Место в топе среди равных. Первым всегда стоит балл состава, а средств с одинаковым
 * баллом десятки, и раньше между ними решал номер карточки: топ не менялся месяцами.
 * Теперь порядок считается на дату: сезон, новизна, заметность активов, известность
 * марки и очередь, в которой равные сменяют друг друга за неделю. Рекламы в формуле нет.
 */
import { hashKey } from './query/searchProducts';
import type { MatchProduct } from './types';

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const NOVELTY_HALF_LIFE = 30;

/** 0 в середине января, 1 в середине июля. */
export function summerness(date: Date): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 15);
  const turn = ((date.getTime() - start) / DAY / 365.25) * 2 * Math.PI;
  return 0.5 - 0.5 * Math.cos(turn);
}

const any = (names: readonly string[], re: RegExp, within = names.length): boolean =>
  names.slice(0, within).some((name) => re.test(name));

export const INCI = {
  ceramides: /\bceramide\b|phytosphingosine/,
  lipids: /butyrospermum|squalane|cholesterol|\bceramide\b/,
  acids:
    /\b(?:glycolic|lactic|mandelic|salicylic|azelaic|lactobionic) acid\b|gluconolactone|betaine salicylate/,
  retinoids: /\bretin(?:ol|al|yl)|retinoate/,
  vitaminC: /\bascorb(?:ic acid|yl)/,
  soothing: /panthenol|centella|madecass|asiatic|allantoin|beta-glucan|ectoin|bisabolol/,
  peptides: /peptide/,
  hydration: /hyaluron|polyglutam|trehalose|betaine\b/,
  modernUv:
    /bemotrizinol|bis-ethylhexyloxyphenol|diethylamino hydroxybenzoyl|ethylhexyl triazone|tetramethylbutylphenol|tris-biphenyl/,
} as const;

/** Насколько средство к месту в это время года, 0..1. */
export function seasonFit(product: MatchProduct, date: Date): number {
  const summer = summerness(date);
  const { c, ci } = product;
  if (c.includes('spf')) return summer;
  // Кислоты и ретиноиды легче переносят, пока солнце слабое.
  if (any(ci, INCI.retinoids) || any(ci, INCI.acids, 8)) return 1 - summer;
  if (c.includes('cream') && any(ci, INCI.lipids, 12)) return 1 - summer;
  if (c.includes('toner') || (c.includes('serum') && any(ci, INCI.hydration, 10)))
    return 0.35 + 0.5 * summer;
  return 0.5;
}

const knot = (id: string, week: number): number => (hashKey(`${id}#${week}`) % 10_000) / 10_000;

/** Очередь равных: плавно меняется день за днём, а не прыгает раз в неделю. */
export function turnOf(id: string, date: Date): number {
  const at = date.getTime() / WEEK;
  const week = Math.floor(at);
  const part = at - week;
  const ease = part * part * (3 - 2 * part);
  return knot(id, week) * (1 - ease) + knot(id, week + 1) * ease;
}

const novelty = (product: MatchProduct, date: Date): number => {
  if (!product.firstSeen) return 0;
  const age = (date.getTime() - Date.parse(product.firstSeen)) / DAY;
  return age < 0 ? 0 : 0.5 ** (age / NOVELTY_HALF_LIFE);
};

/** 0..1: чем выше, тем выше среди средств с тем же баллом состава. */
export function chartScore(product: MatchProduct, date: Date, demand: number): number {
  const hero = product.hero ?? [];
  const early = hero.filter((name) => product.ci.indexOf(name) < product.ci.length * 0.4).length;
  return (
    0.24 * Math.min(1, Math.max(0, ((product.q ?? 0) - 60) / 40)) +
    0.16 * Math.min(1, early / 3) +
    0.1 * Math.min(1, demand / 100) +
    0.18 * seasonFit(product, date) +
    0.08 * novelty(product, date) +
    0.16 * turnOf(product.i, date) +
    0.08 * (product.img ? 1 : 0)
  );
}
