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

const STORAGE_KEY = "admin_token";

// SECURITY NOTE: Admin token is stored in localStorage for simplicity.
// For production, consider migrating to httpOnly cookies for better XSS protection.
// Current mitigations: TOTP 2FA, rate limiting, short token expiry (2 hours).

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
  if (exp === null) return true; // no exp claim — assume valid
  return Date.now() / 1000 < exp;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isTokenValid(stored) ? stored : null;
  });

  // Periodically check token expiry
  useEffect(() => {
    const interval = setInterval(() => {
      setToken((current) => {
        if (!isTokenValid(current)) {
          localStorage.removeItem(STORAGE_KEY);
          return null;
        }
        return current;
      });
    }, 60_000);
    return () => clearInterval(interval);
  }, []);

  const login = useCallback((newToken: string) => {
    localStorage.setItem(STORAGE_KEY, newToken);
    setToken(newToken);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setToken(null);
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
