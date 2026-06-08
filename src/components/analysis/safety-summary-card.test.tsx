/**
 * SafetySummaryCard Tests
 * Tests for SafetySummaryCard component
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SafetySummaryCard } from './SafetySummaryCard';
import { useAppStore } from '../../store';
import type { EndocrineAnalysis } from '../../types';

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

const mockEndocrineAnalysis: EndocrineAnalysis = {
  hasDisruptors: false,
  disruptors: [],
  severityScore: 0,
  summary: 'No endocrine disruptors detected',
};

describe('SafetySummaryCard', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue({
      profile: mockProfile,
    });
  });

  it('renders with default good rating', () => {
    render(<SafetySummaryCard />);
    
    expect(screen.getByText('analysis.safetySummary')).toBeTruthy();
    expect(screen.getByText('Хороший профиль безопасности')).toBeTruthy();
  });

  it('renders with excellent rating', () => {
    render(<SafetySummaryCard overallRating="excellent" />);
    
    expect(screen.getByText('Отличный профиль безопасности')).toBeTruthy();
    expect(screen.getByText('🌟')).toBeTruthy();
  });

  it('renders with moderate rating', () => {
    render(<SafetySummaryCard overallRating="moderate" />);
    
    expect(screen.getByText('Умеренные риски')).toBeTruthy();
    expect(screen.getByText('⚠️')).toBeTruthy();
  });

  it('renders with poor rating', () => {
    render(<SafetySummaryCard overallRating="poor" />);
    
    expect(screen.getByText('Выявлены серьёзные риски')).toBeTruthy();
    expect(screen.getByText('❌')).toBeTruthy();
  });

  it('displays pregnancy safety information', () => {
    render(<SafetySummaryCard pregnancySafe={true} />);
    
    expect(screen.getByText('✓ Безопасно при беременности')).toBeTruthy();
  });

  it('displays pregnancy warning when not safe', () => {
    render(<SafetySummaryCard pregnancySafe={false} />);
    
    expect(screen.getByText(/❌.*Не безопасно при беременности/)).toBeTruthy();
  });

  it('displays endocrine disruptor information', () => {
    const endocrineWithDisruptors: EndocrineAnalysis = {
      hasDisruptors: true,
      disruptors: [
        { name: 'Disruptor A', severity: 'high' as const, note: 'High risk' },
        { name: 'Disruptor B', severity: 'medium' as const, note: 'Medium risk' },
      ],
      severityScore: 7,
      summary: 'Endocrine disruptors detected',
    };

    render(<SafetySummaryCard endocrine={endocrineWithDisruptors} />);
    
    expect(screen.getByText(/❌.*Эндокринные дизрапторы/)).toBeTruthy();
  });

  it('displays carcinogen risk warning', () => {
    render(<SafetySummaryCard carcinogenRisk={true} />);
    
    expect(screen.getByText(/❌.*Обнаружены потенциальные канцерогены/)).toBeTruthy();
  });

  it('displays allergen risk warning', () => {
    render(<SafetySummaryCard allergenRisk={true} />);
    
    expect(screen.getByText(/⚠️.*Потенциальные аллергены/)).toBeTruthy();
  });

  it('displays safety notes', () => {
    const notes = ['Note 1', 'Note 2', 'Note 3'];
    render(<SafetySummaryCard safetyNotes={notes} />);
    
    expect(screen.getByText('Note 1')).toBeTruthy();
    expect(screen.getByText('Note 2')).toBeTruthy();
    expect(screen.getByText('Note 3')).toBeTruthy();
  });

  it('applies correct styling for different ratings', () => {
    const { container: excellentContainer } = render(<SafetySummaryCard overallRating="excellent" />);
    const excellentCard = excellentContainer.querySelector('.rounded-2xl');
    expect(excellentCard?.classList.contains('bg-emerald-50')).toBe(true);
    expect(excellentCard?.classList.contains('border-emerald-200')).toBe(true);

    const { container: poorContainer } = render(<SafetySummaryCard overallRating="poor" />);
    const poorCard = poorContainer.querySelector('.rounded-2xl');
    expect(poorCard?.classList.contains('bg-red-50')).toBe(true);
    expect(poorCard?.classList.contains('border-red-200')).toBe(true);
  });

  it('handles empty safety notes gracefully', () => {
    render(<SafetySummaryCard safetyNotes={[]} />);
    
    expect(screen.getByText('analysis.safetySummary')).toBeTruthy();
  });

  it('handles missing endocrine analysis gracefully', () => {
    render(<SafetySummaryCard />);
    
    expect(screen.getByText('analysis.safetySummary')).toBeTruthy();
  });

  it('has proper component structure', () => {
    const { container } = render(<SafetySummaryCard />);
    
    // Main container
    const card = container.querySelector('.rounded-2xl');
    expect(card).toBeTruthy();
    
    // Header with title
    expect(screen.getByText('analysis.safetySummary')).toBeTruthy();
    
    // Shield icon should be present
    const shieldIcon = container.querySelector('svg');
    expect(shieldIcon).toBeTruthy();
  });

  it('uses translation keys correctly', () => {
    render(<SafetySummaryCard />);
    
    // Should use translation keys
    expect(screen.getByText('analysis.safetySummary')).toBeTruthy();
  });

  it('displays correct risk indicators', () => {
    render(
      <SafetySummaryCard 
        pregnancySafe={false}
        endocrine={mockEndocrineAnalysis}
        carcinogenRisk={true}
        allergenRisk={true}
      />
    );
    
    expect(screen.getByText(/❌.*Не безопасно при беременности/)).toBeTruthy();
    expect(screen.getByText(/❌.*Обнаружены потенциальные канцерогены/)).toBeTruthy();
    expect(screen.getByText(/⚠️.*Потенциальные аллергены/)).toBeTruthy();
  });
});
