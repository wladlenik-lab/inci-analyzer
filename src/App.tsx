import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ErrorBoundary } from 'react-error-boundary';
import {
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useAppStore } from "./store";
import { supabase } from "./lib/supabase";
import { MobileContainer, BottomTabs } from "./components/layout";
import { ToastContainer, OfflineBanner } from "./components/common";
import { usePWA, useIOSKeyboard } from "./hooks";
import { PinLockScreen } from "./components/auth/PinLockScreen";
import { RequireAuth } from "./components/auth/RequireAuth";
import { UpdateBanner } from "./components/pwa/UpdateBanner";

// Code-splitting: every screen is its own chunk. HomeScreen is eager so the
// first paint after login is instant; everything else streams in on demand.
// Reduces the initial bundle from ~1.97MB to a few hundred KB.
import { HomeScreen } from "./screens/HomeScreen";

const lazyNamed = <K extends string>(
  factory: () => Promise<Record<K, React.ComponentType<unknown>>>,
  name: K,
) => lazy(() => factory().then((m) => ({ default: m[name] })));

const OnboardingScreen = lazyNamed(() => import("./screens/OnboardingScreen"), "OnboardingScreen");
const LoginScreen = lazyNamed(() => import("./screens/LoginScreen"), "LoginScreen");
const RegistrationScreen = lazyNamed(() => import("./screens/RegistrationScreen"), "RegistrationScreen");
const SubcategoryScreen = lazyNamed(() => import("./screens/SubcategoryScreen"), "SubcategoryScreen");
const InputScreen = lazyNamed(() => import("./screens/InputScreen"), "InputScreen");
const ResultScreen = lazyNamed(() => import("./screens/ResultScreen"), "ResultScreen");
const HistoryScreen = lazyNamed(() => import("./screens/HistoryScreen"), "HistoryScreen");
const ProfileScreen = lazyNamed(() => import("./screens/ProfileScreen"), "ProfileScreen");
const CosmeticBagScreen = lazyNamed(() => import("./screens/CosmeticBagScreen"), "CosmeticBagScreen");
const ProgressScreen = lazyNamed(() => import("./screens/ProgressScreen"), "ProgressScreen");
const AdminScreen = lazyNamed(() => import("./screens/AdminScreen"), "AdminScreen");
const SharedAnalysisScreen = lazyNamed(() => import("./screens/SharedAnalysisScreen"), "SharedAnalysisScreen");
const SearchScreen = lazyNamed(() => import("./screens/SearchScreen"), "SearchScreen");
const IngredientDetailScreen = lazyNamed(() => import("./screens/IngredientDetailScreen"), "IngredientDetailScreen");
const ComparisonScreen = lazyNamed(() => import("./screens/ComparisonScreen"), "ComparisonScreen");

const ScreenFallback = () => (
  <div className="flex-1 flex items-center justify-center bg-background">
    <div className="animate-pulse text-primary">Загрузка…</div>
  </div>
);

const SESSION_RESTORE_RETRIES = 3;
const SESSION_RETRY_DELAY_MS = 700;
const PIN_LAST_ACTIVE_KEY = "inci-pin-last-active";

