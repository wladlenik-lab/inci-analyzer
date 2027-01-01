/**
 * Детали, из которых собраны «Уход», «Подбор», «Топы» и «Профиль». Один заголовок,
 * один переключатель, одна строка со стрелкой: разделы отличаются содержанием, а не видом.
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Heart,
  TriangleAlert,
  X,
  type LucideIcon,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { useBackHandler } from '../../hooks/useBackHandler';
import type { ProductGlance } from '../../services/productGlance';
import { getNarrativeBand } from '../../services/narrative/bands';
import { ProductImage } from '../match/ProductImage';

/**
 * Единственная кнопка «назад»: всегда слева вверху, всегда одного вида. Пока она
 * на экране, то же самое делает и системная «назад» в Telegram.
 */
export function BackButton({
  onClick,
  label,
  className,
  ...rest
}: { onClick: () => void; label?: string } & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onClick'
>) {
  const { t } = useTranslation(useAppStore((s) => s.profile?.language));
  useBackHandler(true, onClick);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label ?? String(t('common.back'))}
      className={clsx(
        'text-text-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
        className,
      )}
      {...rest}
    >
      <ChevronLeft size={24} aria-hidden />
    </button>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  actions,
  children,
  onBack,
  backLabel,
  backTestId,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  /** Вложенный экран: слева появляется «назад», заголовок становится меньше. */
  onBack?: () => void;
  backLabel?: string;
  backTestId?: string;
}) {
  return (
    <header className="pt-safe-5 mx-auto w-full max-w-5xl shrink-0 px-5 pb-3">
      <div className="flex items-start justify-between gap-3">
        {onBack && (
          <BackButton
            onClick={onBack}
            label={backLabel}
            data-testid={backTestId}
            className="-mr-2 -ml-3"
          />
        )}
        <div className={clsx('min-w-0 flex-1', onBack && 'self-center')}>
          <h1
            className={clsx(
              'text-text-primary font-serif leading-[1.15] font-bold',
              onBack ? 'text-[24px]' : 'text-[30px]',
            )}
          >
            {title}
          </h1>
          {subtitle && <div className="text-text-secondary mt-1 text-[14px]">{subtitle}</div>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

export function IconButton({
  icon: Icon,
  label,
  solid = false,
  badge,
  className,
  ...rest
}: {
  icon: LucideIcon;
  label: string;
  solid?: boolean;
  badge?: number;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={clsx(
        'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border',
        solid
          ? 'bg-primary border-primary text-text-on-primary'
          : 'bg-surface border-border-main text-text-primary',
        className,
      )}
      {...rest}
    >
      <Icon size={20} aria-hidden />
      {!!badge && (
        <span className="bg-primary text-text-on-primary absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold">
          {badge}
        </span>
      )}
    </button>
  );
}

export interface SegmentOption<T extends string> {
  id: T;
  label: string;
  count?: number;
  icon?: LucideIcon;
  testId?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  accent = 'primary',
  className,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  /** Вечер красит переключатель в свой цвет. */
  accent?: 'primary' | 'evening' | 'morning';
  className?: string;
}) {
  const active = {
    primary: 'bg-primary text-text-on-primary',
    evening: 'bg-evening text-text-on-primary',
    morning: 'bg-morning text-text-on-primary',
  }[accent];
  return (
    <div
      role="tablist"
      aria-label={label}
      className={clsx(
        'bg-surface border-border-main flex gap-1 rounded-full border p-1',
        className,
      )}
    >
      {options.map(({ id, label: text, count, icon: Icon, testId }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={value === id}
          data-testid={testId}
          onClick={() => onChange(id)}
          className={clsx(
            'flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2 text-[14px] font-semibold',
            value === id ? active : 'text-text-secondary',
          )}
        >
          {Icon && <Icon size={16} aria-hidden className="shrink-0" />}
          <span className="truncate">{text}</span>
          {!!count && <span className="metric-value font-normal opacity-75">{count}</span>}
        </button>
      ))}
    </div>
  );
}

export function SectionTitle({
  children,
  action,
  onAction,
  hint,
  testId,
}: {
  children: ReactNode;
  action?: string;
  onAction?: () => void;
  hint?: string;
  testId?: string;
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-text-primary font-serif text-[21px] leading-tight font-bold">
          {children}
        </h2>
        {hint && <p className="text-text-secondary mt-0.5 text-[13px] leading-snug">{hint}</p>}
      </div>
      {action && (
        <button
          type="button"
          onClick={onAction}
          data-testid={testId}
          className="text-primary -my-2 min-h-11 shrink-0 text-[14px] font-semibold"
        >
          {action}
        </button>
      )}
    </div>
  );
}

/** Группа строк-ссылок: иконка, название, значение, стрелка. */
export const RowGroup = ({ children, testId }: { children: ReactNode; testId?: string }) => (
  <div
    data-testid={testId}
    className="bg-surface border-border-main divide-border-light divide-y overflow-hidden rounded-3xl border"
  >
    {children}
  </div>
);

export function Row({
  icon: Icon,
  title,
  value,
  hint,
  onClick,
  testId,
  danger = false,
  trailing,
}: {
  icon?: LucideIcon;
  title: string;
  value?: string;
  hint?: string;
  onClick?: () => void;
  testId?: string;
  danger?: boolean;
  trailing?: ReactNode;
}) {
  const body = (
    <>
      {Icon && (
        <Icon
          size={20}
          aria-hidden
          className={clsx('shrink-0', danger ? 'text-status-danger' : 'text-primary')}
        />
      )}
      {/* Не помещаются рядом — ответ уходит под вопрос, а не налезает на него. */}
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
        <span className="min-w-0">
          <span
            className={clsx(
              'block text-[15px] font-medium',
              danger ? 'text-status-danger' : 'text-text-primary',
            )}
          >
            {title}
          </span>
          {hint && (
            <span className="text-text-secondary block text-[13px] leading-snug">{hint}</span>
          )}
        </span>
        {value && (
          <span className="text-primary min-w-0 text-[14px] leading-snug font-medium">{value}</span>
        )}
      </span>
      {trailing ?? <ArrowRight size={18} aria-hidden className="text-text-tertiary shrink-0" />}
    </>
  );
  const look = 'flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left';
  if (!onClick) return <div className={look}>{body}</div>;
  return (
    <button type="button" data-no-press data-testid={testId} onClick={onClick} className={look}>
      {body}
    </button>
  );
}

const SCORE_LOOK = {
  excellent: 'bg-status-good text-surface',
  good: 'bg-status-good text-surface',
  mixed: 'bg-status-warning text-surface',
  poor: 'bg-status-danger text-surface',
} as const;
const FIT_PILL = {
  good: { icon: Heart, look: 'border-status-good-border text-status-good' },
  caution: { icon: TriangleAlert, look: 'border-status-warning-border text-status-warning' },
  avoid: { icon: X, look: 'border-status-danger-border text-status-danger' },
} as const;

/** «Состав 9/10» и «Подходит» — те же ответы, что в карточке средства. */
export function GlancePills({
  glance,
  compact = false,
}: {
  glance: ProductGlance | null | undefined;
  compact?: boolean;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  if (glance === undefined)
    return (
      <span
        className="bg-surface-secondary block h-6 w-24 animate-pulse rounded-full"
        aria-hidden
      />
    );
  if (glance === null) return null;
  const fit = glance.fit === 'unknown' ? null : FIT_PILL[glance.fit];
  const FitIcon = fit?.icon;
  return (
    <span className="flex flex-wrap items-center gap-1">
      {glance.score !== null && (
        <span
          data-testid="glance-score"
          className={clsx(
            'metric-value rounded-full px-[7px] py-1 text-[11.5px] leading-none font-semibold whitespace-nowrap',
            SCORE_LOOK[getNarrativeBand(glance.score)],
          )}
        >
          {compact ? '' : `${t('fit.composition')} `}
          {glance.score}/10
        </span>
      )}
      {fit && FitIcon && (
        <span
          data-testid="glance-fit"
          data-status={glance.fit}
          className={clsx(
            'bg-surface inline-flex items-center gap-1 rounded-full border px-1.5 py-[3px] text-[11.5px] leading-none font-semibold whitespace-nowrap',
            fit.look,
          )}
        >
          <FitIcon size={12} aria-hidden fill={glance.fit === 'good' ? 'currentColor' : 'none'} />
          {t(`fit.reason.${glance.fit}`)}
        </span>
      )}
    </span>
  );
}

export function Thumb({
  src,
  name,
  brand,
  category,
  size = 'md',
}: {
  src?: string;
  name: string;
  brand?: string;
  category?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <span
      className={clsx(
        'border-border-light flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border bg-white',
        { sm: 'h-12 w-12', md: 'h-16 w-16', lg: 'h-28 w-full' }[size],
      )}
    >
      <ProductImage src={src ?? ''} alt={name} brand={brand} category={category} />
    </span>
  );
}

/** Круглая отметка «сделано» или «выбрано». */
export const CheckMark = ({ on }: { on: boolean }) => (
  <span
    aria-hidden
    className={clsx(
      'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2',
      on ? 'bg-primary border-primary text-text-on-primary' : 'border-border-main text-transparent',
    )}
  >
    <Check size={16} strokeWidth={3} />
  </span>
);

export function PrimaryButton({
  children,
  className,
  tone = 'solid',
  ...rest
}: { tone?: 'solid' | 'soft' } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={clsx(
        'flex min-h-13 w-full items-center justify-center gap-2 rounded-full px-5 text-[16px] font-semibold disabled:opacity-45',
        tone === 'solid' ? 'bg-primary text-text-on-primary' : 'bg-primary-soft text-primary',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
