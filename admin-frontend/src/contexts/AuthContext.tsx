import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";

interface AuthContextValue {
  isAuthenticated: boolean;
  isBootstrapping: boolean;
  /** Notify the context that login succeeded (cookies are already planted by the server). */
  loginSuccess: () => void;
  logout: () => Promise<void>;
}

// SECURITY model:
//   - The JWT lives in an httpOnly cookie, scoped to /api/v1/admin-panel.
//     JavaScript NEVER reads it — no localStorage / sessionStorage at all.
//   - A non-httpOnly ``admin_csrf`` cookie holds a double-submit token; the
//     adminApi.ts service mirrors it into X-Admin-CSRF on every mutating
//     request. The backend rejects mismatches.
//   - "Are we logged in?" is established by calling GET /me at mount time.
//     If it returns 200, we're in; if 401, we're out.
//   - A BroadcastChannel still propagates explicit logout across tabs.
const LOGOUT_CHANNEL = "inci-admin-auth";

const AuthContext = createContext<AuthContextValue | null>(null);

const API_BASE = "/api/v1/admin-panel";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(true);

  // Initial probe: does the server consider us logged in (i.e. is the
  // cookie still valid)?
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/me`, { credentials: "include" })
      .then((res) => {
        if (!cancelled) setIsAuthenticated(res.ok);
      })
      .catch(() => {
        if (!cancelled) setIsAuthenticated(false);
      })
      .finally(() => {
        if (!cancelled) setIsBootstrapping(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Cross-tab logout.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(LOGOUT_CHANNEL);
    channel.onmessage = (event) => {
      if (event.data === "logout") setIsAuthenticated(false);
    };
    return () => channel.close();
  }, []);

  // Periodic re-check (every 5 min) — covers the 2h JWT expiry path
  // without requiring the user to refresh manually.
  useEffect(() => {
    if (!isAuthenticated) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE}/me`, { credentials: "include" });
        if (!res.ok) setIsAuthenticated(false);
      } catch {
        /* network blip — leave state alone */
      }
    }, 5 * 60_000);
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  const loginSuccess = useCallback(() => {
    setIsAuthenticated(true);
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch(`${API_BASE}/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch {
      /* Always clear local state even if the request fails. */
    }
    setIsAuthenticated(false);
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(LOGOUT_CHANNEL);
      channel.postMessage("logout");
      channel.close();
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{ isAuthenticated, isBootstrapping, loginSuccess, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
