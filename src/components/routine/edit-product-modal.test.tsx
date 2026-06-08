import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { EditProductModal } from './EditProductModal';

vi.mock('../../store', () => ({
  useAppStore: () => ({
    updateCosmeticBagItem: vi.fn(),
    removeFromCosmeticBag: vi.fn(),
    profile: { language: 'ru' },
  }),
}));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const product = {
  id: '1',
  name: 'Test Cream',
  productType: 'cream' as const,
  ingredients: [],
  addedAt: '2024-01-01',
  timeOfDay: 'pm' as const,
};

const onClose = vi.fn();

describe('EditProductModal', () => {
  it('renders modal with product data', () => {
    render(<EditProductModal product={product} onClose={onClose} />);
    const input = screen.getByDisplayValue('Test Cream') as HTMLInputElement;
    expect(input).toBeTruthy();
  });

  it('calls onClose when close button clicked', () => {
    render(<EditProductModal product={product} onClose={onClose} />);
    const closeBtn = screen.getAllByRole('button').find((b) => b.textContent?.includes('✕'));
    if (closeBtn) fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalled();
  });
});
