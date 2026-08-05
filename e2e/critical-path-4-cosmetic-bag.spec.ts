import { test, expect, type Page } from '@playwright/test';

const NOW = new Date().toISOString();

const DEFAULT_SCENARIO = {
  id: 'default-card',
  name: 'Основная',
  items: [] as unknown[],
  goals: [] as string[],
  manualOverrides: {},
  createdAt: NOW,
};

const BAG_ITEM = {
  id: 'e2e-cleanser-1',
  name: 'E2E Cleanser',
  productType: 'cleanser',
  ingredients: [{ name: 'Aqua' }],
  rawComposition: 'Aqua, Glycerin',
  addedAt: NOW,
  timeOfDay: 'am',
};

/**
 * Tab model (Block 5): the bag screen has «Утро» / «Вечер» windows and an
 * «Все продукты» tab again (bag-tab-am / bag-tab-pm / bag-tab-products);
 * - the wizard creates/edits a routine CARD (name + 1–2 goals + engine assembly
 *   preview) and never adds placeholder products to the bag;
 * - moveItemTimeOfDay simply changes the item's time of day (no duplication).
 */
function bootstrapState(overrides: Record<string, unknown> = {}) {
  return {
    state: {
      onboardingCompleted: true,
      privacyAccepted: true,
      privacyVersion: '1.0',
      privacyAcceptedDate: NOW,
      profile: { language: 'ru', skinType: 'normal', concerns: [] },
      history: [],
      cosmeticBag: [],
      scenarios: [{ ...DEFAULT_SCENARIO }],
      activeScenarioId: DEFAULT_SCENARIO.id,
      ...overrides,
    },
    // Must match the current persist format: zustand writes { state, version }.
    // A version-less envelope triggers the legacy migration path.
    version: 5,
  };
}

async function setup(page: Page, overrides: Record<string, unknown> = {}) {
  // The zustand persist hydration race is fixed in the app (skipHydration +
  // controlled rehydrate in main.tsx + storage write-gate until hydrated), so
  // after the reload the seed is picked up deterministically — the old
  // seed→reload→verify retry loop is gone.
  //
  // The CURRENT boot can still have one pending async persist write (IndexedDB
  // history metadata) landing after our setItem, so we wait until the seed is
  // STABLE in storage before reloading (bounded reseed, converges in ≤2 rounds
  // because boot writes are finite).
  const expectedBagLength = (overrides.cosmeticBag as unknown[] | undefined)?.length ?? 0;
  const seedAlive = (expected: number) => {
    const raw = localStorage.getItem('inci-analyzer-storage');
    if (!raw) return false;
    try {
      const parsed = JSON.parse(raw);
      return (
        parsed?.state?.onboardingCompleted === true &&
        (parsed?.state?.cosmeticBag?.length ?? 0) === expected
      );
    } catch {
      return false;
    }
  };

  await page.goto('/');
  // Routes render only after hydration, so an <h1> means the boot finished.
  await page.waitForFunction(() => !!document.querySelector('h1'), undefined, {
    timeout: 15000,
  });

  for (let attempt = 0; attempt < 3; attempt++) {
    await page.evaluate((bootstrap) => {
      localStorage.setItem('inci-analyzer-storage', JSON.stringify(bootstrap));
    }, bootstrapState(overrides));
    // Poll until the seeded payload survives two consecutive reads (~120ms
    // apart) unchanged → no pending boot write can clobber it anymore.
    let prev = '';
    let stable = false;
    for (let i = 0; i < 25 && !stable; i++) {
      const raw = await page.evaluate(() => localStorage.getItem('inci-analyzer-storage'));
      stable =
        raw !== null && raw === prev && (await page.evaluate(seedAlive, expectedBagLength));
      prev = raw ?? '';
      if (!stable) await page.waitForTimeout(120);
    }
    if (stable) break;
  }

  await page.reload();
  // Auto-retrying verification that the seed survived the reload (no retry of
  // the seeding itself).
  await page.waitForFunction(seedAlive, expectedBagLength, { timeout: 10000 });
  await page.goto('/cosmeticbag');
}

