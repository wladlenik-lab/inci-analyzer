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

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        // We register the SW manually via virtual:pwa-register in main.tsx —
        // disable auto-injection to avoid double registration.
        injectRegister: false,
        includeAssets: [
          'cream-icon-16.png', 'cream-icon-32.png', 'cream-icon-128.png',
          'cream-icon-192.png', 'cream-icon-256.png', 'cream-icon-384.png', 'cream-icon-512.png',
          'cream-icon-120.png', 'cream-icon-152.png', 'cream-icon-167.png', 'cream-icon-180.png',
        ],
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,svg,woff2}', 'cream-icon-*.png'],
          // Splash screens are huge (~5MB combined) and only used by iOS via
          // <link rel="apple-touch-startup-image"> — the browser fetches them
          // directly, no need to precache for every device.
          globIgnores: ['**/cream-splash-*.png'],
          globDirectory: 'dist',
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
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
              // FIX: previous regex /^https:\/\/api\./i never matched the app's
              // own /api/* routes (relative paths). Use a function matcher.
              urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/api/'),
              handler: 'NetworkFirst',
              method: 'GET',
              options: {
                cacheName: 'api-cache',
                networkTimeoutSeconds: 8,
                expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 * 6 },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              // Offline-first analyses sync: queue POSTs while offline.
              urlPattern: ({ url }) =>
                url.pathname === '/api/v1/users/history' ||
                url.pathname === '/api/v1/users/me',
              handler: 'NetworkOnly',
              method: 'POST',
              options: {
                backgroundSync: {
                  name: 'inci-mutation-queue',
                  options: { maxRetentionTime: 24 * 60 },
                },
              },
            },
            {
              urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp)$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'image-cache',
                expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [200] },
              },
            },
          ],
        },
        manifest: {
          name: 'INCI Analyzer',
          short_name: 'INCI',
          description: 'Анализатор состава косметических продуктов',
          theme_color: '#C8A882',
          background_color: '#F5EDE0',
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
          // FIX: screenshots removed (the referenced PNGs did not exist in
          // /public). Add them back when you have real captures, e.g.:
          //   public/screenshot-narrow.png (750x1334)
          //   public/screenshot-wide.png   (1280x720)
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
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      sourcemap: false,
      chunkSizeWarningLimit: 700,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            // Core framework — almost every page uses it. One stable chunk.
            if (id.includes('react-dom') || id.includes('scheduler') || id.includes('/react/')) {
              return 'vendor-react';
            }
            if (id.includes('react-router')) return 'vendor-router';
            // Heavy, route-specific deps — split out so they only download
            // when the user opens the relevant screen.
            if (id.includes('motion') || id.includes('framer-motion')) return 'vendor-motion';
            if (id.includes('html5-qrcode')) return 'vendor-qrcode';
            if (id.includes('localforage')) return 'vendor-storage';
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
      proxy: {
        '/api': {
          target: env.API_TARGET_URL || 'http://localhost:8000',
          changeOrigin: true,
          secure: false,
        },
      },
    },
  };
});
