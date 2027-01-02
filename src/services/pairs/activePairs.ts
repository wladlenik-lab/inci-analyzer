/**
 * «Что с чем»: можно ли два актива в один уход. Правила написаны руками по парам классов,
 * тексты лежат в словаре (`pairs.why`). Нет правила — значит, спорить им не о чем.
 */
import { isKeyActive } from '../ingredients/ingredientCards';
import type { IngredientCard } from '../ingredients/types';

type Kind =
  | 'retinoid'
  | 'adapalene'
  | 'bakuchiol'
  | 'acid'
  | 'softAcid'
  | 'azelaic'
  | 'vitaminC'
  | 'peroxide'
  | 'niacinamide'
  | 'copper'
  | 'peptide'
  | 'antioxidant'
  | 'tone'
  | 'barrier'
  | 'water'
  | 'oil'
  | 'uv'
  | 'clay'
  | 'other';

export type Verdict = 'boost' | 'ok' | 'apart';

/** Как развести: по половинам дня или по разным вечерам. */
export type Split = { kind: 'day'; am: string; pm: string } | { kind: 'evenings' };

export interface PairAnswer {
  verdict: Verdict;
  /** Ключ объяснения в `pairs.why`. */
  why: string;
  split?: Split;
  /** Что нанести раньше, если порядок важен. */
  first?: string;
}

const NAMED: Record<string, Kind> = {
  retinol: 'retinoid',
  retinal: 'retinoid',
  'retinyl palmitate': 'retinoid',
  'hydroxypinacolone retinoate': 'retinoid',
  tretinoin: 'retinoid',
  adapalene: 'adapalene',
  bakuchiol: 'bakuchiol',
  'salicylic acid': 'acid',
  'glycolic acid': 'acid',
  'lactic acid': 'acid',
  'mandelic acid': 'acid',
  'malic acid': 'acid',
  'tartaric acid': 'acid',
  'capryloyl salicylic acid': 'acid',
  'trichloroacetic acid': 'acid',
  gluconolactone: 'softAcid',
  'lactobionic acid': 'softAcid',
  'maltobionic acid': 'softAcid',
  'azelaic acid': 'azelaic',
  'potassium azeloyl diglycinate': 'azelaic',
  'ascorbic acid': 'vitaminC',
  'benzoyl peroxide': 'peroxide',
  niacinamide: 'niacinamide',
  'copper tripeptide-1': 'copper',
  tocopherol: 'antioxidant',
  'tocopheryl acetate': 'antioxidant',
  'ferulic acid': 'antioxidant',
  'alpha-arbutin': 'tone',
  'tranexamic acid': 'tone',
  'kojic acid': 'tone',
  '4-butylresorcinol': 'tone',
  'isobutylamido thiazolyl resorcinol': 'tone',
  'ascorbyl glucoside': 'tone',
  'sodium ascorbyl phosphate': 'tone',
  'magnesium ascorbyl phosphate': 'tone',
  '3-o-ethyl ascorbic acid': 'tone',
  'ascorbyl tetraisopalmitate': 'tone',
  panthenol: 'barrier',
  allantoin: 'barrier',
  madecassoside: 'barrier',
  'centella asiatica extract': 'barrier',
  ectoin: 'barrier',
  'beta-glucan': 'barrier',
};

export function kindOf({ id, role }: Pick<IngredientCard, 'id' | 'role'>): Kind {
  if (NAMED[id]) return NAMED[id];
  switch (role) {
    case 'peptide':
      return 'peptide';
    case 'lipid':
      return 'barrier';
    case 'humectant':
      return 'water';
    case 'oil':
      return 'oil';
    case 'uv':
      return 'uv';
    case 'sorbent':
      return 'clay';
    case 'antioxidant':
      return 'antioxidant';
    default:
      return 'other';
  }
}

interface Rule {
  pair: [Kind, Kind];
  verdict: Verdict;
  why: string;
  /** Какой из классов ставить утром; второй остаётся на вечер. */
  morning?: Kind;
}

