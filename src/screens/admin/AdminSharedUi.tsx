import React from 'react';
import { AlertCircle, Search } from 'lucide-react';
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

/** Число обзора. С `onClick` ведёт в раздел, где это число можно разобрать. */
export function StatCard({
  icon,
  label,
  value,
  note,
  id,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | null;
  note?: string;
  id?: string;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="text-text-tertiary flex items-center gap-1.5 text-[12px] font-medium">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <span
        className="text-text-primary mt-1 block text-[26px] leading-none font-bold tabular-nums"
        data-testid={id ? `admin-stat-${id}` : undefined}
      >
        {/* null — сервер этого не знает, а не «ноль событий». */}
        {value === null ? '—' : value.toLocaleString('ru-RU')}
      </span>
      {note && <span className="text-text-tertiary mt-1.5 block text-[12px]">{note}</span>}
    </>
  );
  const box =
    'bg-surface border-border-light flex flex-col justify-start rounded-2xl border p-3.5 text-left';
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={`${box} hover:border-primary/40 transition-colors`}
    >
      {body}
    </button>
  ) : (
    <div className={box}>{body}</div>
  );
}

export function SearchField({
  value,
  onChange,
  label,
  testId,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  testId?: string;
}) {
  return (
    <label className="relative block">
      <Search
        size={16}
        className="text-text-tertiary pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={label}
        aria-label={label}
        data-testid={testId}
        className="bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary h-11 w-full rounded-xl border pr-4 pl-10 text-[16px] focus:outline-none sm:text-[14px]"
      />
    </label>
  );
}

export function FilterChips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ id: T; label: string }>;
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none]">
      {options.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`min-h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold transition-colors ${
            value === id
              ? 'bg-primary border-primary text-text-on-primary'
              : 'bg-surface border-border-main text-text-secondary'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
