/**
 * CosmeticBagScreen — engine-driven «Косметичка-наставник» tests.
 */
import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CosmeticBagScreen } from './CosmeticBagScreen';
import { clearRoutinePlanCache } from '../hooks/useRoutinePlan';
import { useCareLog } from '../services/care/careLog';
import type { RoutinePlan } from '../services/routine';
import '@testing-library/jest-dom';

const h = vi.hoisted(() => ({
  buildRoutinePlan: vi.fn(),
  getUvIndex: vi.fn(),
}));

const state = {
  // screen selector keys (flat, selector is bypassed by the mock)
  language: 'ru' as const,
  profile: {
    language: 'ru' as const,
    skinType: 'normal' as const,
    sensitivity: 'low' as const,
    pregnancy: false,
    allergies: [] as string[],
  },
  activeCard: {
    id: 'default',
    name: 'Main',
    items: [] as unknown[],
    createdAt: '',
    goals: [] as string[],
    manualOverrides: {},
  },
  cosmeticBag: [] as unknown[],
  archiveCosmeticBagItem: vi.fn(),
  unarchiveCosmeticBagItem: vi.fn(),
  moveItemTimeOfDay: vi.fn(),
  clearCosmeticBag: vi.fn(),
  removeFromCosmeticBag: vi.fn(),
  addToast: vi.fn(),
  // useRoutinePlan keys
  scenarios: [
    {
      id: 'default',
      name: 'Main',
      items: [] as unknown[],
      createdAt: '',
      goals: [] as string[],
      manualOverrides: {},
    },
  ],
  activeScenarioId: 'default',
  pregnancy: false,
  sensitivity: 'low' as const,
  skinType: 'normal' as const,
  allergies: [] as string[],
  // switcher keys
  switchScenario: vi.fn(),
  deleteScenario: vi.fn(),
  updateScenario: vi.fn(),
  ensureDefaultScenario: vi.fn(),
  // GuestPrompt
  isAuthenticated: true,
  // wizard actions
  createScenario: vi.fn(),
  setCardGoals: vi.fn(),
  markCardAssembled: vi.fn(),
  markBagAnalyzed: vi.fn(),
  // premium upsell — read from the canonical `subscriptionTier` source
  subscriptionTier: 'free' as 'free' | 'premium',
};

vi.mock('../store', () => ({
  useAppStore: Object.assign(
    (selector?: (s: typeof state) => unknown) => (selector ? selector(state) : state),
    { getState: () => state },
  ),
}));

