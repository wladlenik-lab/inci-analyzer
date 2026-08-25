type TranslateFn = (key: string) => unknown;

import type { ProductType } from '../types';

/**
 * Сопоставляет категорию анализа с ближайшим ProductType косметички
 * (алиасы вроде «face-wash» → cleanser). Общий для ResultScreen и History.
 */
export function normalizeBagProductType(value: string): ProductType {
  switch (value) {
    case 'cleanser':
    case 'toner':
    case 'serum':
    case 'cream':
    case 'mask':
    case 'spf':
    case 'essence':
    case 'ampoule':
    case 'eye_cream':
    case 'shampoo':
    case 'conditioner':
    case 'hair_mask':
    case 'hair_oil':
    case 'hair_serum':
    case 'leave_in':
    case 'scalp_care':
    case 'hair_spf':
    case 'styling':
    case 'scalp_scrub':
    case 'pads':
    case 'other':
      return value;
    case 'eye-cream':
      return 'eye_cream';
    case 'face-wash':
      return 'cleanser';
    case 'moisturizer':
      return 'cream';
    case 'retinol':
    case 'spot_treatment':
      return 'serum';
    case 'exfoliant':
      return 'toner';
    case 'face_oil':
      return 'other';
    default:
      return 'other';
  }
}

function russianPluralForm(count: number, one: string, few: string, many: string): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod100 >= 11 && mod100 <= 14) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

/** Formats analysis count with correct plural forms (ru/en). */
export function formatAnalysesCount(count: number, language: 'ru' | 'en'): string {
  if (language === 'en') {
    return count === 1 ? `${count} analysis` : `${count} analyses`;
  }
  const word = russianPluralForm(count, 'анализ', 'анализа', 'анализов');
  return `${count} ${word}`;
}

/** Strips wizard placeholder suffix for compact weekly-plan labels. */
export function formatWeeklyPlanProductName(name: string, placeholderSuffix: string): string {
  const trimmedSuffix = placeholderSuffix.trim();
  if (!trimmedSuffix) return name;
  return name.replace(placeholderSuffix, '').replace(trimmedSuffix, '').trim() || name;
}

/** Resolves a human-readable product type label from i18n, with category fallback. */
export function getProductTypeLabel(t: TranslateFn, type: string): string {
  const bagKey = `cosmeticBag.productType.${type}`;
  const bagLabel = t(bagKey);
  if (typeof bagLabel === 'string' && bagLabel !== bagKey) return bagLabel;

  const categoryKey = `categories.${type}.title`;
  const categoryLabel = t(categoryKey);
  if (typeof categoryLabel === 'string' && categoryLabel !== categoryKey) return categoryLabel;

  return type;
}

/**
 * Resolves a translation key that might have parameters or needs a prefix.
 * Used primarily in Cosmetic Bag for dynamic content.
 */
export const resolveTranslationKey = (t: TranslateFn, key: string): string => {
  if (!key) return '';

  // Handle parameterized keys (e.g., "cosmeticBag.concernMissingTip:acne:salicylic")
  if (key.includes(':')) {
    const [baseKey, ...params] = key.split(':');
    let translated = String(t(baseKey as any));

    // Try adding prefix if not found
    if (translated === baseKey && !baseKey.startsWith('cosmeticBag.')) {
      translated = String(t(`cosmeticBag.${baseKey}` as any));
    }

    if (translated !== baseKey) {
      if (baseKey.includes('concernMissingTip')) {
        return translated
          .replace('{{concern}}', params[0] ?? '')
          .replace('{{missing}}', params[1] ?? '');
      }
      // Universal replacement for {{count}} or {{items}}
      return translated.replace('{{count}}', params[0] ?? '').replace('{{items}}', params[0] ?? '');
    }
  }

  // Standard key lookup
  const translated = t(key as any);
  if (translated !== key) return String(translated);

  // Try fallback with prefix
  if (!key.startsWith('cosmeticBag.')) {
    const withPrefix = t(`cosmeticBag.${key}` as any);
    if (withPrefix !== `cosmeticBag.${key}`) return String(withPrefix);
  }

  return key;
};
