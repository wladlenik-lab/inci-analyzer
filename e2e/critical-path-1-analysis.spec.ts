import { test, expect } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

test.describe('Critical Path 1: Text Analysis', () => {
  test.beforeEach(async ({ page }) => {
    // Seed onboarding-completed state (versioned envelope, race-proof).
    await seedAppState(page, baseSeedState());
  });

  test('should analyze text and show result with Niacinamide', async ({ page }) => {
    // Navigate to home screen
    await page.goto('/');
    
    // Select universal analysis
    await page.click('text=Универсальный анализ');
    
    // Wait for input screen
    await expect(page.locator('textarea')).toBeVisible();
    
    // Insert test text
    const testText = 'Aqua, Glycerin, Niacinamide, Panthenol, Hyaluronic Acid';
    await page.fill('textarea', testText);
    
    // Click analyze button
    await page.click('text=АНАЛИЗИРОВАТЬ СОСТАВ');
    
    // Wait for result screen
    await expect(page.locator('text=Анализ состава')).toBeVisible({ timeout: 30000 });

    // Expand ingredients list (narrative redesign v3: «Полный состав · N компонентов»)
    await page.click('button:has-text("Полный состав")');
    
    // Check that Niacinamide is in the ingredient list. The narrative result
    // screen renders the INCI name in several places (promise chips, actives
    // rows, expanded list), so pin the expanded-list entry and use .first()
    // to avoid a strict-mode violation.
    await expect(page.getByText('NIACINAMIDE', { exact: true }).first()).toBeVisible();

    // Check that the hero verdict block is displayed («Итог для вас» label).
    await expect(page.getByText('Итог для вас')).toBeVisible();
  });
});
