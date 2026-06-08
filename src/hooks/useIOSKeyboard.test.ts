import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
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
