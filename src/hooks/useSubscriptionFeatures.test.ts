import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

const { mockUseAppStore } = vi.hoisted(() => ({ mockUseAppStore: vi.fn() }));
vi.mock('../store', () => ({ useAppStore: mockUseAppStore }));

import { useSubscriptionFeatures } from './useSubscriptionFeatures';

function render(tier: string, expiry: string | null) {
  mockUseAppStore.mockReturnValue({ subscriptionTier: tier, subscriptionExpiry: expiry });
  return renderHook(() => useSubscriptionFeatures()).result.current;
}

const future = () => new Date(Date.now() + 86_400_000).toISOString();
const past = () => new Date(Date.now() - 86_400_000).toISOString();

describe('useSubscriptionFeatures', () => {
  it('free tier is never active, even with a future expiry', () => {
    expect(render('free', future()).hasActiveProSubscription).toBe(false);
    expect(render('free', null).hasActiveProSubscription).toBe(false);
  });

  it('premium without expiry is active', () => {
    expect(render('premium', null).hasActiveProSubscription).toBe(true);
  });

  it('premium with a future expiry is active', () => {
    expect(render('premium', future()).hasActiveProSubscription).toBe(true);
  });

  it('premium with a past expiry is inactive', () => {
    expect(render('premium', past()).hasActiveProSubscription).toBe(false);
  });

  it('legacy "pro" tier without expiry is inactive (only premium counts)', () => {
    expect(render('pro', null).hasActiveProSubscription).toBe(false);
  });

  it('legacy "pro" tier with a future expiry is still active (expiry wins)', () => {
    expect(render('pro', future()).hasActiveProSubscription).toBe(true);
  });

  it('legacy "pro" tier with a past expiry is inactive', () => {
    expect(render('pro', past()).hasActiveProSubscription).toBe(false);
  });

  it('hasActivePremiumSubscription mirrors hasActiveProSubscription', () => {
    const r = render('premium', null);
    expect(r.hasActivePremiumSubscription).toBe(true);
    expect(r.hasActivePremiumSubscription).toBe(r.hasActiveProSubscription);
  });

  it('exposes the raw subscriptionTier', () => {
    expect(render('free', null).subscriptionTier).toBe('free');
    expect(render('premium', null).subscriptionTier).toBe('premium');
  });
});
