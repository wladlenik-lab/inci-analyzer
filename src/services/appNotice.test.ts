import { beforeEach, describe, expect, it, vi } from 'vitest';

const remote = vi.hoisted(() => ({ data: [] as object[], error: null as object | null }));
vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: { from: () => ({ select: () => ({ limit: async () => remote }) }) },
}));

import {
  closeNotice,
  fetchNotice,
  isNoticeLink,
  shouldShowNotice,
  type AppNotice,
} from './appNotice';

const notice: AppNotice = {
  textRu: 'Обновили каталог',
  textEn: '',
  link: '/tops',
  active: true,
  endsAt: null,
  updatedAt: '2027-01-02T10:00:00Z',
};

describe('объявление', () => {
  beforeEach(() => {
    localStorage.clear();
    remote.data = [];
    remote.error = null;
  });

  it('ссылка — только раздел приложения или https', () => {
    expect(['', '/tops', 'https://t.me/inci'].every(isNoticeLink)).toBe(true);
    expect(
      ['javascript:alert(1)', '//evil.example', '/\\evil.example', 'http://a.b'].some(isNoticeLink),
    ).toBe(false);
  });

  it('чужая ссылка из базы отбрасывается, текст остаётся', async () => {
    remote.data = [
      { text_ru: 'Текст', link: 'javascript:alert(1)', active: true, updated_at: 'x' },
    ];
    expect(await fetchNotice()).toMatchObject({ textRu: 'Текст', link: '' });
  });

  it('выключенное, просроченное и пустое не показываем', () => {
    expect(shouldShowNotice(notice)).toBe(true);
    expect(shouldShowNotice(null)).toBe(false);
    expect(shouldShowNotice({ ...notice, active: false })).toBe(false);
    expect(shouldShowNotice({ ...notice, textRu: '  ' })).toBe(false);
    expect(shouldShowNotice({ ...notice, endsAt: '2020-01-01T00:00:00Z' })).toBe(false);
  });

  it('закрытое не возвращается, пока его не изменят', () => {
    closeNotice(notice);
    expect(shouldShowNotice(notice)).toBe(false);
    expect(shouldShowNotice({ ...notice, updatedAt: '2027-01-03T10:00:00Z' })).toBe(true);
  });

  it('нет таблицы — нет объявления', async () => {
    remote.error = { code: '42P01' };
    expect(await fetchNotice()).toBeNull();
  });
});
