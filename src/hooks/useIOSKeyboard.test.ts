import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useIOSKeyboard, useSafeArea } from './useIOSKeyboard';

describe('useIOSKeyboard', () => {
  const originalUserAgent = navigator.userAgent;
  const originalVisualViewport = window.visualViewport;

  beforeEach(() => {
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X)',
      configurable: true,
    });
    Object.defineProperty(window, 'visualViewport', {
      value: {
        height: 600,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
      configurable: true,
    });
    Object.defineProperty(window, 'innerHeight', {
      value: 800,
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'userAgent', {
      value: originalUserAgent,
      configurable: true,
    });
    Object.defineProperty(window, 'visualViewport', {
      value: originalVisualViewport,
      configurable: true,
    });
  });

  it('detects iOS device', () => {
    const { result } = renderHook(() => useIOSKeyboard());
    expect(result.current.isIOS).toBe(true);
  });

  it('меню прячется только под настоящей клавиатурой и возвращается, когда поле исчезло', () => {
    vi.useFakeTimers();
    const listeners: Record<string, () => void> = {};
    const viewport = {
      height: 800,
      addEventListener: (name: string, fn: () => void) => void (listeners[name] = fn),
      removeEventListener: vi.fn(),
    };
    Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
    const input = document.body.appendChild(document.createElement('input'));
    const { result } = renderHook(() => useIOSKeyboard());

    // Фокус без клавиатуры (внешняя клавиатура, выпадающий список) меню не прячет.
    input.focus();
    act(() => void vi.runAllTimers());
    expect(result.current.isKeyboardVisible).toBe(false);

    viewport.height = 480;
    act(() => listeners.resize());
    expect(result.current).toMatchObject({ isKeyboardVisible: true, keyboardHeight: 320 });

    // Экран с полем закрылся: focusout при этом не приходит.
    input.remove();
    viewport.height = 800;
    act(() => listeners.resize());
    expect(result.current).toMatchObject({ isKeyboardVisible: false, keyboardHeight: 0 });
    vi.useRealTimers();
  });

  it('returns scrollIntoView function', () => {
    const { result } = renderHook(() => useIOSKeyboard());
    expect(typeof result.current.scrollIntoView).toBe('function');
  });
});

describe('useSafeArea', () => {
  it('returns default insets', () => {
    const { result } = renderHook(() => useSafeArea());
    expect(result.current).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
  });
});
