export interface AdminUser {
  id: number;
  email: string;
  auth_provider: string;
  is_premium: boolean;
  is_blocked: boolean;
  premium_ends_at: string | null;
  premium_source: string | null;
  created_at: string;
  last_active: string | null;
}

export interface AdminUserDetail extends AdminUser {
  profile?: {
    skin_type?: string;
    concerns?: string[];
  };
  products_count: number;
  analyses_count: number;
  recent_analyses_count: number;
}

/** A single bucket in the dashboard activity / signup time series. */
export interface TimeseriesPoint {
  /** ISO date (UTC) for the bucket, e.g. ``"2026-05-07"``. */
  date: string;
  count: number;
}

export interface SystemStats {
  users: {
    total: number;
    new_today: number;
    new_this_week: number;
    premium: number;
    blocked: number;
    active_today: number;
    premium_rate: number;
  };
  analyses: {
    total: number;
    today: number;
    this_week: number;
  };
  system: {
    redis_memory_mb: number | null;
  };
  /**
   * Map of ``skin_type -> profile_count`` aggregated over ``user_profiles``.
   * Profiles with NULL skin_type are bucketed under ``"unknown"`` so the
   * sum equals the total number of profiles.  PR-L (Section 3).
   */
  skin_type_distribution: Record<string, number>;
  /**
   * Daily counts for the last ``days`` days; missing days are back-filled
   * with zeroes server-side so the chart x-axis is always uniform.
   */
  timeseries: {
    days: number;
    analyses: TimeseriesPoint[];
    signups: TimeseriesPoint[];
  };
  recent_audit_logs: AuditLogEntry[];
}

export interface AuditLogEntry {
  id: number;
  admin_jti: string;
  action: string;
  target_user_id: number | null;
  ip_address: string | null;
  created_at: string;
}

export interface PaginatedUsers {
  users: AdminUser[];
  total: number;
  page: number;
  per_page: number;
}

export interface PaginatedAuditLogs {
  logs: AuditLogEntry[];
  total: number;
  page: number;
  per_page: number;
}

export interface LoginResponse {
  /** Always "cookie" in the new contract; the actual JWT is set as an
   *  httpOnly cookie and is never visible to JS. */
  token_type: 'cookie';
  /** JWT lifetime in seconds — UI uses this to schedule a re-auth prompt. */
  expires_in: number;
  /** Double-submit CSRF token, mirrored in X-Admin-CSRF for writes. */
  csrf: string;
}
