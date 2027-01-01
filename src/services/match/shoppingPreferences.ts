import { RETAILER_HOSTS, type RetailerId } from './faceTypes';
import type { BudgetTier } from './productsCompile';
import { budgetCeilingForClass, priceClassFromBudget, PRICE_CLASSES } from './productsCompile';

const KEY = 'inci-match-shopping-v1';

/**
 * Профиль покупателя: класс цены и магазины.
 *
 * Рублёвого бюджета здесь больше нет — и не потому, что человек перестал думать
 * деньгами, а потому, что наблюдённую цену мы имеем у 14 карточек из 1427.
 * Ограничивать по ней весь каталог означало бы прятать подходящие средства, а
 * показывать её выборочно — врать про остальные (фидбек 13.10.2026).
 */
export interface ShoppingPreferences {
  /** `null` — «любой класс». */
  priceClass: BudgetTier | null;
  retailers: RetailerId[];
}

/** Классы предлагает UI в порядке «не дороже выбранного». */
export const PRICE_CLASS_OPTIONS: BudgetTier[] = PRICE_CLASSES;

const isClass = (value: unknown): value is BudgetTier =>
  typeof value === 'number' && PRICE_CLASSES.includes(value as BudgetTier);

export function readShoppingPreferences(): ShoppingPreferences {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (data && Array.isArray(data.retailers)) {
      const retailers = data.retailers.filter((r: string) => Object.hasOwn(RETAILER_HOSTS, r));
      if ('priceClass' in data) {
        if (data.priceClass === null || isClass(data.priceClass)) {
          return { priceClass: data.priceClass, retailers };
        }
      } else if (data.budget === null) {
        // Старая запись «любая цена».
        return { priceClass: null, retailers };
      } else if (Number.isFinite(data.budget) && data.budget > 0) {
        // Старая запись в рублях: превращаем в класс, а не выбрасываем — иначе
        // человек потерял бы свой выбор из-за того, что мы убрали цены.
        return { priceClass: priceClassFromBudget(data.budget as number), retailers };
      }
    }
  } catch {
    /* Storage can be unavailable in private browsing. */
  }
  return { priceClass: null, retailers: [] };
}

export function saveShoppingPreferences(
  priceClass: BudgetTier | null,
  retailers: RetailerId[],
  /** Названная сумма. Класс остаётся рядом для тех, кто рублей не понимает. */
  rub: number | null = budgetCeilingForClass(priceClass),
): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ priceClass, retailers, rub }));
  } catch {
    /* Preferences are optional. */
  }
}

/**
 * Класс цены, выбранный ОСОЗНАННО.
 *
 * `readShoppingPreferences()` отдаёт `null` и когда человек выбрал «любой», и
 * когда ничего не выбирал — для фильтрации шага рутины это разные решения:
 * молча ограничить каждый шаг средним классом значит выдать пустые шаги вместо
 * того, чего человек не просил.
 *
 * `undefined` — выбора не было; `null` — выбрано «любой класс».
 */
export function readExplicitPriceClass(): BudgetTier | null | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!data || typeof data !== 'object') return undefined;
    if ('priceClass' in data) {
      return data.priceClass === null || isClass(data.priceClass) ? data.priceClass : undefined;
    }
    if ('budget' in data) {
      if (data.budget === null) return null;
      return Number.isFinite(data.budget) && data.budget > 0
        ? priceClassFromBudget(data.budget as number)
        : undefined;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Сумма, которую человек назвал сам. `undefined` — не спрашивали, `null` — цена
 * не важна. Старые записи знали только класс: берём его верхнюю границу.
 */
export function readExplicitBudget(): number | null | undefined {
  const priceClass = readExplicitPriceClass();
  if (priceClass === undefined || priceClass === null) return priceClass;
  try {
    const rub = JSON.parse(localStorage.getItem(KEY) ?? 'null')?.rub;
    if (Number.isFinite(rub) && rub > 0) return rub as number;
  } catch {
    /* Storage can be unavailable in private browsing. */
  }
  return budgetCeilingForClass(priceClass);
}
