import { RETAILER_HOSTS, type RetailerId } from './faceTypes';
const KEY = 'inci-match-shopping-v1';
export function readShoppingPreferences(): { budget: number | null; retailers: RetailerId[] } {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (
      data &&
      (data.budget === null || (Number.isFinite(data.budget) && data.budget > 0)) &&
      Array.isArray(data.retailers)
    ) {
      return {
        budget: data.budget,
        retailers: data.retailers.filter((r: string) => Object.hasOwn(RETAILER_HOSTS, r)),
      };
    }
  } catch {
    /* Storage can be unavailable in private browsing. */
  }
  return { budget: 3000, retailers: [] };
}
export function saveShoppingPreferences(budget: number | null, retailers: RetailerId[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ budget, retailers }));
  } catch {
    /* Preferences are optional. */
  }
}

/**
 * Бюджет, который человек выбрал ОСОЗНАННО.
 *
 * `readShoppingPreferences()` возвращает 3000 как запасное значение, когда в
 * хранилище ничего нет, — и по цифре невозможно отличить «я хочу до 3000» от
 * «я ничего не выбирал». Для поиска это безразлично, а для подбора рутины
 * решения разные: молча наложить лимит на каждый шаг означало бы, что человек
 * получает пустые шаги вместо того, чего он не просил (именно так и было,
 * пока рутина не перешла на общий поиск по каталогу).
 *
 * `undefined` — выбора не было; `'unlimited'` — выбрано «любая цена».
 */
export function readExplicitShoppingBudget(): number | 'unlimited' | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!data || typeof data !== 'object' || !('budget' in data)) return undefined;
    if (data.budget === null) return 'unlimited';
    return Number.isFinite(data.budget) && data.budget > 0 ? (data.budget as number) : undefined;
  } catch {
    return undefined;
  }
}
