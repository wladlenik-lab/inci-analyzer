import { TFunction } from 'i18next';

type TranslateFn = (key: string) => unknown;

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
export const resolveTranslationKey = (t: TFunction, key: string): string => {
  if (!key) return "";
  
  // Handle parameterized keys (e.g., "cosmeticBag.concernMissingTip:acne:salicylic")
  if (key.includes(":")) {
    const [baseKey, ...params] = key.split(":");
    let translated = String(t(baseKey as any));
    
    // Try adding prefix if not found
    if (translated === baseKey && !baseKey.startsWith("cosmeticBag.")) {
      translated = String(t(`cosmeticBag.${baseKey}` as any));
    }
    
    if (translated !== baseKey) {
      if (baseKey.includes("concernMissingTip")) {
        return translated
          .replace("{{concern}}", params[0] ?? "")
          .replace("{{missing}}", params[1] ?? "");
      }
      // Universal replacement for {{count}} or {{items}}
      return translated
        .replace("{{count}}", params[0] ?? "")
        .replace("{{items}}", params[0] ?? "");
    }
  }

  // Standard key lookup
  const translated = t(key as any);
  if (translated !== key) return String(translated);

  // Try fallback with prefix
  if (!key.startsWith("cosmeticBag.")) {
    const withPrefix = t(`cosmeticBag.${key}` as any);
    if (withPrefix !== `cosmeticBag.${key}`) return String(withPrefix);
  }

  return key;
};
