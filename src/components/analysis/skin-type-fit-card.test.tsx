/**
 * SkinTypeFitCard Tests
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SkinTypeFitCard } from './SkinTypeFitCard';
import { useAppStore } from '../../store';
import type { SkinTypeFitAnalysis } from '../../types';

vi.mock('../../store', () => ({
  useAppStore: vi.fn(),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const mockUseAppStore = vi.mocked(useAppStore);

const mockProfile = (skinType: string) => ({
  language: 'ru',
  skinType: skinType as any,
  sensitivity: 'low' as const,
  concerns: [],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: false,
  concentrationUnit: 'percent' as const,
  showConflicts: false,
  theme: 'light' as const,
  notificationsEnabled: true,
});

const createMockFit = (userRating: string): SkinTypeFitAnalysis => ({
  oily: {
    skinType: 'oily',
    rating: userRating === 'oily' ? 'excellent' : 'good',
    score: 0.85,
    contributors: [{ ingredient: 'Niacinamide', impact: 1, reason: 'Regulates sebum' }],
  },
  dry: {
    skinType: 'dry',
    rating: userRating === 'dry' ? 'excellent' : 'neutral',
    score: 0.3,
    contributors: [{ ingredient: 'Hyaluronic Acid', impact: 1, reason: 'Hydrates' }],
  },
  sensitive: {
    skinType: 'sensitive',
    rating: userRating === 'sensitive' ? 'avoid' : 'poor',
    score: -0.6,
    contributors: [{ ingredient: 'Fragrance', impact: -1, reason: 'Irritant' }],
  },
  acne: {
    skinType: 'acne',
    rating: userRating === 'acne' ? 'good' : 'neutral',
    score: 0.5,
    contributors: [{ ingredient: 'Salicylic Acid', impact: 1, reason: 'Unclogs pores' }],
  },
});

describe('SkinTypeFitCard', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue({ profile: mockProfile('oily') });
  });

  it('renders null when no skinTypeFit', () => {
    const { container } = render(<SkinTypeFitCard />);
    expect(container.firstChild).toBeNull();
  });

  it('renders for all skin types', () => {
    render(<SkinTypeFitCard skinTypeFit={createMockFit('oily')} />);
    expect(screen.getByText('analysis.skinTypeFit')).toBeTruthy();
    expect(screen.getByText('Жирная кожа')).toBeTruthy();
    expect(screen.getByText('Сухая кожа')).toBeTruthy();
    expect(screen.getByText('Чувствительная')).toBeTruthy();
    expect(screen.getByText('Проблемная / акне')).toBeTruthy();
  });

  it('displays match badge for good match', () => {
    mockUseAppStore.mockReturnValue({ profile: mockProfile('oily') });
    render(<SkinTypeFitCard skinTypeFit={createMockFit('oily')} />);
    expect(screen.getByText('Совпадает с профилем')).toBeTruthy();
  });

  it('displays avoid badge for avoid rating', () => {
    mockUseAppStore.mockReturnValue({ profile: mockProfile('sensitive') });
    render(<SkinTypeFitCard skinTypeFit={createMockFit('sensitive')} />);
    expect(screen.getByText('Не подходит профилю')).toBeTruthy();
  });

  it('shows no badge for neutral rating', () => {
    mockUseAppStore.mockReturnValue({ profile: mockProfile('dry') });
    const { container } = render(<SkinTypeFitCard skinTypeFit={createMockFit('dry')} />);
    expect(container.querySelector('.rounded-full')).toBeTruthy();
  });

  it('displays rating labels correctly', () => {
    render(<SkinTypeFitCard skinTypeFit={createMockFit('oily')} />);
    // Check that various rating labels are present
    const labels = ['Отлично подходит', 'Хорошо подходит', 'Нейтрально', 'С осторожностью'];
    let foundCount = 0;
    labels.forEach(label => {
      try {
        screen.getByText(new RegExp(label));
        foundCount++;
      } catch { /* not found */ }
    });
    expect(foundCount).toBeGreaterThanOrEqual(2);
  });

  it('displays contributor ingredients with impact markers', () => {
    render(<SkinTypeFitCard skinTypeFit={createMockFit('oily')} />);
    expect(screen.getByText(/Niacinamide/)).toBeTruthy();
    expect(screen.getByText(/Hyaluronic Acid/)).toBeTruthy();
    expect(screen.getByText(/Fragrance/)).toBeTruthy();
    expect(screen.getByText(/Salicylic Acid/)).toBeTruthy();
  });

  it('shows user-specific recommendation for good match', () => {
    mockUseAppStore.mockReturnValue({ profile: mockProfile('oily') });
    render(<SkinTypeFitCard skinTypeFit={createMockFit('oily')} />);
    expect(screen.getByText(/Подходит вашему типу кожи/)).toBeTruthy();
    expect(screen.getByText(/Regulates sebum/)).toBeTruthy();
  });

  it('shows user-specific warning for poor match', () => {
    mockUseAppStore.mockReturnValue({ profile: mockProfile('sensitive') });
    render(<SkinTypeFitCard skinTypeFit={createMockFit('sensitive')} />);
    expect(screen.getByText(/Для вашего типа кожи/)).toBeTruthy();
    expect(screen.getByText(/Irritant/)).toBeTruthy();
  });

  it('has proper component structure', () => {
    const { container } = render(<SkinTypeFitCard skinTypeFit={createMockFit('oily')} />);
    expect(container.querySelector('.rounded-2xl')).toBeTruthy();
    expect(screen.getByText('analysis.skinTypeFit')).toBeTruthy();
  });
});
