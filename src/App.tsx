import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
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
import { RequireAuth } from "./components/auth/RequireAuth";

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
const ProgressScreen = lazyNamed(() => import("./screens/ProgressScreen"), "ProgressScreen");
const AdminScreen = lazyNamed(() => import("./screens/AdminScreen"), "AdminScreen");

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

  // Restore auth session via Supabase Auth (handles refresh automatically)
  useEffect(() => {
    if (sessionRestored.current || isAuthenticated) return;
    sessionRestored.current = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        localStorage.setItem("user", JSON.stringify(session.user));
        onLogin(session.access_token, session.user).catch(() => {
          localStorage.removeItem("user");
        });
      } else {
        localStorage.removeItem("user");
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        localStorage.setItem("user", JSON.stringify(session.user));
        onLogin(session.access_token, session.user).catch(() => {
          localStorage.removeItem("user");
        });
      } else {
        localStorage.removeItem("user");
      }
    });

    return () => subscription.unsubscribe();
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
                <Route path="/history" element={<RequireAuth><HistoryScreen /></RequireAuth>} />
                {/* FIX #32: /spirit hosts the combined Spirit AI + Progress screen. */}
                <Route path="/spirit" element={<RequireAuth><ProgressScreen /></RequireAuth>} />
                <Route path="/progress" element={<RequireAuth><Navigate to="/spirit" replace /></RequireAuth>} />
                <Route path="/profile" element={<RequireAuth><ProfileScreen /></RequireAuth>} />
                <Route path="/cosmeticbag" element={<RequireAuth><CosmeticBagScreen /></RequireAuth>} />
                <Route path="/cosmeticbag-result" element={<RequireAuth><CosmeticBagResultScreen /></RequireAuth>} />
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
  );
}
