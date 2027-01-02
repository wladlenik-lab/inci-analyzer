export const ADMIN_TABS = [
  'overview',
  'articles',
  'products',
  'users',
  'ingredients',
  'curation',
  'notice',
  'errors',
] as const;
export type AdminTab = (typeof ADMIN_TABS)[number];

export interface AdminUser {
  id: string;
  email: string;
  firstName: string;
  telegramId: number | null;
  authProvider: string;
  isAdmin: boolean;
  createdAt: string;
  updatedAt: string | null;
}

export type UserFilter = 'all' | 'telegram' | 'email' | 'admin';

export interface DailyPoint {
  day: string;
  signups: number;
}

/** Отклик на карточку каталога: 1 — самая востребованная. */
export interface ProductScore {
  productKey: string;
  score: number;
  events: number;
}

export interface ServerStats {
  totalUsers: number | null;
  newUsers7d: number | null;
  admins: number | null;
  shared7d: number | null;
  queuePending: number | null;
  errors24h: number | null;
  telegramUsers: number | null;
  activeUsers7d: number | null;
  productsPending: number | null;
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

/** Строк на страницу в «Пользователях». */
export const PAGE_SIZE = 50;

/** Какая миграция стоит за отсутствующим источником. */
export const MIGRATION_FOR: Partial<Record<SourceKey, string>> = {
  products: '20261007000013_product_queue.sql',
  errors: '20261015000000_admin_error_logs_and_stats.sql',
  stats: '20261228000000_review_hardening.sql',
  users: '20261228000000_review_hardening.sql',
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
