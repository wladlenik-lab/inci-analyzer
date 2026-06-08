/**
 * RoutineCard Tests
 * Tests for RoutineCard component
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RoutineCard } from './RoutineCard';
import { useAppStore } from '../../store';
import type { IngredientRoutineAnalysis, IngredientConflict, IngredientSynergy } from '../../types';

// Mock dependencies
vi.mock('../../store', () => ({
  useAppStore: vi.fn(),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

const mockUseAppStore = vi.mocked(useAppStore);

const mockProfile = {
  language: 'ru',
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

const mockConflict: IngredientConflict = {
  type: 'dangerous',
  severity: 'high',
  ingredientsA: ['Ingredient A'],
  ingredientsB: ['Ingredient B'],
  message: 'Dangerous combination',
};

const mockSynergy: IngredientSynergy = {
  ingredients: ['Ingredient C', 'Ingredient D'],
  message: 'Synergistic effect',
};

const mockRoutineAnalysis: IngredientRoutineAnalysis = {
  conflicts: [mockConflict],
  synergies: [mockSynergy],
  duplicateActives: [
    { ingredient: 'Vitamin C', count: 2 },
  ],
  missingSteps: ['moisturizer'],
  summary: 'Overall routine analysis summary',
};

describe('RoutineCard', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue({
      profile: mockProfile,
    });
  });

  it('renders null when no routine analysis', () => {
    const { container } = render(<RoutineCard />);
    expect(container.firstChild).toBeNull();
  });

  it('renders routine analysis with issues', () => {
    render(<RoutineCard routineAnalysis={mockRoutineAnalysis} />);
    
    expect(screen.getByText('analysis.routine')).toBeTruthy();
    expect(screen.getByText('Dangerous combination')).toBeTruthy();
    expect(screen.getByText('Synergistic effect')).toBeTruthy();
  });

  it('displays conflicts correctly', () => {
    render(<RoutineCard routineAnalysis={mockRoutineAnalysis} />);
    
    expect(screen.getByText('cosmeticBag.conflictTypeDangerous')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.severityHigh')).toBeTruthy();
    expect(screen.getByText('Ingredient A')).toBeTruthy();
    expect(screen.getByText('Ingredient B')).toBeTruthy();
    expect(screen.getByText('Dangerous combination')).toBeTruthy();
  });

  it('displays synergies correctly', () => {
    render(<RoutineCard routineAnalysis={mockRoutineAnalysis} />);
    
    expect(screen.getByText('Ingredient C')).toBeTruthy();
    expect(screen.getByText('Ingredient D')).toBeTruthy();
    expect(screen.getByText('Synergistic effect')).toBeTruthy();
  });

  it('displays duplicate actives correctly', () => {
    render(<RoutineCard routineAnalysis={mockRoutineAnalysis} />);
    
    expect(screen.getByText(/Vitamin C.*2/)).toBeTruthy();
  });

  it('displays missing steps correctly', () => {
    render(<RoutineCard routineAnalysis={mockRoutineAnalysis} />);
    
    expect(screen.getByText('moisturizer')).toBeTruthy();
  });

  it('displays summary correctly', () => {
    render(<RoutineCard routineAnalysis={mockRoutineAnalysis} />);
    
    expect(screen.getByText('Overall routine analysis summary')).toBeTruthy();
  });

  it('applies correct styling for issues', () => {
    const { container } = render(<RoutineCard routineAnalysis={mockRoutineAnalysis} />);
    
    const card = container.querySelector('.rounded-2xl');
    expect(card).toBeTruthy();
    expect(card?.classList.contains('bg-amber-50')).toBe(true);
    expect(card?.classList.contains('border-amber-200')).toBe(true);
  });

  it('applies correct styling for no issues', () => {
    const routineWithoutIssues = {
      ...mockRoutineAnalysis,
      conflicts: [],
      duplicateActives: [],
      missingSteps: [],
    };

    const { container } = render(<RoutineCard routineAnalysis={routineWithoutIssues} />);
    
    const card = container.querySelector('.rounded-2xl');
    expect(card).toBeTruthy();
    expect(card?.classList.contains('bg-emerald-50')).toBe(true);
    expect(card?.classList.contains('border-emerald-200')).toBe(true);
  });

  it('handles empty analysis gracefully', () => {
    const emptyAnalysis: IngredientRoutineAnalysis = {
      conflicts: [],
      synergies: [],
      duplicateActives: [],
      missingSteps: [],
      summary: 'No issues found',
    };

    render(<RoutineCard routineAnalysis={emptyAnalysis} />);
    
    expect(screen.getByText('analysis.routine')).toBeTruthy();
    expect(screen.getByText('No issues found')).toBeTruthy();
  });

  it('displays different conflict types correctly', () => {
    const analysisWithDifferentConflicts = {
      ...mockRoutineAnalysis,
      conflicts: [
        { ...mockConflict, type: 'ineffective' as const },
        { ...mockConflict, type: 'irritating' as const },
        { ...mockConflict, type: 'redundant' as const },
      ],
    };

    render(<RoutineCard routineAnalysis={analysisWithDifferentConflicts} />);
    
    expect(screen.getByText('cosmeticBag.conflictTypeIneffective')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.conflictTypeIrritating')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.conflictTypeRedundant')).toBeTruthy();
  });

  it('displays different severity levels correctly', () => {
    const analysisWithDifferentSeverities = {
      ...mockRoutineAnalysis,
      conflicts: [
        { ...mockConflict, severity: 'medium' as const },
        { ...mockConflict, severity: 'low' as const },
      ],
    };

    render(<RoutineCard routineAnalysis={analysisWithDifferentSeverities} />);
    
    expect(screen.getByText('cosmeticBag.severityMedium')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.severityLow')).toBeTruthy();
  });

  it('has proper component structure', () => {
    const { container } = render(<RoutineCard routineAnalysis={mockRoutineAnalysis} />);
    
    // Main container
    expect(container.firstChild).toBeTruthy();
    
    // Card container
    const card = container.querySelector('.rounded-2xl');
    expect(card).toBeTruthy();
    
    // Header with title
    expect(screen.getByText('analysis.routine')).toBeTruthy();
  });

  it('uses translation keys correctly', () => {
    render(<RoutineCard routineAnalysis={mockRoutineAnalysis} />);
    
    // Should use translation keys
    expect(screen.getByText('analysis.routine')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.conflictTypeDangerous')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.severityHigh')).toBeTruthy();
  });
});
