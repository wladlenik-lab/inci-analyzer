import { beforeEach, describe, expect, it, vi } from 'vitest';
import { supabase } from '../lib/supabase';
import { isSignedOutByUser, signOutByUser } from './signOut';

vi.mock('../lib/supabase', () => ({ supabase: { auth: { signOut: vi.fn() } } }));

describe('signOutByUser', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('sb-project-auth-token', 'session');
    localStorage.setItem('inci-analyzer-storage', 'данные');
  });

  it.each([
    ['ошибкой', () => Promise.resolve({ error: new Error('offline') })],
    ['исключением', () => Promise.reject(new Error('offline'))],
  ])('без сети (ответ %s) сессия всё равно уходит с устройства', async (_how, answer) => {
    vi.mocked(supabase.auth.signOut).mockImplementationOnce(answer as never);
    await signOutByUser();
    expect(localStorage.getItem('sb-project-auth-token')).toBeNull();
    expect(localStorage.getItem('inci-analyzer-storage')).toBe('данные');
    expect(isSignedOutByUser()).toBe(true);
  });
});
