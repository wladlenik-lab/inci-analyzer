/**
 * categoryRegistry.ts (9.6b) — single declarative source of truth for product
 * domains (`face`, `hair`, and future-ready `body`, `makeup`) and their
 * subcategories.
 *
 * Adding a new product domain (e.g. body care or decorative cosmetics) now
 * requires enabling its entry here + adding subcategories/translations instead
 * of hunting binary `=== 'face' ? ... : ...` checks across 20+ files.
 */
import type { CategoryType, Subcategory } from '../types';

export interface CategoryDomainConfig {
  id: CategoryType;
  /** Only enabled domains appear in Home / Subcategory pickers. */
  enabled: boolean;
  homeTitleKey: string;
  homeSubtitleKey: string;
  subcategoryTitleKey: string;
  surface: 'skin' | 'hair' | 'body';
  icon: 'Sprout' | 'Wheat' | 'Heart' | 'Sparkles';
  cardClass: string;
  iconClass: string;
  subcategories: Subcategory[];
}

export const FACE_SUBCATEGORIES: Subcategory[] = [
  {
    id: 'toner',
    title: 'Тонер',
    description: 'Балансирующий уход',
    icon: 'Droplets',
    type: 'face',
  },
  {
    id: 'pads',
    title: 'Пэды для лица',
    description: 'Тонер и эксфолиант в формате пэдов',
    icon: 'CircleDot',
    type: 'face',
  },
  {
    id: 'serum',
    title: 'Сыворотка',
    description: 'Концентрированный уход',
    icon: 'Pipette',
    type: 'face',
  },
  { id: 'cream', title: 'Крем', description: 'Увлажнение и защита', icon: 'Shield', type: 'face' },
  { id: 'spf', title: 'SPF / Санскрин', description: 'Солнцезащита', icon: 'Sun', type: 'face' },
  {
    id: 'cleanser',
    title: 'Очищение',
    description: 'Пенки, гели, масла',
    icon: 'Sparkles',
    type: 'face',
  },
  {
    id: 'eye_cream',
    title: 'Крем для глаз',
    description: 'Уход за контуром',
    icon: 'Eye',
    type: 'face',
  },
  {
    id: 'mask',
    title: 'Маска',
    description: 'Интенсивный уход',
    icon: 'FlaskConical',
    type: 'face',
  },
  {
    id: 'exfoliant',
    title: 'Эксфолиант',
    description: 'AHA/BHA/PHA',
    icon: 'RefreshCw',
    type: 'face',
  },
  {
    id: 'face_oil',
    title: 'Масло для лица',
    description: 'Питательный уход',
    icon: 'Leaf',
    type: 'face',
  },
  {
    id: 'essence',
    title: 'Эссенция',
    description: 'Лёгкий активный уход',
    icon: 'Flower2',
    type: 'face',
  },
  {
    id: 'retinol',
    title: 'Ретинол-средство',
    description: 'Антивозрастной уход',
    icon: 'TrendingUp',
    type: 'face',
  },
  {
    id: 'spot_treatment',
    title: 'Точечное средство',
    description: 'Против несовершенств',
    icon: 'Target',
    type: 'face',
  },
];

