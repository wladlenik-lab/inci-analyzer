import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { MotionConfig } from 'motion/react';
import App from './App.tsx';
import { ErrorBoundary } from './components/common';
import './index.css';
import { initAnalysisDB } from './services/analysisDb';
import { useAppStore } from './store';

// Controlled persist hydration (skipHydration: true): rehydrate explicitly
// BEFORE createRoot so the saved state is restored before any component or
// effect (initHistoryFromDB, onboarding redirects) can write to the store.
// Until hydration finishes, partialize() returns {} so early writes cannot
// clobber the user's persisted data. A corrupted payload must never crash
// boot — errors are logged in DEV only.
Promise.resolve(useAppStore.persist.rehydrate()).catch((err: unknown) => {
  if (import.meta.env.DEV) console.error('[persist] rehydrate failed:', err);
});

// Start loading the COSING ingredient database on idle: the heavy decode and
// index build now run in a Web Worker (with an IndexedDB cache), but we still
// keep it off the first-paint critical path. Analysis/search entry points
// await ensureCosingLoaded() so results are never read before it's ready.
const startCosing = () => {
  void import('./services/cosingLoader').then((m) => m.loadCosingData()).catch(() => {});
  // Правки ингредиентов из админки — заранее, чтобы первый разбор их не ждал.
  void import('./services/ingredientDbService')
    .then((m) => m.loadCustomKnowledge())
    .catch(() => {});
};
if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
  (
    window as unknown as {
      requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number;
    }
  ).requestIdleCallback(startCosing, { timeout: 2000 });
} else {
  setTimeout(startCosing, 0);
}

// Initialize IndexedDB for analysis history (non-blocking).
initAnalysisDB().catch(() => {});

declare global {
  interface Window {
    __pwaUpdateSW?: (reloadPage?: boolean) => Promise<void>;
  }
}

// Recover once from stale lazy-loaded chunk errors after a fresh deployment
// (when an open tab references old hashed JS chunks evicted by the server/SW).
if (typeof window !== 'undefined') {
  const PRELOAD_RELOAD_KEY = 'inci-preload-reload-at';
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const last = Number(sessionStorage.getItem(PRELOAD_RELOAD_KEY) || '0');
      const now = Date.now();
      if (now - last > 30_000) {
        sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(now));
        event.preventDefault();
        window.location.reload();
      }
    } catch {
      /* private mode — let default error boundary handle it */
    }
  });
}

// ---------------------------------------------------------------------------
// Service Worker registration (production only).
// Uses virtual:pwa-register from vite-plugin-pwa instead of the previous
// hand-rolled `navigator.serviceWorker.register('/sw.js')` so we get:
//   - generated SW file name (no need to hardcode /sw.js)
//   - hooks for "new content available" notifications
//   - guaranteed single registration (plugin de-dupes)
// ---------------------------------------------------------------------------
if (import.meta.env.PROD) {
  // Dynamic import keeps the registration code out of the first paint.
  import('virtual:pwa-register')
    .then(({ registerSW }) => {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          window.__pwaUpdateSW = updateSW;
          window.dispatchEvent(new CustomEvent('pwa-update-available'));
        },
        onOfflineReady() {
          /* PWA is ready to work offline */
        },
        onRegisteredSW(_swUrl, registration) {
          if (!registration) return;
          // iOS in particular caches aggressively. Poll for updates hourly
          // so a stale standalone install eventually picks up new builds.
          const intervalId = setInterval(
            () => {
              registration.update().catch(() => {});
            },
            60 * 60 * 1000,
          );
          // Store for potential cleanup (e.g. during testing)
          (
            window as unknown as { __pwaUpdateInterval: ReturnType<typeof setInterval> }
          ).__pwaUpdateInterval = intervalId;
        },
      });
      window.__pwaUpdateSW = updateSW;
    })
    .catch(() => {
      /* SW registration failure is non-fatal */
    });
}

// ---------------------------------------------------------------------------
// iOS Safari: --vh CSS var workaround for 100vh + dynamic UI bars.
// Tailwind's h-screen now relies on --vh in index.css.
// ---------------------------------------------------------------------------
const setViewportHeight = () => {
  const vh = window.innerHeight * 0.01;
  document.documentElement.style.setProperty('--vh', `${vh}px`);
};

window.addEventListener('resize', setViewportHeight, { passive: true });
window.addEventListener('orientationchange', setViewportHeight, { passive: true });
// `visualViewport` reports the in-page viewport excluding browser chrome —
// more accurate than window.innerHeight on iOS / Android keyboard transitions.
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', setViewportHeight, { passive: true });
}
setViewportHeight();

// ---------------------------------------------------------------------------
// REMOVED: a global `touchend` handler that called e.preventDefault() + .click()
// on every button/anchor. It was meant to suppress iOS' 300ms tap delay and
// double-tap zoom, but with `touch-action: manipulation` in CSS the same job
// is done declaratively and without breaking <select>, scroll bubbling, or
// causing duplicate click events on already-tap-optimized buttons.
// ---------------------------------------------------------------------------

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        {/* Respect the OS-level "reduce motion" preference for all animations. */}
        <MotionConfig reducedMotion="user">
          <App />
        </MotionConfig>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);
