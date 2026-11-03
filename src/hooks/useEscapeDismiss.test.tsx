/**
 * useEscapeDismiss — клавиатура обязана уводить из модальной поверхности.
 *
 * Тест проверяет ровно то, на что наткнулся реальный прогон 14.10.2026: шторка
 * средства закрыла выдачу подложкой, а Escape не делал ничего, и следующий тап
 * по списку упирался в затемнение. Отдельно закреплено, что слушатель живёт
 * только пока поверхность активна: иначе закрытая шторка фильтров перехватывала
 * бы Escape у открытой.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { useEscapeDismiss } from './useEscapeDismiss';

function Subject({ active, onDismiss }: { active: boolean; onDismiss: () => void }) {
  useEscapeDismiss(active, onDismiss);
  return <div data-testid="subject">{active ? 'open' : 'closed'}</div>;
}

describe('useEscapeDismiss', () => {
  it('вызывает закрытие на Escape, пока поверхность активна', () => {
    const onDismiss = vi.fn();
    render(<Subject active onDismiss={onDismiss} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDismiss).toHaveBeenCalledTimes(1);

    // Другая клавиша не считается: Escape — единственный жест отказа.
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('не слушает клавиатуру, когда поверхность закрыта', () => {
    const onDismiss = vi.fn();
    const view = render(<Subject active={false} onDismiss={onDismiss} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDismiss).not.toHaveBeenCalled();

    // И перестает слушать, когда поверхность закрылась: без cleanup остались
    // бы висеть слушатели от каждого предыдущего открытия.
    view.rerender(<Subject active onDismiss={onDismiss} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDismiss).toHaveBeenCalledTimes(1);
    view.rerender(<Subject active={false} onDismiss={onDismiss} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