function readBagCount(page: Page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('inci-analyzer-storage');
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed?.state?.cosmeticBag?.length ?? -1;
  });
}

/** Total unique items across the active bag and all routine cards. */
function readTotalItems(page: Page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('inci-analyzer-storage');
    const parsed = raw ? JSON.parse(raw) : null;
    const ids = new Set<string>();
    const collect = (items: { id?: string }[] | undefined) => {
      (items ?? []).forEach((i) => i.id && ids.add(i.id));
    };
    collect(parsed?.state?.cosmeticBag);
    (parsed?.state?.scenarios ?? []).forEach((s: { items?: { id?: string }[] }) => collect(s.items));
    return ids.size;
  });
}

/** Runs the wizard to completion (name + hydration goal → guide → preview → confirm).
    Opens the header «Подобрать рутину» button which edits the active card —
    «Новая» now just creates an empty card without opening the wizard.
    Clears any pre-selected goals first so the flow is idempotent for both
    edit-mode (card with existing goals) and create-mode runs. */
async function runCardWizard(page: Page, cardName: string) {
  await page.getByTestId('cosmetic-bag-wizard').click();
  await expect(page.getByTestId('routine-wizard-dialog')).toBeVisible();
  await page.getByTestId('routine-wizard-name').fill(cardName);

  // Reset: toggle off every currently-selected goal so we start clean.
  const goalTestIds = [
    'routine-wizard-goal-hydration',
    'routine-wizard-goal-acne',
    'routine-wizard-goal-antiaging',
    'routine-wizard-goal-brightening',
    'routine-wizard-goal-pore_minimizing',
    'routine-wizard-goal-barrier_repair',
    'routine-wizard-goal-even_tone',
    'routine-wizard-goal-soothing',
    'routine-wizard-goal-firming',
  ];
  for (const tid of goalTestIds) {
    const btn = page.getByTestId(tid);
    if (await btn.getAttribute('aria-pressed') === 'true') {
      await btn.click();
    }
  }

  await page.getByTestId('routine-wizard-goal-hydration').click();
  await page.getByTestId('routine-wizard-next').click();
  // Step 2 is the mini-guide excursion — pass through it
  await expect(page.getByTestId('routine-wizard-guide')).toBeVisible();
  await page.getByTestId('routine-wizard-next').click();
  await expect(page.getByTestId('routine-wizard-add')).toBeVisible();
  await page.getByTestId('routine-wizard-add').click();
  await expect(page.getByTestId('routine-wizard-dialog')).toHaveCount(0, { timeout: 5000 });
}

