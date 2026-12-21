export const ADMIN_TABS = [
  'users',
  'ingredients',
  'curation',
  'products',
  'errors',
  'spotlights',
] as const;
export type AdminTab = (typeof ADMIN_TABS)[number];

export interface AdminUser {
  id: string;
  email: string;
  created_at: string;
  is_premium: boolean;
  is_admin: boolean;
  auth_provider: string;
}

export interface UnknownIngredient {
  name: string;
  count: number;
  example?: string;
  status?: string;
  /** 'unknown' — имени нет в реестре; 'thin' — есть, но без экспертных данных. */
  reason?: string;
}

/** Строка очереди СРЕДСТВ (миграция 013): чего не хватает каталогу. */
export interface ProductQueueItem {
  query: string;
  brand: string | null;
  count: number;
  last_seen: string;
}

/** Группа падений клиента (миграция 015). */
export interface ErrorGroup {
  fingerprint: string;
  message: string;
  occurrences: number;
  distinct_users: number;
  last_seen: string;
  sample_stack?: string | null;
  sample_url?: string | null;
}

export type SourceState = 'ok' | 'missing' | 'denied' | 'offline' | 'error';
export type SourceKey = 'stats' | 'users' | 'queue' | 'products' | 'errors';
export type Sources = Partial<Record<SourceKey, SourceState>>;

/** Сколько профилей реально возвращает `admin_list_users` (p_limit). */
export const USER_LIST_LIMIT = 100;
/** Потолок p_limit у той же RPC — выше сервер не отдаёт (миграция 004). */
export const USER_LIST_MAX = 500;

/** Какая миграция стоит за отсутствующим источником. */
export const MIGRATION_FOR: Partial<Record<SourceKey, string>> = {
  products: '20261007000013_product_queue.sql',
  errors: '20261015000000_admin_error_logs_and_stats.sql',
  stats: '20261015000000_admin_error_logs_and_stats.sql',
};

export function classifySourceError(error: unknown): SourceState {
  const e = (error ?? {}) as { code?: string; message?: string };
  const code = String(e.code ?? '');
  const msg = String(e.message ?? '').toLowerCase();
  if (
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    code === '42883' ||
    code === '42703' ||
    /could not find|does not exist|schema cache/.test(msg)
  ) {
    return 'missing';
  }
  if (code === '42501' || /admin access required|permission denied/.test(msg)) return 'denied';
  if (/failed to fetch|networkerror|network request failed/.test(msg)) return 'offline';
  return 'error';
}

export type AdminTranslate = (key: string, params?: Record<string, unknown>) => string;
