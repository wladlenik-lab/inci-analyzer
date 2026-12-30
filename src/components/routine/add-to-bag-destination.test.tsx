/**
 * AddToBagDestination — шторка «Куда добавить?» (фидбек 07.10.2026).
 *
 * Проверяет ровно то, за что её ввели: человек выбирает карточку (существующую
 * или новую прямо здесь) и время суток, а экран подбора больше не решает это за
 * него. Возврат наружу — чистый выбор, без записи в косметичку.
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AddToBagDestination, type BagDestination } from './AddToBagDestination';
import '@testing-library/jest-dom';

vi.mock('../../i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

const mocks = vi.hoisted(() => {
  const state = {
    scenarios: [
      {
        id: 's-main',
        name: 'Лицо',
        items: [{ id: '1' }, { id: '2', archived: true }],
        createdAt: '2026-01-01',
        goals: ['hydration'],
      },
      { id: 's-hair', name: 'Волосы', items: [], createdAt: '2026-01-01', goals: [] },
    ],
    activeScenarioId: 's-main',
    // Активная карточка живёт в cosmeticBag, а не в своих items — счёт обязан
    // читать именно её, иначе он всегда показывал бы устаревший снимок.
    cosmeticBag: [{ id: '1' }, { id: '2', archived: true }, { id: '3' }],
    ensureDefaultScenario: vi.fn(),
  };
  return { state };
});

vi.mock('../../store', () => ({
  useAppStore: Object.assign(() => mocks.state, { getState: () => mocks.state }),
}));

const renderSheet = (props: Partial<React.ComponentProps<typeof AddToBagDestination>> = {}) => {
  const onConfirm = vi.fn();
  const onClose = vi.fn();
  render(
    <AddToBagDestination
      subject="Serum 1"
      askTimeOfDay
      onConfirm={onConfirm}
      onClose={onClose}
      {...props}
    />,
  );
  return { onConfirm, onClose };
};

describe('AddToBagDestination', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists every card with its live count and preselects the open one', () => {
    renderSheet();
    expect(screen.getByTestId('bag-dest-card-s-main')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('bag-dest-card-s-hair')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('bag-dest-new')).toBeTruthy();
    // Архив не считается: в «Лице» лежит 2 живых средства, а не 3.
    expect(screen.getByTestId('bag-dest-card-s-main').textContent).toContain('2');
    expect(screen.getByTestId('bag-dest-card-s-hair').textContent).toContain('0');
  });

  it('returns the chosen card and time of day without touching the store', () => {
    const { onConfirm } = renderSheet();
    fireEvent.click(screen.getByTestId('bag-dest-card-s-hair'));
    fireEvent.click(screen.getByTestId('bag-dest-tod-pm'));
    fireEvent.click(screen.getByTestId('bag-dest-submit'));

    const dest: BagDestination = { cardId: 's-hair', newCardName: '', timeOfDay: 'pm' };
    expect(onConfirm).toHaveBeenCalledWith(dest);
  });

  it('SPF arrives pre-answered as morning', () => {
    const { onConfirm } = renderSheet({ initialTimeOfDay: 'am' });
    expect(screen.getByTestId('bag-dest-tod-am')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('bag-dest-submit'));
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ timeOfDay: 'am', cardId: 's-main' }),
    );
  });

  it('a new card is created in place and reported as cardId: null', () => {
    const { onConfirm } = renderSheet();
    fireEvent.click(screen.getByTestId('bag-dest-new'));
    const input = screen.getByTestId('bag-dest-new-name') as HTMLInputElement;
    expect(input.value).toBe('');
    fireEvent.change(input, { target: { value: 'Отпуск' } });
    fireEvent.click(screen.getByTestId('bag-dest-submit'));
    expect(onConfirm).toHaveBeenCalledWith({
      cardId: null,
      newCardName: 'Отпуск',
      timeOfDay: 'both',
    });
  });

  it('a prefilled name (routine) is editable and travels with the answer', () => {
    const { onConfirm } = renderSheet({
      askTimeOfDay: false,
      defaultNewCardName: 'Рутина из Мэтча',
    });
    fireEvent.click(screen.getByTestId('bag-dest-new'));
    expect((screen.getByTestId('bag-dest-new-name') as HTMLInputElement).value).toBe(
      'Рутина из Мэтча',
    );
    fireEvent.click(screen.getByTestId('bag-dest-submit'));
    expect(onConfirm).toHaveBeenCalledWith({
      cardId: null,
      newCardName: 'Рутина из Мэтча',
      timeOfDay: 'both',
    });
  });

  /** У рутины фазу каждого шага решает движок — второй вопрос был бы спором. */
  it('hides the morning/evening question when the caller already answered it', () => {
    renderSheet({ askTimeOfDay: false });
    expect(screen.queryByTestId('bag-dest-tod-am')).toBeNull();
    expect(screen.queryByTestId('bag-dest-tod-pm')).toBeNull();
  });

  it('cancel closes without an answer', () => {
    const { onConfirm, onClose } = renderSheet();
    fireEvent.click(screen.getByTestId('bag-dest-cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('exposes accessible dialog semantics and closes on Escape', () => {
    const { onConfirm, onClose } = renderSheet();
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-label', 'match.bag.pick.title');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
