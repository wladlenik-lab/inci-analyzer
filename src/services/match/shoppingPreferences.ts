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
