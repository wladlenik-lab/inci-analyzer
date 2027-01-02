/** Чем компонент занят в средстве. Одно слово на карточке. */
export const ROLES = [
  // О них написано подробно.
  'active',
  'acid',
  'vitamin',
  'antioxidant',
  'peptide',
  'humectant',
  'lipid',
  'oil',
  'extract',
  'ferment',
  'protein',
  'uv',
  'sorbent',
  // О них хватает пары фраз.
  'emollient',
  'silicone',
  'surfactant',
  'emulsifier',
  'thickener',
  'preservative',
  'fragrance',
  'colorant',
  'solvent',
  'stabilizer',
  'film',
  'conditioner',
  'filler',
  'base',
] as const;
export type Role = (typeof ROLES)[number];

/** Цели ухода, которые компонент закрывает. */
export const CARE_GOALS = [
  'hydration',
  'barrier',
  'soothing',
  'redness',
  'acne',
  'sebum',
  'pores',
  'smooth',
  'glow',
  'pigment',
  'wrinkles',
  'firmness',
  'eyes',
  'protection',
  'sun',
  'scalp',
  'growth',
  'hair',
] as const;
export type CareGoal = (typeof CARE_GOALS)[number];

/** Написанное руками. Ключи короткие: файл едет на телефон целиком. */
export interface CardSource {
  /** Русское имя. */
  n: string;
  r: Role;
  g?: CareGoal[];
  /** Рабочая концентрация. */
  d?: string;
  /** Что это. */
  w: string;
  /** Как работает и зачем в уходе. Есть только у активов. */
  h?: string;
  u?: string;
  /** О чём предупредить. */
  x?: string;
  /** Английское имя, если INCI непонятен, и короткий текст. */
  en?: string;
  e: string;
}

export interface CardsFile {
  cards: Record<string, CardSource>;
  /** Другое написание или близкая форма → ключ карточки. */
  same: Record<string, string>;
}

export interface IngredientCard {
  /** Ключ карточки; у автоматической — само имя. */
  id: string;
  name: string;
  /** Имя с этикетки, если заголовок другой. */
  inci: string | null;
  role: Role;
  goals: CareGoal[];
  dose?: string;
  what: string;
  how?: string;
  why?: string;
  caution?: string;
  /** INCI-имена в каталоге: по ним ищем средства и статьи. */
  names: string[];
  /** false — короткая справка, собранная по назначению компонента. */
  written: boolean;
}
