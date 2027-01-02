/**
 * Правки каталога из админки: скрытые карточки и классы цены.
 *
 * Каталог не ждёт сеть: применяются правки, сохранённые с прошлого раза, а свежие
 * подтягиваются в фоне и встанут при следующем запуске. Так список не меняется
 * под руками, и без связи всё работает как обычно.
 */
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { BudgetTier } from './productsCompile';
import type { MatchProduct } from './types';

export interface CatalogOverride {
  id: string;
  hidden: boolean;
  tier: BudgetTier | null;
}

const STORE_KEY = 'inci-catalog-overrides';
const LIMIT = 2000;

const isTier = (value: unknown): value is BudgetTier =>
  value === 0 || value === 1 || value === 2 || value === 3;

/** Из хранилища и из сети приходит одно и то же: всё непонятное отбрасываем. */
function parse(rows: unknown): CatalogOverride[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row: Record<string, unknown> | null) => {
    const id = row?.product_id;
    if (typeof id !== 'string' || !id) return [];
    const tier = isTier(row?.price_tier) ? row.price_tier : null;
    const hidden = row?.hidden === true;
    return hidden || tier !== null ? [{ id, hidden, tier }] : [];
  });
}

export function savedOverrides(): CatalogOverride[] {
  try {
    return parse(JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

export async function fetchOverrides(): Promise<CatalogOverride[] | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase
      .from('catalog_overrides')
      .select('product_id, hidden, price_tier')
      .limit(LIMIT);
    // null — «не знаем»: прежние правки остаются в силе.
    return error || !Array.isArray(data) ? null : parse(data);
  } catch {
    return null;
  }
}

export function rememberOverrides(overrides: CatalogOverride[]): void {
  const rows = overrides.map(({ id, hidden, tier }) => ({
    product_id: id,
    hidden,
    price_tier: tier,
  }));
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(rows));
  } catch {
    /* место кончилось: правки придут в следующий раз */
  }
}

export async function refreshOverrides(): Promise<void> {
  const fresh = await fetchOverrides();
  if (fresh) rememberOverrides(fresh);
}

export function applyOverrides(
  products: MatchProduct[],
  overrides: CatalogOverride[],
): MatchProduct[] {
  if (overrides.length === 0) return products;
  const byId = new Map(overrides.map((override) => [override.id, override]));
  return products.flatMap((product) => {
    const override = byId.get(product.i);
    if (!override) return [product];
    if (override.hidden) return [];
    return [override.tier === null ? product : { ...product, t: override.tier }];
  });
}

// ─── Админка: права проверяет база ──────────────────────────────────────────

export async function saveOverride(override: CatalogOverride): Promise<boolean> {
  const empty = !override.hidden && override.tier === null;
  const table = supabase.from('catalog_overrides');
  const { error } = empty
    ? await table.delete().eq('product_id', override.id)
    : await table.upsert({
        product_id: override.id,
        hidden: override.hidden,
        price_tier: override.tier,
      });
  return !error;
}
