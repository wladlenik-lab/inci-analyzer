import { useEffect, useState } from 'react';
import { NoticeCard } from '../../components/home/NoticeBanner';
import { PrimaryButton } from '../../components/ui';
import { fetchNotice, isNoticeLink, saveNotice, type AppNotice } from '../../services/appNotice';
import type { AdminTranslate } from './adminTypes';

const EMPTY: AppNotice = {
  textRu: '',
  textEn: '',
  link: '',
  active: false,
  endsAt: null,
  updatedAt: '',
};
const field =
  'bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary w-full rounded-xl border px-3.5 py-3 text-[16px] focus:outline-none sm:text-[15px]';
const MAX = 240;

/** Дата поля ввода ↔ конец этого дня по времени администратора. */
const toDay = (iso: string | null) => {
  if (!iso) return '';
  const date = new Date(iso);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
};
const toIso = (day: string) => (day ? new Date(`${day}T23:59:59`).toISOString() : null);

/** Одно объявление на главном экране: написать, посмотреть, включить. */
export function AdminNoticeTab({
  t,
  addToast,
}: {
  t: AdminTranslate;
  addToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [notice, setNotice] = useState<AppNotice>(EMPTY);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let alive = true;
    void fetchNotice().then((loaded) => {
      if (!alive) return;
      if (loaded) setNotice(loaded);
      setBusy(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const set = (patch: Partial<AppNotice>) => setNotice((prev) => ({ ...prev, ...patch }));
  const linkOk = isNoticeLink(notice.link.trim());
  const ready = notice.textRu.trim().length >= 3 && linkOk;

  const save = async (active: boolean) => {
    setBusy(true);
    const ok = await saveNotice({ ...notice, active }).catch(() => false);
    setBusy(false);
    if (ok) set({ active });
    addToast(
      t(ok ? (active ? 'admin.noticeOn' : 'admin.noticeOff') : 'admin.saveFailed'),
      ok ? 'success' : 'error',
    );
  };

  return (
    <form
      className="grid items-start gap-5 lg:grid-cols-2"
      data-testid="admin-notice-tab"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) void save(true);
      }}
    >
      <div className="space-y-4">
        <p className="text-text-secondary text-[14px] leading-relaxed">{t('admin.noticeHint')}</p>
        {(['textRu', 'textEn'] as const).map((key) => (
          <label key={key} className="block">
            <span className="text-text-secondary mb-1.5 flex justify-between text-[13px] font-semibold">
              {t(`admin.notice_${key}`)}
              <span className="text-text-tertiary font-normal tabular-nums">
                {notice[key].length} / {MAX}
              </span>
            </span>
            <textarea
              rows={3}
              maxLength={MAX}
              value={notice[key]}
              data-testid={`admin-notice-${key}`}
              onChange={(event) => set({ [key]: event.target.value })}
              className={field}
            />
          </label>
        ))}
        <label className="block">
          <span className="text-text-secondary mb-1.5 block text-[13px] font-semibold">
            {t('admin.noticeLink')}
          </span>
          <input
            value={notice.link}
            maxLength={300}
            placeholder="/tops"
            aria-invalid={!linkOk}
            onChange={(event) => set({ link: event.target.value })}
            className={field}
          />
          <span
            className={`mt-1 block text-[12px] ${linkOk ? 'text-text-tertiary' : 'text-status-danger'}`}
          >
            {t('admin.noticeLinkHint')}
          </span>
        </label>
        <label className="block">
          <span className="text-text-secondary mb-1.5 block text-[13px] font-semibold">
            {t('admin.noticeEnds')}
          </span>
          <input
            type="date"
            value={toDay(notice.endsAt)}
            onChange={(event) => set({ endsAt: toIso(event.target.value) })}
            className={field}
          />
        </label>
      </div>

      <div className="space-y-4">
        <div className="bg-background border-border-light rounded-3xl border p-4">
          <p className="text-text-tertiary mb-3 text-[12px] font-semibold">
            {t(notice.active ? 'admin.noticeLive' : 'admin.noticePreview')}
          </p>
          <NoticeCard
            text={notice.textRu || t('admin.noticeEmpty')}
            action={notice.link ? t('notice.more') : undefined}
          />
        </div>
        <PrimaryButton type="submit" disabled={busy || !ready}>
          {t(notice.active ? 'admin.noticeUpdate' : 'admin.noticeEnable')}
        </PrimaryButton>
        {notice.active && (
          <PrimaryButton tone="soft" disabled={busy} onClick={() => void save(false)}>
            {t('admin.noticeDisable')}
          </PrimaryButton>
        )}
      </div>
    </form>
  );
}
