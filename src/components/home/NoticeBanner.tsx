import { useEffect, useState } from 'react';
import { ArrowRight, Megaphone, X } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useTranslation } from '../../i18n';
import {
  closeNotice,
  fetchNotice,
  shouldShowNotice,
  type AppNotice,
} from '../../services/appNotice';
import { openLink } from '../../services/telegram';
import { useAppStore } from '../../store';

export function NoticeCard({
  text,
  action,
  onAction,
  onClose,
  closeLabel,
}: {
  text: string;
  action?: string;
  onAction?: () => void;
  onClose?: () => void;
  closeLabel?: string;
}) {
  return (
    <section
      data-testid="app-notice"
      className="bg-tile-peach text-text-primary flex items-start gap-3 rounded-3xl py-3 pr-2 pl-4"
    >
      <Megaphone size={20} className="text-primary mt-2.5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 py-2">
        <p className="text-[14px] leading-snug wrap-break-word whitespace-pre-line">{text}</p>
        {action && (
          <button
            type="button"
            onClick={onAction}
            className="text-primary -mb-2 flex min-h-10 items-center gap-1 text-[14px] font-semibold"
          >
            {action} <ArrowRight size={16} aria-hidden />
          </button>
        )}
      </div>
      {onClose && (
        <button
          type="button"
          aria-label={closeLabel}
          onClick={onClose}
          className="text-text-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
        >
          <X size={18} aria-hidden />
        </button>
      )}
    </section>
  );
}

/** Объявление администратора. Закрытое не возвращается, пока его не изменят. */
export function NoticeBanner() {
  const language = useAppStore((s) => s.profile.language);
  const { t } = useTranslation(language);
  const navigate = useNavigate();
  const [notice, setNotice] = useState<AppNotice | null>(null);
  useEffect(() => {
    let alive = true;
    void fetchNotice().then((loaded) => alive && shouldShowNotice(loaded) && setNotice(loaded));
    return () => {
      alive = false;
    };
  }, []);
  if (!notice) return null;
  const { link } = notice;
  return (
    <NoticeCard
      text={language === 'en' && notice.textEn.trim() ? notice.textEn : notice.textRu}
      action={link ? String(t('notice.more')) : undefined}
      onAction={() => (link.startsWith('/') ? navigate(link) : openLink(link))}
      closeLabel={String(t('common.close'))}
      onClose={() => {
        closeNotice(notice);
        setNotice(null);
      }}
    />
  );
}
