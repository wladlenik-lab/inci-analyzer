/**
 * match-goals.ts — goal & question catalog for «Мэтч» (plan Step 6).
 *
 * The inversion: we ask the user about OUTCOMES they understand ("get rid of
 * blackheads", "dryness"), not INCI names. Ingredients/traits live here only as
 * hidden scoring markers. Copy (titles, why-we-ask) lives in i18n under
 * match.goals.<id>.* and match.questions.<id>.*.
 */
import type { MatchCategoryId, HairSubCategory } from '../services/match/productsCompile';
import type { MatchPalette } from './matchPalettes';

export interface GoalDef {
  id: string;
  palette: MatchPalette;
  categories: MatchCategoryId[];
  /** Hidden INCI markers this goal scores against. */
  markers: string[];
  /** For `hair` goals: the hair steps this outcome is relevant to. */
  hairSub?: HairSubCategory[];
}

export interface QuestionEffect {
  boostMarkers?: string[];
  /** Favor products carrying these traits (e.g. fragrance-free). */
  boostTraits?: string[];
}

export interface QuestionDef {
  id: string;
  categories: MatchCategoryId[];
  yes: QuestionEffect;
  no: QuestionEffect;
}

export const GOALS: GoalDef[] = [
  {
    id: 'blackheads',
    palette: 'acids',
    categories: ['serum', 'cleanser', 'mask', 'toner', 'cream', 'exfoliant'],
    markers: [
      'salicylic acid',
      'niacinamide',
      'kaolin',
      'charcoal powder',
      'bentonite',
      'witch hazel',
    ],
  },
  {
    id: 'dryness',
    palette: 'hydration',
    categories: ['serum', 'cream', 'toner', 'mask', 'cleanser'],
    markers: [
      'sodium hyaluronate',
      'hyaluronic acid',
      'ceramide np',
      'squalane',
      'glycerin',
      'urea',
      'panthenol',
    ],
  },
  {
    id: 'wrinkles',
    palette: 'antiage',
    categories: ['serum', 'cream'],
    markers: [
      'retinol',
      'retinal',
      'adenosine',
      'palmitoyl tripeptide-1',
      'ascorbic acid',
      'bakuchiol',
    ],
  },
  {
    id: 'redness',
    palette: 'soothing',
    categories: ['serum', 'cream', 'toner'],
    markers: [
      'centella asiatica extract',
      'madecassoside',
      'panthenol',
      'allantoin',
      'aloe barbadensis leaf juice',
      'azelaic acid',
    ],
  },
  {
    id: 'postacne',
    palette: 'radiance',
    categories: ['serum', 'toner', 'cream', 'exfoliant'],
    markers: [
      'niacinamide',
      'ascorbic acid',
      'alpha-arbutin',
      'azelaic acid',
      'glycolic acid',
      'galactomyces ferment filtrate',
    ],
  },
  {
    id: 'shine',
    palette: 'clay',
    categories: ['serum', 'cream', 'cleanser', 'toner'],
    markers: ['niacinamide', 'kaolin', 'witch hazel', 'salicylic acid'],
  },
  {
    id: 'spf-daily',
    palette: 'spf',
    categories: ['spf'],
    markers: ['titanium dioxide', 'niacinamide', 'sodium hyaluronate'],
  },
  {
    id: 'spf-active',
    palette: 'spf',
    categories: ['spf'],
    markers: ['zinc oxide', 'titanium dioxide'],
  },
  {
    id: 'pores-deep',
    palette: 'clay',
    categories: ['mask', 'cleanser'],
    markers: ['kaolin', 'bentonite', 'charcoal powder', 'salicylic acid'],
  },
  {
    id: 'glow',
    palette: 'radiance',
    categories: ['mask', 'serum', 'toner', 'exfoliant'],
    markers: [
      'galactomyces ferment filtrate',
      'ascorbic acid',
      'rosa damascena flower water',
      'niacinamide',
    ],
  },
  // ── Face pads: the goal IS the desired effect (one of, plan Step 7) ──
  {
    id: 'pad-sooth',
    palette: 'soothing',
    categories: ['pads'],
    markers: [
      'centella asiatica extract',
      'panthenol',
      'allantoin',
      'madecassoside',
      'aloe barbadensis leaf juice',
    ],
  },
  {
    id: 'pad-exfol',
    palette: 'acids',
    categories: ['pads'],
    markers: ['salicylic acid', 'glycolic acid', 'lactic acid', 'witch hazel'],
  },
  {
    id: 'pad-bright',
    palette: 'radiance',
    categories: ['pads'],
    markers: ['niacinamide', 'ascorbic acid', 'alpha-arbutin', 'galactomyces ferment filtrate'],
  },
  {
    id: 'pad-hydra',
    palette: 'hydration',
    categories: ['pads'],
    markers: ['sodium hyaluronate', 'hyaluronic acid', 'glycerin', 'panthenol'],
  },
  // ── Hair care goals (plan Step 7) — now sub-type aware with real actives ──
  {
    id: 'hair-loss',
    palette: 'antiage',
    categories: ['hair'],
    hairSub: ['shampoo', 'scalp', 'hair_serum'],
    markers: [
      'caffeine',
      'niacinamide',
      'rosmarinus officinalis leaf oil',
      'serenoa serrulata fruit extract',
      'acetyl tetrapeptide-3',
      'biotinoyl tripeptide-1',
      'adenosine',
      'panthenol',
    ],
  },
  {
    id: 'hair-dandruff',
    palette: 'clay',
    categories: ['hair'],
    hairSub: ['shampoo', 'scalp'],
    markers: [
      'zinc pyrithione',
      'piroctone olamine',
      'climbazole',
      'ketoconazole',
      'salicylic acid',
      'melaleuca alternifolia leaf oil',
      'selenium sulfide',
      'zinc pca',
      'pantothenic acid',
    ],
  },
  {
    id: 'hair-dry',
    palette: 'oils',
    categories: ['hair'],
    hairSub: ['shampoo', 'conditioner', 'hair_mask', 'hair_oil', 'leave_in', 'hair_serum'],
    markers: [
      'glycerin',
      'panthenol',
      'sodium hyaluronate',
      'aloe barbadensis leaf juice',
      'butyrospermum parkii butter',
      'argania spinosa kernel oil',
      'cetyl alcohol',
      'behentrimonium methosulfate',
    ],
  },
  {
    id: 'hair-damage',
    palette: 'repair',
    categories: ['hair'],
    hairSub: ['hair_mask', 'conditioner', 'shampoo', 'hair_serum', 'leave_in'],
    markers: [
      'hydrolyzed keratin',
      'hydrolyzed wheat protein',
      'hydrolyzed soy protein',
      'hydrolyzed corn protein',
      'hydrolyzed rice protein',
      'hydrolyzed silk',
      'creatine',
      'bis-aminopropyl diglycol dimaleate',
      'ceramide np',
    ],
  },
  {
    id: 'hair-frizz',
    palette: 'oils',
    categories: ['hair'],
    hairSub: ['leave_in', 'hair_oil', 'hair_mask', 'conditioner', 'styling'],
    markers: [
      'dimethicone',
      'cyclopentasiloxane',
      'behentrimonium chloride',
      'argania spinosa kernel oil',
      'camelina sativa seed oil',
      'hydroxyethyl cetearamidopropyl dimonium chloride',
    ],
  },
  {
    id: 'hair-color',
    palette: 'radiance',
    categories: ['hair'],
    hairSub: ['shampoo', 'conditioner', 'hair_mask', 'leave_in', 'hair_serum'],
    markers: [
      'panthenol',
      'tocopherol',
      'hydrolyzed wheat protein',
      'cetrimonium chloride',
      'helianthus annuus seed oil',
    ],
  },
  {
    id: 'hair-volume',
    palette: 'neutral',
    categories: ['hair'],
    hairSub: ['shampoo', 'conditioner', 'leave_in', 'styling'],
    markers: ['hydrolyzed rice protein', 'panthenol', 'caffeine', 'keratin', 'biotin'],
  },
  {
    id: 'hair-heat',
    palette: 'repair',
    categories: ['hair'],
    hairSub: ['leave_in', 'styling', 'hair_oil'],
    markers: [
      'dimethicone',
      'cyclopentasiloxane',
      'panthenol',
      'hydroxyethyl cetearamidopropyl dimonium chloride',
    ],
  },
];

