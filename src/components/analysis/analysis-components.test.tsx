/**
 * Analysis Components Tests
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
  }),
}));

import { ComedogenicCard } from './ComedogenicCard';
import { DewPointCard } from './DewPointCard';
import { FungalAcneCard } from './FungalAcneCard';
import { EndocrineCard } from './EndocrineCard';
import { UVFilterCard } from './UVFilterCard';

describe('ComedogenicCard', () => {
  it('returns null when no analysis', () => {
    const { container } = render(<ComedogenicCard />);
    expect(container.firstChild).toBeNull();
  });

  it('renders low risk analysis', () => {
    render(
      <ComedogenicCard
        comedogenicAnalysis={{
          productIndex: 1.5,
          riskLevel: 'low',
          flaggedIngredients: [],
          summary: 'Low risk summary',
        }}
      />
    );
    expect(screen.getByText('Low risk summary')).toBeTruthy();
    expect(screen.getByText('1.5/5')).toBeTruthy();
  });

  it('renders high risk with flagged ingredients', () => {
    render(
      <ComedogenicCard
        comedogenicAnalysis={{
          productIndex: 4.2,
          riskLevel: 'high',
          flaggedIngredients: [{ name: 'Coconut oil', rating: 4 }],
          summary: 'High risk',
        }}
      />
    );
    expect(screen.getByText('High risk')).toBeTruthy();
    expect(screen.getByText('Coconut oil')).toBeTruthy();
    expect(screen.getByText('4')).toBeTruthy();
  });
});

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
      />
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
      />
    );
    expect(screen.getByText('21°C')).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();
    expect(screen.getByText('Watch out')).toBeTruthy();
    expect(screen.getByText('Use moisturizer')).toBeTruthy();
  });
});

describe('FungalAcneCard', () => {
  it('returns null when no analysis', () => {
    const { container } = render(<FungalAcneCard />);
    expect(container.firstChild).toBeNull();
  });

  it('renders safe state', () => {
    render(
      <FungalAcneCard
        fungalAcne={{
          isSafe: true,
          flaggedIngredients: [],
          summary: 'Safe for fungal acne',
        }}
      />
    );
    expect(screen.getByText('Safe for fungal acne')).toBeTruthy();
    expect(screen.getByText('✓ Безопасно')).toBeTruthy();
  });

  it('renders unsafe with flagged items', () => {
    render(
      <FungalAcneCard
        fungalAcne={{
          isSafe: false,
          flaggedIngredients: [{ name: 'Fatty alcohol', reason: 'Feeds yeast' }],
          summary: 'Unsafe',
        }}
      />
    );
    expect(screen.getByText('Unsafe')).toBeTruthy();
    expect(screen.getByText('Fatty alcohol')).toBeTruthy();
  });
});

describe('EndocrineCard', () => {
  it('returns null when no analysis', () => {
    const { container } = render(<EndocrineCard />);
    expect(container.firstChild).toBeNull();
  });

  it('renders safe state', () => {
    render(
      <EndocrineCard
        endocrine={{
          hasDisruptors: false,
          disruptors: [],
          severityScore: 0,
          summary: 'No disruptors found',
        }}
      />
    );
    expect(screen.getByText('No disruptors found')).toBeTruthy();
  });

  it('renders high severity with disruptors', () => {
    render(
      <EndocrineCard
        endocrine={{
          hasDisruptors: true,
          disruptors: [
            { name: 'BPA', severity: 'high' as const, note: 'Hormone mimic' },
          ],
          severityScore: 8,
          summary: 'High risk',
        }}
      />
    );
    expect(screen.getByText('High risk')).toBeTruthy();
    expect(screen.getByText('BPA')).toBeTruthy();
    expect(screen.getByText('Severity: 8/10')).toBeTruthy();
  });
});

describe('UVFilterCard', () => {
  it('returns null when no uvAnalysis', () => {
    const { container } = render(<UVFilterCard />);
    expect(container.firstChild).toBeNull();
  });

  it('renders warning for SPF without filters', () => {
    render(
      <UVFilterCard
        isSPF={true}
        uvAnalysis={{
          hasUVFilters: false,
          filters: [],
          coverage: 'none',
          stability: 'stable',
          hasMineral: false,
          hasChemical: false,
          badFilters: [],
          summary: '',
        }}
      />
    );
    expect(screen.getByText((content) => content.includes('UV-фильтры не обнаружены'))).toBeTruthy();
  });

  it('renders filters list', () => {
    render(
      <UVFilterCard
        uvAnalysis={{
          hasUVFilters: true,
          coverage: 'broad_spectrum',
          stability: 'stable',
          hasMineral: true,
          hasChemical: false,
          badFilters: [],
          filters: [
            { name: 'Zinc Oxide', type: 'mineral', uva: true, uvb: true, generation: 3, reefSafe: true, stable: true, endocrineRisk: false },
          ],
          summary: 'Good mineral protection',
        }}
      />
    );
    expect(screen.getByText('Good mineral protection')).toBeTruthy();
    expect(screen.getByText('Zinc Oxide')).toBeTruthy();
    expect(screen.getByText((content) => content.includes('Reef-safe'))).toBeTruthy();
  });
});
