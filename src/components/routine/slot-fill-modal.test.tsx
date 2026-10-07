import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SlotFillModal } from './SlotFillModal';
import { autoDetectProductType } from '../../services';
import type { PlanSlot } from '../../services/routine';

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
  autoDetectProductType: vi.fn(() => 'spf'),
}));

const detectMock = autoDetectProductType as unknown as ReturnType<typeof vi.fn>;

const spfSlot: PlanSlot = {
  slotKey: 'am:spf',
  order: 0,
  missingSlot: { type: 'spf', wantedActives: ['spf'] },
  reasons: [],
  tags: ['spf'],
};

describe('SlotFillModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    detectMock.mockReturnValue('spf');
  });

  it('adds a matching product into the slot phase', async () => {
    render(<SlotFillModal slot={spfSlot} onClose={vi.fn()} />);
    fireEvent.change(screen.getByTestId('slot-fill-inci'), {
      target: { value: 'Aqua, Ethylhexyl Methoxycinnamate, Zinc Oxide' },
    });
    fireEvent.click(screen.getByTestId('slot-fill-submit'));
    await waitFor(() => expect(addToCosmeticBag).toHaveBeenCalledTimes(1));
    const item = addToCosmeticBag.mock.calls[0][0];
    expect(item.productType).toBe('spf');
    expect(item.timeOfDay).toBe('am');
    expect(addToast.mock.calls[0][0]).toBe('cosmeticBag.slotFill.matchedToast');
  });

  it('keeps the slot type when detection disagrees — and never overwrites silently', async () => {
    detectMock.mockReturnValue('cleanser');
    render(<SlotFillModal slot={spfSlot} onClose={vi.fn()} />);
    fireEvent.change(screen.getByTestId('slot-fill-inci'), {
      target: { value: 'Aqua, Sodium Laureth Sulfate, Glycerin, Cocamidopropyl Betaine' },
    });
    // Live auto-detect shows the honest "this is a cleanser" note.
    expect(screen.getByTestId('slot-fill-retyped-note')).toBeTruthy();
    fireEvent.click(screen.getByTestId('slot-fill-submit'));
    await waitFor(() => expect(addToCosmeticBag).toHaveBeenCalledTimes(1));
    const item = addToCosmeticBag.mock.calls[0][0];
    // Регрессия 07.10.2026: раньше модалка молча ставила тип, названный
    // детектором (`detected ?? autoDetect(...)`), и при точности детектора 35%
    // средство уезжало в косметичку с чужой формой — а форма это слот рутины,
    // AM/PM и заголовок разбора. Теперь без тапа выбор человека сильнее.
    expect(item.productType).toBe('spf');
    expect(addToast.mock.calls[0][0]).toBe('cosmeticBag.slotFill.matchedToast');
  });

  it('adopts the detected type only after an explicit tap on the suggestion', async () => {
    detectMock.mockReturnValue('cleanser');
    render(<SlotFillModal slot={spfSlot} onClose={vi.fn()} />);
    fireEvent.change(screen.getByTestId('slot-fill-inci'), {
      target: { value: 'Aqua, Sodium Laureth Sulfate, Glycerin, Cocamidopropyl Betaine' },
    });
    fireEvent.click(screen.getByTestId('slot-fill-accept-detected'));
    fireEvent.click(screen.getByTestId('slot-fill-submit'));
    await waitFor(() => expect(addToCosmeticBag).toHaveBeenCalledTimes(1));
    const item = addToCosmeticBag.mock.calls[0][0];
    expect(item.productType).toBe('cleanser');
    expect(addToast.mock.calls[0][0]).toBe('cosmeticBag.slotFill.retypedToast');
  });

  it('shows inline error when composition is empty', async () => {
    render(<SlotFillModal slot={spfSlot} onClose={vi.fn()} />);
    fireEvent.click(screen.getByTestId('slot-fill-submit'));
    await waitFor(() => {
      expect(screen.getByText('cosmeticBag.addProduct.errorComposition')).toBeTruthy();
    });
    expect(addToCosmeticBag).not.toHaveBeenCalled();
  });
});
