// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useOnlineStatus } from './usePWA';

function setNavigatorOnline(value: boolean) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    get: () => value,
  });
}

describe('useOnlineStatus', () => {
  beforeEach(() => setNavigatorOnline(true));
  afterEach(() => vi.restoreAllMocks());

  it('reflects the offline/online window events', () => {
    const { result } = renderHook(() => useOnlineStatus());
    expect(result.current.isOnline).toBe(true);

    act(() => window.dispatchEvent(new Event('offline')));
    expect(result.current.isOnline).toBe(false);
    expect(result.current.wasOffline).toBe(true);

    act(() => window.dispatchEvent(new Event('online')));
    expect(result.current.isOnline).toBe(true);
  });

  it('re-syncs from navigator.onLine on focus when the offline event was missed', () => {
    const { result } = renderHook(() => useOnlineStatus());
    expect(result.current.isOnline).toBe(true);

    // Adapter flips to offline with NO window 'offline' event (iOS background-tab
    // throttling). The focus/pageshow/visibility re-sync must catch it.
    act(() => {
      setNavigatorOnline(false);
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current.isOnline).toBe(false);
    expect(result.current.wasOffline).toBe(true);
  });

  it('re-syncs on visibilitychange when the tab becomes visible again', () => {
    const { result } = renderHook(() => useOnlineStatus());
    act(() => {
      setNavigatorOnline(false);
      document.dispatchEvent(new Event('visibilitychange')); // jsdom: visible
    });
    expect(result.current.isOnline).toBe(false);
  });

  it('re-syncs back to online on focus', () => {
    setNavigatorOnline(false);
    const { result } = renderHook(() => useOnlineStatus());
    expect(result.current.isOnline).toBe(false);
    act(() => {
      setNavigatorOnline(true);
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current.isOnline).toBe(true);
  });
});
