import { useState } from 'react';
import { clsx } from 'clsx';
import { ChevronDown, Droplets, ShieldCheck, Sun, X } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { adviseBag, type Advice, type AdviceAction } from '../../services/routine/bagAudit';
import { useAppStore } from '../../store';
import type { CosmeticBagItem, ProductType } from '../../types';
import { ItemPhoto } from './CareProduct';

const FIRST = 2;

/**
 * Сочетания на полке. Всё хорошо — одна тихая строка. Есть что поправить — фото двух
 * средств, пара слов и кнопка, которая сразу это делает.
 */
export function CareAdvice({
  items,
  planned,
  onFind,
}: {
  items: CosmeticBagItem[];
  /** Цель выбрана, вечера расписаны по неделе. */
  planned: boolean;
  onFind: (type: ProductType) => void;
}) {
  const profile = useAppStore((s) => s.profile);
  const { t } = useTranslation(profile.language);
  const [all, setAll] = useState(false);
  const active = items.filter((item) => !item.archived && !item.isPlaceholder);
  if (active.length < 2) return null;
  const advice = adviseBag(items, profile, planned);

  if (advice.length === 0)
    return (
      <p
        data-testid="care-advice-ok"
        className="text-text-secondary flex items-center justify-center gap-2 py-1 text-[15px]"
      >
        <ShieldCheck size={19} className="text-status-good" aria-hidden />
        {t('care.advice.ok')}
      </p>
    );

  const rest = advice.length - FIRST;
  return (
    <section className="space-y-3" data-testid="care-advice">
      <h2 className="text-text-primary font-serif text-[21px] leading-tight font-bold">
        {t('care.advice.title')}
      </h2>
      <ul className="space-y-2.5">
        {(all ? advice : advice.slice(0, FIRST)).map((one) => (
          <AdviceCard key={one.id} advice={one} onFind={onFind} />
        ))}
      </ul>
      {rest > 0 && !all && (
        <button
          type="button"
          data-testid="care-advice-more"
          onClick={() => setAll(true)}
          className="text-primary flex min-h-11 w-full items-center justify-center gap-1 text-[14px] font-semibold"
        >
          {t('care.advice.more', { count: rest })}
          <ChevronDown size={17} aria-hidden />
        </button>
      )}
    </section>
  );
}

const Photo = ({ item, over }: { item: CosmeticBagItem; over?: boolean }) => (
  <span
    className={clsx(
      'border-surface relative block h-13 w-13 shrink-0 overflow-hidden rounded-full border-2 bg-white [&>span]:h-full [&>span]:w-full [&>span]:rounded-full [&>span]:border-0',
      over && '-ml-4',
    )}
  >
    <ItemPhoto item={item} />
  </span>
);

function AdviceCard({
  advice: { kind, items, phase, action, urgent },
  onFind,
}: {
  advice: Advice;
  onFind: (type: ProductType) => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const move = useAppStore((s) => s.moveItemTimeOfDay);
  const archive = useAppStore((s) => s.archiveCosmeticBagItem);
  const unarchive = useAppStore((s) => s.unarchiveCosmeticBagItem);
  const addToast = useAppStore((s) => s.addToast);

  const run = (todo: AdviceAction) => {
    if (todo.kind === 'find') return onFind(todo.type);
    const { item } = todo;
    const before = item.timeOfDay;
    if (todo.kind === 'archive') archive(item.id);
    else move(item.id, todo.kind === 'move' ? todo.to : 'shelf');
    addToast(String(t(`care.advice.done.${todo.kind}`, { name: item.name })), 'success', 5000, {
      label: String(t('care.advice.undo')),
      onClick: () => (todo.kind === 'archive' ? unarchive(item.id) : move(item.id, before)),
    });
  };

  const label =
    action.kind === 'move' ? `care.advice.move.${action.to}` : `care.advice.${action.kind}`;
  // В паре кнопка относится к одному из двух: называем, к какому.
  const about = action.kind !== 'find' && items.length > 1 ? action.item : null;
  const Lone = kind === 'spf' ? Sun : Droplets;
  return (
    <li
      data-testid="care-advice-card"
      data-kind={kind}
      className={clsx('rounded-3xl p-3.5', urgent ? 'bg-tile-peach' : 'bg-tile-sand')}
    >
      <div className="flex items-center gap-3">
        {items.length > 0 ? (
          <span className="relative flex shrink-0">
            {items.map((item, index) => (
              <Photo key={item.id} item={item} over={index > 0} />
            ))}
            {items.length > 1 && (
              <span
                aria-hidden
                className="bg-surface text-status-danger absolute top-1/2 left-1/2 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
              >
                <X size={13} strokeWidth={3} />
              </span>
            )}
          </span>
        ) : (
          <span className="bg-surface text-primary flex h-13 w-13 shrink-0 items-center justify-center rounded-full">
            <Lone size={22} aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-text-primary text-[16px] leading-tight font-bold">
            {t(`care.advice.${kind}.title`, {
              phase: String(t(phase === 'pm' ? 'care.advice.inPm' : 'care.advice.inAm')),
            })}
          </p>
          <p className="text-text-secondary mt-1 text-[14px] leading-snug">
            {t(`care.advice.${kind}.why`)}
          </p>
        </div>
      </div>
      <button
        type="button"
        data-testid="care-advice-action"
        onClick={() => run(action)}
        className="bg-surface text-primary mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-semibold"
      >
        <span className="shrink-0">{t(label)}</span>
        {about && <span className="text-text-secondary truncate font-normal">{about.name}</span>}
      </button>
    </li>
  );
}
