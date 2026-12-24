import React from 'react';
import { clsx } from 'clsx';

export type BadgeTone = 'neutral' | 'good' | 'warning' | 'danger' | 'primary';

const BADGE_TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-badge-neutral-bg text-badge-neutral-text border-badge-neutral-border',
  good: 'bg-status-good-light text-status-good border-status-good-border/70',
  warning: 'bg-status-warning-light text-status-warning border-status-warning-border/70',
  danger: 'bg-status-danger-light text-status-danger border-status-danger-border/70',
  primary: 'bg-primary-soft text-primary border-primary/25',
};

/**
 * Level-1 flat card surface (`bg-surface` + hairline `border-border-light`).
 * Avoids heavy nested box-shadows; pair with `divide-y divide-border-light`
 * inside instead of wrapping child rows in secondary bordered cards.
 */
export function SurfaceCard({
  children,
  className,
  padded = true,
  subtle = false,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & {
  padded?: boolean;
  subtle?: boolean;
}) {
  return (
    <div
      className={clsx(
        'border-border-light rounded-2xl border',
        subtle ? 'bg-surface-subtle' : 'bg-surface',
        padded && 'p-4',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

/**
 * Color-disciplined badge:
 * - `neutral` (default): metadata (category, brand country, volume, product form)
 * - `good` / `warning` / `danger`: strictly safety, conflict, or active verdicts
 * - `primary`: interactive selection or brand accent
 */
export function SemanticBadge({
  children,
  tone = 'neutral',
  numeric = false,
  className,
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  numeric?: boolean;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-sans text-[11px] leading-tight font-medium',
        BADGE_TONE_CLASSES[tone],
        numeric && 'metric-value font-semibold',
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Clean UI section heading with optional right-aligned link/action. */
export function SectionHeader({
  title,
  action,
  className,
}: {
  title: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx('flex items-center justify-between gap-2', className)}>
      <h3 className="text-text-tertiary font-sans text-[11px] font-semibold tracking-[0.07em] uppercase">
        {title}
      </h3>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/** Crisp tabular-nums score / index pill (e.g. `8.4/10`, `INCI 88`). */
export function MetricPill({
  value,
  label,
  tone = 'neutral',
  className,
}: {
  value: React.ReactNode;
  label?: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        'metric-value inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-sans text-[12px] font-bold',
        BADGE_TONE_CLASSES[tone],
        className,
      )}
    >
      {label ? <span className="font-medium opacity-80">{label}</span> : null}
      <span>{value}</span>
    </span>
  );
}
