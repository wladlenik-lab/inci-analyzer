import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AddProductModal } from './AddProductModal';

vi.mock('../../store', () => ({
  useAppStore: () => ({
    addToCosmeticBag: vi.fn(),
    profile: { language: 'ru' },
  }),
}));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../services', () => ({
  parseRawCompositionLocally: vi.fn(async () => ({ ingredients: [], unknownCount: 0 })),
  autoDetectProductType: vi.fn(() => 'cleanser'),
}));

const onClose = vi.fn();

describe('AddProductModal', () => {
  it('renders modal with form fields', () => {
    render(<AddProductModal onClose={onClose} />);
    expect(screen.getByPlaceholderText('Например: The Ordinary Niacinamide')).toBeTruthy();
    expect(screen.getByText('Добавить продукт')).toBeTruthy();
  });

  it('calls onClose when close button clicked', () => {
    render(<AddProductModal onClose={onClose} />);
    const closeBtn = screen.getByLabelText('Закрыть');
    if (closeBtn) fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalled();
  });
});
