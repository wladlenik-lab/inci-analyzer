/**
 * Вызовы админ-RPC в одном месте: имена функций, форма ответа и перевод ошибок
 * в SourceState. Права проверяет база (is_current_user_admin), клиент — нет.
 */
import { supabase } from '../../lib/supabase';
import {
  PAGE_SIZE,
  classifySourceError,
  type AdminUser,
  type DailyPoint,
  type ProductScore,
  type ServerStats,
  type SourceState,
  type UserFilter,
} from './adminTypes';

type Row = Record<string, unknown>;
export type Loaded<T> = { state: 'ok'; data: T } | { state: Exclude<SourceState, 'ok'> };

async function readRows(name: string, params?: Row): Promise<Loaded<Row[]>> {
  try {
    const { data, error } = await supabase.rpc(name, params);
    if (error) {
      const state = classifySourceError(error);
      return { state: state === 'ok' ? 'error' : state };
    }
    return { state: 'ok', data: Array.isArray(data) ? data : data ? [data] : [] };
  } catch {
    return { state: 'offline' };
  }
}

function mapRows<T>(result: Loaded<Row[]>, map: (row: Row) => T): Loaded<T[]> {
  return result.state === 'ok' ? { state: 'ok', data: result.data.map(map) } : result;
}

/** bigint приходит строкой или числом; отсутствие поля — это «неизвестно», а не 0. */
const num = (v: unknown): number | null =>
  v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v);
const text = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

export interface Page<T> {
  rows: T[];
  total: number;
}

function toPage<T>(result: Loaded<Row[]>, map: (row: Row) => T): Loaded<Page<T>> {
  if (result.state !== 'ok') return result;
  return {
    state: 'ok',
    data: { rows: result.data.map(map), total: num(result.data[0]?.total_count) ?? 0 },
  };
}

export async function fetchStats(): Promise<Loaded<ServerStats>> {
  const result = await readRows('admin_dashboard_stats');
  if (result.state !== 'ok') return result;
  const s = result.data[0] ?? {};
  return {
    state: 'ok',
    data: {
      totalUsers: num(s.total_users),
      newUsers7d: num(s.new_users_7d),
      admins: num(s.admins),
      shared7d: num(s.shared_analyses_7d),
      queuePending: num(s.queue_pending),
      errors24h: num(s.error_events_24h),
      telegramUsers: num(s.telegram_users),
      activeUsers7d: num(s.active_users_7d),
      productsPending: num(s.products_pending),
    },
  };
}

export async function fetchDaily(days: number): Promise<Loaded<DailyPoint[]>> {
  return mapRows(await readRows('admin_daily_activity', { p_days: days }), (r) => ({
    day: String(r.day).slice(0, 10),
    signups: num(r.signups) ?? 0,
  }));
}

export async function searchUsers(
  query: string,
  filter: UserFilter,
  offset: number,
): Promise<Loaded<Page<AdminUser>>> {
  const result = await readRows('admin_search_users', {
    p_query: query,
    p_filter: filter,
    p_limit: PAGE_SIZE,
    p_offset: offset,
  });
  return toPage(result, (r) => ({
    id: String(r.user_id),
    email: text(r.email) ?? '',
    firstName: text(r.first_name) ?? '',
    telegramId: num(r.telegram_id),
    authProvider: text(r.auth_provider) ?? 'email',
    isAdmin: Boolean(r.is_admin),
    createdAt: String(r.created_at ?? ''),
    updatedAt: text(r.updated_at),
  }));
}

export async function fetchTopProducts(days: number): Promise<Loaded<ProductScore[]>> {
  return mapRows(await readRows('product_engagement_scores', { window_days: days }), (r) => ({
    productKey: String(r.product_key),
    score: num(r.score) ?? 0,
    events: num(r.events) ?? 0,
  }));
}
