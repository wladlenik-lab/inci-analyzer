/**
 * Дуэль двух средств: кто лучше именно этому человеку и чем. Экран показывает числа и
 * полоски, поэтому здесь нет ни одной фразы длиннее пары слов: решение, до трёх причин,
 * строки сравнения, цели и активы.
 */
import type { AnalysisResult, CosmeticBagItem, ProductType, UserProfile } from '../../types';
import { compareTwoProducts } from '../comparisonService';
import { isHairProductType } from '../hair/curlAnalysisService';
import { CONCERN_GOALS, isKeyActive } from '../ingredients/ingredientCards';
import type { CareGoal, IngredientCard } from '../ingredients/types';
import { hasFragranceOrEssentialOil } from '../match/productsCompile';
import type { MatchProduct } from '../match/types';
import { classifyItem } from '../routine/ingredientTags';
import type { ActiveTag } from '../routine/types';
import { formulaView } from '../scoring/formulaView';
import { evaluatePersonalFit, type FitStatus } from '../scoring/personalFit';

export type SideKey = 'a' | 'b';

export interface DuelSide {
  /** Идентификатор в адресе: средство каталога или разбор из истории. */
  id: string;
  name: string;
  brand?: string;
  /** Есть только у средства из каталога. */
  product?: MatchProduct;
  analysis: AnalysisResult;
}

export type DuelOutcome =
  | 'winner'
  /** Почти один состав. */
  | 'same'
  | 'tie'
  /** Умывалка и сыворотка: выбирать между ними не нужно. */
  | 'different'
  /** Не подходят оба. */
  | 'neither';

export type DuelReason =
  | { kind: 'fit' }
  | { kind: 'formula'; own: number; other: number }
  | { kind: 'goals'; goals: CareGoal[] }
  | { kind: 'actives'; own: number; other: number }
  | { kind: 'fragrance' }
  | { kind: 'pores' }
  | { kind: 'price' };

export interface DuelRow {
  id: 'fit' | 'formula' | 'actives' | 'fragrance' | 'pores' | 'price';
  /** Ключ перевода или число, как есть. */
  a: string | number;
  b: string | number;
  better: SideKey | null;
}

export interface DuelGoal {
  goal: CareGoal;
  a: number;
  b: number;
  /** Эта цель отмечена в анкете. */
  mine: boolean;
}

/** Можно ли оба в один вечер. */
export type Together = 'fine' | 'apart' | 'acids' | 'retinoids';

export interface Duel {
  outcome: DuelOutcome;
  winner: SideKey | null;
  reasons: DuelReason[];
  score: Record<SideKey, number | null>;
  fit: Record<SideKey, FitStatus>;
  rows: DuelRow[];
  goals: DuelGoal[];
  shared: IngredientCard[];
  only: Record<SideKey, IngredientCard[]>;
  together: Together;
  /** Насколько совпадают списки, 0..100. */
  overlap: number;
}

const SIDES: readonly SideKey[] = ['a', 'b'];
const HAIR_GOALS = new Set<CareGoal>(['scalp', 'growth', 'hair']);
const FIT_RANK: Record<FitStatus, number> = { good: 2, caution: 1, unknown: 1, avoid: 0 };

const namesOf = (analysis: AnalysisResult): string[] =>
  analysis.ingredients.map(({ name }) => name.toLowerCase());

/** Активы в порядке этикетки; одно вещество под двумя именами считается один раз. */
export function activesOf(names: readonly string[], cards: readonly IngredientCard[]) {
  const byName = new Map(
    cards.filter(isKeyActive).flatMap((card) => card.names.map((name) => [name, card] as const)),
  );
  const found = new Map<string, IngredientCard>();
  for (const raw of names) {
    const card = byName.get(raw) ?? byName.get(raw.replace(/\s*\([^)]*\)/g, '').trim());
    if (card && !found.has(card.id)) found.set(card.id, card);
  }
  return [...found.values()];
}

const poresLevel = (score: number): 'low' | 'mid' | 'high' =>
  score >= 75 ? 'low' : score >= 50 ? 'mid' : 'high';
const PORES_RANK = { low: 2, mid: 1, high: 0 } as const;

const better = (a: number, b: number): SideKey | null => (a === b ? null : a > b ? 'a' : 'b');

