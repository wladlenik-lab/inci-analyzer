import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RoutineWizard } from './RoutineWizard';

const replaceWizardPlaceholders = vi.fn();
const switchScenario = vi.fn();

vi.mock('../../store', () => ({
  useAppStore: () => ({
    profile: { language: 'ru', skinType: 'normal', concerns: [] },
    cosmeticBag: [],
    scenarios: [{ id: 's1', name: 'Основная', items: [], createdAt: '2024-01-01' }],
    activeScenarioId: 's1',
    replaceWizardPlaceholders,
    switchScenario,
  }),
}));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../services/routineProfileAnalysis', () => ({
  analyzeRoutineWithProfile: vi.fn().mockResolvedValue({
    weeklySchedule: [],
    recommendations: [],
    conflicts: [],
  }),
}));

const onClose = vi.fn();

describe('RoutineWizard', () => {
  it('renders wizard with steps', () => {
    render(<RoutineWizard onClose={onClose} />);
    expect(screen.getByText('cosmeticBag.wizardTitle')).toBeTruthy();
  });

  it('calls onClose when close button clicked', () => {
    render(<RoutineWizard onClose={onClose} />);
    const closeBtn = screen.getByLabelText('cosmeticBag.wizardClose');
    if (closeBtn) fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalled();
  });

  it('replaces placeholders and closes after adding routine', () => {
    onClose.mockClear();
    replaceWizardPlaceholders.mockClear();
    render(<RoutineWizard onClose={onClose} />);
    fireEvent.click(screen.getByText('cosmeticBag.goalAntiaging'));
    fireEvent.click(screen.getByText('cosmeticBag.wizardAddToBag'));
    expect(replaceWizardPlaceholders).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
