import { describe, it, expect } from 'vitest';
import { AUTH_ERROR_KEYS, classifyAuthError, authServerHint } from './authErrors';

/**
 * Классификатор ошибок Supabase Auth. Тест держит РЕАЛЬНЫЕ строки GoTrue:
 * проклик 15.10.2026 показал, что и лимит отправки писем (429), и занятая
 * почта, и неверный пароль сваливались в один безликий тост.
 */
describe('classifyAuthError', () => {
  it('узнаёт лимит отправки писем (429 over_email_send_rate_limit)', () => {
    expect(
      classifyAuthError({
        code: 429,
        error_code: 'over_email_send_rate_limit',
        message: 'email rate limit exceeded',
      }),
    ).toBe('rateLimited');
  });

  it('узнаёт занятую почту', () => {
    expect(classifyAuthError({ message: 'User already registered' })).toBe('emailTaken');
  });

  it('узнаёт неподтверждённый адрес', () => {
    expect(classifyAuthError({ message: 'Email not confirmed' })).toBe('emailNotConfirmed');
  });

  it('узнаёт неверные учётные данные', () => {
    expect(classifyAuthError({ message: 'Invalid login credentials' })).toBe('invalidCredentials');
  });

  it('узнаёт отсутствие сети', () => {
    expect(classifyAuthError(new TypeError('Failed to fetch'))).toBe('offline');
  });

  it('узнаёт слабый пароль и 5xx', () => {
    expect(classifyAuthError({ message: 'Password should be at least 6 characters' })).toBe(
      'weakPassword',
    );
    expect(classifyAuthError({ status: 503, message: 'Service Unavailable' })).toBe('server');
  });

  it('не падает на пустом входе и не выдумывает класс', () => {
    expect(classifyAuthError(null)).toBe('unknown');
    expect(classifyAuthError(new Error('что-то непонятное'))).toBe('unknown');
  });

  it('каждому классу есть перевод — иначе UI покажет сырой ключ', () => {
    for (const [kind, key] of Object.entries(AUTH_ERROR_KEYS)) {
      expect(key, kind).toMatch(/^auth\.err[A-Z]/);
    }
  });
});

describe('authServerHint', () => {
  it('показывает человеческое сообщение сервера', () => {
    expect(authServerHint({ message: 'Password should be at least 8 characters' })).toBe(
      'Password should be at least 8 characters',
    );
  });

  it('не тащит в UI технические строки', () => {
    expect(authServerHint({ message: 'Failed to fetch' })).toBeNull();
    expect(authServerHint(null)).toBeNull();
  });

  it('обрезает длинные сообщения', () => {
    const hint = authServerHint({ message: 'x'.repeat(300) });
    expect(hint?.length).toBeLessThanOrEqual(118);
  });
});