const bagItemOf = ({ id, name, analysis }: DuelSide): CosmeticBagItem => ({
  id,
  name,
  productType: analysis.productType as ProductType,
  ingredients: analysis.ingredients,
  addedAt: '',
  timeOfDay: 'both',
});

const ACIDS: readonly ActiveTag[] = ['aha', 'bha'];

export function togetherOf(a: readonly ActiveTag[], b: readonly ActiveTag[]): Together {
  const acids = [a, b].map((tags) => tags.some((tag) => ACIDS.includes(tag)));
  const retinoid = [a, b].map((tags) => tags.includes('retinoid'));
  const peroxide = [a, b].map((tags) => tags.includes('benzoyl_peroxide'));
  if (acids[0] && acids[1]) return 'acids';
  if (retinoid[0] && retinoid[1]) return 'retinoids';
  const crossed = (x: boolean[], y: boolean[]) => (x[0] && y[1]) || (x[1] && y[0]);
  return crossed(retinoid, acids) || crossed(retinoid, peroxide) ? 'apart' : 'fine';
}

export function buildDuel(
  a: DuelSide,
  b: DuelSide,
  profile: UserProfile,
  cards: readonly IngredientCard[],
): Duel {
  const lang = profile.language === 'en' ? 'en' : 'ru';
  const side = { a, b };
  const engine = compareTwoProducts(
    bagItemOf(a),
    a.analysis,
    bagItemOf(b),
    b.analysis,
    profile.skinType,
    lang,
  );
  const each = <T>(get: (one: DuelSide) => T): Record<SideKey, T> => ({ a: get(a), b: get(b) });

  const fit = each(({ analysis }) => evaluatePersonalFit(analysis, profile, lang).status);
  const score = each(({ analysis }) =>
    analysis.scoreWithheld ? null : Math.round(formulaView(analysis).overallScore),
  );
  const actives = each(({ analysis }) => activesOf(namesOf(analysis), cards));
  const fragrance = each(({ analysis }) => hasFragranceOrEssentialOil(namesOf(analysis)));
  const hair = SIDES.some((key) => isHairProductType(side[key].analysis.productType));

  const wanted = new Set(
    [...(profile.concerns ?? []), ...(hair ? (profile.hairConcerns ?? []) : [])].flatMap(
      (concern) => CONCERN_GOALS[concern] ?? [],
    ),
  );
  const count = (key: SideKey, goal: CareGoal) =>
    actives[key].filter((card) => card.goals.includes(goal)).length;
  const goals = [...new Set(SIDES.flatMap((key) => actives[key].flatMap((card) => card.goals)))]
    .filter((goal) => HAIR_GOALS.has(goal) === hair)
    .map((goal) => ({ goal, a: count('a', goal), b: count('b', goal), mine: wanted.has(goal) }))
    .sort(
      (x, y) =>
        Number(y.mine) - Number(x.mine) ||
        Math.abs(y.a - y.b) - Math.abs(x.a - x.b) ||
        y.a + y.b - (x.a + x.b),
    );

  const pores = engine.skinOnlyMetricsRelevant
    ? { a: engine.sideBySide.comedogenic.a.score, b: engine.sideBySide.comedogenic.b.score }
    : { a: null, b: null };

  const rows: DuelRow[] = [];
  if (fit.a !== 'unknown' && fit.b !== 'unknown')
    rows.push({
      id: 'fit',
      a: `fit.reason.${fit.a}`,
      b: `fit.reason.${fit.b}`,
      better: better(FIT_RANK[fit.a], FIT_RANK[fit.b]),
    });
  if (score.a !== null && score.b !== null)
    rows.push({ id: 'formula', a: score.a, b: score.b, better: better(score.a, score.b) });
  if (actives.a.length + actives.b.length > 0)
    rows.push({
      id: 'actives',
      a: actives.a.length,
      b: actives.b.length,
      better: better(actives.a.length, actives.b.length),
    });
  rows.push({
    id: 'fragrance',
    a: `comparison.fragrance.${fragrance.a ? 'yes' : 'no'}`,
    b: `comparison.fragrance.${fragrance.b ? 'yes' : 'no'}`,
    better: better(Number(!fragrance.a), Number(!fragrance.b)),
  });
  if (pores.a !== null && pores.b !== null) {
    const level = { a: poresLevel(pores.a), b: poresLevel(pores.b) };
    rows.push({
      id: 'pores',
      a: `comparison.pores.${level.a}`,
      b: `comparison.pores.${level.b}`,
      better: better(PORES_RANK[level.a], PORES_RANK[level.b]),
    });
  }
  if (a.product && b.product)
    rows.push({
      id: 'price',
      a: `comparison.price.${a.product.t}`,
      b: `comparison.price.${b.product.t}`,
      better: better(-a.product.t, -b.product.t),
    });

  // Сначала то, что важно этому человеку, и только потом балл формулы и мелочи.
  const mine = goals.filter((goal) => goal.mine);
  const mineOf = (key: SideKey) => mine.reduce((sum, goal) => sum + Math.min(3, goal[key]), 0);
  const weight = { a: 0, b: 0 };
  const give = (to: SideKey | null, points: number) => {
    if (to) weight[to] += points;
  };
  give(better(FIT_RANK[fit.a], FIT_RANK[fit.b]), fit.a === 'avoid' || fit.b === 'avoid' ? 100 : 3);
  if (score.a !== null && score.b !== null)
    give(better(score.a, score.b), Math.min(4, 1.5 * Math.abs(score.a - score.b)));
  const mineGap = mineOf('a') - mineOf('b');
  give(better(mineGap, 0), Math.min(3, Math.abs(mineGap)));
  const activeGap = actives.a.length - actives.b.length;
  give(Math.abs(activeGap) >= 2 ? better(activeGap, 0) : null, 1);
  give(rows.find(({ id }) => id === 'fragrance')?.better ?? null, 0.75);
  give(rows.find(({ id }) => id === 'pores')?.better ?? null, 0.75);
  give(rows.find(({ id }) => id === 'price')?.better ?? null, 0.5);

  const gap = weight.a - weight.b;
  const overlap = Math.round(engine.formulaMatch.overlapRatio * 100);
  const outcome: DuelOutcome =
    fit.a === 'avoid' && fit.b === 'avoid'
      ? 'neither'
      : engine.outcome === 'different_purposes'
        ? 'different'
        : engine.formulaMatch.likelySameFormula && Math.abs(gap) < 100
          ? 'same'
          : Math.abs(gap) < 1
            ? 'tie'
            : 'winner';
  const winner = outcome === 'winner' ? better(gap, 0) : null;

  return {
    outcome,
    winner,
    reasons: winner ? reasonsFor(winner) : [],
    score,
    fit,
    rows,
    goals,
    shared: actives.a.filter((card) => actives.b.some(({ id }) => id === card.id)),
    only: {
      a: actives.a.filter((card) => !actives.b.some(({ id }) => id === card.id)),
      b: actives.b.filter((card) => !actives.a.some(({ id }) => id === card.id)),
    },
    together: togetherOf(classifyItem(bagItemOf(a)), classifyItem(bagItemOf(b))),
    overlap,
  };

  function reasonsFor(key: SideKey): DuelReason[] {
    const other: SideKey = key === 'a' ? 'b' : 'a';
    const wins = (id: DuelRow['id']) => rows.some((row) => row.id === id && row.better === key);
    const reasons: DuelReason[] = [];
    if (wins('fit')) reasons.push({ kind: 'fit' });
    const strong = mine.filter((goal) => goal[key] > goal[other]).map(({ goal }) => goal);
    if (strong.length > 0) reasons.push({ kind: 'goals', goals: strong.slice(0, 2) });
    if (wins('formula') && score[key] !== null && score[other] !== null)
      reasons.push({ kind: 'formula', own: score[key], other: score[other] });
    if (wins('actives'))
      reasons.push({ kind: 'actives', own: actives[key].length, other: actives[other].length });
    if (wins('fragrance')) reasons.push({ kind: 'fragrance' });
    if (wins('pores')) reasons.push({ kind: 'pores' });
    if (wins('price')) reasons.push({ kind: 'price' });
    return reasons.slice(0, 3);
  }
}

/** Марка короче названия; у двух средств одной марки она ничего не различает. */
export const shortName = (side: DuelSide, other: DuelSide): string =>
  side.brand && side.brand !== other.brand ? side.brand : side.name;
