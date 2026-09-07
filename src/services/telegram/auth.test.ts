/**
 * telegram/auth.ts — silent login + invoice creation against the
 * `telegram-miniapp` Edge Function. Supabase client and getInitData are mocked.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockInvoke = vi.fn();
const mockSetSession = vi.fn();
const mockGetInitData = vi.fn();

vi.mock('../../lib/supabase', () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => mockInvoke(...args) },
    auth: { setSession: (...args: unknown[]) => mockSetSession(...args) },
  },
}));

vi.mock('./miniApp', () => ({
  getInitData: () => mockGetInitData(),
}));

import { telegramLogin, createInvoice } from './auth';

describe('telegram auth service', () => {
  beforeEach(() => {
    mockInvoke.mockReset();
    mockSetSession.mockReset();
    mockGetInitData.mockReset();
  });

  it('telegramLogin bails out when there is no initData', async () => {
    mockGetInitData.mockReturnValue('');
    const res = await telegramLogin();
    expect(res).toEqual({ ok: false, error: 'no_init_data' });
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('telegramLogin installs the returned session', async () => {
    mockGetInitData.mockReturnValue('init');
    mockInvoke.mockResolvedValue({
      data: { access_token: 'a', refresh_token: 'r' },
      error: null,
    });
    mockSetSession.mockResolvedValue({ error: null });

    const res = await telegramLogin();
    expect(mockInvoke).toHaveBeenCalledWith('telegram-miniapp', {
      body: { action: 'auth', initData: 'init' },
    });
    expect(mockSetSession).toHaveBeenCalledWith({ access_token: 'a', refresh_token: 'r' });
    expect(res).toEqual({ ok: true });
  });

  it('telegramLogin surfaces an invoke error and does not set a session', async () => {
    mockGetInitData.mockReturnValue('init');
    mockInvoke.mockResolvedValue({ data: null, error: { message: 'boom' } });

    const res = await telegramLogin();
    expect(res).toEqual({ ok: false, error: 'boom' });
    expect(mockSetSession).not.toHaveBeenCalled();
  });

  it('telegramLogin surfaces a setSession error', async () => {
    mockGetInitData.mockReturnValue('init');
    mockInvoke.mockResolvedValue({
      data: { access_token: 'a', refresh_token: 'r' },
      error: null,
    });
    mockSetSession.mockResolvedValue({ error: { message: 'bad session' } });

    const res = await telegramLogin();
    expect(res).toEqual({ ok: false, error: 'bad session' });
  });

  it('createInvoice returns the invoice URL', async () => {
    mockGetInitData.mockReturnValue('init');
    mockInvoke.mockResolvedValue({ data: { invoiceUrl: 'https://t.me/inv' }, error: null });

    const res = await createInvoice('premium_month');
    expect(mockInvoke).toHaveBeenCalledWith('telegram-miniapp', {
      body: { action: 'invoice', initData: 'init', tier: 'premium_month' },
    });
    expect(res).toEqual({ invoiceUrl: 'https://t.me/inv' });
  });

  it('createInvoice surfaces a backend error', async () => {
    mockGetInitData.mockReturnValue('init');
    mockInvoke.mockResolvedValue({ data: { error: 'Invalid tier' }, error: null });

    const res = await createInvoice('premium_month');
    expect(res).toEqual({ error: 'Invalid tier' });
  });
});
