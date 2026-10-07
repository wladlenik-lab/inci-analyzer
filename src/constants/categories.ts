import { Subcategory } from '../types';

export const FACE_CATEGORIES: Subcategory[] = [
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

export const HAIR_CATEGORIES: Subcategory[] = [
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

/**
 * Все типы средств одним списком: поиск по id нужен там, где тип приходит из
 * другой поверхности (автоопределение по составу, смена типа на экране разбора),
 * а `selectedCategory` уже ничего не подсказывает.
 */
export const ALL_PRODUCT_TYPES: Subcategory[] = [...FACE_CATEGORIES, ...HAIR_CATEGORIES];

export function productTypeById(id: string): Subcategory | undefined {
  return ALL_PRODUCT_TYPES.find((c) => c.id === id);
}
