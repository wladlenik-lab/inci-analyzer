import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RoutineIntelligenceCard } from './RoutineIntelligenceCard';

vi.mock('../../store', () => ({
  useAppStore: () => ({
    profile: { language: 'ru' },
  }),
}));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const mockIntelligence = {
  overlaps: [{ activeClass: 'Niacinamide', labelRu: 'Ниацинамид', products: ['Product A', 'Product B'], severity: 'medium' as const, adviceRu: 'Не комбинируйте с витамином C' }],
  amLayering: [{ order: 1, productName: 'Cleanser', layerLabelRu: 'Очищение', waitSeconds: 0 }],
  pmLayering: [{ order: 1, productName: 'Serum', layerLabelRu: 'Сыворотка', waitSeconds: 60 }],
  photostabilityWarnings: [{ productName: 'Retinol', issueRu: 'Только на ночь', severity: 'high' as const }],
  seasonal: { season: 'winter' as const, notes: ['Используйте плотный крем'] },
};

describe('RoutineIntelligenceCard', () => {
  it('renders card with intelligence data', () => {
    render(<RoutineIntelligenceCard intelligence={mockIntelligence} />);
    expect(screen.getByText(/routineIntelligence\.overlapSection/)).toBeTruthy();
    expect(screen.getByText(/routineIntelligence\.seasonalSection/)).toBeTruthy();
  });
});
