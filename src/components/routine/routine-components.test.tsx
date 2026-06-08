/**
 * Routine Components Tests - Working Version
 * Tests for routine components functionality based on actual rendered content
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WeeklyPlan } from './WeeklyPlan';
import { analyzeRoutineWithProfile } from '../../services/routineProfileAnalysis';
import '@testing-library/jest-dom';

// Mock dependencies
vi.mock('../../store', () => ({
  useAppStore: () => ({
    profile: { language: 'ru' },
  }),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('../../services/routineProfileAnalysis', () => ({
  analyzeRoutineWithProfile: vi.fn().mockResolvedValue({
    weeklySchedule: Array(7).fill(null).map((_, i) => ({
      day: `cosmeticBag.${['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'][i]}`,
      am: i === 0 ? [{ name: 'Product 1', waitTime: 30 }] : [],
      pm: i === 0 ? [{ name: 'Product 2', waitTime: 60 }] : [],
      notes: null
    })),
    health: 'green',
    healthLabel: 'ok',
    conflicts: [],
    routineAnalysis: { score: 100, warnings: [], synergies: [] },
    profileWarnings: [],
    concernCoverage: [],
    skinTypeTips: []
  }),
}));

describe('WeeklyPlan', () => {
  const mockItems = [
    {
      id: '1',
      name: 'Test Product',
      productType: 'cleanser' as const,
      ingredients: [],
      addedAt: '2024-01-01',
      timeOfDay: 'am' as const,
    }
  ];

  const mockProfile = {
    language: 'ru' as const,
    skinType: 'normal' as const,
    sensitivity: 'low' as const,
    concerns: [],
    pregnancy: false,
    strictMode: false,
    showUnknownIngredients: false,
    concentrationUnit: 'percent' as const,
    showConflicts: false,
    theme: 'light' as const,
    notificationsEnabled: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders null when no items', () => {
    const { container } = render(
      <WeeklyPlan items={[]} profile={mockProfile} />
    );

    expect(container.firstChild).toBeNull();
  });

  it('renders weekly plan with items', async () => {
    render(
      <WeeklyPlan items={mockItems} profile={mockProfile} />
    );

    expect(await screen.findByText('cosmeticBag.weeklyPlanToday')).toBeTruthy();
  });

  it('displays calendar icon', async () => {
    render(
      <WeeklyPlan items={mockItems} profile={mockProfile} />
    );

    await screen.findByText('cosmeticBag.weeklyPlanToday');
    const calendarIcon = document.querySelector('svg');
    expect(calendarIcon).toBeTruthy();
  });

  it('shows expandable content', async () => {
    render(
      <WeeklyPlan items={mockItems} profile={mockProfile} />
    );
    const expandButton = await screen.findByRole('button');
    expect(expandButton).toBeTruthy();
  });

  it('handles expand/collapse', async () => {
    render(
      <WeeklyPlan items={mockItems} profile={mockProfile} />
    );

    const expandButton = await screen.findByRole('button');

    fireEvent.click(expandButton);
    expect(screen.getByText('cosmeticBag.monday')).toBeTruthy();
  });

  it('shows proper structure with items', async () => {
    render(
      <WeeklyPlan items={mockItems} profile={mockProfile} />
    );

    const button = await screen.findByRole('button');
    expect(button).toBeTruthy();
    expect(button).toHaveTextContent('cosmeticBag.weeklyPlanToday');
  });

  it('handles click interactions', async () => {
    render(
      <WeeklyPlan items={mockItems} profile={mockProfile} />
    );

    const button = await screen.findByRole('button');
    fireEvent.click(button);

    expect(screen.getByText('cosmeticBag.monday')).toBeTruthy();
  });

  it('displays chevron icon for expand/collapse', async () => {
    render(
      <WeeklyPlan items={mockItems} profile={mockProfile} />
    );

    await screen.findByRole('button');
    const chevronIcon = document.querySelector('.lucide-chevron-down');
    expect(chevronIcon).toBeTruthy();
  });

  it('has proper styling classes', async () => {
    render(
      <WeeklyPlan items={mockItems} profile={mockProfile} />
    );

    await screen.findByRole('button');
    const planContainer = document.querySelector('.rounded-xl');
    expect(planContainer).toBeTruthy();
  });

  it('displays weekly schedule information', async () => {
    render(
      <WeeklyPlan items={mockItems} profile={mockProfile} />
    );

    // Should show the weekly plan today text
    expect(await screen.findByText('cosmeticBag.weeklyPlanToday')).toBeTruthy();
  });

  it('handles multiple items', async () => {
    const manyItems = [
      ...mockItems,
      { ...mockItems[0], id: '2', name: 'Product 2' }
    ];
    render(
      <WeeklyPlan items={manyItems} profile={mockProfile} />
    );

    expect(await screen.findByText('cosmeticBag.weeklyPlanToday')).toBeTruthy();
  });

  it('has proper button structure', async () => {
    render(
      <WeeklyPlan items={mockItems} profile={mockProfile} />
    );

    const button = await screen.findByRole('button');
    expect(button).toHaveClass('w-full', 'px-4', 'py-3');
  });

  it('displays proper layout structure', async () => {
    render(
      <WeeklyPlan items={mockItems} profile={mockProfile} />
    );

    await screen.findByRole('button');
    const calendarIcon = document.querySelector('.lucide-calendar');
    const chevronIcon = document.querySelector('.lucide-chevron-down');

    expect(calendarIcon).toBeTruthy();
    expect(chevronIcon).toBeTruthy();
  });

  it('handles profile language correctly', async () => {
    const enProfile = { ...mockProfile, language: 'en' as const };
    render(
      <WeeklyPlan items={mockItems} profile={enProfile} />
    );

    // Should still render with translation keys
    expect(await screen.findByText('cosmeticBag.weeklyPlanToday')).toBeTruthy();
  });

  it('shows responsive design elements', async () => {
    render(
      <WeeklyPlan items={mockItems} profile={mockProfile} />
    );

    const button = await screen.findByRole('button');
    expect(button).toHaveClass('hover:bg-surface-secondary', 'transition-colors');
  });

  it('handles empty schedule gracefully', async () => {
    // Return empty schedule
    vi.mocked(analyzeRoutineWithProfile).mockResolvedValueOnce({
      weeklySchedule: [],
      health: 'green',
      healthLabel: 'ok',
      conflicts: [],
      routineAnalysis: { score: 100, warnings: [], synergies: [] },
      profileWarnings: [],
      concernCoverage: [],
      skinTypeTips: []
    } as any);

    const { container } = render(
      <WeeklyPlan items={mockItems} profile={mockProfile} />
    );

    // Should render null when schedule is empty (no today plan)
    expect(container.firstChild).toBeNull();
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
