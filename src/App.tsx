import React, { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router';
import { useAppStore } from './store';
import { useShallow } from 'zustand/react/shallow';
import { supabase } from './lib/supabase';
import { buildErrorLogRow, consumeErrorReportQuota } from './lib/errorReport';
import { MobileContainer, BottomTabs, DesktopSidebar } from './components/layout';
import { ToastContainer, OfflineBanner } from './components/common';
import { useIOSKeyboard } from './hooks/useIOSKeyboard';
import { usePWA } from './hooks/usePWA';
import { ensureLocaleLoaded, getLocaleVersion, subscribeLocaleChange } from './i18n';
import { RequireAuth } from './components/auth/RequireAuth';
import { UpdateBanner } from './components/pwa/UpdateBanner';
import {
  isTelegramMiniApp,
  initTelegram,
  getStartParam,
  showBackButton,
  hideBackButton,
  telegramLogin,
  isForeignTelegramSession,
  loadTelegramSdk,
} from './services/telegram';
import { isTelegramLoginDeclined } from './services/signOut';
import { hasBackHandler, runBackHandler, subscribeBackStack } from './services/backStack';

// Code-splitting: every screen is its own chunk. HomeScreen is eager so the
// first paint after login is instant; everything else streams in on demand.
// Reduces the initial bundle from ~1.97MB to a few hundred KB.
import { HomeScreen } from './screens/HomeScreen';

const lazyNamed = <K extends string>(
  factory: () => Promise<Record<K, React.ComponentType<unknown>>>,
  name: K,
) => lazy(() => factory().then((m) => ({ default: m[name] })));

const OnboardingScreen = lazyNamed(() => import('./screens/OnboardingScreen'), 'OnboardingScreen');
const LoginScreen = lazyNamed(() => import('./screens/LoginScreen'), 'LoginScreen');
const RegistrationScreen = lazyNamed(
  () => import('./screens/RegistrationScreen'),
  'RegistrationScreen',
);
const InputScreen = lazyNamed(() => import('./screens/InputScreen'), 'InputScreen');
const ResultScreen = lazyNamed(() => import('./screens/ResultScreen'), 'ResultScreen');
const HistoryScreen = lazyNamed(() => import('./screens/HistoryScreen'), 'HistoryScreen');
const MatchScreen = lazyNamed(() => import('./screens/MatchScreen'), 'MatchScreen');
const TopsScreen = lazyNamed(() => import('./screens/TopsScreen'), 'TopsScreen');
const BrandScreen = lazyNamed(() => import('./screens/BrandScreen'), 'BrandScreen');
const ProfileScreen = lazyNamed(() => import('./screens/ProfileScreen'), 'ProfileScreen');
const CosmeticBagScreen = lazyNamed(
  () => import('./screens/CosmeticBagScreen'),
  'CosmeticBagScreen',
);
const AdminScreen = lazyNamed(() => import('./screens/AdminScreen'), 'AdminScreen');
const SharedAnalysisScreen = lazyNamed(
  () => import('./screens/SharedAnalysisScreen'),
  'SharedAnalysisScreen',
);
const SearchScreen = lazyNamed(() => import('./screens/SearchScreen'), 'SearchScreen');
const IngredientDetailScreen = lazyNamed(
  () => import('./screens/IngredientDetailScreen'),
  'IngredientDetailScreen',
);
const ArticleScreen = lazyNamed(() => import('./screens/ArticleScreen'), 'ArticleScreen');
const ProductScreen = lazyNamed(() => import('./screens/ProductScreen'), 'ProductScreen');
const PairsScreen = lazyNamed(() => import('./screens/PairsScreen'), 'PairsScreen');
const ComparisonScreen = lazyNamed(() => import('./screens/ComparisonScreen'), 'ComparisonScreen');

const ScreenFallback = () => {
  const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
  return (
    <div className="bg-background flex flex-1 items-center justify-center">
      <div className="text-primary animate-pulse">{isEn ? 'Loading…' : 'Загрузка…'}</div>
    </div>
  );
};

const SESSION_RESTORE_RETRIES = 3;
const SESSION_RETRY_DELAY_MS = 700;

// ---- Global Error Boundary fallback ----
function ErrorFallback({
  error,
  resetErrorBoundary,
}: {
  error: unknown;
  resetErrorBoundary: () => void;
}) {
  const message = error instanceof Error ? error.message : String(error);
  const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
  return (
    <div className="bg-background flex min-h-screen items-center justify-center p-4">
      <div className="bg-surface border-border-main w-full max-w-md rounded-2xl border p-6 shadow-lg">
        <div className="mb-4 text-4xl">⚠️</div>
        <h2 className="text-text-primary mb-2 text-xl font-bold">
          {isEn ? 'Something went wrong' : 'Что-то пошло не так'}
        </h2>
        <p className="text-text-secondary mb-1 text-sm">
          {isEn
            ? 'An unexpected error occurred. Try reloading the app.'
            : 'Произошла непредвиденная ошибка. Попробуйте перезагрузить приложение.'}
        </p>
        {import.meta.env.DEV && (
          <pre className="bg-status-danger-light text-status-danger mb-4 max-h-32 overflow-auto rounded p-2 text-xs">
            {message}
          </pre>
        )}
        <button
          type="button"
          onClick={resetErrorBoundary}
          className="bg-primary hover:bg-primary/90 text-text-on-primary w-full rounded-lg py-3 font-semibold transition-all active:scale-[0.98]"
        >
          {isEn ? 'Reload app' : 'Обновить приложение'}
        </button>
      </div>
    </div>
  );
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function App() {
  const {
    onboardingCompleted,
    profile,
    isAuthenticated,
    authChecked,
    onLogin,
    onSessionLost,
    initHistoryFromDB,
    markAuthChecked,
  } = useAppStore(
    useShallow((s) => ({
      onboardingCompleted: s.onboardingCompleted,
      profile: s.profile,
      isAuthenticated: s.isAuthenticated,
      authChecked: s.authChecked,
      onLogin: s.onLogin,
      onSessionLost: s.onSessionLost,
      initHistoryFromDB: s.initHistoryFromDB,
      markAuthChecked: s.markAuthChecked,
    })),
  );
  const [isHydrated, setIsHydrated] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { isStandalone, isIOS } = usePWA();
  const { keyboardHeight, isKeyboardVisible, resetKeyboard } = useIOSKeyboard();
  const [appReady, setAppReady] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const sessionRestored = useRef(false);

  // Trigger a re-render when the lazy EN locale dictionary finishes loading.
  useSyncExternalStore(subscribeLocaleChange, getLocaleVersion, getLocaleVersion);
  useEffect(() => {
    document.documentElement.lang = profile.language === 'en' ? 'en' : 'ru';
    if (profile.language === 'en') {
      void ensureLocaleLoaded('en');
    }
  }, [profile.language]);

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
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (session && isForeignTelegramSession(session.user.email)) {
            // Только на этом устройстве: у прежнего аккаунта сессии не трогаем.
            await supabase.auth.signOut({ scope: 'local' });
            useAppStore.getState().discardAccountData();
            return;
          }
          if (session && !cancelled) {
            await onLogin(session.access_token, session.user as unknown as Record<string, unknown>);
          }
          return;
        } catch (err) {
          if (attempt === SESSION_RESTORE_RETRIES) {
            if (import.meta.env.DEV) {
              console.error('Auth session restore failed:', err);
            }
            return;
          }

          await wait(SESSION_RETRY_DELAY_MS * attempt);
        }
      }
    };

    if (sessionRestored.current) return;
    if (isAuthenticated) {
      // Пользователь уже внутри: onLogin выставил authChecked сам, но страхуемся —
      // без этого флага RequireAuth так и держал бы экран «проверки».
      markAuthChecked();
      return;
    }
    sessionRestored.current = true;

    restoreSession()
      .catch((err) => {
        if (import.meta.env.DEV) console.error('Auth session restore failed:', err);
      })
      // Попытка закончилась (сессия найдена, не найдена или сеть упала) — с этого
      // момента «не аутентифицирован» честно означает «гость».
      .finally(() => {
        if (!cancelled) markAuthChecked();
      });

    return () => {
      cancelled = true;
    };
    // Баг-фикс (админ-аудит 12.08.2026): с deps [] эффект early-return'ился
    // до гидратации zustand и больше не выполнялся — сессия не восстанавливалась
    // после перезагрузки страницы. Зависимость от isHydrated перезапускает его.
  }, [isHydrated]); // eslint-disable-line react-hooks/exhaustive-deps

  // Subscribe to auth state changes unconditionally after hydration so token
  // refreshes and cross-tab sign-ins are never missed even if already logged in.
  useEffect(() => {
    if (!isHydrated) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        void onSessionLost();
        return;
      }
      // Стартовую сессию поднимает эффект выше.
      if (event === 'INITIAL_SESSION') return;
      // Раз в час обновляется только токен, данные те же: перечитывать профиль
      // незачем. Но если приложение открыли без сети, вход не состоялся, и
      // обновлённый токен — единственный знак, что связь вернулась.
      const { isAuthenticated: signedIn, authChecked: checked } = useAppStore.getState();
      if (event === 'TOKEN_REFRESHED' && (signedIn || !checked)) return;
      if (!session || isForeignTelegramSession(session.user.email)) return;
      onLogin(session.access_token, session.user as unknown as Record<string, unknown>).catch(
        () => {},
      );
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [isHydrated, onLogin, onSessionLost]);

  // Load analysis history metadata from IndexedDB on app mount
  useEffect(() => {
    if (!isHydrated) return;
    initHistoryFromDB().catch(() => {});
  }, [isHydrated]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Telegram Mini App: chrome init + silent login ----------------------
  // When opened inside Telegram, paint the native header/background to match
  // the theme and (once) trade the validated initData for a Supabase session.
  // setSession fires onAuthStateChange -> onLogin -> hydrateFromBackend, so
  // this reuses the exact same path as any other sign-in.
  //
  // SDK в index.html грузится с `async` и не блокирует первую отрисовку, значит
  // мост может появиться уже после монтирования. Без этой подписи эффекты ниже
  // отработали бы один раз с isTelegramMiniApp() === false, и внутри Telegram не
  // включились бы ни нативный хром, ни тихий вход.
  const [telegramSdkReady, setTelegramSdkReady] = useState(
    () => typeof window !== 'undefined' && Boolean(window.Telegram?.WebApp),
  );
  useEffect(() => {
    if (telegramSdkReady) return;
    const onSdk = () => setTelegramSdkReady(true);
    window.addEventListener('tg-sdk', onSdk);
    // SDK инжектится только внутри Telegram и неблокирующе: в обычном браузере
    // и в офлайн-PWA запрос к telegram.org не нужен, а пока хост недоступен он
    // задерживал событие load на десятки секунд (см. services/telegram/sdkLoader).
    loadTelegramSdk();
    return () => window.removeEventListener('tg-sdk', onSdk);
  }, [telegramSdkReady]);

  const telegramLoginAttempted = useRef(false);
  useEffect(() => {
    if (!isHydrated || !isTelegramMiniApp()) return;

    const wantsDark =
      profile.theme === 'dark' ||
      ((profile.theme ?? 'system') === 'system' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    initTelegram(wantsDark ? 'dark' : 'light');

    // Ждём проверки сохранённой сессии: иначе каждый запуск заводил бы новую, а
    // выход из чужого аккаунта мог закрыть только что открытую.
    // Кто вышел или удалил аккаунт сам, входит обратно только своей кнопкой.
    // До согласий на приветствии аккаунт не заводим: там для этого есть кнопка.
    if (
      onboardingCompleted &&
      authChecked &&
      !isAuthenticated &&
      !telegramLoginAttempted.current &&
      !isTelegramLoginDeclined()
    ) {
      telegramLoginAttempted.current = true;
      telegramLogin().catch((err) => {
        if (import.meta.env.DEV) console.error('Telegram silent login failed:', err);
      });
    }
  }, [
    isHydrated,
    onboardingCompleted,
    authChecked,
    isAuthenticated,
    profile.theme,
    telegramSdkReady,
  ]);

  // ---- Telegram Mini App: native BackButton --------------------------------
  const canGoBack = useSyncExternalStore(subscribeBackStack, hasBackHandler, hasBackHandler);
  useEffect(() => {
    if (!isTelegramMiniApp()) return;
    // Кнопка делает то же, что стрелка на экране: закрывает верхнее окно или
    // возвращает на шаг. Закрывать нечего — кнопки нет.
    const onBack = () => void runBackHandler();
    if (canGoBack) showBackButton(onBack);
    else hideBackButton(onBack);
    return () => hideBackButton(onBack);
  }, [canGoBack, telegramSdkReady]);

  // ---- Telegram Mini App: "Купить Premium" deep link ----------------------
  // web_app buttons open ?screen=premium (or t.me ?startapp=premium). Apply it
  // once, and only after onboarding is done (routes are gated behind it).
  const premiumDeepLinkDone = useRef(false);
  useEffect(() => {
    if (!isHydrated || premiumDeepLinkDone.current || !onboardingCompleted) return;
    if (getStartParam() !== 'premium') return;
    premiumDeepLinkDone.current = true;
    navigate('/profile', { state: { openPlans: true } });
    // telegramSdkReady в зависимостях: start_param приходит из initData, а он
    // появляется вместе с SDK — иначе поздняя загрузка теряла бы диплинк.
  }, [isHydrated, onboardingCompleted, navigate, telegramSdkReady]);

  // Apply the chosen theme to the document root so the CSS tokens
  // (.dark overrides) and the class-based tailwind ``dark:`` variant stay
  // in sync on EVERY screen. Previously this effect lived in ProfileScreen
  // only, so a cold boot with a dark OS theme rendered ``dark:`` utilities
  // on top of LIGHT tokens — the muddy half-dark comparison cards.
  useEffect(() => {
    const root = document.documentElement;
    const theme = profile.theme ?? 'system';
    const apply = () => {
      const wantsDark =
        theme === 'dark' ||
        (theme === 'system' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches);
      root.classList.toggle('dark', wantsDark);
    };
    apply();

    if (theme === 'system' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener?.('change', apply);
      return () => mq.removeEventListener?.('change', apply);
    }
    return undefined;
  }, [profile.theme]);

  useEffect(() => {
    const onUpdateAvailable = () => setUpdateAvailable(true);
    window.addEventListener('pwa-update-available', onUpdateAvailable);
    return () => {
      window.removeEventListener('pwa-update-available', onUpdateAvailable);
    };
  }, []);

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
      document.body.classList.add('ios-device');
    }
    if (isStandalone) {
      document.body.classList.add('pwa-standalone');
    }

    // Mark app as ready after initial render
    setAppReady(true);

    // iOS: bounce scrolling is handled by CSS (`overscroll-behavior: none`
    // on body). The previous touchmove handler with preventDefault was
    // attached as non-passive and dragged the main-thread responsiveness
    // down on every scroll. CSS does it for free.
  }, [isIOS, isStandalone]);

  useEffect(() => {
    // Basic redirect logic if not onboarded (allow auth routes).
    // FE-01: расшаренная ссылка /analysis/:id — публичный вход: нового
    // пользователя нельзя выкидывать на онбординг и терять разбор.
    const authRoutes = ['/login', '/register'];
    const isSharedAnalysis = location.pathname.startsWith('/analysis/');
    if (
      !onboardingCompleted &&
      !authRoutes.includes(location.pathname) &&
      location.pathname !== '/onboarding' &&
      !isSharedAnalysis
    ) {
      navigate('/onboarding', { replace: true });
    }
  }, [onboardingCompleted, location.pathname, navigate]);

  // Страховка от «залипшего» состояния клавиатуры при навигации: иначе
  // таб-бар мог исчезать на следующей странице после history.back().
  useEffect(() => {
    resetKeyboard();
  }, [location.pathname, resetKeyboard]);

  // Меню видно на каждом экране: из любого разбора или карточки можно уйти в
  // другой раздел, не возвращаясь по шагам.
  const showTabs =
    isHydrated &&
    onboardingCompleted &&
    !isKeyboardVisible && // Hide tabs when keyboard is open
    !['/login', '/register'].includes(location.pathname);

  const showDesktopSidebar =
    isHydrated &&
    onboardingCompleted &&
    !location.pathname.startsWith('/admin') &&
    !location.pathname.startsWith('/login') &&
    !location.pathname.startsWith('/register') &&
    !location.pathname.startsWith('/onboarding');

  // Desktop container width scales by route: narrow focused forms stay compact,
  // analytical workspaces open into a 2-column layout, and Admin gets a wide dashboard.
  const containerSize = location.pathname.startsWith('/admin')
    ? 'dashboard'
    : location.pathname === '/' ||
        location.pathname.startsWith('/onboarding') ||
        location.pathname.startsWith('/input') ||
        location.pathname.startsWith('/profile') ||
        location.pathname.startsWith('/result') ||
        location.pathname.startsWith('/analysis/') ||
        location.pathname.startsWith('/match') ||
        location.pathname.startsWith('/tops') ||
        location.pathname.startsWith('/article/') ||
        location.pathname.startsWith('/brand/') ||
        location.pathname.startsWith('/cosmeticbag') ||
        location.pathname.startsWith('/compare') ||
        location.pathname.startsWith('/pairs') ||
        location.pathname.startsWith('/history') ||
        location.pathname.startsWith('/search') ||
        location.pathname.startsWith('/ingredient/')
      ? 'wide'
      : 'compact';

  if (!isHydrated || !appReady) {
    return (
      <div className="bg-background flex h-screen w-full items-center justify-center">
        <div className="text-primary animate-pulse">Загрузка...</div>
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
          // Поля усекаются ДО отправки: у error_logs теперь есть CHECK-пределы
          // (журнал пишется и анонимами, и без границ его можно было раздуть),
          // а длинный стек настоящего падения лучше усечённым, чем отклонённым.
          const row = buildErrorLogRow({
            message: msg,
            stack,
            componentStack: info.componentStack,
            url: window.location.href,
            userAgent: navigator.userAgent,
          });
          // SEC-07: URL уже без query/hash (sanitizeErrorUrl внутри buildErrorLogRow);
          // лимит на сессию не даёт краш-лупу забить журнал.
          if (!row || !consumeErrorReportQuota()) return;
          Promise.resolve(supabase.from('error_logs').insert(row))
            .then(() => {})
            .catch(() => {});
        }
      }}
    >
      <div
        className={`bg-background text-size-adjust-none relative flex min-h-screen w-full items-center justify-center`}
        style={{
          // Adjust bottom padding when keyboard is open on iOS
          paddingBottom: isIOS && isKeyboardVisible ? 0 : undefined,
        }}
      >
        {updateAvailable ? (
          <UpdateBanner onDismiss={() => setUpdateAvailable(false)} onUpdate={applyPwaUpdate} />
        ) : null}
        <MobileContainer
          size={containerSize}
          sidebar={showDesktopSidebar ? <DesktopSidebar /> : undefined}
        >
          <div
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
            style={{
              // On iOS, adjust content area when keyboard is visible
              marginBottom: isIOS && isKeyboardVisible ? keyboardHeight : 0,
            }}
          >
            <Suspense fallback={<ScreenFallback />}>
              <Routes>
                {/* Auth & public shared analysis routes always accessible */}
                <Route path="/login" element={<LoginScreen />} />
                <Route path="/register" element={<RegistrationScreen />} />
                <Route path="/analysis/:id" element={<SharedAnalysisScreen />} />

                {!onboardingCompleted && <Route path="*" element={<OnboardingScreen />} />}

                {onboardingCompleted && (
                  <>
                    <Route path="/" element={<HomeScreen />} />
                    {/* Тип средства теперь определяется по составу или выбирается там же. */}
                    <Route path="/subcategory" element={<Navigate to="/input" replace />} />
                    <Route path="/input" element={<InputScreen />} />
                    <Route path="/result" element={<ResultScreen />} />
                    <Route path="/result/:id" element={<ResultScreen />} />
                    <Route path="/compare" element={<ComparisonScreen />} />
                    <Route path="/pairs" element={<PairsScreen />} />
                    <Route path="/history" element={<HistoryScreen />} />
                    {/* «Мэтч» replaces Spirit/Progress (plan Step 3); legacy links redirect. */}
                    <Route path="/match" element={<MatchScreen />} />
                    <Route path="/tops" element={<TopsScreen />} />
                    <Route path="/brand/:slug" element={<BrandScreen />} />
                    <Route path="/product/:id" element={<ProductScreen />} />
                    <Route path="/article/:id" element={<ArticleScreen />} />
                    <Route path="/spirit" element={<Navigate to="/match" replace />} />
                    <Route path="/progress" element={<Navigate to="/match" replace />} />
                    <Route path="/profile" element={<ProfileScreen />} />
                    <Route path="/cosmeticbag" element={<CosmeticBagScreen />} />
                    <Route path="/search" element={<SearchScreen />} />
                    <Route path="/ingredient/:name" element={<IngredientDetailScreen />} />
                    <Route
                      path="/admin"
                      element={
                        <RequireAuth adminOnly>
                          <AdminScreen />
                        </RequireAuth>
                      }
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
    </ErrorBoundary>
  );
}
