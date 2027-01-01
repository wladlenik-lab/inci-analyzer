import type { Subcategory } from '../types';
import {
  ALL_REGISTERED_SUBCATEGORIES,
  FACE_SUBCATEGORIES,
  HAIR_SUBCATEGORIES,
} from './categoryRegistry';

export const FACE_CATEGORIES: Subcategory[] = FACE_SUBCATEGORIES;
export const HAIR_CATEGORIES: Subcategory[] = HAIR_SUBCATEGORIES;

/**
 * Все типы средств одним списком: поиск по id нужен там, где тип приходит из
 * другой поверхности (автоопределение по составу, смена типа на экране разбора),
 * а `selectedCategory` уже ничего не подсказывает.
 */
export const ALL_PRODUCT_TYPES: Subcategory[] = ALL_REGISTERED_SUBCATEGORIES;

export function productTypeById(id: string): Subcategory | undefined {
  return ALL_PRODUCT_TYPES.find((c) => c.id === id);
}

/** «Определить тип по составу»: не раздел каталога, а режим разбора. */
export const universalSubcategory = (title: string): Subcategory => ({
  id: 'universal',
  title,
  description: '',
  icon: '',
  type: 'face',
});
