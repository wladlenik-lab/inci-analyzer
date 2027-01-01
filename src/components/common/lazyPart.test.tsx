import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { lazyPart } from './lazyPart';

describe('lazyPart', () => {
  it('сбой загрузки не роняет экран, связь вернулась — часть появилась', async () => {
    const load = vi
      .fn()
      .mockRejectedValueOnce(new Error('Failed to fetch dynamically imported module'))
      .mockResolvedValue(({ name }: { name: string }) => <p>Привет, {name}</p>);
    const Part = lazyPart<{ name: string }>(load, 'h-10');
    render(
      <main>
        <h1>Экран</h1>
        <Part name="Аня" />
      </main>,
    );
    await act(async () => {});
    expect(screen.getByText('Экран')).toBeTruthy();
    expect(screen.queryByText('Привет, Аня')).toBeNull();
    await act(async () => void window.dispatchEvent(new Event('online')));
    expect(screen.getByText('Привет, Аня')).toBeTruthy();
  });

  it('второй раз часть показывается сразу, без заготовки', async () => {
    const load = vi.fn().mockResolvedValue(() => <p>Готово</p>);
    const Part = lazyPart(load, 'h-10');
    const first = render(<Part />);
    await act(async () => {});
    first.unmount();
    render(<Part />);
    expect(screen.getByText('Готово')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
  });
});
