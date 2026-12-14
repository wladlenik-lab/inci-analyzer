/**
 * Offline Queue Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock localforage before importing the module
vi.mock('localforage', () => ({
  default: {
    getItem: vi.fn(),
    setItem: vi.fn(),
  },
}));

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getUser: vi.fn() },
    rpc: vi.fn().mockResolvedValue({ data: { status: 'success', revision: 1 }, error: null }),
    from: vi.fn(() => ({
      insert: vi.fn(() => ({ error: null })),
      upsert: vi.fn(() => ({ error: null })),
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
        })),
      })),
    })),
  },
}));

import localforage from 'localforage';
import { supabase } from '../lib/supabase';
import { OfflineQueue } from './offlineQueue';

describe('OfflineQueue', () => {
  let queue: OfflineQueue;

  beforeEach(() => {
    queue = new OfflineQueue();
    vi.clearAllMocks();
    (localforage.getItem as any).mockResolvedValue([]);
    (localforage.setItem as any).mockResolvedValue(undefined);
    (supabase.auth.getUser as any).mockResolvedValue({ data: { user: { id: 'user-1' } } });
  });

  it('initializes empty queue', async () => {
    await queue.init();
    expect(queue.getQueueSize()).toBe(0);
    expect(localforage.getItem).toHaveBeenCalledWith('inci-offline-queue');
  });

  it('adds item to queue', async () => {
    await queue.init();
    await queue.addItem('analysis', { id: 'test' } as any);
    expect(queue.getQueueSize()).toBe(1);
    expect(localforage.setItem).toHaveBeenCalled();
  });

  it('processes analysis item successfully', async () => {
    await queue.init();
    await queue.addItem('analysis', { id: 'test' } as any);
    await queue.processQueue();
    expect(queue.getQueueSize()).toBe(0);
  });

  it('processes profile item successfully', async () => {
    await queue.init();
    await queue.addItem('profile', { name: 'Test' });
    await queue.processQueue();
    expect(queue.getQueueSize()).toBe(0);
  });

  it('skips processing when queue is empty', async () => {
    await queue.init();
    await queue.processQueue();
    expect(queue.getQueueSize()).toBe(0);
  });

  it('clears queue', async () => {
    await queue.init();
    await queue.addItem('analysis', { id: 'test' } as any);
    await queue.clearQueue();
    expect(queue.getQueueSize()).toBe(0);
    expect(localforage.setItem).toHaveBeenCalledWith('inci-offline-queue', []);
  });

  it('retries failed items up to max retries', async () => {
    (supabase.auth.getUser as any).mockResolvedValue({ data: { user: null } });
    await queue.init();
    await queue.addItem('analysis', { id: 'test' } as any);
    // First attempt fails, item goes to end
    await queue.processQueue();
    expect(queue.getQueueSize()).toBe(1);
    // Second attempt fails
    await queue.processQueue();
    expect(queue.getQueueSize()).toBe(1);
    // Third attempt fails, item removed
    await queue.processQueue();
    expect(queue.getQueueSize()).toBe(0);
  });

  it('returns online status', () => {
    expect(typeof queue.isOnline()).toBe('boolean');
  });
});
