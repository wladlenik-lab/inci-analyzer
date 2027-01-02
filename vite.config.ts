import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Single source of truth for the PWA manifest. The previous repo had BOTH
// public/manifest.json AND a VitePWA-generated manifest.webmanifest, with
// drifting fields (id, launch_handler, handle_links). public/manifest.json
// has been deleted; everything lives here now.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const enableHmr = env.ENABLE_HMR === 'true';

  // NODE_ENV в .env — мина замедленного действия: Vite использует его как
  // переключатель режима, и `NODE_ENV=development` в production-сборке делает
  // import.meta.env.PROD === false. Молча вырезается регистрация service worker
  // (PWA не работает офлайн) и остаются включёнными dev-ветки. Режим задаётся
  // командами `vite`/`vite build`, поэтому предупреждаем, а не чиним тихо.
  if (mode === 'production' && env.NODE_ENV && env.NODE_ENV !== 'production') {
    console.warn(
      `[vite] NODE_ENV=${env.NODE_ENV} задан в .env — production-сборка получит import.meta.env.PROD=false, ` +
        'PWA-воркер не зарегистрируется. Уберите NODE_ENV из файла .env.',
    );
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        // SEC-11: CSP connect-src больше не содержит wildcard `*.supabase.co`
        // (эксфильтрация на ЛЮБОЙ supabase-проект). Хост подставляется из
        // VITE_SUPABASE_URL конкретной сборки: prod — боевой проект, CI/e2e —
        // placeholder, без .env — только 'self' (приложение и так offline-only).
        name: 'inci-csp-supabase-host',
        transformIndexHtml(html, ctx) {
          let connectSrc = '';
          try {
            const u = new URL(env.VITE_SUPABASE_URL || '');
            if (u.protocol === 'https:' || u.protocol === 'http:') {
              const wsOrigin = `${u.protocol === 'https:' ? 'wss:' : 'ws:'}//${u.host}`;
              connectSrc = `${u.origin} ${wsOrigin}`;
            }
          } catch {
            /* нет валидного URL — offline-only сборка, без supabase в CSP */
          }
          let out = html.replace('__SUPABASE_CONNECT_SRC__', connectSrc);
          // vite-plugin-pwa injects <link rel="manifest"> on `vite build` only.
          // In dev mode (`ctx.server` present), inject a single manifest link so
          // dev PWA checks see it without duplicating the tag in dist/index.html.
          if (ctx.server && !/rel=["']manifest["']/i.test(out)) {
            out = out.replace(
              '</head>',
              '  <link rel="manifest" href="/manifest.webmanifest" />\n  </head>',
            );
          }
          return out;
        },
      },
      VitePWA({
        // `prompt` mode (without skipWaiting) lets `onNeedRefresh` fire and
        // activates the waiting worker when the user clicks UpdateBanner,
        // avoiding mid-session chunk mismatches.
        registerType: 'prompt',
        // We register the SW manually via virtual:pwa-register in main.tsx —
        // disable auto-injection to avoid double registration.
        injectRegister: false,
        includeAssets: [
          'cream-icon-16.png', 'cream-icon-32.png', 'cream-icon-128.png',
          'cream-icon-192.png', 'cream-icon-256.png', 'cream-icon-384.png', 'cream-icon-512.png',
          'cream-icon-120.png', 'cream-icon-152.png', 'cream-icon-167.png', 'cream-icon-180.png',
        ],
        workbox: {
          // Icons are already listed in includeAssets — do NOT duplicate them
          // in globPatterns (~400 KB saved from double precache).
          globPatterns: ['**/*.{js,css,html,ico,svg,woff2}'],
          // Splash screens are huge (~5MB combined) and only used by iOS via
          // <link rel="apple-touch-startup-image"> — the browser fetches them
          // directly, no need to precache for every device.
          globIgnores: [
            '**/cream-splash-*.png',
            // Huge ingredient/product datasets & studio photos — do NOT precache
            // at install (they are runtime-cached on first use via CacheFirst).
            'data/**',
            'products/**',
            '**/cosing-*',
            '**/products-compiled-*',
            '**/match-curated-compiled-*',
            '**/ingredient-knowledge-*',
            'assets/*.json',
          ],
          globDirectory: 'dist',
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/ollama\//],
          runtimeCaching: [
            {
              // Статьи — в своём хранилище: частей много, и в общем они вытесняли
              // бы код приложения. Прочитанное открывается и без сети.
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin && /^\/data\/articles-/.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'articles',
                expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              // Same-origin JS/CSS/JSON/GZ — including the big runtime datasets in
              // /data/*.json.gz — cached on first use for offline + repeat speed.
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin && /\.(?:js|css|json|gz)$/.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'static-assets',
                expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              },
            },
            {
              // SEC-06: GET-ответы Supabase (user_profiles, auth/user) БОЛЬШЕ НЕ
              // кэшируются service worker'ом: прежний supabase-api-cache держал
              // PII 6 часов без учёта Authorization и пережил logout на общем
              // устройстве. Офлайн-режим опирается на локальные базы (COSING,
              // IndexedDB), а не на сетевой кэш приватных ответов.
              urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp)$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'image-cache',
                expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [200] },
              },
            },
          ],
        },
        manifest: {
          name: 'INCI Analyzer',
          short_name: 'INCI',
          description: 'Анализатор состава косметических продуктов',
          theme_color: '#F7F9F5',
          background_color: '#F7F9F5',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          orientation: 'portrait',
          scope: '/',
          start_url: '/',
          id: '/',
          categories: ['health', 'lifestyle', 'medical'],
          lang: 'ru',
          dir: 'ltr',
          prefer_related_applications: false,
          launch_handler: {
            client_mode: ['navigate-existing', 'auto'],
          },
          handle_links: 'preferred',
          edge_side_panel: { preferred_width: 400 },
          icons: [
            { src: '/cream-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/cream-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            // Maskable variants — Android adaptive icons. Same PNGs used; if you
            // later have padded versions, swap them in here.
            { src: '/cream-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
            { src: '/cream-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            { src: '/cream-icon-384.png', sizes: '384x384', type: 'image/png', purpose: 'any' },
            { src: '/cream-icon-256.png', sizes: '256x256', type: 'image/png', purpose: 'any' },
            { src: '/cream-icon-128.png', sizes: '128x128', type: 'image/png', purpose: 'any' },
          ],
          screenshots: [
            {
              src: '/cream-splash-750x1334.png',
              sizes: '750x1334',
              type: 'image/png',
              form_factor: 'narrow',
              label: 'Анализ состава в мобильном режиме',
            },
            {
              src: '/cream-splash-1536x2048.png',
              sizes: '1536x2048',
              type: 'image/png',
              form_factor: 'wide',
              label: 'INCI Analyzer на большом экране',
            },
          ],
          shortcuts: [
            {
              name: 'Новый анализ',
              short_name: 'Анализ',
              description: 'Быстро проанализировать состав',
              url: '/',
              icons: [{ src: '/cream-icon-192.png', sizes: '192x192' }],
            },
            {
              name: 'История',
              short_name: 'История',
              description: 'Посмотреть историю анализов',
              url: '/history',
              icons: [{ src: '/cream-icon-192.png', sizes: '192x192' }],
            },
          ],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve('.'),
      },
    },
    worker: {
      // The COSING worker dynamic-imports the data chunks (code splitting),
      // which requires ES-module worker output; the default iife cannot split.
      format: 'es',
    },
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      sourcemap: false,
      // 500 KB = industry-standard threshold. Catches bloat early without
      // flagging the COSING data chunk (~5.7 MB, isolated via manualChunks).
      chunkSizeWarningLimit: 500,
      rollupOptions: {
        output: {
          manualChunks(id) {
            const normId = id.replace(/\\/g, '/');
            if (normId.includes('/src/locales/ru.ts')) {
              return 'locale-ru';
            }
            if (!id.includes('node_modules')) return undefined;
            // Core framework — almost every page uses it. One stable chunk.
            if (id.includes('react-dom') || id.includes('scheduler') || id.includes('/react/')) {
              return 'vendor-react';
            }
            if (id.includes('react-router')) return 'vendor-router';
            if (id.includes('@supabase')) return 'vendor-supabase';
            // Heavy, route-specific deps — split out so they only download
            // when the user opens the relevant screen.
            if (id.includes('motion') || id.includes('framer-motion')) return 'vendor-motion';
            if (id.includes('@radix-ui')) return 'vendor-radix';
            if (id.includes('date-fns')) return 'vendor-date';
            // NOTE: do NOT chunk `lucide-react` together — each icon is a
            // separate module and tree-shakes naturally. Bundling them all
            // produced an 850KB chunk shipped even to users who use 5 icons.
            // Same for everything else: let Rollup decide and dedupe.
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR can flicker in some sandboxed dev environments. Opt-in via env.
      hmr: enableHmr,
      // Allow tunnel hosts (localtunnel, cloudflare, etc.) so the dev server can
      // be opened as a Telegram Mini App during local testing. Vite blocks
      // non-localhost Host headers by default (DNS-rebinding guard) -> 403.
      allowedHosts: true,
      proxy: {
        '/ollama': {
          target: env.OLLAMA_URL || 'http://localhost:11434',
          changeOrigin: true,
          secure: false,
          rewrite: (path) => path.replace(/^\/ollama/, ''),
        },
      },
    },
  };
});