export const QUESTIONS: QuestionDef[] = [
  {
    id: 'q-shine',
    categories: ['serum', 'cream', 'cleanser', 'toner', 'mask'],
    yes: { boostMarkers: ['niacinamide', 'kaolin', 'witch hazel', 'salicylic acid'] },
    no: { boostMarkers: ['squalane', 'ceramide np'] },
  },
  {
    id: 'q-tight',
    categories: ['serum', 'cream', 'toner', 'cleanser', 'mask'],
    yes: { boostMarkers: ['sodium hyaluronate', 'ceramide np', 'glycerin', 'panthenol'] },
    no: {},
  },
  {
    id: 'q-inflam',
    categories: ['serum', 'cream', 'toner', 'mask', 'cleanser'],
    yes: {
      boostMarkers: ['centella asiatica extract', 'panthenol', 'azelaic acid', 'salicylic acid'],
    },
    no: {},
  },
  {
    id: 'q-react',
    categories: ['serum', 'cream', 'toner', 'mask', 'cleanser', 'spf', 'pads', 'exfoliant'],
    yes: { boostTraits: ['no-fragrance', 'no-essential-oils', 'no-alcohol'] },
    no: {},
  },
  {
    id: 'q-pores',
    categories: ['serum', 'cream', 'toner', 'cleanser', 'pads', 'exfoliant'],
    yes: { boostMarkers: ['niacinamide', 'kaolin', 'witch hazel', 'salicylic acid'] },
    no: {},
  },
  {
    id: 'q-flaking',
    categories: ['serum', 'cream', 'toner', 'pads'],
    yes: { boostMarkers: ['urea', 'panthenol', 'squalane', 'ceramide np'] },
    no: {},
  },
  // Hair-refining questions (plan Step 7)
  {
    id: 'q-hair-itch',
    categories: ['hair'],
    yes: { boostMarkers: ['melaleuca alternifolia leaf oil', 'panthenol', 'allantoin'] },
    no: {},
  },
  {
    id: 'q-hair-color',
    categories: ['hair'],
    yes: { boostMarkers: ['panthenol', 'tocopherol', 'ascorbic acid'] },
    no: {},
  },
  {
    id: 'q-hair-oily',
    categories: ['hair'],
    yes: { boostMarkers: ['caffeine', 'niacinamide', 'salicylic acid'] },
    no: { boostMarkers: ['squalane', 'argania spinosa kernel oil'] },
  },
  {
    id: 'q-hair-frizz',
    categories: ['hair'],
    yes: { boostMarkers: ['squalane', 'panthenol', 'glycerin'] },
    no: {},
  },
  {
    id: 'q-hair-thin',
    categories: ['hair'],
    yes: { boostMarkers: ['caffeine', 'niacinamide'] },
    no: { boostMarkers: ['squalane', 'panthenol'] },
  },
  // ── Extra discriminating face questions (deeper Akinator, plan Step 7) ──
  {
    id: 'q-matte',
    categories: ['serum', 'cream', 'toner', 'cleanser', 'pads'],
    yes: { boostMarkers: ['niacinamide', 'kaolin', 'witch hazel'] },
    no: {},
  },
  {
    id: 'q-barrier',
    categories: ['serum', 'cream', 'toner', 'pads'],
    yes: { boostMarkers: ['ceramide np', 'panthenol', 'squalane'] },
    no: {},
  },
  {
    id: 'q-pigment',
    categories: ['serum', 'cream', 'toner', 'pads', 'exfoliant'],
    yes: { boostMarkers: ['niacinamide', 'ascorbic acid', 'alpha-arbutin', 'azelaic acid'] },
    no: {},
  },
  {
    id: 'q-antiage',
    categories: ['serum', 'cream'],
    yes: { boostMarkers: ['retinol', 'adenosine', 'palmitoyl tripeptide-1', 'bakuchiol'] },
    no: {},
  },
  {
    id: 'q-acne-active',
    categories: ['serum', 'cream', 'cleanser', 'pads'],
    yes: { boostMarkers: ['salicylic acid', 'melaleuca alternifolia leaf oil', 'azelaic acid'] },
    no: {},
  },
  {
    id: 'q-hydrate-deep',
    categories: ['serum', 'cream', 'toner', 'mask', 'pads'],
    yes: { boostMarkers: ['sodium hyaluronate', 'glycerin', 'urea'] },
    no: {},
  },
  {
    id: 'q-soothe',
    categories: ['serum', 'cream', 'toner', 'mask', 'pads', 'exfoliant'],
    yes: { boostMarkers: ['centella asiatica extract', 'panthenol', 'allantoin', 'madecassoside'] },
    no: {},
  },
  {
    id: 'q-exfol',
    categories: ['serum', 'toner', 'mask', 'pads', 'cleanser', 'exfoliant'],
    yes: { boostMarkers: ['glycolic acid', 'lactic acid', 'salicylic acid'] },
    no: {},
  },
  {
    id: 'q-pad-acne',
    categories: ['pads'],
    yes: { boostMarkers: ['salicylic acid', 'melaleuca alternifolia leaf oil'] },
    no: {},
  },
  {
    id: 'q-pad-sensitive',
    categories: ['pads'],
    yes: { boostMarkers: ['centella asiatica extract', 'panthenol', 'allantoin'] },
    no: {},
  },
  {
    id: 'q-spf-sensitive',
    categories: ['spf'],
    yes: { boostMarkers: ['zinc oxide', 'titanium dioxide'] },
    no: {},
  },
  {
    id: 'q-spf-matte',
    categories: ['spf'],
    yes: { boostMarkers: ['niacinamide', 'silica'] },
    no: {},
  },
  // ── More discriminating hair questions (plan Step 7 upgrade) ──
  {
    id: 'q-hair-heat',
    categories: ['hair'],
    yes: { boostMarkers: ['dimethicone', 'cyclopentasiloxane', 'panthenol'] },
    no: {},
  },
  {
    id: 'q-hair-protein',
    categories: ['hair'],
    yes: {
      boostMarkers: ['hydrolyzed keratin', 'hydrolyzed wheat protein', 'creatine'],
    },
    no: { boostMarkers: ['behentrimonium methosulfate', 'cetyl alcohol'] },
  },
  {
    id: 'q-hair-silicone-free',
    categories: ['hair'],
    yes: { boostTraits: ['no-silicones'] },
    no: {},
  },
  {
    id: 'q-hair-treated',
    categories: ['hair'],
    yes: { boostMarkers: ['keratin', 'panthenol', 'ceramide np', 'tocopherol'] },
    no: {},
  },
];

