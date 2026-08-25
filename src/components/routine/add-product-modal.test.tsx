import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AddProductModal } from './AddProductModal';
import { parseRawCompositionLocally } from '../../services';

const addToCosmeticBag = vi.fn();
const addToast = vi.fn();

vi.mock('../../store', () => ({
  useAppStore: (selector?: (s: any) => any) => {
    const state = {
      addToCosmeticBag,
      addToast,
      profile: { language: 'ru' },
    };
    return selector ? selector(state) : state;
  },
}));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../services', () => ({
  parseRawCompositionLocally: vi.fn(async () => ({
    ingredients: [{ name: 'Aqua', rating: 'good' }],
    summary: { total: 1, known: 1 },
  })),
  autoDetectProductType: vi.fn(() => 'cleanser'),
}));

const parseMock = parseRawCompositionLocally as unknown as ReturnType<typeof vi.fn>;
const onClose = vi.fn();

describe('AddProductModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    parseMock.mockResolvedValue({
      ingredients: [{ name: 'Aqua', rating: 'good' }],
      summary: { total: 1, known: 1 },
    });
  });

  it('renders modal with form fields', () => {
    render(<AddProductModal onClose={onClose} />);
    expect(screen.getByTestId('add-product-name')).toBeTruthy();
    expect(screen.getByTestId('add-product-inci')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.addProduct.title')).toBeTruthy();
  });

  it('calls onClose when close button clicked', () => {
    render(<AddProductModal onClose={onClose} />);
    fireEvent.click(screen.getByTestId('add-product-close'));
    expect(onClose).toHaveBeenCalled();
  });

  it('shows inline error and does not add when composition is empty', async () => {
    render(<AddProductModal onClose={onClose} />);
    fireEvent.click(screen.getByTestId('add-product-submit'));
    await waitFor(() => {
      expect(screen.getByText('cosmeticBag.addProduct.errorComposition')).toBeTruthy();
    });
    expect(addToCosmeticBag).not.toHaveBeenCalled();
  });

  it('adds in one tap with destination from initialTimeOfDay, then closes (variant A)', async () => {
    render(<AddProductModal onClose={onClose} initialTimeOfDay="am" />);
    fireEvent.change(screen.getByTestId('add-product-inci'), {
      target: { value: 'Aqua, Glycerin, Niacinamide' },
    });
    fireEvent.click(screen.getByTestId('add-product-submit'));

    await waitFor(() => {
      expect(addToCosmeticBag).toHaveBeenCalledTimes(1);
    });
    const item = addToCosmeticBag.mock.calls[0][0];
    expect(item.timeOfDay).toBe('am');
    expect(item.ingredients).toHaveLength(1);
    // Variant A: saved → the window closes; the screen keeps its add button.
    expect(onClose).toHaveBeenCalled();
  });

  it('shows inline error when parse recognizes nothing', async () => {
    parseMock.mockResolvedValueOnce({ ingredients: [], summary: { total: 0, known: 0 } });
    render(<AddProductModal onClose={onClose} />);
    fireEvent.change(screen.getByTestId('add-product-inci'), {
      target: { value: 'Aqua, Glycerin' },
    });
    fireEvent.click(screen.getByTestId('add-product-submit'));
    await waitFor(() => {
      expect(screen.getByText('cosmeticBag.addProduct.errorParse')).toBeTruthy();
    });
    expect(addToCosmeticBag).not.toHaveBeenCalled();
  });

  it('destination segmented control switches submit label', () => {
    render(<AddProductModal onClose={onClose} initialTimeOfDay="shelf" />);
    fireEvent.click(screen.getByTestId('add-product-dest-pm'));
    expect(screen.getByTestId('add-product-submit').textContent).toBe(
      'cosmeticBag.addProduct.submitPm',
    );
  });
});
