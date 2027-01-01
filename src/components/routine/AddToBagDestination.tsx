/**
 * AddToBagDestination — шторка «Куда добавить?» для средств, пришедших из
 * «Мэтча» (фидбек 07.10.2026).
 *
 * Раньше перенос из подбора молча писал карточку в ту папку косметички, которая
 * была открыта в последний раз: «добавил крем и умывалку» — и они оказывались
 * не там, где их ждали. У человека их может быть несколько (уход за лицом,
 * волосы, «пробники»), и решение, куда именно положить средство, принимает он,
 * а не экран.
 *
 * Шторка отвечает на два вопроса и больше ни на что:
 *  1. в какую карточку (список существующих + «Новая карточка» прямо здесь);
 *  2. когда мазать (утро / вечер / оба) — для рутины этот вопрос уже решил
 *     движок по фазам шагов, и сегмент не показывается.
 *
 * Самого средства шторка не касается: она возвращает выбор, а запись в стор и
 * тост делает вызвавший экран — там уже есть `toBagItem` и свои цели рутины.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { Check, FolderPlus, Moon, Sun } from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { resolveCardDisplayName, translateGoal } from './planUtils';

export type BagTimeOfDay = 'am' | 'pm' | 'both';

export interface BagDestination {
  /** id выбранной карточки либо null, когда выбрана строка «Новая карточка». */
  cardId: string | null;
  /** Имя создаваемой карточки (пустое — стор подставит «Новая карточка»). */
  newCardName: string;
  timeOfDay: BagTimeOfDay;
}

/** Специальный id строки «Новая карточка» — настоящего сценария с ним нет. */
const NEW_CARD = '__new__';

interface AddToBagDestinationProps {
  /** Название добавляемого средства (или «рутина») — в подписи под заголовком. */
  subject: string;
  /** Спрашивать про утро/вечер: у рутины фазы шагов уже решены движком. */
  askTimeOfDay: boolean;
  initialTimeOfDay?: BagTimeOfDay;
  /** Подсказка имени для новой карточки: рутина приносит «Рутина …». */
  defaultNewCardName?: string;
  onClose: () => void;
  onConfirm: (dest: BagDestination) => void;
}

