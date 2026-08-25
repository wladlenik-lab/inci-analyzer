import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RoutineWizard } from './RoutineWizard';
import type { RoutinePlan } from '../../services/routine';

const h = vi.hoisted(() => ({
  createScenario: vi.fn(),
  setCardGoals: vi.fn(),
  updateScenario: vi.fn(),
  markCardAssembled: vi.fn(),
  buildRoutinePlan: vi.fn(),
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
  setCardGoals: h.setCardGoals,
  updateScenario: h.updateScenario,
  markCardAssembled: h.markCardAssembled,
};

vi.mock('../../store', () => ({
  useAppStore: Object.assign(() => state, { getState: () => state }),
}));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../services/routine', () => ({
  buildRoutinePlan: h.buildRoutinePlan,
  // В тестах i18n возвращает ключ как есть — достаточно identity-маппинга
  tagForActiveName: (name: string) => name,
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

describe('RoutineWizard (card wizard)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.buildRoutinePlan.mockReturnValue(previewPlan);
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

  it('shows engine assembly preview on step 3', () => {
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
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    // Шаг 2 — экскурс; ещё «Дальше» — предпросмотр
    expect(screen.getByTestId('routine-wizard-guide')).toBeTruthy();
    fireEvent.click(screen.getByTestId('routine-wizard-next'));

    expect(screen.getByText('cosmeticBag.cards.previewTitle')).toBeTruthy();
    expect(screen.getByText('My Cleanser')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.mentor.spfMissingCritical')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.mentor.niacinamideDailyTip')).toBeTruthy();
    expect(h.buildRoutinePlan).toHaveBeenCalled();
  });

  it('shows empty-bag hint when creating without products', () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-goal-hydration'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    expect(screen.getByText('cosmeticBag.cards.previewEmptyBag')).toBeTruthy();
  });

  it('creates a new card with goals and marks it assembled', () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.change(screen.getByTestId('routine-wizard-name'), { target: { value: 'Утро' } });
    fireEvent.click(screen.getByTestId('routine-wizard-goal-hydration'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    fireEvent.click(screen.getByTestId('routine-wizard-add'));

    expect(h.createScenario).toHaveBeenCalledWith('Утро', ['hydration'], undefined);
    expect(h.markCardAssembled).toHaveBeenCalledWith('new-card-id');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('selecting an anti-age stage combo shows its own guide and persists comboId', () => {
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByTestId('routine-wizard-combo-antiage-medium'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    // Мини-экскурс берётся из выбранной схемы, а не из пары целей.
    expect(
      screen.getByText('cosmeticBag.goalCombos.combos.antiageMedium.guide.about'),
    ).toBeTruthy();
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    fireEvent.click(screen.getByTestId('routine-wizard-add'));
    expect(h.createScenario).toHaveBeenCalledWith('', ['antiaging', 'firming'], 'antiage-medium');
  });

  it('saves goals of an existing card in edit mode', () => {
    state.scenarios[0].goals = ['hydration'];
    render(<RoutineWizard onClose={onClose} cardId="s1" />);
    expect(screen.getByText('cosmeticBag.cards.editCardTitle')).toBeTruthy();

    fireEvent.click(screen.getByTestId('routine-wizard-goal-barrier_repair'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    fireEvent.click(screen.getByTestId('routine-wizard-add'));

    expect(h.setCardGoals).toHaveBeenCalledWith('s1', ['hydration', 'barrier_repair']);
    expect(h.markCardAssembled).toHaveBeenCalledWith('s1');
    expect(h.createScenario).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
