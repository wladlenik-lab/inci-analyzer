import { describe, expect, it, vi } from 'vitest';
import { hasBackHandler, pushBackHandler, runBackHandler, subscribeBackStack } from './backStack';

describe('backStack', () => {
  it('закрывает верхнее, а не раздел под ним', () => {
    const screen = vi.fn();
    const dialog = vi.fn();
    const leaveScreen = pushBackHandler({ current: screen });
    const closeDialog = pushBackHandler({ current: dialog });

    expect(runBackHandler()).toBe(true);
    expect(dialog).toHaveBeenCalledTimes(1);
    expect(screen).not.toHaveBeenCalled();

    closeDialog();
    runBackHandler();
    expect(screen).toHaveBeenCalledTimes(1);
    leaveScreen();
    expect(hasBackHandler()).toBe(false);
    expect(runBackHandler()).toBe(false);
  });

  it('сообщает, когда закрывать становится нечего', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeBackStack(listener);
    const leave = pushBackHandler({ current: vi.fn() });
    leave();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    pushBackHandler({ current: vi.fn() })();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
