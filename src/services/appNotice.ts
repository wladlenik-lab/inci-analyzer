/** Объявление на главном экране. Одна строка в базе, правит её администратор. */
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface AppNotice {
  textRu: string;
  textEn: string;
  /** Раздел приложения («/tops») или https-адрес. */
  link: string;
  active: boolean;
  /** ISO или null — бессрочно. */
  endsAt: string | null;
  /** По нему узнаём, что закрытое объявление сменилось новым. */
  updatedAt: string;
}

const CLOSED_KEY = 'inci-notice-closed';

/** Те же правила, что и в базе: `javascript:` и чужая схема сюда не пройдут. */
export const isNoticeLink = (link: string): boolean =>
  link === '' || /^\/[^/\\]/.test(link) || /^https:\/\/[^/\\]/.test(link);

export async function fetchNotice(): Promise<AppNotice | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase
      .from('app_notice')
      .select('text_ru, text_en, link, active, ends_at, updated_at')
      .limit(1);
    const row = error ? null : data?.[0];
    if (!row) return null;
    const link = String(row.link ?? '');
    return {
      textRu: String(row.text_ru ?? ''),
      textEn: String(row.text_en ?? ''),
      link: isNoticeLink(link) ? link : '',
      active: row.active === true,
      endsAt: row.ends_at ? String(row.ends_at) : null,
      updatedAt: String(row.updated_at ?? ''),
    };
  } catch {
    return null;
  }
}

/** Действует ли объявление сейчас и не закрыл ли его человек. */
export function shouldShowNotice(notice: AppNotice | null, now = Date.now()): notice is AppNotice {
  if (!notice?.active || !notice.textRu.trim()) return false;
  if (notice.endsAt && new Date(notice.endsAt).getTime() <= now) return false;
  try {
    return localStorage.getItem(CLOSED_KEY) !== notice.updatedAt;
  } catch {
    return true;
  }
}

export function closeNotice(notice: AppNotice): void {
  try {
    localStorage.setItem(CLOSED_KEY, notice.updatedAt);
  } catch {
    /* не запомнили — покажем ещё раз */
  }
}

export async function saveNotice(notice: Omit<AppNotice, 'updatedAt'>): Promise<boolean> {
  const { error } = await supabase.from('app_notice').upsert({
    id: 1,
    text_ru: notice.textRu.trim(),
    text_en: notice.textEn.trim(),
    link: notice.link.trim(),
    active: notice.active,
    ends_at: notice.endsAt,
  });
  return !error;
}
