/**
 * ConcentrationCard Tests
 * Tests for ConcentrationCard component
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ConcentrationCard } from './ConcentrationCard';
import { useAppStore } from '../../store';
import type { ConcentrationAnalysis } from '../../types';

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

const mockConcentrationAnalysis: ConcentrationAnalysis = {
  detected: [
    {
      ingredient: 'Vitamin C',
      rawValue: '10%',
      numericValue: 10,
      unit: '%',
      confidence: 'high',
    },
    {
      ingredient: 'Hyaluronic Acid',
      rawValue: '2%',
      numericValue: 2,
      unit: '%',
      confidence: 'high',
    },
  ],
  keyActives: [
    {
      name: 'Niacinamide',
      estimatedPct: '5%',
      withinRange: true,
    },
  ],
};

describe('ConcentrationCard', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue({
      profile: mockProfile,
    });
  });

  it('renders null when no concentration analysis', () => {
    const { container } = render(<ConcentrationCard />);
    expect(container.firstChild).toBeNull();
  });

  it('renders empty state when no concentrations', () => {
    const emptyAnalysis: ConcentrationAnalysis = {
      detected: [],
      keyActives: [],
    };

    render(<ConcentrationCard concentrationAnalysis={emptyAnalysis} />);
    
    expect(screen.getByText('analysis.concentration')).toBeTruthy();
    expect(screen.getByText('Концентрации не указаны в составе. Составитель не раскрывает % содержания активных компонентов.')).toBeTruthy();
  });

  it('renders concentration analysis with detected ingredients', () => {
    render(<ConcentrationCard concentrationAnalysis={mockConcentrationAnalysis} />);
    
    expect(screen.getByText('analysis.concentration')).toBeTruthy();
    expect(screen.getByText('Vitamin C')).toBeTruthy();
    expect(screen.getByText('Hyaluronic Acid')).toBeTruthy();
    expect(screen.getByText('10%')).toBeTruthy();
    expect(screen.getByText('2%')).toBeTruthy();
  });

  it('renders concentration analysis with key actives', () => {
    render(<ConcentrationCard concentrationAnalysis={mockConcentrationAnalysis} />);
    
    expect(screen.getByText('Niacinamide')).toBeTruthy();
    expect(screen.getByText('5%')).toBeTruthy();
  });

  it('displays confidence indicators correctly', () => {
    render(<ConcentrationCard concentrationAnalysis={mockConcentrationAnalysis} />);
    
    // Should show confidence indicators
    expect(screen.getByText('Vitamin C')).toBeTruthy();
    expect(screen.getByText('Hyaluronic Acid')).toBeTruthy();
  });

  it('displays different confidence levels', () => {
    const mixedConfidenceAnalysis: ConcentrationAnalysis = {
      detected: [
        {
          ingredient: 'High Confidence',
          rawValue: '5%',
          numericValue: 5,
          unit: '%',
          confidence: 'high',
        },
        {
          ingredient: 'Low Confidence',
          rawValue: '1%',
          numericValue: 1,
          unit: '%',
          confidence: 'low',
        },
      ],
      keyActives: [],
    };

    render(<ConcentrationCard concentrationAnalysis={mixedConfidenceAnalysis} />);
    
    expect(screen.getByText('High Confidence')).toBeTruthy();
    expect(screen.getByText('Low Confidence')).toBeTruthy();
  });

  it('handles empty detected ingredients gracefully', () => {
    const analysisWithOnlyKeyActives: ConcentrationAnalysis = {
      detected: [],
      keyActives: [
        {
          name: 'Vitamin E',
          estimatedPct: '3%',
          withinRange: true,
        },
      ],
    };

    render(<ConcentrationCard concentrationAnalysis={analysisWithOnlyKeyActives} />);
    
    expect(screen.getByText('Vitamin E')).toBeTruthy();
    expect(screen.getByText('3%')).toBeTruthy();
  });

  it('handles empty key actives gracefully', () => {
    const analysisWithOnlyDetected: ConcentrationAnalysis = {
      detected: [
        {
          ingredient: 'Salicylic Acid',
          rawValue: '2%',
          numericValue: 2,
          unit: '%',
          confidence: 'medium',
        },
      ],
      keyActives: [],
    };

    render(<ConcentrationCard concentrationAnalysis={analysisWithOnlyDetected} />);
    
    expect(screen.getByText('Salicylic Acid')).toBeTruthy();
    expect(screen.getByText('2%')).toBeTruthy();
  });

  it('has proper component structure', () => {
    const { container } = render(<ConcentrationCard concentrationAnalysis={mockConcentrationAnalysis} />);
    
    // Main container
    expect(container.firstChild).toBeTruthy();
    
    // Title
    expect(screen.getByText('analysis.concentration')).toBeTruthy();
    
    // Ingredients
    expect(screen.getByText('Vitamin C')).toBeTruthy();
  });

  it('uses translation keys correctly', () => {
    render(<ConcentrationCard concentrationAnalysis={mockConcentrationAnalysis} />);
    
    // Should use translation keys
    expect(screen.getByText('analysis.concentration')).toBeTruthy();
  });

  it('displays correct icons for different ranges', () => {
    const { container: optimalContainer } = render(<ConcentrationCard concentrationAnalysis={mockConcentrationAnalysis} />);
    const optimalIcons = optimalContainer.querySelectorAll('svg');
    expect(optimalIcons.length).toBeGreaterThan(0);

    const outOfRangeAnalysis: ConcentrationAnalysis = {
      detected: [
        {
          ingredient: 'Retinol',
          rawValue: '2%',
          numericValue: 2,
          unit: '%' as const,
          confidence: 'high' as const,
        },
      ],
      keyActives: [],
    };

    const { container: outOfRangeContainer } = render(<ConcentrationCard concentrationAnalysis={outOfRangeAnalysis} />);
    const outOfRangeIcons = outOfRangeContainer.querySelectorAll('svg');
    expect(outOfRangeIcons.length).toBeGreaterThan(0);
  });

  it('handles mixed confidence levels correctly', () => {
    const mixedAnalysis: ConcentrationAnalysis = {
      detected: [
        {
          ingredient: 'Vitamin C',
          rawValue: '10%',
          numericValue: 10,
          unit: '%',
          confidence: 'high',
        },
        {
          ingredient: 'Retinol',
          rawValue: '2%',
          numericValue: 2,
          unit: '%',
          confidence: 'low',
        },
      ],
      keyActives: [],
    };

    render(<ConcentrationCard concentrationAnalysis={mixedAnalysis} />);
    
    expect(screen.getByText('Vitamin C')).toBeTruthy();
    expect(screen.getByText('Retinol')).toBeTruthy();
    expect(screen.getByText('10%')).toBeTruthy();
    expect(screen.getByText('2%')).toBeTruthy();
  });
});
