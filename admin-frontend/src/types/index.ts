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
  access_token: string;
}
