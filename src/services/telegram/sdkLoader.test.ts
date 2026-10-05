/**
 * sdkLoader.test.ts — Telegram Mini App SDK грузится только внутри Telegram.
 *
 * Регрессия, которую держат эти тесты: тег в index.html делал запрос к
 * telegram.org на КАЖДОЙ загрузке (обычный браузер, офлайн-PWA), и пока хост
 * был недоступен, событие `load` не наступало десятки секунд — e2e падал по
 * таймауту навигации, а пользователь видел белый экран.
 */
import '@testing-library/jest-dom';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  isTelegramContext,
  loadTelegramSdk,
  TG_SDK_EVENT,
  _resetTelegramSdkForTests,
} from './sdkLoader';

const SDK_URL = 'https://telegram.org/js/telegram-web-app.js';

function sdkScripts(): HTMLScriptElement[] {
  return [...document.querySelectorAll<HTMLScriptElement>(`script[src="${SDK_URL}"]`)];
}

function setUserAgent(value: string): void {
  Object.defineProperty(navigator, 'userAgent', { value, configurable: true });
}

function setReferrer(value: string): void {
  Object.defineProperty(document, 'referrer', { value, configurable: true });
}

describe('loadTelegramSdk', () => {
  beforeEach(() => {
    _resetTelegramSdkForTests();
    localStorage.clear();
    sdkScripts().forEach((s) => s.remove());
    setUserAgent('Mozilla/5.0 (X11; Linux x86_64) Chrome/126.0 Safari/537.36');
    setReferrer('');
    window.location.hash = '';
    delete (window as { Telegram?: unknown }).Telegram;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    window.location.hash = '';
  });

  it('не делает запрос к telegram.org в обычном браузере', () => {
    expect(isTelegramContext()).toBe(false);
    expect(loadTelegramSdk()).toBe(false);
    expect(sdkScripts()).toHaveLength(0);
  });

  it('инжектит SDK по хэшу запуска Mini App', () => {
    window.location.hash = '#tgWebAppData=abc&tgWebAppVersion=7.10';
    expect(loadTelegramSdk()).toBe(true);
    expect(sdkScripts()).toHaveLength(1);
    expect(sdkScripts()[0].async).toBe(true);
  });

  it('инжектит SDK по User-Agent клиента Telegram', () => {
    setUserAgent('Mozilla/5.0 (iPhone) AppleWebKit/605.1 TelegramWebApp/7.10');
    expect(loadTelegramSdk()).toBe(true);
    expect(sdkScripts()).toHaveLength(1);
  });

  it('инжектит SDK по сохранённому признаку — перезагрузка внутри Mini App теряет хэш', () => {
    localStorage.setItem('inci_tg_ctx', '1');
    expect(isTelegramContext()).toBe(true);
    expect(loadTelegramSdk()).toBe(true);
    expect(sdkScripts()).toHaveLength(1);
  });

  it('запоминает признак Telegram для следующих загрузок', () => {
    window.location.hash = '#tgWebAppVersion=7.10';
    loadTelegramSdk();
    expect(localStorage.getItem('inci_tg_ctx')).toBe('1');
  });

  it('не добавляет второй скрипт при повторном вызове', () => {
    window.location.hash = '#tgWebAppData=abc';
    loadTelegramSdk();
    loadTelegramSdk();
    expect(sdkScripts()).toHaveLength(1);
  });

  it('сообщает о прибытии SDK и об ошибке загрузки одним событием', () => {
    window.location.hash = '#tgWebAppData=abc';
    const spy = vi.fn();
    window.addEventListener(TG_SDK_EVENT, spy);
    loadTelegramSdk();

    const script = sdkScripts()[0];
    script.onload?.(new Event('load'));
    expect(spy).toHaveBeenCalledTimes(1);

    // Ошибка загрузки не должна оставлять подписчиков в ожидании навсегда.
    _resetTelegramSdkForTests();
    script.onerror?.(new Event('error'));
    expect(spy).toHaveBeenCalledTimes(2);
    window.removeEventListener(TG_SDK_EVENT, spy);
  });
});
