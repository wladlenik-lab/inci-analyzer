/**
 * ProductFitCard Tests
 * Tests for ProductFitCard component
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProductFitCard } from './ProductFitCard';
import type { ProductTypeScore } from '../../types';

// Mock dependencies
vi.mock('../../store', () => ({
  useAppStore: () => ({
    profile: { 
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
    },
  }),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

describe('ProductFitCard', () => {
  const mockProductFit: ProductTypeScore = {
    category: 'cleanser',
    fitScore: 85,
    requiredPresent: ['Очищение', 'Увлажнение'],
    requiredMissing: ['Питание'],
    niceToHavePresent: ['Антиоксиданты'],
    niceToHaveMissing: ['Витамин C'],
    redFlags: ['Содержит спирт'],
    summary: 'Хороший продукт для ежедневного использования',
  };

  it('returns null when no productFit provided', () => {
    const { container } = render(<ProductFitCard />);
    expect(container.firstChild).toBeNull();
  });

  it('renders with excellent fit score', () => {
    render(<ProductFitCard productFit={mockProductFit} />);
    
    expect(screen.getByText('analysis.productFit') || screen.getByText('Соответствие категории')).toBeTruthy();
    expect(screen.getByText('85%')).toBeTruthy();
    expect(screen.getByText('Очищающее средство')).toBeTruthy();
    expect(screen.getByText('Хороший продукт для ежедневного использования')).toBeTruthy();
  });

  it('displays correct category label', () => {
    const serumFit = { ...mockProductFit, category: 'serum' as const };
    render(<ProductFitCard productFit={serumFit} />);
    
    expect(screen.getByText('Сыворотка')).toBeTruthy();
  });

  it('shows fallback category for unknown categories', () => {
    const unknownFit = { ...mockProductFit, category: 'other' as const };
    render(<ProductFitCard productFit={unknownFit} />);
    
    expect(screen.getByText('Другое')).toBeTruthy();
  });

  it('displays required present and missing functions', () => {
    render(<ProductFitCard productFit={mockProductFit} />);
    
    expect(screen.getByText('Обязательные свойства:')).toBeTruthy();
    expect(screen.getByText('Очищение')).toBeTruthy();
    expect(screen.getByText('Увлажнение')).toBeTruthy();
    expect(screen.getByText('Питание')).toBeTruthy();
  });

  it('displays nice to have present and missing functions', () => {
    render(<ProductFitCard productFit={mockProductFit} />);
    
    expect(screen.getByText('Дополнительные свойства:')).toBeTruthy();
    expect(screen.getByText('Антиоксиданты')).toBeTruthy();
    expect(screen.getByText('Витамин C')).toBeTruthy();
  });

  it('displays red flags when present', () => {
    render(<ProductFitCard productFit={mockProductFit} />);
    
    expect(screen.getByText('Красные флаги:')).toBeTruthy();
    expect(screen.getByText('Содержит спирт')).toBeTruthy();
  });

  it('applies correct color classes for excellent score', () => {
    const excellentFit = { ...mockProductFit, fitScore: 90 };
    const { container } = render(<ProductFitCard productFit={excellentFit} />);
    
    const card = container.querySelector('.bg-emerald-50');
    expect(card).toBeTruthy();
  });

  it('applies correct color classes for good score', () => {
    const goodFit = { ...mockProductFit, fitScore: 70 };
    const { container } = render(<ProductFitCard productFit={goodFit} />);
    
    const card = container.querySelector('.bg-green-50');
    expect(card).toBeTruthy();
  });

  it('applies correct color classes for moderate score', () => {
    const moderateFit = { ...mockProductFit, fitScore: 50 };
    const { container } = render(<ProductFitCard productFit={moderateFit} />);
    
    const card = container.querySelector('.bg-amber-50');
    expect(card).toBeTruthy();
  });

  it('applies correct color classes for low score', () => {
    const lowFit = { ...mockProductFit, fitScore: 30 };
    const { container } = render(<ProductFitCard productFit={lowFit} />);
    
    const card = container.querySelector('.bg-orange-50');
    expect(card).toBeTruthy();
  });

  it('applies correct color classes for very low score', () => {
    const veryLowFit = { ...mockProductFit, fitScore: 10 };
    const { container } = render(<ProductFitCard productFit={veryLowFit} />);
    
    const card = container.querySelector('.bg-red-50');
    expect(card).toBeTruthy();
  });

  it('displays correct fit label for different scores', () => {
    const testCases = [
      { score: 85, expected: 'Отличное соответствие' },
      { score: 70, expected: 'Хорошее соответствие' },
      { score: 50, expected: 'Умеренное соответствие' },
      { score: 30, expected: 'Слабое соответствие' },
      { score: 10, expected: 'Не соответствует' },
    ];

    testCases.forEach(({ score, expected }) => {
      const { unmount } = render(
        <ProductFitCard productFit={{ ...mockProductFit, fitScore: score }} />
      );
      
      expect(screen.getByText(expected)).toBeTruthy();
      unmount();
    });
  });

  it('renders progress bar with correct width', () => {
    const { container } = render(<ProductFitCard productFit={mockProductFit} />);
    
    const progressBar = container.querySelector('.bg-emerald-500');
    expect(progressBar).toBeTruthy();
    expect(progressBar?.getAttribute('style')).toContain('width: 85%');
  });

  it('does not render required section when no required functions', () => {
    const noRequiredFit = {
      ...mockProductFit,
      requiredPresent: [],
      requiredMissing: [],
    };
    
    render(<ProductFitCard productFit={noRequiredFit} />);
    
    expect(screen.queryByText('Обязательные свойства:')).toBeNull();
  });

  it('does not render nice to have section when no nice functions', () => {
    const noNiceFit = {
      ...mockProductFit,
      niceToHavePresent: [],
      niceToHaveMissing: [],
    };
    
    render(<ProductFitCard productFit={noNiceFit} />);
    
    expect(screen.queryByText('Дополнительные свойства:')).toBeNull();
  });

  it('does not render red flags section when no red flags', () => {
    const noRedFlagsFit = {
      ...mockProductFit,
      redFlags: [],
    };
    
    render(<ProductFitCard productFit={noRedFlagsFit} />);
    
    expect(screen.queryByText('Красные флаги:')).toBeNull();
  });

  it('handles empty arrays gracefully', () => {
    const emptyFit = {
      ...mockProductFit,
      requiredPresent: [],
      requiredMissing: [],
      niceToHavePresent: [],
      niceToHaveMissing: [],
      redFlags: [],
    };
    
    render(<ProductFitCard productFit={emptyFit} />);
    
    expect(screen.getByText('85%')).toBeTruthy();
    expect(screen.getByText('Хороший продукт для ежедневного использования')).toBeTruthy();
  });

  it('renders with different categories', () => {
    const categories = [
      'cleanser', 'serum', 'moisturizer', 'sunscreen', 
      'toner', 'mask', 'exfoliant', 'eye cream', 'other'
    ];

    categories.forEach(category => {
      const { unmount } = render(
        <ProductFitCard productFit={{ ...mockProductFit, category: category as any }} />
      );
      
      expect(screen.getByText(mockProductFit.summary)).toBeTruthy();
      unmount();
    });
  });

  it('has proper component structure', () => {
    const { container } = render(<ProductFitCard productFit={mockProductFit} />);
    
    // Main card container
    const card = container.querySelector('.rounded-2xl');
    expect(card).toBeTruthy();
    
    // Header section
    const header = container.querySelector('.border-b');
    expect(header).toBeTruthy();
    
    // Content section
    const content = container.querySelector('.space-y-4');
    expect(content).toBeTruthy();
  });
});
