import type {
  LoginResponse,
  SystemStats,
  PaginatedUsers,
  AdminUserDetail,
  PaginatedAuditLogs,
} from '../types';

const BASE = '/api/v1/admin-panel';

// Read the (non-httpOnly) double-submit CSRF cookie planted by the server
// at login. The matching httpOnly JWT cookie is invisible to JS — exactly
// the point — so we can't read it here and don't need to.
function readCsrf(): string {
  const match = document.cookie.match(/(?:^|;\s*)admin_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

function buildHeaders(method: Method, hasBody: boolean): HeadersInit {
  const headers: Record<string, string> = {};
  if (hasBody) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') {
    const csrf = readCsrf();
    if (csrf) headers['X-Admin-CSRF'] = csrf;
  }
  return headers;
}

async function adminFetch(
  path: string,
  init: RequestInit & { method?: Method } = {},
): Promise<Response> {
  const method = (init.method ?? 'GET') as Method;
  return fetch(`${BASE}${path}`, {
    ...init,
    method,
    credentials: 'include',
    headers: {
      ...buildHeaders(method, init.body != null),
      ...(init.headers ?? {}),
    },
  });
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    // Cookie expired or missing — bounce to login. The AuthProvider on the
    // login page will run its /me probe and stay logged out.
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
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
  const res = await adminFetch('/login', {
    method: 'POST',
    body: JSON.stringify({ password, totp_code }),
  });
  return handleResponse<LoginResponse>(res);
}

export async function logout(): Promise<void> {
  await adminFetch('/logout', { method: 'POST' });
}

// ── Stats ───────────────────────────────────────────────────────────────────

export async function getSystemStats(): Promise<SystemStats> {
  const res = await adminFetch('/stats');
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

  const res = await adminFetch(`/users?${query.toString()}`);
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
  const res = await adminFetch('/users/bulk', {
    method: 'POST',
    body: JSON.stringify({ action, user_ids, reason, duration_days }),
  });
  return handleResponse<BulkUserActionResult>(res);
}

export async function getUserDetail(userId: number): Promise<AdminUserDetail> {
  const res = await adminFetch(`/users/${userId}`);
  return handleResponse<AdminUserDetail>(res);
}

// ── Premium ──────────────────────────────────────────────────────────────────

export async function setPremium(
  userId: number,
  action: 'grant' | 'revoke',
  duration_days?: number,
  reason?: string
): Promise<void> {
  const res = await adminFetch(`/users/${userId}/premium`, {
    method: 'POST',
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
  const res = await adminFetch(`/users/${userId}/block`, {
    method: 'POST',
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

  const res = await adminFetch(`/audit?${query.toString()}`);
  return handleResponse<PaginatedAuditLogs>(res);
}
