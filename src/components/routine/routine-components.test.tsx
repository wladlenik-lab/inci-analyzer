/**
 * Routine Components Tests — engine-based WeeklyPlan + card ScenarioSwitcher.
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WeeklyPlan } from './WeeklyPlan';
import { ScenarioSwitcher } from './ScenarioSwitcher';
import type { RoutinePlan } from '../../services/routine';
import '@testing-library/jest-dom';

// Mock dependencies
vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (k: string) => k,
  }),
}));

const switcherMocks = vi.hoisted(() => {
  const state = {
    scenarios: [
      {
        id: 's1',
        name: 'Основная',
        items: [],
        createdAt: '2024-01-01',
        goals: ['hydration', 'barrier_repair'],
        manualOverrides: {},
      },
      {
        id: 's2',
        name: 'Вечер',
        items: [],
        createdAt: '2024-01-01',
        goals: [],
        manualOverrides: {},
      },
    ],
    activeScenarioId: 's1',
    switchScenario: vi.fn(),
    deleteScenario: vi.fn(),
    updateScenario: vi.fn(),
    ensureDefaultScenario: vi.fn(),
    createScenario: vi.fn(),
  };
  return { state };
});

vi.mock('../../store', () => ({
  useAppStore: Object.assign(() => switcherMocks.state, { getState: () => switcherMocks.state }),
}));

const makePlan = (weekly: RoutinePlan['weekly']): RoutinePlan => ({
  am: [],
  pm: [],
  weekly,
  warnings: [],
  tips: [],
});

const makeWeek = (): RoutinePlan['weekly'] =>
  [
    'cosmeticBag.dayMon',
    'cosmeticBag.dayTue',
    'cosmeticBag.dayWed',
    'cosmeticBag.dayThu',
    'cosmeticBag.dayFri',
    'cosmeticBag.daySat',
    'cosmeticBag.daySun',
  ].map((dayKey, i) => ({
    dayKey,
    am: i === 0 ? ['1'] : [],
    pm: i === 0 ? ['2'] : [],
    eveningKind: i % 2 === 0 ? ('retinoid' as const) : ('rest' as const),
    restDay: i % 2 === 1,
    note: { key: 'cosmeticBag.mentor.noteRetinoidNight', severity: 'info' as const },
  }));

const bag = [
  {
    id: '1',
    name: 'Cleanser A',
    productType: 'cleanser' as const,
    ingredients: [],
    addedAt: '2024-01-01',
    timeOfDay: 'am' as const,
  },
  {
    id: '2',
    name: 'Retinol B',
    productType: 'serum' as const,
    ingredients: [],
    addedAt: '2024-01-01',
    timeOfDay: 'pm' as const,
  },
];

describe('WeeklyPlan (engine output)', () => {
  // Тесты ниже зависят от «сегодня» — фиксируем понедельник, чтобы
  // ассерты не пропускались молча в другие дни недели.
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-31T12:00:00'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders null when weekly is empty', () => {
    const { container } = render(<WeeklyPlan plan={makePlan([])} bag={[]} language="ru" />);
    expect(container.firstChild).toBeNull();
  });

  it('renders week title and today summary', () => {
    render(<WeeklyPlan plan={makePlan(makeWeek())} bag={bag} language="ru" />);
    expect(screen.getByText('cosmeticBag.cards.weekTitle')).toBeTruthy();
    expect(screen.getByTestId('weekly-plan')).toBeTruthy();
  });

  it('shows evening kind chip for today', () => {
    render(<WeeklyPlan plan={makePlan(makeWeek())} bag={bag} language="ru" />);
    // The expanded detail shows eveningKind labels; the collapsed header
    // uses coloured dots for compactness.  Open the component first.
    fireEvent.click(screen.getByText('cosmeticBag.cards.weekTitle'));
    expect(screen.getAllByText(/cosmeticBag.cards.eveningKind./).length).toBeGreaterThan(0);
  });

  it('expands to show 7-day grid and product names', () => {
    render(<WeeklyPlan plan={makePlan(makeWeek())} bag={bag} language="ru" />);
    // Click the header to expand — multiple buttons exist now (day strip + toggle).
    fireEvent.click(screen.getByText('cosmeticBag.cards.weekTitle'));

    // 7 days in the expanded grid (day labels appear both in strip and grid)
    expect(screen.getAllByText('cosmeticBag.dayMon').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('cosmeticBag.daySun').length).toBeGreaterThanOrEqual(1);
    // Day-note from the engine
    expect(screen.getByText('cosmeticBag.mentor.noteRetinoidNight')).toBeTruthy();
  });

  it('resolves product names from bag ids', () => {
    render(<WeeklyPlan plan={makePlan(makeWeek())} bag={bag} language="ru" />);
    fireEvent.click(screen.getByText('cosmeticBag.cards.weekTitle'));
    // Понедельник зафиксирован: в плане на нём cleanser (am) и serum (pm).
    expect(screen.getByText('Cleanser A')).toBeTruthy();
    expect(screen.getByText('Retinol B')).toBeTruthy();
  });

  it('compact day strip renders 7 day buttons in the collapsed state', () => {
    render(<WeeklyPlan plan={makePlan(makeWeek())} bag={bag} language="ru" />);
    // Day labels are visible without expanding (compact strip).
    expect(screen.getAllByText('cosmeticBag.dayMon').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('cosmeticBag.daySun').length).toBeGreaterThanOrEqual(1);
  });

  it('shows rest-day count badge when there are rest days', () => {
    render(<WeeklyPlan plan={makePlan(makeWeek())} bag={bag} language="ru" />);
    // makeWeek produces rest days on odd indices (1,3,5) = 3 rest days.
    expect(screen.getByText(/weeklyRestDays/)).toBeTruthy();
  });

  it('clicking a day in the compact strip calls onSelectDay', () => {
    const onSelectDay = vi.fn();
    render(
      <WeeklyPlan plan={makePlan(makeWeek())} bag={bag} language="ru" onSelectDay={onSelectDay} />,
    );
    // Expand first, then click the second day button in the expanded grid.
    fireEvent.click(screen.getByText('cosmeticBag.cards.weekTitle'));
    fireEvent.click(screen.getByTestId('weekly-day-1'));
    expect(onSelectDay).toHaveBeenCalledWith(1);
  });

  it('expanded detail shows product type labels in the day ladder', () => {
    render(<WeeklyPlan plan={makePlan(makeWeek())} bag={bag} language="ru" />);
    fireEvent.click(screen.getByText('cosmeticBag.cards.weekTitle'));
    // The ladder shows full type labels (no cryptic 3-char prefixes).
    // С моком t, возвращающим ключи, getProductTypeLabel фолбэчится в raw-type.
    expect(screen.getByText('· cleanser')).toBeTruthy();
    expect(screen.getByText('· serum')).toBeTruthy();
  });
});

describe('ScenarioSwitcher (card switcher)', () => {
  const state = switcherMocks.state;
  const switchScenario = state.switchScenario;
  const ensureDefaultScenario = state.ensureDefaultScenario;

  beforeEach(() => {
    switchScenario.mockClear();
    ensureDefaultScenario.mockClear();
  });

  it('renders card tabs with goal chips', () => {
    render(<ScenarioSwitcher language="ru" />);
    expect(screen.getByTestId('scenario-tab-s1')).toBeTruthy();
    expect(screen.getByTestId('scenario-tab-s2')).toBeTruthy();
    // Goal chips use existing cosmeticBag.goal* labels
    expect(screen.getByText('cosmeticBag.goalHydration')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.goalBarrierRepair')).toBeTruthy();
  });

  it('switches card on click', () => {
    render(<ScenarioSwitcher language="ru" />);
    fireEvent.click(screen.getByTestId('scenario-tab-s2'));
    expect(switchScenario).toHaveBeenCalledWith('s2');
  });

  it('create button instantly creates an empty card (no wizard)', () => {
    render(<ScenarioSwitcher language="ru" />);
    fireEvent.click(screen.getByTestId('scenario-create'));
    expect(state.createScenario).toHaveBeenCalledTimes(1);
    expect(state.createScenario).toHaveBeenCalledWith('cosmeticBag.scenarios.untitledCard');
  });

  it('ensures a default card on mount', () => {
    render(<ScenarioSwitcher language="ru" />);
    expect(ensureDefaultScenario).toHaveBeenCalled();
  });
});

describe('formatAnalysesCount', () => {
  it('uses correct Russian plural forms', async () => {
    const { formatAnalysesCount } = await import('../../utils/translationUtils');
    expect(formatAnalysesCount(1, 'ru')).toBe('1 анализ');
    expect(formatAnalysesCount(2, 'ru')).toBe('2 анализа');
    expect(formatAnalysesCount(5, 'ru')).toBe('5 анализов');
    expect(formatAnalysesCount(21, 'ru')).toBe('21 анализ');
  });
});
