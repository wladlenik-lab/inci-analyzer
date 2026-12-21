import {
  categoryLabel as taxonomyCategoryLabel,
  functionLabel as taxonomyFunctionLabel,
} from './services/ingredientLabels';
import { ru } from './locales/ru';

export type Language = 'ru' | 'en';
export type LocaleDict = Record<string, unknown>;

/**
 * Loaded translation dictionaries.
 * Russian (`ru`, default locale) is bundled synchronously; English (`en`) is
 * split into a lazy chunk (`src/locales/en.ts`) loaded on demand so the cold
 * start entry bundle does not ship unused ~200 KB of translations.
 */
export const translations: { ru: typeof ru; en?: LocaleDict } = {
  ru,
};

let enLoadPromise: Promise<void> | null = null;
let localeVersion = 0;
const localeListeners = new Set<() => void>();

function notifyLocaleListeners(): void {
  localeVersion += 1;
  localeListeners.forEach((fn) => fn());
}

/** Subscribe to lazy locale loads (used by App.tsx to re-render once EN loads). */
export function subscribeLocaleChange(listener: () => void): () => void {
  localeListeners.add(listener);
  return () => {
    localeListeners.delete(listener);
  };
}

/** Monotonic counter incremented whenever a lazy locale dictionary finishes loading. */
export function getLocaleVersion(): number {
  return localeVersion;
}

/** Ensure the dictionary for `language` is loaded in memory (idempotent). */
export function ensureLocaleLoaded(language: Language): Promise<void> {
  if (language === 'ru' || translations.en) return Promise.resolve();
  if (enLoadPromise) return enLoadPromise;
  enLoadPromise = import('./locales/en')
    .then((mod) => {
      translations.en = mod.en as LocaleDict;
      notifyLocaleListeners();
    })
    .catch((err) => {
      enLoadPromise = null;
      if (import.meta.env?.DEV) console.error('Failed to load EN locale:', err);
    });
  return enLoadPromise;
}

/**
 * Localize a skin-concern / goal key ("hydration", "anti_aging", "acne").
 * Tries `problems.<key>` first (onboarding problem keys), then the
 * `concernLabels.<key>` map, and falls back to a humanized raw key —
 * so no snake_case key ever reaches the UI.
 */
export function concernLabel(
  t: (key: string, params?: Record<string, unknown>) => string,
  key: string,
): string {
  if (!key) return key;
  const viaProblems = t(`problems.${key}`);
  if (viaProblems !== `problems.${key}`) return viaProblems;
  const viaLabels = t(`concernLabels.${key}`);
  if (viaLabels !== `concernLabels.${key}`) return viaLabels;
  return key.replace(/_/g, ' ');
}

/**
 * Localize raw ingredient taxonomy keys (COSING-style "emollient", "skin_conditioning",
 * "active") reusing the ingredient label dictionaries, so no snake_case key reaches the UI.
 */
export function ingredientCategoryLabel(language: string | undefined, key: string): string {
  return taxonomyCategoryLabel(language === 'en' ? 'en' : 'ru', key);
}

export function ingredientFunctionLabel(language: string | undefined, key: string): string {
  return taxonomyFunctionLabel(language === 'en' ? 'en' : 'ru', key);
}

export function useTranslation(language: Language) {
  if (language === 'en' && !translations.en) {
    void ensureLocaleLoaded('en');
  }
  const activeLang: Language = language === 'en' && translations.en ? 'en' : 'ru';
  const activeDict: LocaleDict =
    activeLang === 'en' && translations.en ? translations.en : (translations.ru as LocaleDict);

  const t = (key: string, params?: Record<string, unknown>): string => {
    const keys = key.split('.');
    let value: unknown = activeDict;
    for (const k of keys) {
      if (value === undefined || value === null) {
        value = undefined;
        break;
      }
      value = (value as Record<string, unknown>)[k];
    }

    if (typeof value === 'string' && params) {
      Object.entries(params).forEach(([k, v]) => {
        value = (value as string).replace(`{{${k}}}`, String(v));
      });
    }

    return value !== undefined ? (value as string) : key;
  };

  /**
   * Miss-safe перевод. t() возвращает САМ КЛЮЧ при промахе, поэтому идиома
   * `t(k) || fallback` никогда не срабатывает (ключ — truthy) и пропущенный ключ
   * рендерится как сырая строка «a.b.c». tt() возвращает реальный перевод, если ключ
   * существует, иначе фолбэк (ru; en — для англоязычного UI). Страховка поверх
   * i18n-key-coverage.test.ts, который гарантирует наличие всех литеральных ключей.
   */
  const tt = (key: string, ruFallback: string, enFallback?: string): string => {
    const v = t(key);
    return v && v !== key
      ? v
      : activeLang === 'en' && enFallback !== undefined
        ? enFallback
        : ruFallback;
  };

  return { t, tt, lang: activeLang };
}

/**
 * Алиас useTranslation БЕЗ префикса `use` — для вызова в сервисах (вне React-рендера).
 * useTranslation — чистая функция (без React-хуков внутри), поэтому вызов вне компонента
 * безопасен; алиас без `use` удовлетворяет eslint react-hooks/rules-of-hooks.
 */
export const getTranslator = useTranslation;
