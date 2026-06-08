/**
 * Analysis Score Components Tests
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

let mockStore = {
  profile: { language: 'ru', showUnknownIngredients: true },
  currentAnalysis: {
    overallScore: 7,
    algorithmVerdict: 'cosmeticBag.verdictGood',
    isFromPhoto: false,
    ingredients: [
      { name: 'A', rating: 'good' as const },
      { name: 'B', rating: 'warning' as const },
      { name: 'C', rating: 'bad' as const },
      { name: 'D', rating: 'unknown' as const },
    ],
    scales: [
      { id: '1', name: 'Safety', score: 8, maxScore: 10, inverted: false, description: 'Safe' },
    ],
  },
};

vi.mock('../../store', () => ({
  useAppStore: vi.fn(() => mockStore),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const map: Record<string, string> = {
        'result.greenZone': 'Green',
        'result.safeStrong': 'Safe',
        'result.grayZone': 'Gray',
        'result.unclearComponents': 'Unclear',
        'result.yellowZone': 'Yellow',
        'result.controversial': 'Controversial',
        'result.redZone': 'Red',
        'result.problemAreas': 'Problem',
        'result.overallScore': 'Score',
        'result.fromPhoto': 'Photo',
        'result.metrics': 'Metrics',
      };
      return map[key] || key;
    },
  }),
}));

vi.mock('motion/react', () => ({
  motion: {
    div: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    path: (props: any) => <path {...props} />,
  },
}));

import { SafetyStatsGrid } from './SafetyStatsGrid';
import { OverallScoreCard } from './OverallScoreCard';

describe('SafetyStatsGrid', () => {
  it('returns null when no currentAnalysis', () => {
    mockStore = { ...mockStore, currentAnalysis: null as any };
    const { container } = render(<SafetyStatsGrid />);
    expect(container.firstChild).toBeNull();
  });

  it('renders stats grid', () => {
    mockStore = {
      profile: { language: 'ru', showUnknownIngredients: true },
      currentAnalysis: {
        overallScore: 7,
        algorithmVerdict: 'cosmeticBag.verdictGood',
        isFromPhoto: false,
        ingredients: [
          { name: 'A', rating: 'good' as const },
          { name: 'B', rating: 'warning' as const },
          { name: 'C', rating: 'bad' as const },
          { name: 'D', rating: 'unknown' as const },
        ],
        scales: [],
      },
    };
    render(<SafetyStatsGrid />);
    expect(screen.getAllByText('1').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Green')).toBeTruthy();
  });
});

describe('OverallScoreCard', () => {
  it('returns null when no currentAnalysis', () => {
    mockStore = { ...mockStore, currentAnalysis: null as any };
    const { container } = render(<OverallScoreCard />);
    expect(container.firstChild).toBeNull();
  });

  it('renders score and metrics', () => {
    mockStore = {
      profile: { language: 'ru', showUnknownIngredients: true },
      currentAnalysis: {
        overallScore: 7,
        algorithmVerdict: 'cosmeticBag.verdictGood',
        isFromPhoto: false,
        ingredients: [],
        scales: [
          { id: '1', name: 'Safety', score: 8, maxScore: 10, inverted: false, description: 'Safe' },
        ],
      },
    };
    render(<OverallScoreCard />);
    expect(screen.getAllByText('7').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('/10')).toBeTruthy();
    expect(screen.getByText('Metrics')).toBeTruthy();
  });
});
