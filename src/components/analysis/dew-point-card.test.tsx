/**
 * DewPointCard Tests
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DewPointCard } from './DewPointCard';
import { useAppStore } from '../../store';

vi.mock('../../store', () => ({
  useAppStore: vi.fn(),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({ t: (key: string) => key, tt: (key: string) => key }),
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

import type { AnalysisResult } from '../../types';

type WeatherCtx = NonNullable<AnalysisResult['weatherContext']>;

const mockWeatherContext: WeatherCtx = {
  tempF: 72,
  humidity: 65,
  dewPoint: 60,
  category: 'optimal',
  warnings: ['High humidity may cause frizz'],
  recommendations: ['Use anti-humidity serum'],
  source: 'api',
};

describe('DewPointCard', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue({ profile: mockProfile });
  });

  it('renders null when no weatherContext', () => {
    const { container } = render(<DewPointCard productType="shampoo" />);
    expect(container.firstChild).toBeNull();
  });

  it('renders null for non-hair products', () => {
    const { container } = render(
      <DewPointCard weatherContext={mockWeatherContext} productType="moisturizer" />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders for hair products with weatherContext', () => {
    render(<DewPointCard weatherContext={mockWeatherContext} productType="shampoo" />);
    expect(screen.getByText('analysis.dewPoint')).toBeTruthy();
  });

  it('displays weather metrics', () => {
    render(<DewPointCard weatherContext={mockWeatherContext} productType="shampoo" />);
    expect(screen.getByText('22°C')).toBeTruthy(); // (72-32)*5/9 rounded
    expect(screen.getByText('65%')).toBeTruthy();
    expect(screen.getByText('16°C')).toBeTruthy(); // Dew point in C (60F -> 16C)
  });

  it('displays warnings when present', () => {
    render(<DewPointCard weatherContext={mockWeatherContext} productType="shampoo" />);
    expect(screen.getByText('High humidity may cause frizz')).toBeTruthy();
  });

  it('displays recommendations when present', () => {
    render(<DewPointCard weatherContext={mockWeatherContext} productType="shampoo" />);
    expect(screen.getByText('Use anti-humidity serum')).toBeTruthy();
  });

  it('displays correct source tag for api', () => {
    render(<DewPointCard weatherContext={mockWeatherContext} productType="shampoo" />);
    expect(screen.getByText('Данные по геолокации')).toBeTruthy();
  });

  it('displays correct source tag for seasonal', () => {
    const seasonalContext: WeatherCtx = { ...mockWeatherContext, source: 'seasonal_estimate' };
    render(<DewPointCard weatherContext={seasonalContext} productType="shampoo" />);
    expect(screen.getByText('Сезонная оценка')).toBeTruthy();
  });

  it('handles different weather categories', () => {
    const categories: Array<{ category: WeatherCtx['category']; label: string }> = [
      { category: 'very_dry', label: 'Очень сухо' },
      { category: 'optimal', label: 'Оптимально' },
      { category: 'high_humidity', label: 'Высокая влажность' },
      { category: 'very_humid', label: 'Очень влажно' },
    ];

    categories.forEach(({ category, label }) => {
      const ctx: WeatherCtx = { ...mockWeatherContext, category };
      const { unmount } = render(<DewPointCard weatherContext={ctx} productType="shampoo" />);
      expect(screen.getByText(label)).toBeTruthy();
      unmount();
    });
  });

  it('handles empty warnings gracefully', () => {
    const noWarnings = { ...mockWeatherContext, warnings: [] };
    render(<DewPointCard weatherContext={noWarnings} productType="shampoo" />);
    expect(screen.getByText('analysis.dewPoint')).toBeTruthy();
    expect(screen.queryByText('High humidity may cause frizz')).toBeNull();
  });

  it('handles empty recommendations gracefully', () => {
    const noRecs = { ...mockWeatherContext, recommendations: [] };
    render(<DewPointCard weatherContext={noRecs} productType="shampoo" />);
    expect(screen.getByText('analysis.dewPoint')).toBeTruthy();
  });

  it('works with various hair product types', () => {
    const hairTypes = [
      'conditioner',
      'hair_mask',
      'hair_oil',
      'hair_serum',
      'leave_in',
      'scalp_care',
      'styling',
    ];
    hairTypes.forEach((type) => {
      const { unmount } = render(
        <DewPointCard weatherContext={mockWeatherContext} productType={type} />,
      );
      expect(screen.getByText('analysis.dewPoint')).toBeTruthy();
      unmount();
    });
  });

  it('has proper component structure', () => {
    const { container } = render(
      <DewPointCard weatherContext={mockWeatherContext} productType="shampoo" />,
    );
    expect(container.querySelector('.rounded-2xl')).toBeTruthy();
    expect(screen.getByText('Температура')).toBeTruthy();
    expect(screen.getByText('Влажность')).toBeTruthy();
    expect(screen.getByText('Dew Point')).toBeTruthy();
  });
});