export function goalsFor(category: MatchCategoryId): GoalDef[] {
  return GOALS.filter((g) => g.categories.includes(category));
}

export function questionsFor(category: MatchCategoryId): QuestionDef[] {
  return QUESTIONS.filter((q) => q.categories.includes(category));
}

export function getGoal(id: string): GoalDef | undefined {
  return GOALS.find((g) => g.id === id);
}

/** Hair sub-types (steps) relevant to a hair goal; empty = all hair steps. */
export function hairSubtypesForGoal(goalId: string): HairSubCategory[] {
  return getGoal(goalId)?.hairSub ?? [];
}

/** Face concern key → best goal id. */
const CONCERN_TO_GOAL: Record<string, string> = {
  acne: 'blackheads',
  pore_care: 'blackheads',
  hydration: 'dryness',
  dryness: 'dryness',
  barrier: 'redness',
  sensitive: 'redness',
  brightening: 'postacne',
  even_tone: 'postacne',
  post_acne: 'postacne',
  anti_aging: 'wrinkles',
  antiaging: 'wrinkles',
};

/** Hair concern key (UserProfile.hairConcerns) → best hair goal id. */
const HAIR_CONCERN_TO_GOAL: Record<string, string> = {
  growth: 'hair-loss',
  dandruff: 'hair-dandruff',
  frizz: 'hair-frizz',
  volume: 'hair-volume',
  breakage: 'hair-damage',
  split_ends: 'hair-damage',
  dryness: 'hair-dry',
  oiliness: 'hair-volume',
  color_protection: 'hair-color',
  heat_protection: 'hair-heat',
};

/**
 * Suggest a starting goal for a category from the user's saved concerns so the
 * picker opens pre-focused. `hairConcerns` are consulted only for the hair
 * category. Returns null when nothing maps.
 */
export function startingGoalFor(
  category: MatchCategoryId,
  concerns: string[] = [],
  hairConcerns: string[] = [],
): string | null {
  const ids = new Set(goalsFor(category).map((g) => g.id));
  const map = category === 'hair' ? HAIR_CONCERN_TO_GOAL : CONCERN_TO_GOAL;
  const source = category === 'hair' ? hairConcerns : concerns;
  for (const c of source) {
    const g = map[c];
    if (g && ids.has(g)) return g;
  }
  return null;
}

/**
 * Questions we can answer from the profile without asking (shortens the quiz and
 * keeps safety consistent). Never overrides an explicit user answer — the caller
 * merges these UNDER the real answers.
 */
export function autoAnswers(
  category: MatchCategoryId,
  profile: { sensitivity?: string; colorTreated?: boolean },
): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (category !== 'hair' && profile.sensitivity === 'high') out['q-react'] = true;
  if (category === 'hair' && profile.colorTreated) out['q-hair-treated'] = true;
  return out;
}
