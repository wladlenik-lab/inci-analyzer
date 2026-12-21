/**
 * APP-01: модуль supabase.ts обязан вычисляться в браузере БЕЗ .env.
 *
 * В браузере нет `process`; прежний код читал process.env.VITE_SUPABASE_URL
 * без guard и падал с ReferenceError до монтирования React (белый экран).
 * Юнит-тесты в Node этого не видели — там process существует. Резолвер
 * конфигурации выделен в чистую функцию и проверяется с ОБОИМИ окружениями
 * undefined (глобальный process стабить нельзя — ломается RPC самого Vitest).
 */
import { describe, it, expect } from 'vitest';
import { resolveSupabaseEnv, supabase } from './supabase';

describe('resolveSupabaseEnv — browser boot without .env (APP-01)', () => {
  it('без Vite- и Node-окружения не бросает ReferenceError (пустой результат)', () => {
    expect(() => resolveSupabaseEnv(undefined, undefined)).not.toThrow();
    expect(resolveSupabaseEnv(undefined, undefined)).toEqual({
      url: undefined,
      anonKey: undefined,
    });
  });

  it('браузер без .env: пустые VITE_-значения не дают конфиг', () => {
    const resolved = resolveSupabaseEnv(
      { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
      undefined,
    );
    expect(resolved.url).toBeFalsy();
    expect(resolved.anonKey).toBeFalsy();
  });

  it('Node-путь через process.env продолжает работать', () => {
    const resolved = resolveSupabaseEnv(undefined, {
      VITE_SUPABASE_URL: 'https://node-path.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'node-anon-key',
    });
    expect(resolved.url).toBe('https://node-path.supabase.co');
    expect(resolved.anonKey).toBe('node-anon-key');
  });

  it('VITE_ имеет приоритет над process.env', () => {
    const resolved = resolveSupabaseEnv(
      { VITE_SUPABASE_URL: 'https://vite.supabase.co', VITE_SUPABASE_ANON_KEY: 'vite-key' },
      { VITE_SUPABASE_URL: 'https://node.supabase.co', VITE_SUPABASE_ANON_KEY: 'node-key' },
    );
    expect(resolved.url).toBe('https://vite.supabase.co');
    expect(resolved.anonKey).toBe('vite-key');
  });

  it('модуль создаёт клиент даже без конфигурации (placeholder, не краш)', () => {
    expect(supabase).toBeDefined();
    expect(typeof supabase.auth.getSession).toBe('function');
  });
});
