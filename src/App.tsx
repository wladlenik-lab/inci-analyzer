import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { refreshAccessToken, setAccessToken } from "./services";
import { useAppStore } from "./store";
import { MobileContainer, BottomTabs } from "./components/layout";
import { ToastContainer, OfflineBanner } from "./components/common";
import { usePWA, useIOSKeyboard } from "./hooks";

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
const CosmeticBagResultScreen = lazyNamed(() => import("./screens/CosmeticBagResultScreen"), "CosmeticBagResultScreen");
const RoutineEditorScreen = lazyNamed(() => import("./screens/RoutineEditorScreen"), "RoutineEditorScreen");
const ProgressScreen = lazyNamed(() => import("./screens/ProgressScreen"), "ProgressScreen");

const ScreenFallback = () => (
  <div className="flex-1 flex items-center justify-center bg-background">
    <div className="animate-pulse text-primary">Загрузка…</div>
  </div>
);

export default function App() {
  const { onboardingCompleted, profile, isAuthenticated, onLogin } =
    useAppStore();
  const location = useLocation();
  const navigate = useNavigate();
  const { isStandalone, isIOS } = usePWA();
  const { keyboardHeight, isKeyboardVisible } = useIOSKeyboard();
  const [appReady, setAppReady] = useState(false);
  const sessionRestored = useRef(false);

  // FIX: Restore auth session on page reload using httpOnly refresh cookie.
  // Since access token is now in-memory only (not localStorage), we need to
  // silently refresh on every page load to restore the authenticated state.
  useEffect(() => {
    if (sessionRestored.current || isAuthenticated) return;
    sessionRestored.current = true;

    const userData = localStorage.getItem("user");
    if (!userData) return; // No previous session

    refreshAccessToken().then((newToken) => {
      if (newToken) {
        setAccessToken(newToken);
        try {
          const user = JSON.parse(userData);
          onLogin(newToken, user).catch(() => {
            // Hydration failed — clean up stale user data
            localStorage.removeItem("user");
          });
        } catch {
          localStorage.removeItem("user");
        }
      } else {
        // Refresh token expired — clear stale user info
        localStorage.removeItem("user");
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
    onboardingCompleted &&
    !isKeyboardVisible && // Hide tabs when keyboard is open
    ["/", "/history", "/profile", "/cosmeticbag", "/spirit"].includes(
      location.pathname,
    );

  if (!appReady) {
    return (
      <div className="w-full h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-primary">Загрузка...</div>
      </div>
    );
  }

  return (
    <div
      className={`
        w-full min-h-screen bg-background flex items-center justify-center
        text-size-adjust-none
      `}
      style={{
        // Adjust bottom padding when keyboard is open on iOS
        paddingBottom: isIOS && isKeyboardVisible ? 0 : undefined,
      }}
    >
      <MobileContainer>
        <div
          className="flex-1 flex flex-col overflow-hidden"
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
                <Route path="/history" element={<HistoryScreen />} />
                {/* FIX #32: /spirit hosts the combined Spirit AI + Progress screen.
                    ProgressScreen renders the Spirit AI chat AND progress tracking.
                    /progress is kept as a legacy alias for backward-compat. */}
                <Route path="/spirit" element={<ProgressScreen />} />
                <Route
                  path="/progress"
                  element={<Navigate to="/spirit" replace />}
                />
                <Route path="/profile" element={<ProfileScreen />} />
                <Route path="/cosmeticbag" element={<CosmeticBagScreen />} />
                <Route
                  path="/cosmeticbag-result"
                  element={<CosmeticBagResultScreen />}
                />
                <Route
                  path="/cosmeticbag/edit"
                  element={<RoutineEditorScreen />}
                />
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
  );
}
