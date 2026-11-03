import { defineConfig, devices } from '@playwright/test';

/**
 * Офлайн-спека проверяет собранный бандл и поднимает свой `vite preview` на
 * фиксированном порту. Если бы она шла в каждом chromium-проекте (Desktop Chrome
 * и Pixel 5 — оба на chromium), два воркера одновременно пересобирали бы один
 * `dist/`. Вынесена в отдельный проект, из остальных — исключена.
 */
const OFFLINE_PRODUCTION_SPEC = /offline-cold-load/;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : 4,
  // Per-test budget: the local analysis engine is CPU-heavy and Firefox
  // runs it noticeably slower than Chromium under parallel load. 90с, а не 60:
  // под полной нагрузкой один тяжёлый сценарий (сид + два разбора) выходил за
  // 60с даже без ошибки в продукте (флейк firefox 24.10.2026).
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: 'html',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173',
    trace: 'on-first-retry',
    // The analyzer awaits geolocation (weatherService → dew point / UV) on
    // EVERY analysis. Headless Firefox never answers the permission prompt
    // (getCurrentPosition hangs indefinitely), which froze the whole analyze
    // flow. Granting a fixed location makes all browsers resolve instantly.
    permissions: ['geolocation'],
    geolocation: { latitude: 55.7558, longitude: 37.6173 },
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: OFFLINE_PRODUCTION_SPEC,
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
      testIgnore: OFFLINE_PRODUCTION_SPEC,
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
      testIgnore: OFFLINE_PRODUCTION_SPEC,
    },
    {
      name: 'Mobile Chrome',
      use: { ...devices['Pixel 5'] },
      testIgnore: OFFLINE_PRODUCTION_SPEC,
    },
    {
      name: 'Mobile Safari',
      use: { ...devices['iPhone 12'] },
      testIgnore: OFFLINE_PRODUCTION_SPEC,
    },
    {
      // Единственный прогон офлайн-холодной загрузки: production-бандл + свой
      // preview-сервер (сервис-воркер регистрируется только в PROD).
      name: 'offline-production',
      use: { ...devices['Desktop Chrome'] },
      testMatch: OFFLINE_PRODUCTION_SPEC,
    },
  ],

  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
  },
});