// ---- Global Error Boundary fallback ----
function ErrorFallback({ error, resetErrorBoundary }: { error: unknown; resetErrorBoundary: () => void }) {
  const message = error instanceof Error ? error.message : String(error);
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="max-w-md w-full bg-surface rounded-2xl border border-border-main p-6 shadow-lg">
        <div className="text-4xl mb-4">⚠️</div>
        <h2 className="text-xl font-bold text-text-primary mb-2">
          Что-то пошло не так
        </h2>
        <p className="text-sm text-text-secondary mb-1">
          Произошла непредвиденная ошибка. Попробуйте перезагрузить приложение.
        </p>
        {import.meta.env.DEV && (
          <pre className="text-xs text-red-500 bg-red-50 rounded p-2 mb-4 overflow-auto max-h-32">
            {message}
          </pre>
        )}
        <button
          onClick={resetErrorBoundary}
          className="w-full py-3 bg-primary text-white rounded-lg font-semibold hover:bg-primary/90 active:scale-[0.98] transition-all"
        >
          Обновить приложение
        </button>
      </div>
    </div>
  );
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getLastPinActivity(): number {
  const raw = localStorage.getItem(PIN_LAST_ACTIVE_KEY);
  if (!raw) return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function setLastPinActivity(timestamp: number): void {
  localStorage.setItem(PIN_LAST_ACTIVE_KEY, String(timestamp));
}

export default function App() {
  const { onboardingCompleted, profile, isAuthenticated, onLogin, initHistoryFromDB } =
    useAppStore();
  const [isHydrated, setIsHydrated] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { isStandalone, isIOS } = usePWA();
  const { keyboardHeight, isKeyboardVisible } = useIOSKeyboard();
  const [appReady, setAppReady] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [isPinUnlocked, setIsPinUnlocked] = useState(false);
  const sessionRestored = useRef(false);

  // Wait for zustand hydration
  useEffect(() => {
    const unsub = useAppStore.persist.onHydrate(() => setIsHydrated(false));
    const unsubFinish = useAppStore.persist.onFinishHydration(() => setIsHydrated(true));
    
    // If already hydrated (e.g. fast refresh)
    if (useAppStore.persist.hasHydrated()) {
      setIsHydrated(true);
    }

    return () => {
      unsub();
      unsubFinish();
    };
  }, []);

  // Restore auth session via Supabase Auth (handles refresh automatically)
  useEffect(() => {
    if (!isHydrated) return;
    let cancelled = false;

    const restoreSession = async () => {
      for (let attempt = 1; attempt <= SESSION_RESTORE_RETRIES; attempt++) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (session && !cancelled) {
            await onLogin(
              session.access_token,
              session.user as unknown as Record<string, unknown>,
            );
          }
          return;
        } catch (err) {
          if (attempt === SESSION_RESTORE_RETRIES) {
            if (import.meta.env.DEV) {
              console.error("Auth session restore failed:", err);
            }
            return;
          }

          await wait(SESSION_RETRY_DELAY_MS * attempt);
        }
      }
    };

    if (sessionRestored.current || isAuthenticated) return;
    sessionRestored.current = true;

    restoreSession().catch((err) => {
      if (import.meta.env.DEV) console.error("Auth session restore failed:", err);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        onLogin(session.access_token, session.user as unknown as Record<string, unknown>).catch(() => {});
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Load analysis history metadata from IndexedDB on app mount
  useEffect(() => {
    if (!isHydrated) return;
    initHistoryFromDB().catch(() => {});
  }, [isHydrated]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onUpdateAvailable = () => setUpdateAvailable(true);
    window.addEventListener("pwa-update-available", onUpdateAvailable);
    return () => {
      window.removeEventListener("pwa-update-available", onUpdateAvailable);
    };
  }, []);

  const isPinRequired =
    onboardingCompleted &&
    !!profile.appLockEnabled &&
    !!profile.appLockPinHash &&
    location.pathname !== "/login" &&
    location.pathname !== "/register";

  useEffect(() => {
    if (!isPinRequired) {
      setIsPinUnlocked(true);
      setLastPinActivity(Date.now());
      return;
    }

    const timeoutMinutes = profile.appLockTimeoutMinutes ?? 0;
    if (timeoutMinutes === 0) {
      setIsPinUnlocked(false);
      return;
    }

    const timeoutMs = timeoutMinutes * 60 * 1000;
    const lastActive = getLastPinActivity();
    const elapsed = Date.now() - lastActive;
    setIsPinUnlocked(elapsed < timeoutMs);
  }, [isPinRequired, profile.appLockTimeoutMinutes]);

  useEffect(() => {
    if (!isPinRequired || !isPinUnlocked) return;

    const touch = () => setLastPinActivity(Date.now());
    touch();

    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    window.addEventListener("visibilitychange", touch);

    return () => {
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
      window.removeEventListener("visibilitychange", touch);
    };
  }, [isPinRequired, isPinUnlocked]);

  const applyPwaUpdate = async () => {
    try {
      if (window.__pwaUpdateSW) {
        await window.__pwaUpdateSW(true);
      }
      window.location.reload();
    } catch {
      window.location.reload();
    }
  };

  // Prevent flash of wrong theme/state
  useEffect(() => {
    // Add device class to body for CSS targeting
    if (isIOS) {
      document.body.classList.add("ios-device");
    }
    if (isStandalone) {
      document.body.classList.add("pwa-standalone");
    }

    // Mark app as ready after initial render
    setAppReady(true);

    // iOS: bounce scrolling is handled by CSS (`overscroll-behavior: none`
    // on body). The previous touchmove handler with preventDefault was
    // attached as non-passive and dragged the main-thread responsiveness
    // down on every scroll. CSS does it for free.
  }, [isIOS, isStandalone]);

  useEffect(() => {
    // Basic redirect logic if not onboarded (allow auth routes)
    const authRoutes = ["/login", "/register"];
    if (!onboardingCompleted && !authRoutes.includes(location.pathname) && location.pathname !== "/onboarding") {
      navigate("/onboarding", { replace: true });
    }
  }, [onboardingCompleted, location.pathname, navigate]);

  // BottomTabs should only show on main root screens
  const showTabs =
    isHydrated &&
    onboardingCompleted &&
    !isKeyboardVisible && // Hide tabs when keyboard is open
    ["/", "/history", "/profile", "/cosmeticbag", "/spirit"].includes(
      location.pathname,
    );

  if (!isHydrated || !appReady) {
    return (
      <div className="w-full h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-primary">Загрузка...</div>
      </div>
    );
  }

  return (
    <ErrorBoundary
      FallbackComponent={ErrorFallback}
      onReset={() => window.location.reload()}
      onError={(error, info) => {
        if (import.meta.env.DEV) console.error('App crashed:', error, info);
        // Log to Supabase in production (fire-and-forget, non-blocking)
        if (import.meta.env.PROD) {
          const msg = error instanceof Error ? error.message : String(error);
          const stack = error instanceof Error ? error.stack : undefined;
          Promise.resolve(
            supabase.from('error_logs').insert({
              message: msg,
              stack,
              component_stack: info.componentStack,
              url: window.location.href,
              user_agent: navigator.userAgent,
            })
          ).then(() => {}).catch(() => {});
        }
      }}
    >
    <div
      className={`
        w-full min-h-screen bg-background flex items-center justify-center relative
        text-size-adjust-none
      `}
      style={{
        // Adjust bottom padding when keyboard is open on iOS
        paddingBottom: isIOS && isKeyboardVisible ? 0 : undefined,
      }}
    >
      {updateAvailable ? (
        <UpdateBanner
          onDismiss={() => setUpdateAvailable(false)}
          onUpdate={applyPwaUpdate}
        />
      ) : null}
      {isPinRequired && !isPinUnlocked ? (
        <PinLockScreen
          pinHash={profile.appLockPinHash || ""}
          onUnlocked={() => {
            setIsPinUnlocked(true);
            setLastPinActivity(Date.now());
          }}
        />
      ) : null}
      <MobileContainer>
        <div
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
          style={{
            // On iOS, adjust content area when keyboard is visible
            marginBottom: isIOS && isKeyboardVisible ? keyboardHeight : 0,
          }}
        >
          <Suspense fallback={<ScreenFallback />}>
          <Routes>
            {/* Auth routes always accessible */}
            <Route path="/login" element={<LoginScreen />} />
            <Route path="/register" element={<RegistrationScreen />} />

            {!onboardingCompleted && (
              <Route path="*" element={<OnboardingScreen />} />
            )}

            {onboardingCompleted && (
              <>
                <Route path="/" element={<HomeScreen />} />
                <Route path="/subcategory" element={<SubcategoryScreen />} />
                <Route path="/input" element={<InputScreen />} />
                <Route path="/result" element={<ResultScreen />} />
                <Route path="/result/:id" element={<ResultScreen />} />
                <Route path="/analysis/:id" element={<SharedAnalysisScreen />} />
                <Route path="/compare" element={<ComparisonScreen />} />
                <Route path="/history" element={<HistoryScreen />} />
                {/* FIX #32: /spirit hosts the combined Spirit AI + Progress screen. */}
                <Route path="/spirit" element={<ProgressScreen />} />
                <Route path="/progress" element={<Navigate to="/spirit" replace />} />
                <Route path="/profile" element={<ProfileScreen />} />
                <Route path="/cosmeticbag" element={<CosmeticBagScreen />} />
                <Route path="/search" element={<SearchScreen />} />
                <Route path="/ingredient/:name" element={<IngredientDetailScreen />} />
                <Route path="/admin" element={<RequireAuth adminOnly><AdminScreen /></RequireAuth>} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </>
            )}
          </Routes>
          </Suspense>
          {showTabs && <BottomTabs />}
          <ToastContainer />
          <OfflineBanner />
        </div>
      </MobileContainer>
    </div>
    </ErrorBoundary>
  );
}