export const HAIR_SUBCATEGORIES: Subcategory[] = [
  {
    id: 'shampoo',
    title: 'Шампунь',
    description: 'Очищение волос',
    icon: 'Droplets',
    type: 'hair',
  },
  {
    id: 'conditioner',
    title: 'Кондиционер',
    description: 'Смягчение и уход',
    icon: 'Layers',
    type: 'hair',
  },
  {
    id: 'hair_mask',
    title: 'Маска для волос',
    description: 'Интенсивное восстановление',
    icon: 'FlaskConical',
    type: 'hair',
  },
  {
    id: 'hair_serum',
    title: 'Сыворотка для волос',
    description: 'Концентрированный уход',
    icon: 'Pipette',
    type: 'hair',
  },
  {
    id: 'hair_oil',
    title: 'Масло для волос',
    description: 'Питание и блеск',
    icon: 'Leaf',
    type: 'hair',
  },
  {
    id: 'leave_in',
    title: 'Несмываемый уход',
    description: 'Защита и питание',
    icon: 'Shield',
    type: 'hair',
  },
  {
    id: 'scalp_care',
    title: 'Уход за кожей головы',
    description: 'Лечение и баланс',
    icon: 'Stethoscope',
    type: 'hair',
  },
  {
    id: 'hair_spf',
    title: 'SPF для волос',
    description: 'Солнцезащита волос',
    icon: 'Sun',
    type: 'hair',
  },
  {
    id: 'styling',
    title: 'Стайлинг',
    description: 'Укладочные средства',
    icon: 'Brush',
    type: 'hair',
  },
  {
    id: 'scalp_scrub',
    title: 'Скраб для кожи головы',
    description: 'Очищение кожи головы',
    icon: 'RefreshCw',
    type: 'hair',
  },
];

export const CATEGORY_DOMAINS: readonly CategoryDomainConfig[] = [
  {
    id: 'face',
    enabled: true,
    homeTitleKey: 'home.faceCare',
    homeSubtitleKey: 'home.faceCareSub',
    subcategoryTitleKey: 'subcategory.faceCare',
    surface: 'skin',
    icon: 'Sprout',
    cardClass: 'bg-primary-light border-[#D8E9E0]',
    iconClass: 'text-primary',
    subcategories: FACE_SUBCATEGORIES,
  },
  {
    id: 'hair',
    enabled: true,
    homeTitleKey: 'home.hairCare',
    homeSubtitleKey: 'home.hairCareSub',
    subcategoryTitleKey: 'subcategory.hairCare',
    surface: 'hair',
    icon: 'Wheat',
    cardClass: 'bg-surface-peach border-[#F7E8C7]',
    iconClass: 'text-[#E6A723]',
    subcategories: HAIR_SUBCATEGORIES,
  },
  // Extensible future domains: declare subcategories + flip `enabled: true`
  {
    id: 'body',
    enabled: false,
    homeTitleKey: 'home.faceCare',
    homeSubtitleKey: 'home.faceCareSub',
    subcategoryTitleKey: 'subcategory.faceCare',
    surface: 'body',
    icon: 'Heart',
    cardClass: 'bg-surface border-border-main',
    iconClass: 'text-primary',
    subcategories: [],
  },
  {
    id: 'makeup',
    enabled: false,
    homeTitleKey: 'home.faceCare',
    homeSubtitleKey: 'home.faceCareSub',
    subcategoryTitleKey: 'subcategory.faceCare',
    surface: 'skin',
    icon: 'Sparkles',
    cardClass: 'bg-surface border-border-main',
    iconClass: 'text-primary',
    subcategories: [],
  },
];

export const ENABLED_CATEGORY_DOMAINS: readonly CategoryDomainConfig[] = CATEGORY_DOMAINS.filter(
  (d) => d.enabled,
);

export const ALL_REGISTERED_SUBCATEGORIES: Subcategory[] = CATEGORY_DOMAINS.flatMap(
  (d) => d.subcategories,
);

export function getCategoryDomain(id: CategoryType | null | undefined): CategoryDomainConfig {
  return CATEGORY_DOMAINS.find((d) => d.id === id && d.enabled) ?? ENABLED_CATEGORY_DOMAINS[0];
}

export function getSubcategoriesForDomain(id: CategoryType | null | undefined): Subcategory[] {
  return getCategoryDomain(id).subcategories;
}

export function getDomainForProductType(typeId: string): CategoryDomainConfig {
  const match = CATEGORY_DOMAINS.find((d) => d.subcategories.some((s) => s.id === typeId));
  return match ?? ENABLED_CATEGORY_DOMAINS[0];
}
