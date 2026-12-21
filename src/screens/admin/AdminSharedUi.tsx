import React from 'react';
import { AlertCircle } from 'lucide-react';
import { MIGRATION_FOR, type AdminTranslate, type SourceKey, type Sources } from './adminTypes';

export function SourceBanner({
  source,
  rpc,
  sources,
  t,
}: {
  source: SourceKey;
  rpc: string;
  sources: Sources;
  t: AdminTranslate;
}) {
  const state = sources[source];
  if (!state || state === 'ok') return null;
  const migration = MIGRATION_FOR[source];
  const text =
    state === 'missing'
      ? t('admin.sourceMissing') +
        (migration ? ` ${t('admin.sourceMigration', { migration })}` : '')
      : state === 'denied'
        ? t('admin.sourceDenied')
        : state === 'offline'
          ? t('admin.sourceOffline')
          : t('admin.sourceError');
  return (
    <div
      role="alert"
      data-testid={`admin-source-${source}`}
      className="border-status-danger/30 bg-status-danger-light text-status-danger flex gap-3 rounded-2xl border p-4"
    >
      <AlertCircle size={20} className="shrink-0" />
      <div className="min-w-0">
        <p className="text-[13px] leading-relaxed font-medium">{text}</p>
        <p className="text-text-tertiary mt-1 font-sans text-[11px] break-all">RPC: {rpc}</p>
      </div>
    </div>
  );
}

/** Карточка счётчика: значение и, если нужно, честная подпись к нему. */
export function StatCard({
  icon,
  label,
  value,
  note,
  id,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  note?: string;
  id?: string;
}) {
  return (
    <div className="bg-surface border-border-light rounded-2xl border p-4 shadow-xs">
      <div className="mb-2 flex items-center gap-2">
        {icon}
        <span className="text-text-tertiary text-[11px] font-medium tracking-wide uppercase">
          {label}
        </span>
      </div>
      <div
        className="text-text-primary text-[24px] font-bold"
        data-testid={id ? `admin-stat-${id}` : undefined}
      >
        {value}
      </div>
      {note && <div className="text-text-tertiary mt-1 font-sans text-[10px]">{note}</div>}
    </div>
  );
}
