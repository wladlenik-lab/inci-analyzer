/** Настоящий клиент Supabase: важно, как он сам ведёт себя без сети. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { supabase } from '../lib/supabase';
import {
  clearSignOutMarker,
  isSignedOutByUser,
  isTelegramLoginDeclined,
  signOutByUser,
} from './signOut';
import { getTelegramUserId } from './telegram/miniApp';

const network = vi.hoisted(() => ({ online: false }));
vi.mock('./telegram/miniApp', () => ({ getTelegramUserId: vi.fn(() => null) }));
vi.mock('../lib/supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js');
  return {
    supabase: createClient('https://project.supabase.co', 'anon', {
      auth: { autoRefreshToken: false },
      global: {
        fetch: async () => {
          if (!network.online) throw new TypeError('Failed to fetch');
          return new Response(null, { status: 204 });
        },
      },
    }),
  };
});

const SESSION_KEY = 'sb-project-auth-token';

describe('signOutByUser', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('inci-analyzer-storage', 'данные');
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        access_token: 'a.b.c',
        refresh_token: 'r',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'u1' },
      }),
    );
  });
  afterEach(() => vi.mocked(getTelegramUserId).mockReturnValue(null));

  it.each([true, false])(
    'сеть есть: %s — сессия уходит с устройства, вкладки узнают',
    async (on) => {
      network.online = on;
      const events: string[] = [];
      const { data } = supabase.auth.onAuthStateChange((event) => void events.push(event));
      await vi.waitFor(() => expect(events).toContain('INITIAL_SESSION'));
      await signOutByUser();
      data.subscription.unsubscribe();
      expect(localStorage.getItem(SESSION_KEY)).toBeNull();
      expect(events).toContain('SIGNED_OUT');
      expect(isSignedOutByUser()).toBe(true);
      expect(localStorage.getItem('inci-analyzer-storage')).toBe('данные');
    },
  );

  it('выход одного аккаунта Telegram не закрывает вход другому', async () => {
    vi.mocked(getTelegramUserId).mockReturnValue(1);
    await signOutByUser();
    expect(isTelegramLoginDeclined()).toBe(true);

    vi.mocked(getTelegramUserId).mockReturnValue(2);
    expect(isTelegramLoginDeclined()).toBe(false);
    clearSignOutMarker();

    vi.mocked(getTelegramUserId).mockReturnValue(1);
    expect(isTelegramLoginDeclined()).toBe(true);
  });
});
