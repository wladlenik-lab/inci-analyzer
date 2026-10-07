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
 * Подпись типа средства для мест, где тип стоит рядом с шапкой разбора.
 *
 * `getProductTypeLabel` предпочитает короткое имя косметички («SPF»), а экраны
 * выбора и разбора называют тот же тип по справочнику категорий
 * («SPF / Санскрин»). В одном экране тип не должен называться двумя способами:
 * подсказка «разбираем как „SPF“» над заголовком «SPF / Санскрин» читается как
 * расхождение данных, а не как одна и та же категория.
 */
export function getCategoryTypeLabel(t: TranslateFn, type: string): string {
  const categoryKey = `categories.${type}.title`;
  const categoryLabel = t(categoryKey);
  if (typeof categoryLabel === 'string' && categoryLabel !== categoryKey) return categoryLabel;
  return getProductTypeLabel(t, type);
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
    let translated = String(t(baseKey));
    let resolved = translated !== baseKey;

    // Try adding the cosmeticBag. prefix if the bare key missed
    if (!resolved && !baseKey.startsWith('cosmeticBag.')) {
      const prefixedKey = `cosmeticBag.${baseKey}`;
      const prefixed = String(t(prefixedKey));
      // Only count it as resolved when the prefixed lookup returned a real translation
      // (not the prefixed key itself). Otherwise fall through and return the ORIGINAL key
      // instead of leaking a fabricated `cosmeticBag.<base>` string into the UI.
      if (prefixed !== prefixedKey) {
        translated = prefixed;
        resolved = true;
      }
    }

    if (resolved) {
      if (baseKey.includes('concernMissingTip')) {
        return translated
          .replace('{{concern}}', params[0] ?? '')
          .replace('{{missing}}', params[1] ?? '');
      }
      // Universal replacement for {{count}} or {{items}}
      return translated.replace('{{count}}', params[0] ?? '').replace('{{items}}', params[0] ?? '');
    }
    // Not resolved → fall through to the standard lookup (returns the original key on a total miss).
  }

  // Standard key lookup
  const translated = t(key);
  if (translated !== key) return String(translated);

  // Try fallback with prefix
  if (!key.startsWith('cosmeticBag.')) {
    const withPrefix = t(`cosmeticBag.${key}`);
    if (withPrefix !== `cosmeticBag.${key}`) return String(withPrefix);
  }

  return key;
};
