import { test, expect } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

test.describe('Critical Path 3: Authentication', () => {
  test.beforeEach(async ({ page }) => {
    // Seed onboarding-completed state (versioned envelope, race-proof).
    await seedAppState(page, baseSeedState());
  });

  test('should show login form with email and password inputs', async ({ page }) => {
    await page.goto('/login');

    // Login form should be visible
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();
  });

  test('should show loading state after submitting login', async ({ page }) => {
    await page.goto('/login');

    // Hold the Supabase token request pending so isLoading stays true — with
    // a fast network round-trip the disabled window can close before the
    // assertion polls, which made this test flaky.
    await page.route('**/auth/v1/token*', (route) => {});

    // Fill in credentials
    await page.fill('input[type="email"]', 'test@example.com');
    await page.fill('input[type="password"]', 'testpassword123');

    // Click login — without backend it will eventually show error toast
    await page.click('button[type="submit"]');

    // Button should show loading state (disabled while isLoading = true)
    const submitBtn = page.locator('button[type="submit"]');
    await expect(submitBtn).toBeDisabled({ timeout: 3000 });
  });

  test('should render login page without errors', async ({ page }) => {
    await page.goto('/login');

    // Page should be visible
    await expect(page.locator('body')).toBeVisible();
    const bodyText = await page.locator('body').textContent();
    expect(bodyText).toBeTruthy();
  });
});
