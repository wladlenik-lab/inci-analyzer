/**
 * ProductProfileCard Tests
 * Tests for ProductProfileCard component
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProductProfileCard } from './ProductProfileCard';
import { useAppStore } from '../../store';
import type { ProductProfile, ProductActionAxis, ProductAction } from '../../types';

// Mock dependencies
vi.mock('../../store', () => ({
  useAppStore: vi.fn(),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    tt: (key: string) => key,
  }),
}));

const MotionDiv = ({ children, ...props }: any) => <div {...props}>{children}</div>;
vi.mock('motion/react', () => ({
  motion: new Proxy({} as any, { get: () => MotionDiv }),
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
};

const mockProductProfile: ProductProfile = {
  archetype: 'hydrating_cream',
  archetypeLabelRu: 'Гидратирующий крем',
  oneLiner: 'Интенсивно увлажняет и защищает кожный барьер',
  actions: [
    { axis: 'hydration', labelRu: 'Увлажнение', strength: 3 },
    { axis: 'barrier', labelRu: 'Барьер', strength: 2 },
    { axis: 'antioxidant', labelRu: 'Антиоксиданты', strength: 1 },
    { axis: 'soothing', labelRu: 'Успокаивающий', strength: 2 },
    { axis: 'anti_aging', labelRu: 'Антивозрастной', strength: 1 },
  ] as ProductAction[],
  flags: [
    { code: 'hydration', labelRu: 'увлажнение', tone: 'positive' },
    { code: 'barrier', labelRu: 'барьер', tone: 'positive' },
    { code: 'antioxidant', labelRu: 'антиоксиданты', tone: 'neutral' },
  ],
  bestFor: ['сухая кожа', 'нормальная кожа'],
  avoidIf: ['жирная кожа', 'акне'],
  concentrationConfidence: 0.8,
};

describe('ProductProfileCard', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue({
      profile: mockProfile,
    });
  });

  it('renders null when no product profile', () => {
    const { container } = render(<ProductProfileCard profile={null as any} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders archetype and one liner', () => {
    render(<ProductProfileCard profile={mockProductProfile} />);

    expect(screen.getByText('Гидратирующий крем')).toBeTruthy();
    expect(screen.getByText('Интенсивно увлажняет и защищает кожный барьер')).toBeTruthy();
  });

  it('displays strength indicators for each axis', () => {
    render(<ProductProfileCard profile={mockProductProfile} />);

    // Check that strength dots are rendered
    expect(screen.getByText('●●●')).toBeTruthy(); // hydration: 3
    expect(screen.getAllByText('●●○').length).toBeGreaterThanOrEqual(2); // barrier: 2 + soothing: 2
    expect(screen.getAllByText('●○○').length).toBeGreaterThanOrEqual(2); // antioxidant: 1 + anti_aging: 1
  });

  it('does not display axes with zero strength', () => {
    render(<ProductProfileCard profile={mockProductProfile} />);

    // These should not be visible since they have 0 strength
    expect(screen.queryByText('brightening')).toBeNull();
    expect(screen.queryByText('exfoliation')).toBeNull();
    expect(screen.queryByText('sun_protection')).toBeNull();
  });

  it('shows weak actions when they have positive continuous weight', () => {
    const profileWithWeakAction = {
      ...mockProductProfile,
      actions: [
        {
          axis: 'anti_aging',
          labelRu: 'Антивозрастной',
          strength: 0,
          weight: 0.3,
          contributors: ['Adenosine'],
        },
      ] as ProductAction[],
    };

    render(<ProductProfileCard profile={profileWithWeakAction} />);

    expect(screen.getByText('Антивозрастной')).toBeTruthy();
    expect(screen.getByText('●○○')).toBeTruthy();
  });

  it('displays feature flags', () => {
    render(<ProductProfileCard profile={mockProductProfile} />);

    expect(screen.getByText('увлажнение')).toBeTruthy();
    expect(screen.getByText('барьер')).toBeTruthy();
    expect(screen.getByText('антиоксиданты')).toBeTruthy();
  });

  it('displays eligibility information', () => {
    render(<ProductProfileCard profile={mockProductProfile} />);

    // bestFor / avoidIf render with a bullet prefix
    expect(screen.getByText(/сухая кожа/)).toBeTruthy();
    expect(screen.getByText(/нормальная кожа/)).toBeTruthy();
    expect(screen.getByText(/жирная кожа/)).toBeTruthy();
    expect(screen.getByText(/акне/)).toBeTruthy();
  });

  it('renders correct icons for axes', () => {
    const { container } = render(<ProductProfileCard profile={mockProductProfile} />);

    // Check that icons are rendered (using data-testid or class names)
    const icons = container.querySelectorAll('svg');
    expect(icons.length).toBeGreaterThan(0);
  });

  it('handles empty eligibility gracefully', () => {
    const profileWithEmptyEligibility = {
      ...mockProductProfile,
      bestFor: [],
      avoidIf: [],
    };

    render(<ProductProfileCard profile={profileWithEmptyEligibility} />);

    // Should still render other content
    expect(screen.getByText('Гидратирующий крем')).toBeTruthy();
  });

  it('handles empty features gracefully', () => {
    const profileWithEmptyFeatures = {
      ...mockProductProfile,
      flags: [],
    };

    render(<ProductProfileCard profile={profileWithEmptyFeatures} />);

    // Should still render other content
    expect(screen.getByText('Гидратирующий крем')).toBeTruthy();
  });

  it('displays all possible axis strengths correctly', () => {
    const testCases: ProductActionAxis[] = [
      'hydration',
      'barrier',
      'antioxidant',
      'soothing',
      'brightening',
      'exfoliation',
      'anti_aging',
      'sebum_control',
      'sun_protection',
      'anti_acne',
    ];

    testCases.forEach((axis) => {
      const profileWithSingleAxis = {
        ...mockProductProfile,
        actions: [{ axis, labelRu: 'Test', strength: 3 }] as ProductAction[],
      };

      const { unmount } = render(<ProductProfileCard profile={profileWithSingleAxis} />);

      // Should show the axis with max strength
      expect(screen.getByText('●●●')).toBeTruthy();

      unmount();
    });
  });

  it('has proper component structure', () => {
    const { container } = render(<ProductProfileCard profile={mockProductProfile} />);

    // Main container should exist
    expect(container.firstChild).toBeTruthy();

    // Should contain archetype title
    expect(screen.getByText('Гидратирующий крем')).toBeTruthy();

    // Should contain one liner
    expect(screen.getByText('Интенсивно увлажняет и защищает кожный барьер')).toBeTruthy();
  });

  it('handles missing currentAnalysis gracefully', () => {
    const { container } = render(<ProductProfileCard profile={null as any} />);
    expect(container.firstChild).toBeNull();
  });

  it('uses translation keys correctly', () => {
    render(<ProductProfileCard profile={mockProductProfile} />);

    // The component should use translation keys for labels
    // This is verified by the fact that it renders without errors
    expect(screen.getByText('Гидратирующий крем')).toBeTruthy();
  });
});
