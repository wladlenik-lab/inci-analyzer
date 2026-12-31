import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RoutineWizard } from './RoutineWizard';
import type { RoutinePlan } from '../../services/routine';
import type { MatchProduct } from '../../services/match/types';

const h = vi.hoisted(() => ({
  createScenario: vi.fn(),
  addItemToCard: vi.fn(),
  addToast: vi.fn(),
  setCardGoals: vi.fn(),
  updateScenario: vi.fn(),
  markCardAssembled: vi.fn(),
  markBagAnalyzed: vi.fn(),
  buildRoutinePlan: vi.fn(),
  loadProductDb: vi.fn(),
  addToWishlist: vi.fn(),
  hasInWishlist: vi.fn(() => false),
  recordEngagement: vi.fn(),
}));

const state = {
  profile: {
    language: 'ru' as const,
    skinType: 'normal' as const,
    sensitivity: 'low' as const,
    pregnancy: false,
    allergies: [],
  },
  cosmeticBag: [] as unknown[],
  scenarios: [
    {
      id: 's1',
      name: 'Основная',
      items: [],
      createdAt: '2024-01-01',
      goals: [] as string[],
      manualOverrides: {},
    },
  ],
  activeScenarioId: 'new-card-id',
  createScenario: h.createScenario,
  addItemToCard: h.addItemToCard,
  addToast: h.addToast,
  setCardGoals: h.setCardGoals,
  updateScenario: h.updateScenario,
  markCardAssembled: h.markCardAssembled,
  markBagAnalyzed: h.markBagAnalyzed,
};

vi.mock('../../store', () => ({
  useAppStore: Object.assign(() => state, { getState: () => state }),
}));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../services/routine', () => ({
  buildRoutinePlan: h.buildRoutinePlan,
  // В тестах i18n возвращает ключ как есть — достаточно identity-маппинга
  tagForActiveName: (name: string) => name,
  unwantedTags: () => new Set(),
}));
vi.mock('../../services/match/wishlistStore', () => ({
  useWishlistStore: () => ({
    items: [],
    addToWishlist: h.addToWishlist,
    hasInWishlist: h.hasInWishlist,
  }),
}));
/* Каталог подбора — отдельный тяжёлый модуль (1400 карточек). По умолчанию
 «не загрузился»: шаг обязан это пережить и пропустить дальше. */
vi.mock('../../services/match/productDb', () => ({
  loadProductDb: () => h.loadProductDb(),
}));
/* Отклики — сеть и Supabase-клиент в юнит-тесте не нужны, но сам факт
   записи сигнала здесь проверяется: мастер косметички без него был бы слепым
   пятном в шкале востребованности. */
vi.mock('../../services/productEngagementService', () => ({
  recordEngagement: h.recordEngagement,
}));

const previewPlan: RoutinePlan = {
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
  ],
  pm: [],
  weekly: [],
  warnings: [
    { key: 'cosmeticBag.mentor.spfMissingCritical', params: { uv: 3 }, severity: 'critical' },
  ],
  tips: [{ key: 'cosmeticBag.mentor.niacinamideDailyTip', severity: 'info' }],
};

const onClose = vi.fn();

const fake = (i: string, n: string, over: Partial<MatchProduct> = {}): MatchProduct => ({
  i,
  b: 'TestLab',
  n,
  c: ['cleanser'],
  ci: ['aqua'],
  tr: [],
  t: 1,
  img: '',
  q: 80,
  pop: 60,
  src: 'seed',
  ...over,
});

/** Мини-каталог: умывалка + крем, чтобы шаг подбора было на что собрать. */
function fakeDb() {
  const products: MatchProduct[] = [
    fake('t:clean', 'Gentle Cleanser', { hero: ['glycerin'] }),
    fake('t:cream', 'Barrier Cream', { c: ['cream'], hero: ['ceramide'] }),
  ];
  const byCategory = new Map<string, MatchProduct[]>();
  for (const p of products)
    for (const c of p.c) byCategory.set(c, [...(byCategory.get(c) ?? []), p]);
  return {
    products,
    byCategory,
    byIngredient: new Map<string, MatchProduct[]>(),
    byTrait: new Map<string, MatchProduct[]>(),
  };
}

