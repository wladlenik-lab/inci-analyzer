import type { Page } from '@playwright/test';

/**
 * Shared e2e helpers: deterministic seeding of the zustand-persisted store.
 *
 * Two traps the old inline seeds fell into:
 *
 * 1. The envelope MUST carry `version: 5` (same value as `version` in the
 *    persist config of src/store/appStore.ts). A version-less envelope goes
 *    through the legacy migration path and the seed is effectively discarded.
 *
 * 2. A naive `setItem → reload` races the CURRENT boot: after rehydrate
 *    settles, the app still performs a bounded number of async persist writes
 *    (IndexedDB history metadata, default routine scenario) that can land
 *    AFTER our setItem and clobber the seed before the reload. We therefore
 *    wait for the boot to finish (routes render only after hydration, so an
 *    <h1> means the app is up), re-seed until the payload is STABLE in
 *    storage, and only then reload. Same pattern as the green specs
 *    (critical-path-4-cosmetic-bag / guest-to-user-migration).
 */

export const STORAGE_KEY = 'inci-analyzer-storage';
export const PERSIST_VERSION = 5;

/** Minimal v5-compatible seed state; spread `overrides` on top. */
export function baseSeedState(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    onboardingCompleted: true,
    privacyAccepted: true,
    privacyVersion: '1.0',
    privacyAcceptedDate: new Date().toISOString(),
    profile: { language: 'ru' },
    history: [],
    ...overrides,
  };
}

/** Runs in-page: the seed counts as alive when onboardingCompleted survived. */
function seedAlive(): boolean {
  const raw = localStorage.getItem('inci-analyzer-storage');
  try {
    return raw ? JSON.parse(raw)?.state?.onboardingCompleted === true : false;
  } catch {
    return false;
  }
}

/** Waits until the app finished booting (routes render only after hydration). */
export async function waitForAppBoot(page: Page): Promise<void> {
  await page.waitForFunction(() => !!document.querySelector('h1'), undefined, {
    timeout: 15000,
  });
}

/**
 * Seeds the persisted app state deterministically:
 * goto('/') → wait for boot → write `{ state, version: 5 }` → poll until no
 * pending boot write clobbers it (bounded reseed loop) → reload → verify.
 */
export async function seedAppState(
  page: Page,
  state: Record<string, unknown>,
  options: { reload?: boolean } = {},
): Promise<void> {
  const { reload = true } = options;
  const envelope = { state, version: PERSIST_VERSION };

  await page.goto('/');
  await waitForAppBoot(page);

  for (let attempt = 0; attempt < 3; attempt++) {
    await page.evaluate((data) => {
      localStorage.setItem('inci-analyzer-storage', JSON.stringify(data));
    }, envelope);

    // Poll until the seeded payload survives two consecutive reads (~120ms
    // apart) unchanged → no pending boot write can clobber it anymore.
    let prev = '';
    let stable = false;
    for (let i = 0; i < 25 && !stable; i++) {
      const raw = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
      const alive = await page.evaluate(seedAlive);
      stable = raw !== null && raw === prev && alive;
      prev = raw ?? '';
      if (!stable) await page.waitForTimeout(120);
    }
    if (stable) break;
  }

  if (reload) {
    await page.reload();
    // Auto-retrying verification that the seed survived the reload.
    await page.waitForFunction(seedAlive, undefined, { timeout: 10000 });
  }
}
