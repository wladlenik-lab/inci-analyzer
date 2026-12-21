import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { clsx } from 'clsx';
import { useAppStore } from '../../store';
import { useShallow } from 'zustand/react/shallow';
import { useTranslation } from '../../i18n';
import { useDialogA11y } from '../../hooks';
import { reportProductIssue, type IssueReason } from '../../services/productQueueService';

const REASONS: IssueReason[] = [
  'wrong_inci',
  'wrong_category',
  'wrong_ingredient',
  'outdated_formula',
  'other',
];

export interface ReportIssueButtonProps {
  targetType: 'formula' | 'catalog';
  label: string;
  brand?: string;
  testId?: string;
  className?: string;
}

export function ReportIssueButton({
  targetType,
  label,
  brand,
  testId = 'report-issue-trigger',
  className,
}: ReportIssueButtonProps) {
  const { profile, isAuthenticated, addToast } = useAppStore(
    useShallow((s) => ({
      profile: s.profile,
      isAuthenticated: s.isAuthenticated,
      addToast: s.addToast,
    })),
  );
  const { t } = useTranslation(profile.language);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<IssueReason>('wrong_inci');
  const [details, setDetails] = useState('');

  const dialogRef = useDialogA11y<HTMLDivElement>(open, () => setOpen(false));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = reportProductIssue({
      targetType,
      label,
      brand,
      reason,
      details: details.trim() || undefined,
      isAuthenticated,
    });

    if (res.ok) {
      addToast(String(t('reportIssue.sent')), 'success');
      setDetails('');
      setOpen(false);
    } else if (res.rateLimited) {
      addToast(
        String(
          t(res.reason === 'duplicate' ? 'reportIssue.duplicateCooldown' : 'reportIssue.rateLimit'),
        ),
        'warning',
      );
    } else {
      addToast(String(t('reportIssue.error')), 'error');
    }
  };

  return (
    <>
      <button
        type="button"
        data-testid={testId}
        onClick={() => setOpen(true)}
        className={clsx(
          'text-text-tertiary hover:text-text-secondary inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 font-sans text-[12px] font-medium transition-colors active:scale-95',
          className,
        )}
      >
        <Flag size={13} aria-hidden />
        {t('reportIssue.trigger')}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[140] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={() => setOpen(false)}
          data-testid="report-issue-backdrop"
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-issue-title"
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            data-testid="report-issue-modal"
            className="bg-surface border-border-main w-full max-w-md rounded-t-3xl border p-5 shadow-2xl outline-none sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="report-issue-title"
                  className="text-text-primary font-serif text-[18px] font-bold"
                >
                  {t('reportIssue.title')}
                </h2>
                <p className="text-text-secondary mt-0.5 line-clamp-1 font-sans text-[12px]">
                  {label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={String(t('common.close'))}
                className="bg-surface-secondary text-text-secondary flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <div className="flex flex-wrap gap-1.5" role="radiogroup">
                {REASONS.map((r) => {
                  const selected = reason === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      data-testid={`report-issue-reason-${r}`}
                      onClick={() => setReason(r)}
                      className={clsx(
                        'min-h-9 rounded-full border px-3 py-1.5 font-sans text-[12px] font-medium transition-colors',
                        selected
                          ? 'border-primary bg-primary-soft text-primary font-semibold'
                          : 'border-border-light bg-surface-secondary text-text-secondary',
                      )}
                    >
                      {t(`reportIssue.reasons.${r}`)}
                    </button>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="report-issue-details"
                  className="text-text-secondary mb-1 block font-sans text-[11px] font-medium"
                >
                  {t('reportIssue.detailsLabel')}
                </label>
                <input
                  id="report-issue-details"
                  data-testid="report-issue-details"
                  type="text"
                  maxLength={140}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder={String(t('reportIssue.detailsPlaceholder'))}
                  className="border-border-main bg-background text-text-primary placeholder:text-text-tertiary focus:border-primary w-full rounded-xl border px-3 py-2.5 font-sans text-[13px] outline-none"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="border-border-main text-text-secondary h-11 flex-1 rounded-xl border font-sans text-[13px] font-medium"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  data-testid="report-issue-submit"
                  className="bg-primary text-text-on-primary h-11 flex-1 rounded-xl font-sans text-[13px] font-semibold active:scale-95"
                >
                  {t('reportIssue.submit')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
