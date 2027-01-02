import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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
  recordEngagement: vi.fn(),
  picked: [] as unknown[],
  owned: [] as unknown[],
  clearChosen: vi.fn(),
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
/* Ленты проверяют свои тесты (routineShelves, routine-shelves). Здесь — что мастер делает
   с выбранным. */
vi.mock('../../hooks/useRoutineShelves', () => ({
  useRoutineShelves: (_db: unknown, _goals: unknown, owned: unknown[]) => {
    h.owned = owned;
    return {
      plan: { am: [], pm: [], weekly: [] },
      picked: h.picked,
      clearChosen: h.clearChosen,
      failed: false,
    };
  },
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
    h.picked = [];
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

  it('выбранное в лентах едет в набор со своим временем суток и считается сигналом', async () => {
    h.loadProductDb.mockResolvedValue({ products: [] });
    h.picked = [
      { product: fake('t:clean', 'Gentle Cleanser'), type: 'cleanser', phases: ['am', 'pm'] },
      { product: fake('t:night', 'Night Serum'), type: 'serum', phases: ['pm'] },
    ];
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-goal-hydration'));
    await toPreview();
    const preview = (h.buildRoutinePlan.mock.calls.at(-1)?.[0]?.bag ?? []) as { name: string }[];
    expect(preview.map(({ name }) => name)).toEqual(['Gentle Cleanser', 'Night Serum']);

    fireEvent.click(screen.getByTestId('routine-wizard-add'));
    expect(
      h.addItemToCard.mock.calls.map(([card, item]) => [card, item.name, item.timeOfDay]),
    ).toEqual([
      ['new-card-id', 'Gentle Cleanser', 'both'],
      ['new-card-id', 'Night Serum', 'pm'],
    ]);
    expect(h.recordEngagement).toHaveBeenCalledWith('t:clean', 'routine_pick', 'TestLab');
    expect(h.clearChosen).toHaveBeenCalled();
  });

  it('ленты знают обо всём, что уже есть, в любом наборе', () => {
    state.cosmeticBag = [{ id: 'bag-1', catalogProductId: 't:clean' }];
    render(<RoutineWizard onClose={onClose} />);
    expect(h.owned).toContainEqual({ id: 'bag-1', catalogProductId: 't:clean' });
  });

  it('каталог не загрузился: мастер не заперт, подбор можно пропустить', async () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-goal-hydration'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    await waitFor(() => expect(screen.getByText(/match\.error/)).toBeTruthy());
    expect((screen.getByTestId('routine-wizard-next') as HTMLButtonElement).disabled).toBe(false);
  });
});
