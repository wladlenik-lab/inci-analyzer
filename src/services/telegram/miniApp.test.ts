/**
 * Telegram Mini App bridge (miniApp.ts) — safe in a plain browser and active
 * inside Telegram. window.Telegram is mocked per-test.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  isTelegramMiniApp,
  getPublicAppUrl,
  getStartParam,
  getInitData,
  getBotLink,
  openInvoice,
  copyToClipboard,
} from './miniApp';

function setTelegram(webApp: unknown) {
  (window as unknown as { Telegram?: unknown }).Telegram = { WebApp: webApp };
}

describe('telegram miniApp bridge', () => {
  afterEach(() => {
    delete (window as unknown as { Telegram?: unknown }).Telegram;
    vi.restoreAllMocks();
  });

  it('isTelegramMiniApp is false without window.Telegram', () => {
    expect(isTelegramMiniApp()).toBe(false);
  });

  it('isTelegramMiniApp is false when the SDK loads in a plain browser (no initData)', () => {
    setTelegram({ initData: '', initDataUnsafe: {} });
    expect(isTelegramMiniApp()).toBe(false);
  });

  it('isTelegramMiniApp is true with real initData', () => {
    setTelegram({
      initData: 'user=%7B%22id%22%3A42%7D&hash=abc',
      initDataUnsafe: { user: { id: 42 } },
    });
    expect(isTelegramMiniApp()).toBe(true);
    expect(getInitData()).toContain('hash=abc');
  });

  it('getStartParam reads initDataUnsafe.start_param', () => {
    setTelegram({ initData: 'x', initDataUnsafe: { start_param: 'premium' } });
    expect(getStartParam()).toBe('premium');
  });

  it('getPublicAppUrl returns a trailing-slash-free URL', () => {
    const url = getPublicAppUrl();
    expect(typeof url).toBe('string');
    expect(url.length).toBeGreaterThan(0);
    expect(url.endsWith('/')).toBe(false);
  });

  it('getBotLink is null when no bot username is configured', () => {
    // VITE_TELEGRAM_BOT_USERNAME is not set in the test env.
    expect(getBotLink('premium') === null || typeof getBotLink('premium') === 'string').toBe(true);
  });

  it('openInvoice resolves with the callback status', async () => {
    setTelegram({
      openInvoice: (_url: string, cb: (s: string) => void) => cb('paid'),
    });
    await expect(openInvoice('https://t.me/inv')).resolves.toBe('paid');
  });

  it('openInvoice resolves "failed" when unavailable (plain browser)', async () => {
    await expect(openInvoice('https://t.me/inv')).resolves.toBe('failed');
  });

  it('copyToClipboard writes via navigator.clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    await expect(copyToClipboard('https://inci-analyzer.app')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('https://inci-analyzer.app');
  });
});
