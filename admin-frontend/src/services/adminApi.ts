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
  return localStorage.getItem(STORAGE_KEY);
}

function authHeaders(): HeadersInit {
  const token = getToken();
  return token
    ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
    : { 'Content-Type': 'application/json' };
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    localStorage.removeItem(STORAGE_KEY);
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
  sort_by?: string;
}

export async function getUsers(params: GetUsersParams = {}): Promise<PaginatedUsers> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.per_page !== undefined) query.set('per_page', String(params.per_page));
  if (params.search) query.set('search', params.search);
  if (params.premium_only) query.set('premium_only', 'true');
  if (params.blocked_only) query.set('blocked_only', 'true');
  if (params.sort_by) query.set('sort_by', params.sort_by);

  const res = await fetch(`${BASE}/users?${query.toString()}`, {
    headers: authHeaders(),
  });
  return handleResponse<PaginatedUsers>(res);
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

// ── GDPR — admin-initiated account deletion ────────────────────────────────

/**
 * Permanently delete a user account from the admin panel.
 *
 * Wraps ``DELETE /admin-panel/users/{user_id}`` (PR-K).  A non-empty
 * ``reason`` is required by the backend so the deletion is always
 * traceable in the admin audit log.  The endpoint cascades through
 * the user's owned rows (profile, sessions, history, products,
 * routines) and anonymises analyses + audit logs.
 */
export async function deleteUser(userId: number, reason: string): Promise<void> {
  const res = await fetch(`${BASE}/users/${userId}`, {
    method: 'DELETE',
    headers: authHeaders(),
    body: JSON.stringify({ reason }),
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
