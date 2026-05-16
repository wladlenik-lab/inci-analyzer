import type {
  LoginResponse,
  SystemStats,
  PaginatedUsers,
  AdminUserDetail,
  PaginatedAuditLogs,
} from '../types';

const BASE = '/api/v1/admin-panel';
const STORAGE_KEY = 'admin_token';

function getToken(): string | null {
  // Kept in sync with AuthContext — uses sessionStorage, not localStorage,
  // to minimise XSS exposure (token dies with the tab).
  return sessionStorage.getItem(STORAGE_KEY);
}

function authHeaders(): HeadersInit {
  const token = getToken();
  return token
    ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
    : { 'Content-Type': 'application/json' };
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    sessionStorage.removeItem(STORAGE_KEY);
    window.location.href = '/login';
    throw new Error('Unauthorized – redirecting to login');
  }
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { detail?: string };
      if (body.detail) message = body.detail;
    } catch {
      // ignore parse error
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

// ── Auth ────────────────────────────────────────────────────────────────────

export async function login(password: string, totp_code: string): Promise<LoginResponse> {
  const res = await fetch(`${BASE}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, totp_code }),
  });
  return handleResponse<LoginResponse>(res);
}

// ── Stats ───────────────────────────────────────────────────────────────────

export async function getSystemStats(): Promise<SystemStats> {
  const res = await fetch(`${BASE}/stats`, { headers: authHeaders() });
  return handleResponse<SystemStats>(res);
}

// ── Users ───────────────────────────────────────────────────────────────────

export interface GetUsersParams {
  page?: number;
  per_page?: number;
  search?: string;
  premium_only?: boolean;
  blocked_only?: boolean;
  /** PR-M: filter by ``user_profiles.skin_type``. */
  skin_type?: string;
  /** PR-M: filter by ``users.auth_provider`` (``google``, ``apple``, ``email``, …). */
  auth_provider?: string;
  /** PR-M: inclusive ISO 8601 lower bound on ``users.created_at``. */
  created_after?: string;
  /** PR-M: exclusive ISO 8601 upper bound on ``users.created_at``. */
  created_before?: string;
  sort_by?: string;
}

export async function getUsers(params: GetUsersParams = {}): Promise<PaginatedUsers> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.per_page !== undefined) query.set('per_page', String(params.per_page));
  if (params.search) query.set('search', params.search);
  if (params.premium_only) query.set('premium_only', 'true');
  if (params.blocked_only) query.set('blocked_only', 'true');
  if (params.skin_type) query.set('skin_type', params.skin_type);
  if (params.auth_provider) query.set('auth_provider', params.auth_provider);
  if (params.created_after) query.set('created_after', params.created_after);
  if (params.created_before) query.set('created_before', params.created_before);
  if (params.sort_by) query.set('sort_by', params.sort_by);

  const res = await fetch(`${BASE}/users?${query.toString()}`, {
    headers: authHeaders(),
  });
  return handleResponse<PaginatedUsers>(res);
}

// ── Bulk user actions (PR-M) ────────────────────────────────────────────────

export type BulkUserAction =
  | 'premium_grant'
  | 'premium_revoke'
  | 'block'
  | 'unblock';

export interface BulkUserActionResult {
  action: BulkUserAction;
  requested: number;
  succeeded_count: number;
  skipped_count: number;
  not_found_count: number;
  succeeded: number[];
  skipped: { user_id: number; reason: string }[];
  not_found: number[];
}

/**
 * Apply ``action`` to every id in ``user_ids`` in a single round-trip.
 *
 * The backend bounds the batch at 200 ids and refuses to mutate the
 * caller's own row — self-targets come back under ``skipped`` rather
 * than aborting the whole operation.
 */
export async function bulkUserAction(
  action: BulkUserAction,
  user_ids: number[],
  reason: string,
  duration_days?: number,
): Promise<BulkUserActionResult> {
  const res = await fetch(`${BASE}/users/bulk`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ action, user_ids, reason, duration_days }),
  });
  return handleResponse<BulkUserActionResult>(res);
}

export async function getUserDetail(userId: number): Promise<AdminUserDetail> {
  const res = await fetch(`${BASE}/users/${userId}`, { headers: authHeaders() });
  return handleResponse<AdminUserDetail>(res);
}

// ── Premium ──────────────────────────────────────────────────────────────────

export async function setPremium(
  userId: number,
  action: 'grant' | 'revoke',
  duration_days?: number,
  reason?: string
): Promise<void> {
  const res = await fetch(`${BASE}/users/${userId}/premium`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ action, duration_days, reason }),
  });
  return handleResponse<void>(res);
}

// ── Block ────────────────────────────────────────────────────────────────────

export async function setBlock(
  userId: number,
  action: 'block' | 'unblock',
  reason?: string
): Promise<void> {
  const res = await fetch(`${BASE}/users/${userId}/block`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ action, reason }),
  });
  return handleResponse<void>(res);
}

// ── Audit Log ─────────────────────────────────────────────────────────────────

export interface GetAuditLogsParams {
  page?: number;
  per_page?: number;
  action?: string;
}

export async function getAuditLogs(params: GetAuditLogsParams = {}): Promise<PaginatedAuditLogs> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.per_page !== undefined) query.set('per_page', String(params.per_page));
  if (params.action && params.action !== 'all') query.set('action', params.action);

  const res = await fetch(`${BASE}/audit?${query.toString()}`, {
    headers: authHeaders(),
  });
  return handleResponse<PaginatedAuditLogs>(res);
}
