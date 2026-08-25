import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HiddenPitfallsCard } from './HiddenPitfallsCard';
import { useAppStore } from '../../store';

vi.mock('../../store', () => ({ useAppStore: vi.fn() }));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const mockUseAppStore = vi.mocked(useAppStore);

describe('HiddenPitfallsCard', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        conflicts: ['Retinol + AHA'],
        warnings: ['High concentration of active ingredients'],
        ingredients: [
          {
            name: 'Water',
            rating: 'good',
            concentration: 70,
            functions: ['solvent'],
            position: 1,
            isMarketing: false,
          },
          {
            name: 'MysteryX',
            rating: 'unknown',
            concentration: 0.5,
            functions: [],
            position: 3,
            isMarketing: false,
          },
          {
            name: 'MarketingDrop',
            rating: 'good',
            concentration: 0.01,
            functions: [],
            position: 5,
            isMarketing: true,
          },
        ],
      },
      profile: { language: 'ru', showUnknownIngredients: false },
    } as any);
  });

  it('returns null when no analysis', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: null,
      profile: { language: 'ru', showUnknownIngredients: false },
    } as any);
    const { container } = render(<HiddenPitfallsCard />);
    expect(container.firstChild).toBeNull();
  });

  it('returns null when no pitfalls found', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: { conflicts: [], warnings: [], ingredients: [] },
      profile: { language: 'ru', showUnknownIngredients: false },
    } as any);
    const { container } = render(<HiddenPitfallsCard />);
    expect(container.firstChild).toBeNull();
  });

  it('renders section when red flags exist', () => {
    render(<HiddenPitfallsCard />);
    expect(screen.getByText('result.hiddenPitfalls')).toBeTruthy();
  });

  it('renders conflict warnings', () => {
    render(<HiddenPitfallsCard />);
    expect(screen.getByText('Retinol + AHA')).toBeTruthy();
  });

  it('renders marketing dose ingredients', () => {
    render(<HiddenPitfallsCard />);
    expect(screen.getByText('MarketingDrop')).toBeTruthy();
  });

  it('does not render when all arrays are empty', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        conflicts: [],
        warnings: [],
        ingredients: [{ name: 'Water', rating: 'good', position: 1, isMarketing: false }],
      },
      profile: { language: 'ru', showUnknownIngredients: false },
    } as any);
    const { container } = render(<HiddenPitfallsCard />);
    expect(container.firstChild).toBeNull();
  });
});
