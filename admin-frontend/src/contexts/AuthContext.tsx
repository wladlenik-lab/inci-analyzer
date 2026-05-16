import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";

interface AuthContextValue {
  token: string | null;
  login: (token: string) => void;
  logout: () => void;
  isAuthenticated: boolean;
}

// SECURITY:
//   - Token lives in sessionStorage, NOT localStorage. sessionStorage is
//     scoped to the tab and disappears as soon as the admin closes the window
//     — shrinks the XSS impact window dramatically.
//   - A BroadcastChannel propagates logout to every open admin tab so an
//     attacker can't keep one tab silently authenticated.
//   - Backend already enforces TOTP 2FA on /login, short JWT expiry (2h),
//     and rate-limited brute-force protection on the admin login route.
//   - Long term we should switch to a server-set httpOnly cookie. That's an
//     API change for /api/v1/admin-panel/login — tracked separately.
const STORAGE_KEY = "admin_token";
const LOGOUT_CHANNEL = "inci-admin-auth";

function parseJwtExp(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1])) as Record<string, unknown>;
    if (typeof payload["exp"] === "number") return payload["exp"];
    return null;
  } catch {
    return null;
  }
}

function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  const exp = parseJwtExp(token);
  if (exp === null) return false; // no exp claim → reject. Better safe than open.
  return Date.now() / 1000 < exp;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    return isTokenValid(stored) ? stored : null;
  });

  // Cross-tab logout via BroadcastChannel (falls back silently in older
  // browsers — sessionStorage already isolates tabs, so this is purely a
  // belt-and-braces measure).
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(LOGOUT_CHANNEL);
    channel.onmessage = (event) => {
      if (event.data === "logout") setToken(null);
    };
    return () => channel.close();
  }, []);

  // Periodically check token expiry — a 2h JWT can lapse mid-session.
  useEffect(() => {
    const interval = setInterval(() => {
      setToken((current) => {
        if (!isTokenValid(current)) {
          sessionStorage.removeItem(STORAGE_KEY);
          return null;
        }
        return current;
      });
    }, 60_000);
    return () => clearInterval(interval);
  }, []);

  const login = useCallback((newToken: string) => {
    sessionStorage.setItem(STORAGE_KEY, newToken);
    setToken(newToken);
  }, []);

  const logout = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    setToken(null);
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(LOGOUT_CHANNEL);
      channel.postMessage("logout");
      channel.close();
    }
  }, []);

  const isAuthenticated = isTokenValid(token);

  return (
    <AuthContext.Provider value={{ token, login, logout, isAuthenticated }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
