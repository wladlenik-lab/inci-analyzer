/**
 * OverallScoreCard Tests
 * Tests for OverallScoreCard component
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { OverallScoreCard } from './OverallScoreCard';
import { useAppStore } from '../../store';

// Mock dependencies
vi.mock('../../store', () => ({
  useAppStore: vi.fn(),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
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
  notificationsEnabled: true,
};

const mockCurrentAnalysis = {
  overallScore: 8,
  isFromPhoto: false,
  algorithmVerdict: 'cosmeticBag.scoreExcellent',
  verdictDescription: 'Excellent product',
  verdictDetails: ['Detail 1', 'Detail 2'],
  scales: [
    {
      id: 'safety',
      name: 'Safety',
      score: 8,
      maxScore: 10,
      inverted: false,
      description: 'Safety score',
    },
    {
      id: 'effectiveness',
      name: 'Effectiveness',
      score: 7,
      maxScore: 10,
      inverted: false,
      description: 'Effectiveness score',
    },
  ],
};

describe('OverallScoreCard', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: mockCurrentAnalysis,
      profile: mockProfile,
    });
  });

  it('renders null when no currentAnalysis', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: null,
      profile: mockProfile,
    });

    const { container } = render(<OverallScoreCard />);
    expect(container.firstChild).toBeNull();
  });

  it('renders overall score correctly', () => {
    render(<OverallScoreCard />);

    expect(screen.getAllByText('8').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('cosmeticBag.scoreExcellent')).toBeTruthy();
    expect(screen.getByText('result.overallScore')).toBeTruthy();
    expect(screen.getByText('/10')).toBeTruthy();
  });

  it('displays scales correctly', () => {
    render(<OverallScoreCard />);

    expect(screen.getByText('result.metrics')).toBeTruthy();
    expect(screen.getByText('Safety')).toBeTruthy();
    expect(screen.getByText('Effectiveness')).toBeTruthy();
    expect(screen.getByText('Safety score')).toBeTruthy();
    expect(screen.getByText('Effectiveness score')).toBeTruthy();
  });

  it('applies correct styling for high score (8+)', () => {
    const { container } = render(<OverallScoreCard />);
    
    const card = container.querySelector('.rounded-\\[20px\\]');
    expect(card).toBeTruthy();
    const cls = card?.className || '';
    expect(cls).toContain('from-[#E8F5E9]');
    expect(cls).toContain('to-[#C8E6C9]');
  });

  it('applies correct styling for medium score (6-7)', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        ...mockCurrentAnalysis,
        overallScore: 7,
      },
      profile: mockProfile,
    });

    const { container } = render(<OverallScoreCard />);
    
    const scoreElements = screen.getAllByText('7');
    expect(scoreElements.length).toBeGreaterThanOrEqual(1);
    expect(scoreElements[0].className).toContain('text-[#E65100]');
  });

  it('applies correct styling for low score (<6)', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        ...mockCurrentAnalysis,
        overallScore: 4,
      },
      profile: mockProfile,
    });

    const { container } = render(<OverallScoreCard />);
    
    const scoreElements = screen.getAllByText('4');
    expect(scoreElements.length).toBeGreaterThanOrEqual(1);
    expect(scoreElements[0].className).toContain('text-[#C62828]');
  });

  it('shows photo indicator when isFromPhoto is true', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        ...mockCurrentAnalysis,
        isFromPhoto: true,
      },
      profile: mockProfile,
    });

    render(<OverallScoreCard />);
    
    expect(screen.getByText('result.fromPhoto')).toBeTruthy();
  });

  it('hides photo indicator when isFromPhoto is false', () => {
    render(<OverallScoreCard />);
    
    expect(screen.queryByText('result.fromPhoto')).toBeNull();
  });

  it('handles empty verdict details gracefully', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        ...mockCurrentAnalysis,
        verdictDetails: [],
      },
      profile: mockProfile,
    });

    render(<OverallScoreCard />);
    
    expect(screen.getAllByText('8').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('cosmeticBag.scoreExcellent')).toBeTruthy();
  });

  it('handles missing algorithm verdict gracefully', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        ...mockCurrentAnalysis,
        algorithmVerdict: '',
      },
      profile: mockProfile,
    });

    render(<OverallScoreCard />);
    
    expect(screen.getAllByText('8').length).toBeGreaterThanOrEqual(1);
  });

  it('has proper component structure', () => {
    const { container } = render(<OverallScoreCard />);
    
    // Main container
    const card = container.querySelector('.rounded-\\[20px\\]');
    expect(card).toBeTruthy();
    
    // Score display
    expect(screen.getAllByText('8').length).toBeGreaterThanOrEqual(1);
    
    // Verdict
    expect(screen.getByText('cosmeticBag.scoreExcellent')).toBeTruthy();
  });

  it('uses translation keys', () => {
    render(<OverallScoreCard />);
    expect(screen.getByText('result.overallScore')).toBeTruthy();
    expect(screen.getByText('result.metrics')).toBeTruthy();
  });

  it('applies correct gradient for different score ranges', () => {
    // Test score 4 (yellow gradient)
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        ...mockCurrentAnalysis,
        overallScore: 4,
      },
      profile: mockProfile,
    });

    const { container: container4 } = render(<OverallScoreCard />);
    const card4 = container4.querySelector('.rounded-\\[20px\\]');
    expect(card4?.className).toContain('from-[#FFF8E1]');
    expect(card4?.className).toContain('to-[#FFE082]');

    // Test score 2 (red gradient)
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        ...mockCurrentAnalysis,
        overallScore: 2,
      },
      profile: mockProfile,
    });

    const { container: container2 } = render(<OverallScoreCard />);
    const card2 = container2.querySelector('.rounded-\\[20px\\]');
    expect(card2?.className).toContain('from-[#FFEBEE]');
    expect(card2?.className).toContain('to-[#FFCDD2]');
  });
});
