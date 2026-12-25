import type { MatchCategoryId } from './productsCompile';

export const FACE_GOALS = [
  'basic',
  'dryness',
  'breakouts',
  'blackheads',
  // Жирный блеск: цель, которую каталог закрывает данными (257 карточек с
  // признаком `oily`), но в словаре поиска её не было — запрос «крем от жирного
  // блеска» терял цель и получал тот же список, что и голое «крем». Имя
  // совпадает с анкетным goal id (match-goals.ts), чтобы две поверхности не
  // разошлись в терминологии.
  'shine',
  'redness',
  'marks',
  'lines',
  'sun',
] as const;
export type FaceGoal = (typeof FACE_GOALS)[number];

/**
 * Цели ухода за волосами. Совпадают по id с записями GOALS в
 * `src/data/match-goals.ts`, у которых `categories` содержит 'hair' — это
 * сверяет тест `faceTypes.hairGoals.test.ts`, иначе словарь здесь и анкета
 * разъехались бы молча.
 */
export const HAIR_GOALS = [
  'hair-loss',
  'hair-dandruff',
  'hair-dry',
  'hair-damage',
  'hair-frizz',
  'hair-color',
  'hair-volume',
  'hair-heat',
] as const;
export type HairGoal = (typeof HAIR_GOALS)[number];

/**
 * Цель любого органа. Текстовый поиск, пилюли уточнений и ссылки живут с обоими
 * словарями: раньше `goals` был только FaceGoal[], и «шампунь от перхоти» терял
 * намерение, оставаясь текстом.
 */
export type MatchGoalId = FaceGoal | HairGoal;

export const isHairGoal = (id: string): id is HairGoal =>
  (HAIR_GOALS as readonly string[]).includes(id);
export type FaceRole = 'cleanser' | 'moisturizer' | 'treatment' | 'sunscreen';
export type RetailerId = 'goldapple' | 'holyshop' | 'cremshop';
export const RETAILER_HOSTS: Record<RetailerId, string> = {
  goldapple: 'goldapple.ru',
  holyshop: 'hollyshop.ru',
  cremshop: 'cream.shop',
};
export type SkinComfort = 'dry' | 'oily' | 'combination' | 'comfortable' | 'unknown';
export interface FaceIntent {
  goal: FaceGoal;
  budget: number | null;
  retailers: RetailerId[];
  comfort: SkinComfort;
  reactive: 'yes' | 'no' | 'unknown';
  /** Session-only confirmation; never inferred from a default profile boolean. */
  activeConfirmed: boolean;
  category?: MatchCategoryId;
}
export const DEFAULT_FACE_INTENT: FaceIntent = {
  goal: 'basic',
  budget: 3000,
  retailers: [],
  comfort: 'unknown',
  reactive: 'unknown',
  activeConfirmed: false,
};
export interface EvidenceSource {
  url: string;
  checkedAt: string;
  kind: 'retailer' | 'manufacturer' | 'study' | 'guideline';
}
export interface Observation<T> {
  value: T;
  source: EvidenceSource;
}
export interface RetailOffer {
  retailer: RetailerId;
  sku: string;
  url: string;
  package: { quantity: number; unit: 'ml' | 'g' };
  /** Public price only. Conditional discounts are excluded from budget eligibility. */
  price?: Observation<number>;
  conditions?: string;
  stock?: Observation<'in_stock' | 'out_of_stock' | 'unknown'>;
  rating?: Observation<{
    value: number;
    scale: number;
    count: number;
    scope: 'variant' | 'product-family';
  }>;
  bestseller?: Observation<string>;
}
export interface GoalSupport {
  goal: FaceGoal;
  level: 'direct' | 'supporting';
  basis: 'formula' | 'documented-dose' | 'protection-label' | 'product-study';
  /** References establish the claim's origin, not independent clinical proof. */
  sources: EvidenceSource[];
  reason: { en: string; ru: string };
}
export interface CuratedFaceProduct {
  id: string;
  brand: string;
  name: string;
  formulaVersion: string;
  market: string;
  category: Exclude<MatchCategoryId, 'hair'>;
  role: FaceRole;
  rinseOff: boolean;
  rawInci: string[];
  formulaSource: EvidenceSource;
  complete: boolean;
  image?: string;
  images?: string[];
  imageSource?: EvidenceSource;
  support: GoalSupport[];
  comfort: SkinComfort[];
  activeLevel: 'basic' | 'targeted' | 'intensive';
  pregnancy: 'avoid' | 'not-assessed';
  caveat: { en: string; ru: string };
  concentrations?: Array<{ ingredient: string; percent: number; source: EvidenceSource }>;
  spf?: { value: number; uva: string; source: EvidenceSource };
  offers: RetailOffer[];
}
export interface CuratedCatalog {
  version: 1;
  target: number;
  products: CuratedFaceProduct[];
}
export interface FaceAssessment {
  support: GoalSupport;
  offer?: RetailOffer;
  status: 'eligible' | 'check-offer' | 'supporting';
  components: {
    fit: number;
    tolerance: number;
    value: number;
    popularity: number;
    retailer: number;
  };
  label?: 'main' | 'value' | 'popular';
}
