import React from 'react';
import { Activity, Bug } from 'lucide-react';
import type { AdminTranslate, ErrorGroup, Sources } from './adminTypes';
import { SourceBanner } from './AdminSharedUi';

interface AdminErrorsTabProps {
  sources: Sources;
  errorGroups: ErrorGroup[];
  formatDate: (iso: string) => string;
  onPurgeOldErrors: () => void;
  t: AdminTranslate;
}

export function AdminErrorsTab({
  sources,
  errorGroups,
  formatDate,
  onPurgeOldErrors,
  t,
}: AdminErrorsTabProps) {
  return (
    <div className="space-y-4">
      <SourceBanner source="errors" rpc="admin_list_error_logs" sources={sources} t={t} />
      <div className="bg-primary/5 border-primary/10 flex gap-3 rounded-2xl border p-4">
        <Bug size={20} className="text-primary shrink-0" />
        <p className="text-text-secondary text-[13px] leading-relaxed">{t('admin.errorsHint')}</p>
      </div>

      <div className="bg-surface border-border-light overflow-hidden rounded-2xl border shadow-xs">
        <div className="border-border-light bg-surface-secondary/50 flex items-center gap-2 border-b px-4 py-3">
          <Activity size={16} className="text-primary" />
          <span className="text-text-primary text-[13px] font-bold">{t('admin.errorsTitle')}</span>
          <span className="text-text-tertiary text-[11px]">({errorGroups.length})</span>
          {errorGroups.length > 0 && (
            <button
              type="button"
              onClick={onPurgeOldErrors}
              className="border-border-main text-text-tertiary hover:text-status-danger ml-auto rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors"
            >
              {t('admin.errorsPurge')}
            </button>
          )}
        </div>
        <div className="divide-border-light divide-y">
          {errorGroups.length === 0 ? (
            <div className="text-text-tertiary px-4 py-8 text-center text-[13px]">
              {sources.errors && sources.errors !== 'ok'
                ? t('admin.errorsUnavailable')
                : t('admin.errorsEmpty')}
            </div>
          ) : (
            errorGroups.map((g) => (
              <div key={g.fingerprint} className="p-4">
                <div className="text-text-primary text-[13px] leading-snug font-medium">
                  {g.message}
                </div>
                <div className="text-text-tertiary mt-1 text-[11px]">
                  {t('admin.errorsSeen', { count: g.occurrences, users: g.distinct_users })}
                  {g.last_seen ? ` · ${formatDate(g.last_seen)}` : ''}
                </div>
                {g.sample_url && (
                  <div className="text-text-tertiary mt-0.5 truncate text-[10px]">
                    {g.sample_url}
                  </div>
                )}
                {g.sample_stack && (
                  <details className="mt-2">
                    <summary className="text-text-tertiary cursor-pointer text-[11px]">
                      stack
                    </summary>
                    <pre className="bg-surface-secondary text-text-secondary mt-1 max-h-40 overflow-auto rounded-lg p-2 text-[10px] break-all whitespace-pre-wrap">
                      {g.sample_stack}
                    </pre>
                  </details>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