export function AddToBagDestination({
  subject,
  askTimeOfDay,
  initialTimeOfDay = 'both',
  defaultNewCardName = '',
  onClose,
  onConfirm,
}: AddToBagDestinationProps) {
  const { scenarios, activeScenarioId, cosmeticBag, ensureDefaultScenario } = useAppStore(
    useShallow((s) => ({
      scenarios: s.scenarios,
      activeScenarioId: s.activeScenarioId,
      cosmeticBag: s.cosmeticBag,
      ensureDefaultScenario: s.ensureDefaultScenario,
    })),
  );
  const language = useAppStore((s) => s.profile.language);
  const { t } = useTranslation(language);

  const [selectedId, setSelectedId] = useState<string>(
    activeScenarioId ?? scenarios[0]?.id ?? NEW_CARD,
  );
  const [newName, setNewName] = useState(defaultNewCardName);
  const [timeOfDay, setTimeOfDay] = useState<BagTimeOfDay>(initialTimeOfDay);

  useEffect(() => {
    ensureDefaultScenario();
  }, [ensureDefaultScenario]);

  /** Сколько живых средств уже лежит в карточке (активная хранится в cosmeticBag). */
  const countOf = useMemo(() => {
    const perCard = new Map<string, number>();
    for (const s of scenarios) {
      perCard.set(
        s.id,
        (s.id === activeScenarioId ? cosmeticBag : s.items).filter((i) => !i.archived).length,
      );
    }
    return perCard;
  }, [scenarios, activeScenarioId, cosmeticBag]);

  const isNew = selectedId === NEW_CARD;

  const dialogRef = useDialogA11y<HTMLDivElement>(true, onClose);

  const submit = () => {
    onConfirm({
      cardId: isNew ? null : selectedId,
      newCardName: newName.trim(),
      timeOfDay,
    });
  };

  const cardBtn = (active: boolean) =>
    `flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition-all active:scale-[0.99] ${
      active
        ? 'border-primary bg-primary-soft'
        : 'border-border-light bg-surface hover:border-primary/40'
    }`;

  return (
    /* z-[150]: шторка открывается поверх карточки товара (z-[120]) и сравнения
       (z-[140]) — иначе клики перехватывает их подложка. */
    <div
      className="fixed inset-0 z-[150] flex items-end justify-center bg-black/50 sm:items-center"
      data-testid="bag-destination"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={String(t('match.bag.pick.title'))}
        tabIndex={-1}
        className="bg-surface max-h-[90dvh] w-full max-w-107 overflow-x-hidden overflow-y-auto rounded-t-2xl shadow-xl outline-none sm:rounded-2xl"
      >
        <div className="border-border-main bg-surface sticky top-0 z-10 flex items-center justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-text-primary font-serif text-[18px] leading-tight font-bold">
              {t('match.bag.pick.title')}
            </h2>
            <p className="text-text-secondary mt-0.5 truncate font-sans text-[12px]">{subject}</p>
          </div>
          <button
            type="button"
            data-testid="bag-destination-close"
            onClick={onClose}
            aria-label={String(t('cosmeticBag.addProduct.closeAria'))}
            className="text-text-tertiary hover:text-text-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors"
          >
            ✕
          </button>
        </div>

        <div className="px-5 py-4">
          <p className="text-text-tertiary mb-2 font-sans text-[11px] font-semibold tracking-wide uppercase">
            {t('match.bag.pick.card')}
          </p>
          <div className="flex flex-col gap-2">
            {scenarios.map((scenario) => {
              const active = scenario.id === selectedId;
              const goals = scenario.goals ?? [];
              return (
                <button
                  key={scenario.id}
                  type="button"
                  data-testid={`bag-dest-card-${scenario.id}`}
                  aria-pressed={active}
                  onClick={() => setSelectedId(scenario.id)}
                  className={cardBtn(active)}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-text-primary flex items-center gap-2 font-sans text-[14px] font-semibold">
                      <span className="truncate">{resolveCardDisplayName(t, scenario.name)}</span>
                      {scenario.id === activeScenarioId && (
                        <span className="text-text-tertiary shrink-0 font-sans text-[10px] font-normal">
                          {t('match.bag.pick.current')}
                        </span>
                      )}
                    </p>
                    {goals.length > 0 && (
                      <span className="mt-1 flex flex-wrap gap-1">
                        {goals.map((goal) => (
                          <span
                            key={goal}
                            className="bg-primary/10 text-primary rounded-full px-1.5 py-0.5 font-sans text-[10px] font-medium"
                          >
                            {translateGoal(t, goal)}
                          </span>
                        ))}
                      </span>
                    )}
                  </div>
                  <span className="bg-surface-secondary text-text-tertiary mt-0.5 shrink-0 rounded-full px-2 py-0.5 font-sans text-[11px] font-semibold">
                    {countOf.get(scenario.id) ?? 0}
                  </span>
                  {active && <Check size={16} className="text-primary mt-1 shrink-0" aria-hidden />}
                </button>
              );
            })}

            <button
              type="button"
              data-testid="bag-dest-new"
              aria-pressed={isNew}
              onClick={() => setSelectedId(NEW_CARD)}
              className={cardBtn(isNew)}
            >
              <FolderPlus size={16} className="text-primary mt-0.5 shrink-0" aria-hidden />
              <span className="text-text-primary min-w-0 flex-1 font-sans text-[14px] font-semibold">
                {t('match.bag.pick.newCard')}
              </span>
              {isNew && <Check size={16} className="text-primary shrink-0" aria-hidden />}
            </button>

            {isNew && (
              <input
                data-testid="bag-dest-new-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={String(t('cosmeticBag.scenarios.untitledCard'))}
                maxLength={40}
                className="border-border-main bg-background text-text-primary focus:border-primary w-full rounded-xl border px-3 py-2.5 font-sans text-[13px] outline-none"
              />
            )}
          </div>

          {askTimeOfDay && (
            <>
              <p className="text-text-tertiary mt-5 mb-2 font-sans text-[11px] font-semibold tracking-wide uppercase">
                {t('match.bag.pick.when')}
              </p>
              <div className="bg-surface-secondary flex gap-1.5 rounded-2xl p-1.5">
                {(['am', 'pm', 'both'] as BagTimeOfDay[]).map((tod) => {
                  const Icon = tod === 'both' ? Sun : tod === 'am' ? Sun : Moon;
                  const active = timeOfDay === tod;
                  return (
                    <button
                      key={tod}
                      type="button"
                      data-testid={`bag-dest-tod-${tod}`}
                      aria-pressed={active}
                      onClick={() => setTimeOfDay(tod)}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 font-sans text-[12px] font-bold transition-all ${
                        active
                          ? 'bg-surface text-primary shadow-sm'
                          : 'text-text-tertiary hover:text-text-secondary'
                      }`}
                    >
                      <Icon size={14} aria-hidden />
                      {t(`match.bag.pick.${tod}`)}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="border-border-main bg-surface pb-safe-4 sticky bottom-0 flex gap-3 border-t px-5 pt-4">
          <button
            type="button"
            data-testid="bag-dest-cancel"
            onClick={onClose}
            className="border-border-main text-text-secondary hover:bg-surface-secondary flex-1 rounded-xl border py-3 font-sans text-[14px] font-medium transition-colors"
          >
            {t('cosmeticBag.addProduct.cancel')}
          </button>
          <button
            type="button"
            data-testid="bag-dest-submit"
            onClick={submit}
            className="bg-primary hover:bg-primary-dark text-text-on-primary flex flex-1 items-center justify-center gap-2 rounded-xl py-3 font-sans text-[14px] font-medium transition-colors"
          >
            <Check size={16} aria-hidden />
            {t('match.bag.pick.submit')}
          </button>
        </div>
      </div>
    </div>
  );
}

export default AddToBagDestination;
