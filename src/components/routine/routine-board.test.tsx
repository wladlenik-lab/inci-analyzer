import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RoutineBoard } from './RoutineBoard';

vi.mock('../../store', () => ({
  useAppStore: () => ({
    cosmeticBag: [
      { id: '1', name: 'Cleanser', productType: 'cleanser', ingredients: [], addedAt: '2024-01-01', timeOfDay: 'am' },
      { id: '2', name: 'Serum', productType: 'serum', ingredients: [], addedAt: '2024-01-01', timeOfDay: 'pm' },
    ],
    updateCosmeticBag: vi.fn(),
    archiveCosmeticBagItem: vi.fn(),
    duplicateCosmeticBagItem: vi.fn(),
    moveItemTimeOfDay: vi.fn(),
    profile: { language: 'ru' },
  }),
}));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const onAddProduct = vi.fn();

describe('RoutineBoard', () => {
  it('renders board with AM products', () => {
    render(<RoutineBoard routineType="am" onAddProduct={onAddProduct} lang="ru" />);
    expect(screen.getByText('Cleanser')).toBeTruthy();
  });

  it('renders board with PM products', () => {
    render(<RoutineBoard routineType="pm" onAddProduct={onAddProduct} lang="ru" />);
    expect(screen.getByText('Serum')).toBeTruthy();
  });

  it('calls onAddProduct when add button clicked', () => {
    render(<RoutineBoard routineType="shelf" onAddProduct={onAddProduct} lang="ru" />);
    const addBtn = screen.getAllByRole('button').find((b) => b.textContent?.includes('cosmeticBag.boardAddProduct'));
    if (addBtn) fireEvent.click(addBtn);
    expect(onAddProduct).toHaveBeenCalled();
  });
});
