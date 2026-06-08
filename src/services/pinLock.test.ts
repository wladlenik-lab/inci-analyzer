/**
 * PIN Lock / App Lock Tests
 *
 * Tests for PIN code hashing, verification, and timeout logic.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Simple hash function (same logic as in the app)
function simpleHash(pin: string): string {
  let hash = 0;
  for (let i = 0; i < pin.length; i++) {
    const char = pin.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString(16);
}

function verifyPin(pin: string, hash: string): boolean {
  return simpleHash(pin) === hash;
}

function shouldShowPinLock(lastActiveMs: number, timeoutMinutes: number): boolean {
  if (timeoutMinutes <= 0) return false;
  const elapsed = Date.now() - lastActiveMs;
  return elapsed > timeoutMinutes * 60 * 1000;
}

describe('PIN Lock Logic', () => {
  it('hashes PIN consistently', () => {
    const hash1 = simpleHash('1234');
    const hash2 = simpleHash('1234');
    expect(hash1).toBe(hash2);
    expect(hash1).not.toBe('1234');
  });

  it('different PINs produce different hashes', () => {
    const hash1 = simpleHash('1234');
    const hash2 = simpleHash('4321');
    expect(hash1).not.toBe(hash2);
  });

  it('verifies correct PIN', () => {
    const hash = simpleHash('5678');
    expect(verifyPin('5678', hash)).toBe(true);
  });

  it('rejects incorrect PIN', () => {
    const hash = simpleHash('5678');
    expect(verifyPin('5679', hash)).toBe(false);
    expect(verifyPin('1234', hash)).toBe(false);
  });

  it('handles empty PIN', () => {
    const hash = simpleHash('');
    expect(verifyPin('', hash)).toBe(true);
    expect(verifyPin('1', hash)).toBe(false);
  });
});

describe('App Lock Timeout Logic', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not show lock when within timeout', () => {
    const now = Date.now();
    expect(shouldShowPinLock(now, 5)).toBe(false);
    expect(shouldShowPinLock(now - 4 * 60 * 1000, 5)).toBe(false);
  });

  it('shows lock when timeout exceeded', () => {
    const now = Date.now();
    expect(shouldShowPinLock(now - 6 * 60 * 1000, 5)).toBe(true);
    expect(shouldShowPinLock(now - 10 * 60 * 1000, 5)).toBe(true);
  });

  it('never shows lock when timeout is 0', () => {
    const now = Date.now();
    expect(shouldShowPinLock(now - 999 * 60 * 1000, 0)).toBe(false);
  });

  it('never shows lock when timeout is negative', () => {
    const now = Date.now();
    expect(shouldShowPinLock(now - 999 * 60 * 1000, -1)).toBe(false);
  });
});
