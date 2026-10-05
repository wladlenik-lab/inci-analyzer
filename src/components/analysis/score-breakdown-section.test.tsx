import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ScoreBreakdownSection } from './ScoreBreakdownSection';
import { useAppStore } from '../../store';

vi.mock('../../store', () => ({ useAppStore: vi.fn() }));
vi.mock('../../i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, tt: (k: string) => k }),
}));
vi.mock('clsx', () => ({ clsx: (...args: any[]) => args.filter(Boolean).join(' ') }));

const mockUseAppStore = vi.mocked(useAppStore);

describe('ScoreBreakdownSection', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        scoreBreakdown: [
          {
            id: 's1',
            title: 'Safety',
            score: 8,
            summary: 'Good safety profile',
            impact: 'positive',
          },
          {
            id: 's2',
            title: 'Effectiveness',
            score: 6,
            summary: 'Moderate effectiveness',
            impact: 'mixed',
          },
          {
            id: 's3',
            title: 'Irritation Risk',
            score: 3,
            summary: 'High irritation risk',
            impact: 'negative',
          },
        ],
      },
      profile: { language: 'ru' },
    } as any);
  });

  it('returns null when no scoreBreakdown', () => {
    mockUseAppStore.mockReturnValue({ currentAnalysis: {}, profile: { language: 'ru' } } as any);
    const { container } = render(<ScoreBreakdownSection />);
    expect(container.firstChild).toBeNull();
  });

  it('returns null when scoreBreakdown is empty', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: { scoreBreakdown: [] },
      profile: { language: 'ru' },
    } as any);
    const { container } = render(<ScoreBreakdownSection />);
    expect(container.firstChild).toBeNull();
  });

  it('renders section title', () => {
    render(<ScoreBreakdownSection />);
    expect(screen.getByText('result.whyScore')).toBeTruthy();
  });

  it('renders item titles and summaries', () => {
    render(<ScoreBreakdownSection />);
    expect(screen.getByText('Safety')).toBeTruthy();
    expect(screen.getByText('Effectiveness')).toBeTruthy();
    expect(screen.getByText('Irritation Risk')).toBeTruthy();
    expect(screen.getByText('Good safety profile')).toBeTruthy();
    expect(screen.getByText('Moderate effectiveness')).toBeTruthy();
    expect(screen.getByText('High irritation risk')).toBeTruthy();
  });

  it('renders scores', () => {
    render(<ScoreBreakdownSection />);
    expect(screen.getByText('8/10')).toBeTruthy();
    expect(screen.getByText('6/10')).toBeTruthy();
    expect(screen.getByText('3/10')).toBeTruthy();
  });
});