vi.mock('../i18n', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('../services/routine', () => ({
  buildRoutinePlan: h.buildRoutinePlan,
  unwantedTags: () => new Set(),
  tagForActiveName: () => undefined,
}));
vi.mock('../services/hair/weatherService', () => ({ getUvIndex: h.getUvIndex }));

const makePlan = (overrides: Partial<RoutinePlan> = {}): RoutinePlan => ({
  am: [
    {
      slotKey: 'am:cleanser',
      order: 0,
      item: {
        id: '1',
        name: 'My Cleanser',
        productType: 'cleanser',
        ingredients: [],
        addedAt: '2024-01-01',
        timeOfDay: 'am',
      },
      reasons: [
        {
          key: 'cosmeticBag.mentor.reasonChosen',
          params: { product: 'My Cleanser', goals: 'hydration' },
        },
      ],
      tags: [],
    },
    {
      slotKey: 'am:spf',
      order: 1,
      missingSlot: { type: 'spf', wantedActives: ['spf'] },
      reasons: [
        { key: 'cosmeticBag.mentor.reasonMissing', params: { type: 'spf', actives: 'spf' } },
      ],
      tags: ['spf'],
    },
  ],
  pm: [],
  weekly: [
    'cosmeticBag.dayMon',
    'cosmeticBag.dayTue',
    'cosmeticBag.dayWed',
    'cosmeticBag.dayThu',
    'cosmeticBag.dayFri',
    'cosmeticBag.daySat',
    'cosmeticBag.daySun',
  ].map((dayKey) => ({
    dayKey,
    am: ['1'],
    pm: [],
    eveningKind: 'support' as const,
    restDay: false,
  })),
  warnings: [
    {
      key: 'cosmeticBag.mentor.spfMissingCritical',
      params: { uv: 4 },
      severity: 'critical' as const,
    },
  ],
  tips: [{ key: 'cosmeticBag.mentor.vitcMorningTip', severity: 'info' as const }],
  ...overrides,
});

function MatchTarget() {
  const location = useLocation();
  return <div data-testid="match-target">{location.search}</div>;
}

describe('CosmeticBagScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearRoutinePlanCache();
    useCareLog.getState().clear();
    h.buildRoutinePlan.mockReturnValue(makePlan());
    h.getUvIndex.mockResolvedValue({ value: 4, estimated: false });
    state.cosmeticBag = [];
    state.activeCard = state.scenarios[0];
    state.scenarios[0].goals = [];
    state.scenarios[0].items = [];
    state.subscriptionTier = 'free';
    state.removeFromCosmeticBag.mockClear();
    state.unarchiveCosmeticBagItem.mockClear();
    state.addToast.mockClear();
  });

  const renderScreen = () =>
    render(
      <MemoryRouter>
        <CosmeticBagScreen />
      </MemoryRouter>,
    );

  it('opens Today by default: three sections and one settings button', () => {
    renderScreen();
    for (const testId of ['bag-tab-today', 'bag-tab-products', 'shelf-tab-wishlist'])
      expect(screen.getByTestId(testId)).toBeTruthy();
    expect(screen.getByTestId('bag-tab-today')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('bag-tab-customize')).toBeTruthy();
    expect(screen.getByTestId('bag-empty-today')).toBeTruthy();
  });

  it('renders engine warnings instead of the old health bar', async () => {
    state.scenarios[0].goals = ['hydration'];
    renderScreen();
    expect(await screen.findByText('cosmeticBag.mentor.spfMissingCritical')).toBeTruthy();
  });

  it('keeps the pristine empty screen clean: no engine warnings under the intro', () => {
    renderScreen();
    expect(screen.getByTestId('bag-empty-today')).toBeTruthy();
    expect(screen.queryByText('cosmeticBag.mentor.spfMissingCritical')).toBeNull();
  });

  it('shows no-goals CTA when the active card has no goals but has own products', () => {
    state.cosmeticBag = [
      {
        id: '1',
        name: 'My Cleanser',
        productType: 'cleanser',
        ingredients: [],
        addedAt: '2024-01-01',
        timeOfDay: 'am',
      },
    ];
    renderScreen();
    expect(screen.getByTestId('bag-no-goals')).toBeTruthy();
    expect(screen.getByText('care.noGoalTitle')).toBeTruthy();
    // Средство видно и без цели, на то время, которое назначил человек.
    fireEvent.click(screen.getByTestId('care-phase-am'));
    expect(screen.getByText('My Cleanser')).toBeTruthy();
    expect(screen.queryByTestId('bag-empty-today')).toBeNull();
  });

  it('greets an empty bag with one combined daily intro', () => {
    renderScreen();
    expect(screen.getByTestId('bag-empty-today')).toBeTruthy();
    expect(screen.queryByTestId('bag-no-goals')).toBeNull();
    expect(screen.getByTestId('cosmetic-bag-wizard')).toBeTruthy();
  });

  it('hides the intro block once the card has goals (template created)', () => {
    state.scenarios[0].goals = ['hydration'];
    renderScreen();
    expect(screen.queryByTestId('bag-empty-today')).toBeNull();
    expect(screen.queryByTestId('bag-empty-today')).toBeNull();
    expect(screen.queryByTestId('bag-no-goals')).toBeNull();
  });

  it('shows steps of the chosen time of day and keeps the full plan in settings', async () => {
    state.scenarios[0].goals = ['hydration'];
    state.cosmeticBag = [
      {
        id: '1',
        name: 'My Cleanser',
        productType: 'cleanser',
        ingredients: [],
        addedAt: '2024-01-01',
        timeOfDay: 'am',
      },
    ];
    state.scenarios[0].items = state.cosmeticBag;
    renderScreen();

    fireEvent.click(screen.getByTestId('care-phase-am'));
    expect(screen.getAllByTestId('care-step')).toHaveLength(1);
    expect(screen.getAllByText('My Cleanser')).toHaveLength(1);
    expect(screen.getAllByTestId(/^weekly-day-/)).toHaveLength(7);
    expect(
      within(screen.getByTestId('care-gaps')).getByTestId('plan-slot-missing-match'),
    ).toBeTruthy();
    expect(screen.queryByText('cosmeticBag.cards.tipsTitle')).toBeNull();
    expect(screen.queryByTestId('plan-slot-edit')).toBeNull();

    fireEvent.click(screen.getByTestId('care-phase-pm'));
    expect(screen.queryByTestId('care-step')).toBeNull();

    fireEvent.click(screen.getByTestId('bag-tab-customize'));
    expect(screen.getByTestId('routine-board-am')).toBeTruthy();
    expect(screen.getByTestId('routine-board-pm')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.cards.tipsTitle')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.mentor.vitcMorningTip')).toBeTruthy();
    fireEvent.click(screen.getByTestId('care-tune-close'));
    expect(screen.getByTestId('bag-today-tab')).toBeTruthy();
  });

  it('marks a step done and remembers it', () => {
    state.scenarios[0].goals = ['hydration'];
    state.cosmeticBag = [
      {
        id: '1',
        name: 'My Cleanser',
        productType: 'cleanser',
        ingredients: [],
        addedAt: '2024-01-01',
        timeOfDay: 'am',
      },
    ];
    state.scenarios[0].items = state.cosmeticBag;
    const { unmount } = renderScreen();
    fireEvent.click(screen.getByTestId('care-phase-am'));
    fireEvent.click(screen.getByTestId('care-step-check'));
    expect(screen.getByText('care.allDone')).toBeTruthy();
    unmount();

    renderScreen();
    fireEvent.click(screen.getByTestId('care-phase-am'));
    expect(screen.getByTestId('care-step-check')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('care-step-check'));
    expect(screen.getByText('care.done')).toBeTruthy();
  });

  it('asks to check the label instead of silently dropping an owned product', () => {
    state.scenarios[0].goals = ['hydration'];
    state.cosmeticBag = [
      {
        id: '1',
        name: 'My Cleanser',
        productType: 'cleanser',
        ingredients: [],
        addedAt: '2024-01-01',
        timeOfDay: 'am',
      },
    ];
    state.scenarios[0].items = state.cosmeticBag;
    h.buildRoutinePlan.mockReturnValue(
      makePlan({
        am: [],
        weekly: [],
        warnings: [
          {
            key: 'cosmeticBag.mentor.allergyIncompleteExcluded',
            params: { product: 'My Cleanser', itemId: '1' },
            severity: 'warning',
          },
        ],
      }),
    );
    renderScreen();
    expect(screen.getByText('care.emptyWaiting')).toBeTruthy();
    const waiting = screen.getByTestId('care-held-label');
    expect(within(waiting).getByText('My Cleanser')).toBeTruthy();
    fireEvent.click(within(waiting).getByTestId('care-held-action-label'));
    expect(state.addToast).toHaveBeenCalledWith('care.labelOkToast', 'success');
  });

  it('opens Match with the missing slot category already applied', async () => {
    state.scenarios[0].goals = ['hydration'];
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<CosmeticBagScreen />} />
          <Route path="/match" element={<MatchTarget />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId('care-phase-am'));
    fireEvent.click(await screen.findByTestId('plan-slot-missing-match'));
    expect(await screen.findByTestId('match-target')).toHaveTextContent('cat=spf');
  });

  it('uses useRoutinePlan with the engine result (buildRoutinePlan called)', async () => {
    state.scenarios[0].goals = ['hydration'];
    renderScreen();
    await screen.findByText('cosmeticBag.mentor.spfMissingCritical');
    expect(h.buildRoutinePlan).toHaveBeenCalled();
    expect(h.getUvIndex).toHaveBeenCalled();
  });

  it('switches to products tab and shows empty state', () => {
    renderScreen();
    fireEvent.click(screen.getByTestId('bag-tab-products'));
    expect(screen.getByText('care.shelfEmpty')).toBeTruthy();
    expect(screen.getByTestId('bag-add-inline')).toBeTruthy();
    expect(screen.queryByTestId('cosmetic-bag-add')).toBeNull();
    expect(screen.queryByTestId('cosmetic-bag-audit')).toBeNull();
    fireEvent.click(screen.getByTestId('bag-tab-customize'));
    expect(screen.getByTestId('cosmetic-bag-audit')).toBeTruthy();
  });

  it('lists products on products tab', () => {
    state.cosmeticBag = [
      {
        id: '1',
        name: 'My Cleanser',
        productType: 'cleanser',
        ingredients: [],
        addedAt: '2024-01-01',
        timeOfDay: 'am',
      },
    ];
    renderScreen();
    fireEvent.click(screen.getByTestId('bag-tab-products'));
    expect(screen.getByText('My Cleanser')).toBeTruthy();
  });

  it('opens the card wizard from the header button', () => {
    renderScreen();
    fireEvent.click(screen.getByTestId('cosmetic-bag-wizard'));
    expect(screen.getByTestId('routine-wizard-dialog')).toBeTruthy();
  });

  it('creates an empty card instantly from the scenario switcher (no wizard)', () => {
    renderScreen();
    fireEvent.click(screen.getByTestId('bag-tab-customize'));
    fireEvent.click(screen.getByTestId('scenario-create'));
    expect(state.createScenario).toHaveBeenCalledTimes(1);
    expect(state.createScenario).toHaveBeenCalledWith('cosmeticBag.scenarios.untitledCard');
    // Wizard must NOT open — only the "Подобрать рутину" button opens it
    expect(screen.queryByTestId('routine-wizard-dialog')).toBeNull();
  });

  it('keeps the premium upsell out of Today and shows it only in Customize', () => {
    renderScreen();
    expect(screen.queryByTestId('bag-premium-upsell')).toBeNull();
    fireEvent.click(screen.getByTestId('bag-tab-customize'));
    expect(screen.getByTestId('bag-premium-upsell')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.premiumDeepTitle')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.premiumDeepDesc')).toBeTruthy();
    expect(screen.getByTestId('bag-premium-cta')).toBeTruthy();
  });

  it('hides the premium upsell for premium users in Customize', () => {
    state.subscriptionTier = 'premium';
    renderScreen();
    fireEvent.click(screen.getByTestId('bag-tab-customize'));
    expect(screen.queryByTestId('bag-premium-upsell')).toBeNull();
  });

  it('hints about a fitting shelf product in the missing-slot card', async () => {
    state.scenarios[0].goals = ['hydration'];
    state.cosmeticBag = [
      {
        id: '1',
        name: 'My Cleanser',
        productType: 'cleanser',
        ingredients: [],
        addedAt: '2024-01-01',
        timeOfDay: 'am',
      },
      {
        id: '2',
        name: 'Shelf SPF',
        productType: 'spf',
        ingredients: [],
        addedAt: '2024-01-01',
        timeOfDay: 'shelf',
      },
    ];
    renderScreen();
    fireEvent.click(screen.getByTestId('bag-tab-customize'));
    expect(await screen.findByTestId('plan-slot-missing')).toBeTruthy();
    expect(screen.getByTestId('plan-slot-shelf-hint')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.shelfMatchHint')).toBeTruthy();
  });

  it('renders slot edit/remove/reorder controls when a card has goals', async () => {
    state.scenarios[0].goals = ['hydration'];
    // Override the plan to have two item-slots so reorder works between them.
    h.buildRoutinePlan.mockReturnValue(
      makePlan({
        am: [
          {
            slotKey: 'am:cleanser',
            order: 0,
            item: {
              id: '1',
              name: 'My Cleanser',
              productType: 'cleanser',
              ingredients: [],
              addedAt: '2024-01-01',
              timeOfDay: 'am',
            },
            reasons: [],
            tags: [],
          },
          {
            slotKey: 'am:serum',
            order: 1,
            item: {
              id: '2',
              name: 'My Serum',
              productType: 'serum',
              ingredients: [],
              addedAt: '2024-01-01',
              timeOfDay: 'am',
            },
            reasons: [],
            tags: [],
          },
        ],
      }),
    );
    renderScreen();
    fireEvent.click(screen.getByTestId('bag-tab-customize'));
    expect(await screen.findAllByTestId('plan-slot-item')).toHaveLength(2);
    // Per-slot action buttons render for each owned slot.
    expect(screen.getAllByTestId('plan-slot-edit')).toHaveLength(2);
    expect(screen.getAllByTestId('plan-slot-remove')).toHaveLength(2);
    // No manual reorder arrows: the care ladder defines the order.
    expect(screen.queryByTestId('plan-slot-move-up')).toBeNull();
    expect(screen.queryByTestId('plan-slot-move-down')).toBeNull();
  });

  it('slot remove button fires removeFromCosmeticBag after confirm and shows a toast', async () => {
    state.scenarios[0].goals = ['hydration'];
    renderScreen();
    fireEvent.click(screen.getByTestId('bag-tab-customize'));
    const removeButtons = await screen.findAllByTestId('plan-slot-remove');
    fireEvent.click(removeButtons[0]);
    expect(screen.getByTestId('confirm-modal')).toBeTruthy();
    fireEvent.click(screen.getByTestId('confirm-modal-confirm'));
    expect(state.removeFromCosmeticBag).toHaveBeenCalledWith('1');
    expect(state.addToast).toHaveBeenCalled();
  });

  it('slot remove button cancels when user declines the confirm dialog', async () => {
    state.scenarios[0].goals = ['hydration'];
    renderScreen();
    fireEvent.click(screen.getByTestId('bag-tab-customize'));
    const removeButtons = await screen.findAllByTestId('plan-slot-remove');
    fireEvent.click(removeButtons[0]);
    expect(screen.getByTestId('confirm-modal')).toBeTruthy();
    fireEvent.click(screen.getByTestId('confirm-modal-cancel'));
    expect(state.removeFromCosmeticBag).not.toHaveBeenCalled();
    expect(state.addToast).not.toHaveBeenCalled();
  });

  it('auto-sorts the products tab by the care ladder (cleanser → cream → spf)', () => {
    const mk = (id: string, productType: string, name: string) => ({
      id,
      name,
      productType,
      ingredients: [],
      addedAt: '2024-01-01',
      timeOfDay: 'am',
    });
    // Deliberately scrambled: SPF first, cream second, cleanser last.
    state.cosmeticBag = [
      mk('s', 'spf', 'Sun Shield'),
      mk('c', 'cream', 'Barrier Cream'),
      mk('w', 'cleanser', 'Soft Cleanser'),
    ];
    renderScreen();
    fireEvent.click(screen.getByTestId('bag-tab-products'));
    const rows = screen.getAllByTestId('item-row');
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Soft Cleanser'),
      expect.stringContaining('Barrier Cream'),
      expect.stringContaining('Sun Shield'),
    ]);
  });

  it('slot edit button opens the EditProductModal for the slot item', async () => {
    state.scenarios[0].goals = ['hydration'];
    renderScreen();
    fireEvent.click(screen.getByTestId('bag-tab-customize'));
    const editButtons = await screen.findAllByTestId('plan-slot-edit');
    fireEvent.click(editButtons[0]);
    // EditProductModal renders its title via i18n (key in this test's mock).
    expect(await screen.findByText('cosmeticBag.editProduct.title')).toBeTruthy();
  });

  it('product-row menu shows Unarchive for archived items and fires unarchiveCosmeticBagItem', () => {
    state.cosmeticBag = [
      {
        id: '1',
        name: 'Archived Cream',
        productType: 'cream',
        ingredients: [],
        addedAt: '2024-01-01',
        timeOfDay: 'shelf',
        archived: true,
      },
    ];
    renderScreen();
    // Архив — сегмент внутри «Моих средств», а не отдельная вкладка ленты.
    fireEvent.click(screen.getByTestId('bag-tab-products'));
    fireEvent.click(screen.getByTestId('bag-tab-archive'));
    const row = screen.getByTestId('item-row');
    fireEvent.click(row.querySelector('button:last-child')!);
    const unarchiveBtn = screen.getByText('cosmeticBag.menuUnarchive');
    expect(unarchiveBtn).toBeTruthy();
    fireEvent.click(unarchiveBtn);
    expect(state.unarchiveCosmeticBagItem).toHaveBeenCalledWith('1');
  });

  it('product-row menu offers Delete and fires removeFromCosmeticBag after confirm', () => {
    state.cosmeticBag = [
      {
        id: '7',
        name: 'Delete Me',
        productType: 'cream',
        ingredients: [],
        addedAt: '2024-01-01',
        timeOfDay: 'pm',
      },
    ];
    renderScreen();
    fireEvent.click(screen.getByTestId('bag-tab-products'));
    const row = screen.getByTestId('item-row');
    fireEvent.click(row.querySelector('button:last-child')!);
    fireEvent.click(screen.getByText('cosmeticBag.menuDelete'));
    expect(screen.getByTestId('confirm-modal')).toBeTruthy();
    fireEvent.click(screen.getByTestId('confirm-modal-confirm'));
    expect(state.removeFromCosmeticBag).toHaveBeenCalledWith('7');
  });
});
