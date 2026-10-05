/**
 * Analysis Components Tests
 *
 * Ф10: ComedogenicCard/FungalAcneCard/EndocrineCard/UVFilterCard удалены
 * вместе с компонентами (не имели продакшен-потребителей). Остался только
 * DewPointCard — он по-прежнему экспортируется и используется.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('../../store', () => ({
  useAppStore: vi.fn(() => ({
    profile: { language: 'ru', showUnknownIngredients: true },
    currentAnalysis: null,
  })),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    tt: (key: string) => key,
  }),
}));

import { DewPointCard } from './DewPointCard';

describe('DewPointCard', () => {
  it('returns null without weatherContext', () => {
    const { container } = render(<DewPointCard productType="shampoo" />);
    expect(container.firstChild).toBeNull();
  });

  it('returns null for non-hair product', () => {
    const { container } = render(
      <DewPointCard
        productType="cream"
        weatherContext={{
          category: 'optimal',
          tempF: 70,
          humidity: 50,
          dewPoint: 55,
          warnings: [],
          recommendations: [],
          source: 'api',
        }}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders for shampoo with weather', () => {
    render(
      <DewPointCard
        productType="shampoo"
        weatherContext={{
          category: 'optimal',
          tempF: 70,
          humidity: 50,
          dewPoint: 55,
          warnings: ['Watch out'],
          recommendations: ['Use moisturizer'],
          source: 'api',
        }}
      />,
    );
    expect(screen.getByText('21°C')).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();
    expect(screen.getByText('Watch out')).toBeTruthy();
    expect(screen.getByText('Use moisturizer')).toBeTruthy();
  });
});