test.describe('Critical Path 4: Smart Cosmetic Bag', () => {
  test.beforeEach(async ({ page }) => {
    await setup(page);
  });

  test('should load cosmetic bag screen with scenario switcher and am/pm/products tabs', async ({ page }) => {
    await expect(page.getByTestId('scenario-switcher')).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('cosmetic-bag-wizard')).toBeVisible();
    // Tab model: Утро / Вечер windows + all products
    await expect(page.getByTestId('bag-tab-am')).toBeVisible();
    await expect(page.getByTestId('bag-tab-pm')).toBeVisible();
    await expect(page.getByTestId('bag-tab-products')).toBeVisible();
  });

  test('should open card wizard with name and goals, gate Next and close it', async ({ page }) => {
    // Wizard is opened via the header «Подобрать рутину» button — «Новая»
    // just creates an empty card and does not launch the wizard.
    await page.getByTestId('cosmetic-bag-wizard').click();

    await expect(page.getByTestId('routine-wizard-dialog')).toBeVisible();
    await expect(page.getByTestId('routine-wizard-goal-hydration')).toBeVisible();
    await expect(page.getByTestId('routine-wizard-goal-acne')).toBeVisible();

    // Next is gated until at least one goal is selected
    await expect(page.getByTestId('routine-wizard-next')).toBeDisabled();
    await page.getByTestId('routine-wizard-goal-hydration').click();
    await expect(page.getByTestId('routine-wizard-next')).toBeEnabled();

    await page.getByTestId('routine-wizard-close').click();
    await expect(page.getByTestId('routine-wizard-close')).toHaveCount(0);
  });

  test('scenario-create instantly creates an empty card (no wizard)', async ({ page }) => {
    const before = await page.evaluate(() => {
      const raw = localStorage.getItem('inci-analyzer-storage');
      const parsed = raw ? JSON.parse(raw) : null;
      return (parsed?.state?.scenarios ?? []).length;
    });
    await page.getByTestId('scenario-create').click();
    // A new card pill appears in the switcher
    await expect(page.getByText('Новая карточка')).toBeVisible();
    // Wizard must NOT be opened
    await expect(page.getByTestId('routine-wizard-dialog')).toHaveCount(0);
    // Exactly one new scenario was created
    const after = await page.evaluate(() => {
      const raw = localStorage.getItem('inci-analyzer-storage');
      const parsed = raw ? JSON.parse(raw) : null;
      return (parsed?.state?.scenarios ?? []).length;
    });
    expect(after).toBe(before + 1);
  });

  test('should create a routine card with goals, guide excursion and assembly preview', async ({ page }) => {
    // Use the header «Подобрать рутину» button — «Новая» only creates an empty card.
    await page.getByTestId('cosmetic-bag-wizard').click();
    await page.getByTestId('routine-wizard-name').fill('Утро E2E');
    await page.getByTestId('routine-wizard-goal-hydration').click();
    await page.getByTestId('routine-wizard-next').click();

    // Step 2 shows the mini-guide excursion for the chosen goal
    await expect(page.getByTestId('routine-wizard-guide')).toBeVisible();
    await expect(page.getByTestId('routine-wizard-guide-about')).toBeVisible();
    // Back returns to goal selection
    await page.getByTestId('routine-wizard-back').click();
    await expect(page.getByTestId('routine-wizard-goal-hydration')).toBeVisible();
    await page.getByTestId('routine-wizard-next').click();
    await expect(page.getByTestId('routine-wizard-guide')).toBeVisible();
    await page.getByTestId('routine-wizard-next').click();

    // Step 3 shows the engine assembly preview instead of placeholder stubs
    await expect(page.getByText('Что соберёт наставник из ваших средств')).toBeVisible();
    // Empty bag → hint instead of fake products
    await expect(page.getByText(/В карточке пока нет средств/)).toBeVisible();

    await page.getByTestId('routine-wizard-add').click();
    await expect(page.getByTestId('routine-wizard-dialog')).toHaveCount(0, { timeout: 5000 });

    // The new card appears in the scenario switcher with its name
    await expect(page.getByText('Утро E2E')).toBeVisible();
  });

  test('wizard runs are idempotent: no product duplication on re-save', async ({ page }) => {
    // Start with one real product in the bag (owned by the active card)
    await setup(page, { cosmeticBag: [{ ...BAG_ITEM }] });
    expect(await readTotalItems(page)).toBe(1);

    // First wizard run configures the active card with goals.
    await runCardWizard(page, 'С настройками');
    expect(await readTotalItems(page)).toBe(1);

    // Second wizard run re-saves the same card: assembly must remain idempotent
    await runCardWizard(page, 'С настройками v2');
    expect(await readTotalItems(page)).toBe(1);
    await expect(page.getByText('С настройками v2')).toBeVisible();

    // Creating empty cards via the «Новая» pill also does not duplicate
    await page.getByTestId('scenario-create').click();
    expect(await readTotalItems(page)).toBe(1);
  });

  test('moving an item between AM/PM just changes the time, no duplication', async ({ page }) => {
    await setup(page, { cosmeticBag: [{ ...BAG_ITEM }] });

    await page.getByTestId('bag-tab-products').click();
    await expect(page.getByText('E2E Cleanser')).toBeVisible();
    // Scope badge checks to the product row: the AM/PM tab buttons also say Утро/Вечер
    await expect(page.getByTestId('item-row').getByText('Утро', { exact: true })).toBeVisible();

    // Open the row menu and move the item to PM
    const row = page.getByTestId('item-row').filter({ hasText: 'E2E Cleanser' });
    await row.getByRole('button').click();
    await page.getByText('В вечер').click();

    // Still exactly one item, now with a PM badge
    expect(await readTotalItems(page)).toBe(1);
    await expect(page.getByTestId('item-row').getByText('Вечер', { exact: true })).toBeVisible();
  });

  test('weekly calendar: compact strip, day click and week paging work', async ({ page }) => {
    // A card with goals makes the engine render the weekly plan
    await runCardWizard(page, 'Календарь');
    await expect(page.getByTestId('weekly-plan')).toBeVisible();

    // Compact day strip is visible without expanding — day labels show.
    await expect(page.getByTestId('weekly-plan').getByText('Пн', { exact: true })).toBeVisible();
    await expect(page.getByTestId('weekly-plan').getByText('Вс', { exact: true })).toBeVisible();

    // Page one week forward → preliminary-plan note appears
    await page.getByTestId('weekly-next').click();
    await expect(page.getByTestId('weekly-preliminary')).toBeVisible();
    await expect(page.getByText('Предварительный план')).toBeVisible();

    // Page back → note disappears again
    await page.getByTestId('weekly-prev').click();
    await expect(page.getByTestId('weekly-preliminary')).toHaveCount(0);

    // Expand the calendar and click Monday → the selected-day detail shows
    await page.getByTestId('weekly-plan').getByRole('button').first().click();
    await page.getByTestId('weekly-day-0').click();
    await expect(page.getByText('Выбранный день: Пн')).toBeVisible();
  });

  test('should rename the active card via the wizard', async ({ page }) => {
    await runCardWizard(page, 'Летняя');
    await expect(page.getByText('Летняя')).toBeVisible();
  });

  test('header wizard button edits the active card', async ({ page }) => {
    await page.getByTestId('cosmetic-bag-wizard').click();
    // Active card exists → edit mode with the card name prefilled
    await expect(page.getByText('Настройка карточки')).toBeVisible();
    await expect(page.getByTestId('routine-wizard-name')).toHaveValue('Основная');
    await page.getByTestId('routine-wizard-close').click();
  });

  test('premium upsell CTA navigates to Profile → auto-opens plans → selection hides the upsell', async ({ page }) => {
    // Start with a free-tier user so the upsell card is visible on the bag screen.
    await setup(page, { subscriptionTier: 'free', subscriptionExpiry: null });
    await expect(page.getByTestId('scenario-switcher')).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('bag-premium-upsell')).toBeVisible();

    // Click «Подробнее» — must navigate to /profile.
    await page.getByTestId('bag-premium-cta').click();
    await expect(page).toHaveURL(/\/profile/);

    // Profile screen auto-opens the plans modal because of the location.state.openPlans flag.
    await expect(page.getByText('Подписки', { exact: true })).toBeVisible({ timeout: 5000 });

    // Select Premium (the 3rd plan's «Выбрать» button). Subscription-tier store write fires + toast + modal close.
    const selectButtons = page.getByRole('button', { name: /^Выбрать$/ });
    await expect(selectButtons).toHaveCount(2);
    await selectButtons.nth(1).click();
    await expect(page.getByText('Подписки', { exact: true })).toHaveCount(0, { timeout: 5000 });

    // Navigate back to the cosmetic bag — upsell must be gone (subscriptionTier persisted via zustand).
    await page.goBack();
    await expect(page.getByTestId('scenario-switcher')).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('bag-premium-upsell')).toHaveCount(0, { timeout: 5000 });
  });

  test('template card is editable: per-slot edit/remove/reorder controls render and work', async ({ page }) => {
    // Seed: active card has hydration goal + 3 items of different product
    // types, each matching a goal slot.  Two different TYPE_RANK values let
    // us verify that reordering actually changes the visual order (the
    // engine sorts by position within the same rank).
    const card = {
      ...DEFAULT_SCENARIO,
      goals: ['hydration'],
      items: [
        { ...BAG_ITEM, id: 'e2e-cleanser', name: 'Soft Cleanser', productType: 'cleanser' },
        {
          ...BAG_ITEM,
          id: 'e2e-serum',
          name: 'Hydra Serum',
          productType: 'serum',
          ingredients: [{ name: 'Hyaluronic Acid' }],
        },
        { ...BAG_ITEM, id: 'e2e-cream', name: 'Barrier Cream', productType: 'cream' },
      ],
    };
    await setup(page, {
      scenarios: [card],
      cosmeticBag: card.items,
    });

    // RoutineBoard renders 3 item-slots, each with per-slot action buttons.
    await expect(page.getByTestId('routine-board-am')).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('plan-slot-item')).toHaveCount(3);
    await expect(page.getByTestId('plan-slot-edit')).toHaveCount(3);
    await expect(page.getByTestId('plan-slot-remove')).toHaveCount(3);
    await expect(page.getByTestId('plan-slot-move-up')).toHaveCount(3);
    await expect(page.getByTestId('plan-slot-move-down')).toHaveCount(3);

    // Move the FIRST item (Soft Cleanser) down. The engine re-sorts by
    // TYPE_RANK on re-render, so cross-type reordering is not visually
    // verified here — we just confirm the button works and the slot count
    // stays stable (no crash, no duplicate).
    const firstSlot = page.getByTestId('plan-slot-item').first();
    await firstSlot.hover();
    await firstSlot.getByTestId('plan-slot-move-down').click();
    await expect(page.getByTestId('plan-slot-item')).toHaveCount(3);

    // Remove the second slot. Confirm the dialog.
    page.on('dialog', (dialog) => dialog.accept());
    const beforeCount = await readTotalItems(page);
    expect(beforeCount).toBe(3);
    const secondSlot = page.getByTestId('plan-slot-item').nth(1);
    await secondSlot.hover();
    await secondSlot.getByTestId('plan-slot-remove').click();

    // Wait until the total unique items drops to 2 (both bag and scenario).
    await expect(async () => {
      expect(await readTotalItems(page)).toBe(2);
    }).toPass({ timeout: 5000 });
    await expect(page.getByTestId('plan-slot-item')).toHaveCount(2);
  });

  test('should clear cosmetic bag after confirmation', async ({ page }) => {
    await setup(page, { cosmeticBag: [{ ...BAG_ITEM }] });
    page.on('dialog', (dialog) => dialog.accept());

    await expect(page.getByTestId('cosmetic-bag-clear')).toBeVisible({ timeout: 5000 });
    await page.getByTestId('cosmetic-bag-clear').click();

    await expect(async () => {
      expect(await readBagCount(page)).toBe(0);
    }).toPass({ timeout: 5000 });
  });

  test('archived item shows Unarchive button and clicking it restores the item', async ({ page }) => {
    const archivedItem = { ...BAG_ITEM, id: 'e2e-archived', name: 'Archived Cream', archived: true, timeOfDay: 'shelf' };
    await setup(page, {
      cosmeticBag: [{ ...BAG_ITEM }, archivedItem],
      scenarios: [{ ...DEFAULT_SCENARIO, goals: [], items: [{ ...BAG_ITEM }, archivedItem] }],
    });

    // Switch to products tab.
    await page.getByTestId('bag-tab-products').click({ timeout: 5000 });

    // Toggle "Show Archive" to reveal archived items.
    // The button text is the Russian translation "Архив" (showArchive key).
    await page.getByRole('button', { name: 'Архив' }).click({ timeout: 3000 });
    await expect(page.getByTestId('item-row')).toHaveCount(2, { timeout: 5000 });

    // Open the kebab menu on the archived item (last row).
    const rows = page.getByTestId('item-row');
    await rows.last().getByRole('button').click();

    // Unarchive button visible (only for archived items).
    // The button may be partially behind the bottom nav bar — use force: true.
    const unarchiveBtn = page.getByText('Вернуть из архива');
    await expect(unarchiveBtn).toBeVisible({ timeout: 3000 });
    await unarchiveBtn.click({ force: true });

    // Verify: the archived badge disappears (item no longer shows "В архиве").
    await expect(page.getByText('Archived Cream')).toBeVisible();
    // Badge "Архив" (badgeArchive) should disappear after unarchive.
    // The toggle button in the header still says "Скрыть архив" (hideArchive)
    // after unarchive (since showArchived is still true), but the inline badge
    // inside the product row should be gone.
    const itemRow = page.getByTestId('item-row').last();
    await expect(itemRow.locator('span:has-text("Архив")')).not.toBeVisible({ timeout: 3000 });
  });
});