/** Цели → (экскурс) → подбор → предпросмотр, из любого текущего шага. */
const toPreview = async () => {
  for (let guard = 0; guard < 4; guard++) {
    if (screen.queryByText('cosmeticBag.cards.previewTitle')) break;
    const next = screen.queryByTestId('routine-wizard-next');
    if (!next) break;
    fireEvent.click(next);
    // На последнем шаге кнопки «Дальше» уже нет — есть «Добавить»: ждём любой
    // из них, иначе цикл падал бы на валидном финальном экране.
    await waitFor(() =>
      expect(
        screen.queryByTestId('routine-wizard-next') ?? screen.queryByTestId('routine-wizard-add'),
      ).toBeTruthy(),
    );
  }
  await waitFor(() => expect(screen.getByText('cosmeticBag.cards.previewTitle')).toBeTruthy());
};

describe('RoutineWizard (card wizard)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.buildRoutinePlan.mockReturnValue(previewPlan);
    h.loadProductDb.mockRejectedValue(new Error('offline'));
    state.cosmeticBag = [];
    state.scenarios[0].goals = [];
    state.activeScenarioId = 'new-card-id';
  });

  it('renders create mode step 1 with name and goals', () => {
    render(<RoutineWizard onClose={onClose} />);
    expect(screen.getByText('cosmeticBag.cards.newCardTitle')).toBeTruthy();
    expect(screen.getByTestId('routine-wizard-name')).toBeTruthy();
    expect(screen.getByTestId('routine-wizard-goal-hydration')).toBeTruthy();
    expect(screen.getByTestId('routine-wizard-goal-acne')).toBeTruthy();
  });

  it('calls onClose when close button clicked', () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('gates the Next button when no goals selected', () => {
    render(<RoutineWizard onClose={onClose} />);
    const next = screen.getByTestId('routine-wizard-next');
    expect((next as HTMLButtonElement).disabled).toBe(true);
  });

  it('blocks a third goal (max 2 per card)', () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-goal-hydration'));
    fireEvent.click(screen.getByTestId('routine-wizard-goal-acne'));
    fireEvent.click(screen.getByTestId('routine-wizard-goal-antiaging'));
    expect(screen.getByTestId('routine-wizard-goal-antiaging').getAttribute('aria-pressed')).toBe(
      'false',
    );
    expect(screen.getByTestId('routine-wizard-goal-hydration').getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByTestId('routine-wizard-goal-acne').getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('allows caution combo with a warning explanation', () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-goal-acne'));
    fireEvent.click(screen.getByTestId('routine-wizard-goal-antiaging'));

    const status = screen.getByTestId('routine-wizard-combo-status');
    expect(status.textContent).toContain('cosmeticBag.goalCombos.levels.caution');
    expect(status.textContent).toContain('cosmeticBag.goalCombos.pairs.acneAntiaging');
    expect(status.textContent).toContain('cosmeticBag.cards.cautionAllowed');
    // caution разрешается — Next доступен
    expect((screen.getByTestId('routine-wizard-next') as HTMLButtonElement).disabled).toBe(false);
  });

  it('fills goals with one click from recommended combos', () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-combo-first-care'));
    expect(screen.getByTestId('routine-wizard-goal-hydration').getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(
      screen.getByTestId('routine-wizard-goal-barrier_repair').getAttribute('aria-pressed'),
    ).toBe('true');
    expect((screen.getByTestId('routine-wizard-next') as HTMLButtonElement).disabled).toBe(false);
  });

  it('shows goal descriptions from GOAL_INFO for selected goals', () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-goal-hydration'));
    expect(screen.getByText('cosmeticBag.goalCombos.goals.hydration.description')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.goalCombos.goals.hydration.benefits')).toBeTruthy();
  });

  it('shows the mini-guide on step 2 for a recommended combo', () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-combo-first-care'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));

    expect(screen.getByTestId('routine-wizard-guide')).toBeTruthy();
    // Карточка первого ухода → экскурс из её guide-ключей
    expect(screen.getByTestId('routine-wizard-guide-about')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.goalCombos.combos.firstCare.guide.about')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.goalCombos.combos.firstCare.guide.buy')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.goalCombos.combos.firstCare.guide.combine')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.goalCombos.combos.firstCare.guide.amPm')).toBeTruthy();
  });

  it('builds a generic guide for custom goals (descriptions + AM/PM slots)', () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-goal-firming'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));

    expect(screen.getByTestId('routine-wizard-guide')).toBeTruthy();
    // Нет совпавшей карточки → описание цели и локализованные слоты
    expect(screen.getByText('cosmeticBag.goalCombos.goals.firming.description')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.cards.guideCombineNote')).toBeTruthy();
  });

  it('shows engine assembly preview on the last step', async () => {
    state.cosmeticBag = [
      {
        id: '1',
        name: 'My Cleanser',
        productType: 'cleanser',
        ingredients: [],
        addedAt: '2024-01-01',
        timeOfDay: 'am',
      },
    ] as any;
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-goal-hydration'));
    await toPreview();

    expect(screen.getByText('My Cleanser')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.mentor.spfMissingCritical')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.mentor.niacinamideDailyTip')).toBeTruthy();
    expect(h.buildRoutinePlan).toHaveBeenCalled();
  });

  it('shows empty-bag hint when creating without products', async () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-goal-hydration'));
    await toPreview();
    expect(screen.getByText('cosmeticBag.cards.previewEmptyBag')).toBeTruthy();
  });

  it('creates a new card with goals and marks it assembled', async () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.change(screen.getByTestId('routine-wizard-name'), { target: { value: 'Утро' } });
    fireEvent.click(screen.getByTestId('routine-wizard-goal-hydration'));
    await toPreview();
    fireEvent.click(screen.getByTestId('routine-wizard-add'));

    expect(h.createScenario).toHaveBeenCalledWith('Утро', ['hydration'], undefined);
    expect(h.markCardAssembled).toHaveBeenCalledWith('new-card-id');
    expect(h.markBagAnalyzed).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('selecting an anti-age stage combo shows its own guide and persists comboId', async () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-combo-antiage-medium'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    // Мини-экскурс берётся из выбранной схемы, а не из пары целей.
    expect(
      screen.getByText('cosmeticBag.goalCombos.combos.antiageMedium.guide.about'),
    ).toBeTruthy();
    await toPreview();
    fireEvent.click(screen.getByTestId('routine-wizard-add'));
    expect(h.createScenario).toHaveBeenCalledWith('', ['antiaging', 'firming'], 'antiage-medium');
  });

  it('saves goals of an existing card in edit mode', async () => {
    state.scenarios[0].goals = ['hydration'];
    render(<RoutineWizard onClose={onClose} cardId="s1" />);
    expect(screen.getByText('cosmeticBag.cards.editCardTitle')).toBeTruthy();

    fireEvent.click(screen.getByTestId('routine-wizard-goal-barrier_repair'));
    await toPreview();
    fireEvent.click(screen.getByTestId('routine-wizard-add'));

    expect(h.setCardGoals).toHaveBeenCalledWith('s1', ['hydration', 'barrier_repair']);
    expect(h.markCardAssembled).toHaveBeenCalledWith('s1');
    expect(h.createScenario).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  /**
   * Шаг подбора — то, ради чего «Подобрать рутину» и переделывали: мастер обязан
   * предложить реальные средства каталога, а не только расписать, что искать.
   */
  it('step 3 offers catalog products per step and writes the marked ones into the card', async () => {
    h.loadProductDb.mockResolvedValue(fakeDb());
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-goal-hydration'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));

    await waitFor(() => expect(screen.getByTestId('routine-stage')).toBeTruthy());
    // Каталог и черновик приходят асинхронно: ждать надо именно карточку, а не
    // контейнер этапа, иначе тест зависал бы на «загружается».
    await waitFor(() => expect(screen.getByText('Gentle Cleanser')).toBeTruthy());

    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    await waitFor(() => expect(screen.getByText('cosmeticBag.cards.previewTitle')).toBeTruthy());
    fireEvent.click(screen.getByTestId('routine-wizard-add'));

    // Отмеченное по умолчанию уезжает в карточку без дополнительного клика.
    const written = h.addItemToCard.mock.calls.map(([, item]) => (item as { name: string }).name);
    expect(written).toContain('Gentle Cleanser');
    // …и то же самое считается наблюдаемым сигналом: «взяли в рутину» — самый
    // сильный из них, и мастер не имел права его не писать.
    expect(h.recordEngagement).toHaveBeenCalledWith('t:clean', 'routine_pick', 'TestLab');
  });

  it('un-ticking an offered product keeps it out of the card', async () => {
    h.loadProductDb.mockResolvedValue(fakeDb());
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-goal-hydration'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    await waitFor(() => expect(screen.getByTestId('routine-stage')).toBeTruthy());
    await waitFor(() => expect(screen.getByText('Gentle Cleanser')).toBeTruthy());

    fireEvent.click(screen.getByTestId('routine-toggle-t:clean'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    await waitFor(() => expect(screen.getByText('cosmeticBag.cards.previewTitle')).toBeTruthy());
    fireEvent.click(screen.getByTestId('routine-wizard-add'));

    const written = h.addItemToCard.mock.calls.map(([, item]) => (item as { name: string }).name);
    expect(written).not.toContain('Gentle Cleanser');
    // Снятая галочка не должна оставляться и в откликах: иначе шкала
    // востребованности считала бы «взяли» то, от чего человек отказался. Остальное
    // (крем) отмечается — он и вправду уехал в карточку.
    expect(
      h.recordEngagement.mock.calls.filter(
        ([id, event]) => event === 'routine_pick' && id === 't:clean',
      ),
    ).toEqual([]);
    expect(h.recordEngagement).toHaveBeenCalledWith('t:cream', 'routine_pick', 'TestLab');
  });

  /**
   * Повторный проход мастера — тот же самый запрос, поэтому средство, которое
   * первый проход уже записал, не имеет права лечь вторым экземпляром: у
   * `toBagItem` каждый раз новый id, и отличить их можно только по
   * `catalogProductId` (e2e-гейт «wizard runs are idempotent» проверяет это на
   * живом каталоге, здесь — тот же закон на мини-каталоге).
   */
  it('a product already in the card is not written twice on a re-run', async () => {
    h.loadProductDb.mockResolvedValue(fakeDb());
    state.cosmeticBag = [
      {
        id: 'bag-1',
        name: 'Gentle Cleanser',
        productType: 'cleanser',
        ingredients: [],
        addedAt: '2024-01-01',
        timeOfDay: 'am',
        isFromCatalog: true,
        catalogProductId: 't:clean',
      },
    ] as any;
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-goal-hydration'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    await waitFor(() => expect(screen.getByTestId('routine-stage')).toBeTruthy());
    await waitFor(() => expect(screen.getByText('Gentle Cleanser')).toBeTruthy());

    // Шаг честно говорит, что это средство уже есть в косметичке.
    expect(screen.getByText('match.builder.ownedAlready')).toBeTruthy();

    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    await waitFor(() => expect(screen.getByText('cosmeticBag.cards.previewTitle')).toBeTruthy());
    fireEvent.click(screen.getByTestId('routine-wizard-add'));

    const written = h.addItemToCard.mock.calls.map(([, item]) => (item as { name: string }).name);
    expect(written).not.toContain('Gentle Cleanser');
    // Предпросмотр не показывает его дважды: один раз как своё, ещё раз как
    // пик — это была бы та же банка в двух слотах.
    const previewBag = (h.buildRoutinePlan.mock.calls.at(-1)?.[0]?.bag ?? []) as {
      name: string;
    }[];
    expect(previewBag.filter((i) => i.name === 'Gentle Cleanser')).toHaveLength(1);
  });

  it('catalog failure does not trap the wizard', async () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-goal-hydration'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    await waitFor(() => expect(screen.getByText(/match\.error/)).toBeTruthy());
    // Шаг подбора недоступен — но мастер не захлопнут: «Дальше» живой.
    expect((screen.getByTestId('routine-wizard-next') as HTMLButtonElement).disabled).toBe(false);
  });

  it('зависшая загрузка не запирает на шаге подбора', async () => {
    vi.useFakeTimers();
    try {
      h.loadProductDb.mockReturnValue(new Promise(() => {}));
      render(<RoutineWizard onClose={onClose} />);
      fireEvent.click(screen.getByTestId('routine-wizard-goal-hydration'));
      fireEvent.click(screen.getByTestId('routine-wizard-next'));
      fireEvent.click(screen.getByTestId('routine-wizard-next'));
      const next = () => screen.getByTestId('routine-wizard-next') as HTMLButtonElement;
      expect(next().disabled).toBe(true);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
      expect(next().disabled).toBe(false);
      expect(screen.getByText(/match\.builder\.failedNote/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});
