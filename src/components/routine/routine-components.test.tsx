/**
 * Routine Components Tests — engine-based WeeklyPlan + card ScenarioSwitcher.
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ScenarioSwitcher } from './ScenarioSwitcher';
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