const RULES: Rule[] = [
  { pair: ['retinoid', 'acid'], verdict: 'apart', why: 'retinoidAcid' },
  { pair: ['adapalene', 'acid'], verdict: 'apart', why: 'retinoidAcid' },
  { pair: ['retinoid', 'softAcid'], verdict: 'apart', why: 'retinoidSoftAcid' },
  { pair: ['retinoid', 'retinoid'], verdict: 'apart', why: 'twoRetinoids' },
  { pair: ['retinoid', 'adapalene'], verdict: 'apart', why: 'twoRetinoids' },
  {
    pair: ['retinoid', 'vitaminC'],
    verdict: 'apart',
    why: 'retinoidVitaminC',
    morning: 'vitaminC',
  },
  {
    pair: ['adapalene', 'vitaminC'],
    verdict: 'apart',
    why: 'retinoidVitaminC',
    morning: 'vitaminC',
  },
  {
    pair: ['retinoid', 'peroxide'],
    verdict: 'apart',
    why: 'retinoidPeroxide',
    morning: 'peroxide',
  },
  { pair: ['adapalene', 'peroxide'], verdict: 'boost', why: 'adapalenePeroxide' },
  { pair: ['retinoid', 'azelaic'], verdict: 'apart', why: 'retinoidAzelaic' },
  { pair: ['retinoid', 'niacinamide'], verdict: 'boost', why: 'retinoidNiacinamide' },
  { pair: ['adapalene', 'niacinamide'], verdict: 'boost', why: 'retinoidNiacinamide' },
  { pair: ['retinoid', 'barrier'], verdict: 'boost', why: 'retinoidBarrier' },
  { pair: ['adapalene', 'barrier'], verdict: 'boost', why: 'retinoidBarrier' },
  { pair: ['retinoid', 'water'], verdict: 'boost', why: 'retinoidWater' },
  { pair: ['retinoid', 'bakuchiol'], verdict: 'ok', why: 'retinoidBakuchiol' },
  { pair: ['retinoid', 'uv'], verdict: 'boost', why: 'retinoidUv', morning: 'uv' },
  { pair: ['adapalene', 'uv'], verdict: 'boost', why: 'retinoidUv', morning: 'uv' },
  { pair: ['acid', 'acid'], verdict: 'apart', why: 'twoAcids' },
  { pair: ['acid', 'softAcid'], verdict: 'apart', why: 'twoAcids' },
  { pair: ['acid', 'azelaic'], verdict: 'apart', why: 'acidAzelaic', morning: 'azelaic' },
  { pair: ['acid', 'vitaminC'], verdict: 'apart', why: 'acidVitaminC', morning: 'vitaminC' },
  { pair: ['acid', 'peroxide'], verdict: 'apart', why: 'acidPeroxide' },
  { pair: ['acid', 'peptide'], verdict: 'apart', why: 'acidPeptide', morning: 'peptide' },
  { pair: ['acid', 'copper'], verdict: 'apart', why: 'acidPeptide', morning: 'copper' },
  { pair: ['acid', 'clay'], verdict: 'apart', why: 'acidClay' },
  { pair: ['acid', 'niacinamide'], verdict: 'ok', why: 'acidNiacinamide' },
  { pair: ['acid', 'barrier'], verdict: 'boost', why: 'acidBarrier' },
  { pair: ['acid', 'water'], verdict: 'boost', why: 'acidWater' },
  { pair: ['acid', 'uv'], verdict: 'boost', why: 'acidUv', morning: 'uv' },
  { pair: ['vitaminC', 'antioxidant'], verdict: 'boost', why: 'vitaminCE' },
  { pair: ['vitaminC', 'niacinamide'], verdict: 'ok', why: 'vitaminCNiacinamide' },
  { pair: ['vitaminC', 'uv'], verdict: 'boost', why: 'vitaminCUv' },
  { pair: ['vitaminC', 'copper'], verdict: 'apart', why: 'vitaminCCopper', morning: 'vitaminC' },
  {
    pair: ['vitaminC', 'peroxide'],
    verdict: 'apart',
    why: 'vitaminCPeroxide',
    morning: 'vitaminC',
  },
  { pair: ['peroxide', 'niacinamide'], verdict: 'boost', why: 'peroxideNiacinamide' },
  { pair: ['peroxide', 'barrier'], verdict: 'boost', why: 'peroxideNiacinamide' },
  { pair: ['azelaic', 'niacinamide'], verdict: 'boost', why: 'azelaicNiacinamide' },
  { pair: ['niacinamide', 'tone'], verdict: 'boost', why: 'toneTogether' },
  { pair: ['azelaic', 'tone'], verdict: 'boost', why: 'toneTogether' },
  { pair: ['vitaminC', 'tone'], verdict: 'boost', why: 'toneTogether' },
  { pair: ['tone', 'tone'], verdict: 'boost', why: 'toneTogether' },
  { pair: ['tone', 'uv'], verdict: 'boost', why: 'toneUv' },
  { pair: ['water', 'oil'], verdict: 'boost', why: 'waterOil' },
  { pair: ['water', 'barrier'], verdict: 'boost', why: 'waterBarrier' },
  { pair: ['oil', 'uv'], verdict: 'apart', why: 'oilUv', morning: 'uv' },
  { pair: ['uv', 'uv'], verdict: 'ok', why: 'twoUv' },
];

/** От водянистого к плотному, SPF всегда последний. */
const LAYER: Record<Kind, number> = {
  acid: 1,
  softAcid: 1,
  vitaminC: 1,
  water: 2,
  niacinamide: 2,
  tone: 2,
  peptide: 2,
  copper: 2,
  antioxidant: 2,
  other: 2,
  azelaic: 3,
  peroxide: 3,
  retinoid: 3,
  adapalene: 3,
  bakuchiol: 3,
  clay: 0,
  barrier: 4,
  oil: 5,
  uv: 6,
};

export function pairOf(a: IngredientCard, b: IngredientCard): PairAnswer {
  const kinds = [kindOf(a), kindOf(b)] as const;
  const rule = RULES.find(
    ({ pair: [x, y] }) => (x === kinds[0] && y === kinds[1]) || (x === kinds[1] && y === kinds[0]),
  );
  const verdict = rule?.verdict ?? 'ok';
  if (rule?.morning) {
    const am = kinds[0] === rule.morning ? a : b;
    const pm = am === a ? b : a;
    return { verdict, why: rule.why, split: { kind: 'day', am: am.id, pm: pm.id } };
  }
  if (verdict === 'apart') return { verdict, why: rule!.why, split: { kind: 'evenings' } };
  const [la, lb] = kinds.map((kind) => LAYER[kind]);
  return {
    verdict,
    why: rule?.why ?? 'neutral',
    first: la === lb ? undefined : la < lb ? a.id : b.id,
  };
}

/** С чего начать, если человек ещё ничего не выбрал. */
export const POPULAR = [
  'retinol',
  'niacinamide',
  'ascorbic acid',
  'salicylic acid',
  'glycolic acid',
  'azelaic acid',
  'sodium hyaluronate',
  'ceramide np',
  'panthenol',
  'copper tripeptide-1',
  'acetyl hexapeptide-8',
  'benzoyl peroxide',
  'bakuchiol',
  'alpha-arbutin',
  'squalane',
  'zinc oxide',
];

export const pairable = (cards: readonly IngredientCard[]): IngredientCard[] =>
  cards.filter(isKeyActive);
