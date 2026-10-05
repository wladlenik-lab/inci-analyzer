/**
 * tt() — miss-safe перевод из useTranslation (Task D / C4).
 *
 * t() возвращает САМ КЛЮЧ при промахе (truthy), поэтому идиома `t(k) || fallback`
 * никогда не срабатывает. tt() возвращает реальный перевод, если ключ есть, иначе
 * фолбэк (ru; en — для англоязычного UI). useTranslation — обычная функция (без
 * React-хуков внутри), поэтому тестируется напрямую.
 */
import { describe, it, expect } from 'vitest';
import { useTranslation } from './i18n';

const MISS = 'definitely.not.a.real.key.xyz';

describe('useTranslation.tt — miss-safe перевод', () => {
  it('t() при промахе возвращает сам ключ (почему `t(k) || fallback` мёртв)', () => {
    const { t } = useTranslation('ru');
    expect(t(MISS)).toBe(MISS); // truthy → `|| fallback` не сработал бы
  });

  it('tt() при существующем ключе возвращает реальный перевод, а не фолбэк', () => {
    const { t, tt } = useTranslation('ru');
    // 'common.search' гарантированно есть (i18n-key-coverage.test.ts)
    expect(tt('common.search', 'Фолбэк НЕ должен появиться')).toBe(t('common.search'));
    expect(tt('common.search', 'Фолбэк НЕ должен появиться')).not.toBe(
      'Фолбэк НЕ должен появиться',
    );
  });

  it('tt() при промахе → ru-фолбэк (для ru)', () => {
    const { tt } = useTranslation('ru');
    expect(tt(MISS, 'РУ фолбэк', 'EN fallback')).toBe('РУ фолбэк');
  });

  it('tt() при промахе → en-фолбэк (для en)', () => {
    const { tt } = useTranslation('en');
    expect(tt(MISS, 'РУ фолбэк', 'EN fallback')).toBe('EN fallback');
  });

  it('tt() при промахе и без en-аргумента → ru-фолбэк даже для en', () => {
    const { tt } = useTranslation('en');
    expect(tt(MISS, 'РУ фолбэк')).toBe('РУ фолбэк');
  });

  it('неизвестный язык падает обратно на ru (activeLang)', () => {
    const { tt, lang } = useTranslation('de' as never);
    expect(lang).toBe('ru');
    expect(tt(MISS, 'РУ фолбэк', 'EN fallback')).toBe('РУ фолбэк');
  });
});
