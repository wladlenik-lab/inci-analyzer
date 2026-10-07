/**
 * CosmeticBagScreen — engine-driven «Косметичка-наставник» tests.
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CosmeticBagScreen } from './CosmeticBagScreen';
import { clearRoutinePlanCache } from '../hooks/useRoutinePlan';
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
  // premium upsell — read from the canonical `subscriptionTier` source
  subscriptionTier: 'free' as 'free' | 'premium',
};

vi.mock('../store', () => ({
  useAppStore: Object.assign(() => state, { getState: () => state }),
}));

vi.mock('../i18n', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('../services/routine', () => ({ buildRoutinePlan: h.buildRoutinePlan }));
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
  ].map((dayKey) => ({ dayKey, am: [], pm: [], eveningKind: 'support' as const, restDay: false })),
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

describe('CosmeticBagScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearRoutinePlanCache();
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

  it('renders am, pm and products tabs', () => {
    renderScreen();
    expect(screen.getByTestId('bag-tab-am')).toBeTruthy();
    expect(screen.getByTestId('bag-tab-pm')).toBeTruthy();
    expect(screen.getByTestId('bag-tab-products')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.tabAm')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.tabPm')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.tabAll')).toBeTruthy();
  });

  it('renders engine warnings instead of the old health bar', async () => {
    state.scenarios[0].goals = ['hydration'];
    renderScreen();
    expect(await screen.findByText('cosmeticBag.mentor.spfMissingCritical')).toBeTruthy();
  });

  it('keeps the pristine empty screen clean: no engine warnings under the intro', () => {
    renderScreen();
    expect(screen.getByTestId('bag-empty-am')).toBeTruthy();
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
    // Компактная строка: пояснение + действие, без заголовка на весь экран.
    expect(screen.getByText('cosmeticBag.cards.noGoalsDesc')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.cards.setGoals')).toBeTruthy();
    expect(screen.queryByTestId('bag-empty-am')).toBeNull();
  });

  it('greets an empty bag with the intro block and no forced routine CTA', () => {
    renderScreen();
    // Intro meets the user first on the AM tab…
    expect(screen.getByTestId('bag-empty-am')).toBeTruthy();
    expect(screen.queryByTestId('bag-no-goals')).toBeNull();
    // …and switches to the PM variant on the evening tab
    fireEvent.click(screen.getByTestId('bag-tab-pm'));
    expect(screen.getByTestId('bag-empty-pm')).toBeTruthy();
    expect(screen.queryByTestId('bag-no-goals')).toBeNull();
  });

  it('hides the intro block once the card has goals (template created)', () => {
    state.scenarios[0].goals = ['hydration'];
    renderScreen();
    expect(screen.queryByTestId('bag-empty-am')).toBeNull();
    expect(screen.queryByTestId('bag-empty-pm')).toBeNull();
    expect(screen.queryByTestId('bag-no-goals')).toBeNull();
  });

  it('renders weekly plan, phase boards and missing-slot hints for a card with goals', async () => {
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
    renderScreen();

    expect(screen.queryByTestId('bag-no-goals')).toBeNull();
    expect(await screen.findByTestId('weekly-plan')).toBeTruthy();
    // AM tab shows only the AM board + the AM phase products
    expect(screen.getByTestId('routine-board-am')).toBeTruthy();
    expect(screen.queryByTestId('routine-board-pm')).toBeNull();
    // No duplicate list: with an active template the item lives in the plan slot only.
    expect(screen.getAllByText('My Cleanser').length).toBe(1);
    // missingSlot rendered as a recommendation
    expect(screen.getByTestId('plan-slot-missing')).toBeTruthy();
    // mentor tips block
    expect(screen.getByText('cosmeticBag.cards.tipsTitle')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.mentor.vitcMorningTip')).toBeTruthy();

    // PM tab shows only the PM board
    fireEvent.click(screen.getByTestId('bag-tab-pm'));
    expect(screen.getByTestId('routine-board-pm')).toBeTruthy();
    expect(screen.queryByTestId('routine-board-am')).toBeNull();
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
    expect(screen.getByText('cosmeticBag.emptyProductsTitle')).toBeTruthy();
    // Одно действие — одна кнопка: «добавить» живёт в самом списке (и в пустом
    // состоянии), дублирующего плюсика в шапке больше нет (фидбек 07.10.2026).
    expect(screen.getByTestId('bag-add-inline')).toBeTruthy();
    expect(screen.queryByTestId('cosmetic-bag-add')).toBeNull();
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
    fireEvent.click(screen.getByTestId('scenario-create'));
    expect(state.createScenario).toHaveBeenCalledTimes(1);
    expect(state.createScenario).toHaveBeenCalledWith('cosmeticBag.scenarios.untitledCard');
    // Wizard must NOT open — only the "Подобрать рутину" button opens it
    expect(screen.queryByTestId('routine-wizard-dialog')).toBeNull();
  });

  it('shows the premium deep-analysis upsell for non-premium users', () => {
    renderScreen();
    expect(screen.getByTestId('bag-premium-upsell')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.premiumDeepTitle')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.premiumDeepDesc')).toBeTruthy();
    expect(screen.getByTestId('bag-premium-cta')).toBeTruthy();
  });

  /**
   * Порядок, а не только наличие: раньше блок «Глубокий анализ в Premium» шёл
   * первым, и, открыв косметичку, пользователь видел продажу, а не план ухода.
   * Проверка сравнивает позиции в DOM — так тест не зависит от высоты экрана.
   */
  it('premium upsell sits below the weekly plan, not above it', () => {
    renderScreen();
    const premium = screen.getByTestId('bag-premium-upsell');
    const weekly = screen.getByTestId('weekly-plan');
    // «weekly идёт до premium» = DOCUMENT_POSITION_FOLLOWING у weekly.
    const weeklyComesFirst =
      (weekly.compareDocumentPosition(premium) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(weeklyComesFirst).toBe(true);
  });

  it('hides the premium upsell for premium users', () => {
    state.subscriptionTier = 'premium';
    renderScreen();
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
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderScreen();
    const removeButtons = await screen.findAllByTestId('plan-slot-remove');
    fireEvent.click(removeButtons[0]);
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(state.removeFromCosmeticBag).toHaveBeenCalledWith('1');
    expect(state.addToast).toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('slot remove button cancels when user declines the confirm dialog', async () => {
    state.scenarios[0].goals = ['hydration'];
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderScreen();
    const removeButtons = await screen.findAllByTestId('plan-slot-remove');
    fireEvent.click(removeButtons[0]);
    expect(state.removeFromCosmeticBag).not.toHaveBeenCalled();
    expect(state.addToast).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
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
    const editButtons = await screen.findAllByTestId('plan-slot-edit');
    fireEvent.click(editButtons[0]);
    // EditProductModal renders its hardcoded Russian title.
    expect(await screen.findByText('Редактировать продукт')).toBeTruthy();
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
    fireEvent.click(screen.getByTestId('bag-tab-products'));
    // Toggle "Show Archive" to reveal archived items.
    fireEvent.click(screen.getByText('cosmeticBag.showArchive'));
    const row = screen.getByTestId('item-row');
    fireEvent.click(row.querySelector('button:last-child')!);
    const unarchiveBtn = screen.getByText('cosmeticBag.menuUnarchive');
    expect(unarchiveBtn).toBeTruthy();
    fireEvent.click(unarchiveBtn);
    expect(state.unarchiveCosmeticBagItem).toHaveBeenCalledWith('1');
  });

  it('product-row menu offers Delete and fires removeFromCosmeticBag after confirm', () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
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
    expect(confirmSpy).toHaveBeenCalled();
    expect(state.removeFromCosmeticBag).toHaveBeenCalledWith('7');
    confirmSpy.mockRestore();
  });
});
