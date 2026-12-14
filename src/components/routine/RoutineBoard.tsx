import React from 'react';
import {
  Sun,
  Moon,
  Plus,
  ShoppingBag,
  AlertTriangle,
  AlertCircle,
  Info,
  PackageCheck,
  Pencil,
  Trash2,
} from 'lucide-react';
import { classifyItem } from '../../services/routine';
import type { PlanMessage, PlanSeverity, PlanSlot } from '../../services/routine';
import type { CosmeticBagItem, ProductType } from '../../types';
import { useTranslation } from '../../i18n';
import { getProductTypeLabel } from '../../utils/translationUtils';
import { resolvePlanText, translateActiveTag } from './planUtils';

/* Цвета типов продуктов — общая визуальная система приложения. */
const PRODUCT_TYPE_META: Record<
  ProductType,
  { bg: string; text: string; border: string; dot: string }
> = {
  cleanser: {
    bg: 'bg-cyan-50',
    text: 'text-cyan-700',
    border: 'border-cyan-200',
    dot: 'bg-cyan-400',
  },
  toner: { bg: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200', dot: 'bg-sky-400' },
  pads: { bg: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200', dot: 'bg-sky-400' },
  serum: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    dot: 'bg-amber-400',
  },
  essence: {
    bg: 'bg-violet-50',
    text: 'text-violet-700',
    border: 'border-violet-200',
    dot: 'bg-violet-400',
  },
  ampoule: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    dot: 'bg-amber-400',
  },
  cream: { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200', dot: 'bg-rose-400' },
  // Цвета следуют семантике, а не заполняют свободные слоты: кислоты — свой
  // оттек от тоника, ретиноид держится той же «лечебной» семьи, что сыворотка
  // и ампула (amber), масло для лица — семьи масел (yellow).
  exfoliant: {
    bg: 'bg-fuchsia-50',
    text: 'text-fuchsia-700',
    border: 'border-fuchsia-200',
    dot: 'bg-fuchsia-400',
  },
  retinol: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    dot: 'bg-amber-400',
  },
  spot_treatment: {
    bg: 'bg-red-50',
    text: 'text-red-700',
    border: 'border-red-200',
    dot: 'bg-red-400',
  },
  face_oil: {
    bg: 'bg-yellow-50',
    text: 'text-yellow-700',
    border: 'border-yellow-200',
    dot: 'bg-yellow-400',
  },
  eye_cream: {
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
    dot: 'bg-rose-400',
  },
  mask: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    dot: 'bg-emerald-400',
  },
  spf: {
    bg: 'bg-orange-50',
    text: 'text-orange-700',
    border: 'border-orange-200',
    dot: 'bg-orange-400',
  },
  other: { bg: 'bg-gray-50', text: 'text-gray-700', border: 'border-gray-200', dot: 'bg-gray-400' },
  shampoo: {
    bg: 'bg-teal-50',
    text: 'text-teal-700',
    border: 'border-teal-200',
    dot: 'bg-teal-400',
  },
  conditioner: {
    bg: 'bg-lime-50',
    text: 'text-lime-700',
    border: 'border-lime-200',
    dot: 'bg-lime-400',
  },
  hair_mask: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    dot: 'bg-emerald-400',
  },
  hair_oil: {
    bg: 'bg-yellow-50',
    text: 'text-yellow-700',
    border: 'border-yellow-200',
    dot: 'bg-yellow-400',
  },
  hair_serum: {
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
    dot: 'bg-indigo-400',
  },
  leave_in: {
    bg: 'bg-purple-50',
    text: 'text-purple-700',
    border: 'border-purple-200',
    dot: 'bg-purple-400',
  },
  scalp_care: {
    bg: 'bg-pink-50',
    text: 'text-pink-700',
    border: 'border-pink-200',
    dot: 'bg-pink-400',
  },
  hair_spf: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', dot: 'bg-red-400' },
  styling: {
    bg: 'bg-stone-50',
    text: 'text-stone-700',
    border: 'border-stone-200',
    dot: 'bg-stone-400',
  },
  scalp_scrub: {
    bg: 'bg-zinc-50',
    text: 'text-zinc-700',
    border: 'border-zinc-200',
    dot: 'bg-zinc-400',
  },
};

const SEVERITY_STYLES: Record<PlanSeverity, { box: string; icon: React.ReactNode }> = {
  // Пастельные bg-*-50 в тёмной теме выглядели кремовыми заплатками поверх
  // тёмного экрана (бета-аудит 13.12.2026): добавлены тёмные варианты.
  critical: {
    box: 'bg-red-50 border-red-100 text-red-700 dark:bg-red-950/40 dark:border-red-900 dark:text-red-200',
    icon: <AlertTriangle size={14} className="text-red-500" />,
  },
  warning: {
    box: 'bg-amber-50 border-amber-100 text-amber-700 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-200',
    icon: <AlertCircle size={14} className="text-amber-500" />,
  },
  info: {
    box: 'bg-blue-50 border-blue-100 text-blue-700 dark:bg-blue-950/40 dark:border-blue-900 dark:text-blue-200',
    icon: <Info size={14} className="text-blue-500" />,
  },
};

/**
 * Карточки предупреждений/подсказок движка (critical/warning/info).
 * Используется и на экране косметички, и в предпросмотре мастера.
 */
export function PlanMessages({
  messages,
  lang,
  titleKey,
}: {
  messages: PlanMessage[];
  lang: 'ru' | 'en';
  titleKey?: string;
}) {
  const { t } = useTranslation(lang);
  if (messages.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="plan-messages">
      {titleKey && (
        <p className="text-text-tertiary text-[11px] font-bold tracking-widest uppercase">
          {t(titleKey)}
        </p>
      )}
      {messages.map((message, idx) => {
        const style = SEVERITY_STYLES[message.severity] ?? SEVERITY_STYLES.info;
        return (
          <div
            key={`${message.key}-${idx}`}
            className={`flex items-start gap-2 rounded-xl border p-3 text-[12px] leading-relaxed ${style.box}`}
          >
            <span className="mt-0.5 shrink-0">{style.icon}</span>
            <span>{resolvePlanText(t, message)}</span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Ищем на полке (timeOfDay === 'shelf') средство, которое подошло бы в
 * недостающий слот: по совпадению типа средства или по пересечению тегов
 * активных компонентов (classifyItem — read-only, семантику shelf не меняем).
 */
function findFittingShelfItem(
  shelfItems: CosmeticBagItem[],
  slotType: ProductType,
  wantedActives: string[],
): CosmeticBagItem | null {
  const active = shelfItems.filter((item) => !item.archived);
  const byType = active.find((item) => item.productType === slotType);
  if (byType) return byType;
  if (wantedActives.length === 0) return null;
  const wanted = new Set(wantedActives);
  return (
    active.find((item) => {
      try {
        return classifyItem(item).some((tag) => wanted.has(tag));
      } catch {
        return false;
      }
    }) ?? null
  );
}

/**
 * Пер-slot действия, которые пробрасываются из RoutineBoard в PlanSlotList.
 * Все колбэки опциональны: если их нет, кнопки не рендерятся — компонент
 * остаётся чистым презентационным.
 */
export interface SlotActions {
  onEdit?: (item: CosmeticBagItem) => void;
  onRemove?: (item: CosmeticBagItem) => void;
}

/** Действия над слотами-рекомендациями («что докупить»). */
export interface MissingSlotActions {
  onDismiss?: (slotKey: string) => void;
  onEdit?: (slot: PlanSlot) => void;
  /** Вставить свой состав прямо в слот (открывает SlotFillModal). */
  onFill?: (slot: PlanSlot) => void;
  /** Open Match with the missing product category already applied. */
  onMatch?: (slot: PlanSlot) => void;
}

/**
 * Список слотов фазы (AM или PM) из результата buildRoutinePlan:
 * свои средства с причинами выбора + missingSlot как «что докупить».
 */
export function PlanSlotList({
  slots,
  lang,
  emptyTextKey,
  shelfItems,
  compact = false,
  actions,
  missingActions,
}: {
  slots: PlanSlot[];
  lang: 'ru' | 'en';
  emptyTextKey?: string;
  shelfItems?: CosmeticBagItem[];
  compact?: boolean;
  actions?: SlotActions;
  missingActions?: MissingSlotActions;
}) {
  const { t } = useTranslation(lang);

  if (slots.length === 0) {
    return (
      <p className="text-text-tertiary px-1 text-[12px] italic" data-testid="plan-slots-empty">
        {t(emptyTextKey ?? 'cosmeticBag.cards.emptyPlan')}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {slots.map((slot, index) => {
        if (slot.item) {
          const meta = PRODUCT_TYPE_META[slot.item.productType] ?? PRODUCT_TYPE_META.other;
          const visibleTags = compact ? slot.tags.slice(0, 1) : slot.tags;
          const visibleReasons = compact ? slot.reasons.slice(0, 1) : slot.reasons;
          return (
            <div
              key={slot.slotKey}
              data-testid="plan-slot-item"
              className="group border-border-main bg-surface relative flex items-start gap-3 rounded-xl border p-3 shadow-sm"
            >
              <div
                className={`h-8 w-8 rounded-full ${meta.bg} ${meta.text} flex shrink-0 items-center justify-center text-[12px] font-bold`}
              >
                {index + 1}
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-0.5 flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wide uppercase ${meta.bg} ${meta.text}`}
                  >
                    {getProductTypeLabel(t, slot.item.productType)}
                  </span>
                  {visibleTags.map((tag) => (
                    <span
                      key={tag}
                      className="bg-primary/10 text-primary rounded px-1.5 py-0.5 text-[10px]"
                    >
                      {translateActiveTag(t, tag)}
                    </span>
                  ))}
                </div>
                <p className="text-text-primary text-[14px] font-medium">{slot.item.name}</p>
                {visibleReasons.length > 0 && (
                  <div className="mt-1 space-y-0.5">
                    {visibleReasons.map((reason, rIdx) => (
                      <p key={rIdx} className="text-text-secondary text-[11px] leading-relaxed">
                        {resolvePlanText(t, reason)}
                      </p>
                    ))}
                  </div>
                )}
              </div>
              {/* Inline-действия редактирования шаблона. Скрываются по
                  умолчанию и появляются при hover/фокусе на карточке —
                  визуальный шум минимален, но все кнопки под рукой.
                  Перестановки нет: порядок задаёт «лестница ухода». */}
              {actions && (actions.onEdit || actions.onRemove) && (
                <div className="flex shrink-0 flex-col gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  {actions.onEdit && (
                    <button
                      onClick={() => actions.onEdit!(slot.item!)}
                      aria-label={t('cosmeticBag.slotEdit')}
                      data-testid="plan-slot-edit"
                      className="text-text-tertiary hover:text-primary hover:bg-primary/10 rounded-md p-1 transition-colors"
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                  {actions.onRemove && (
                    <button
                      onClick={() => actions.onRemove!(slot.item!)}
                      aria-label={t('cosmeticBag.slotRemove')}
                      data-testid="plan-slot-remove"
                      className="text-text-tertiary hover:text-status-danger hover:bg-status-danger/10 rounded-md p-1 transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        }

        if (slot.missingSlot) {
          const shelfMatch =
            shelfItems && shelfItems.length > 0
              ? findFittingShelfItem(
                  shelfItems,
                  slot.missingSlot.type,
                  slot.missingSlot.wantedActives,
                )
              : null;
          return (
            <div
              key={slot.slotKey}
              data-testid="plan-slot-missing"
              className="flex items-start gap-3 rounded-xl border border-dashed border-amber-300 bg-amber-50/50 p-3 dark:border-amber-900/70 dark:bg-amber-950/25"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-500 dark:bg-amber-950/60 dark:text-amber-400">
                <ShoppingBag size={15} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-text-primary text-[13px] font-semibold">
                  {getProductTypeLabel(t, slot.missingSlot.type)}
                </p>
                {slot.missingSlot.wantedActives.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {slot.missingSlot.wantedActives.map((tag) => (
                      <span
                        key={tag}
                        className="bg-primary/10 text-primary rounded px-1.5 py-0.5 text-[10px]"
                      >
                        {translateActiveTag(t, tag)}
                      </span>
                    ))}
                  </div>
                )}
                {(compact ? slot.reasons.slice(0, 1) : slot.reasons).map((reason, rIdx) => (
                  <p key={rIdx} className="text-text-secondary mt-1 text-[11px] leading-relaxed">
                    {resolvePlanText(t, reason)}
                  </p>
                ))}
                {shelfMatch && (
                  <div
                    className="mt-2 flex items-start gap-1.5 rounded-lg border border-emerald-100 bg-emerald-50 px-2.5 py-2"
                    data-testid="plan-slot-shelf-hint"
                  >
                    <PackageCheck size={13} className="mt-0.5 shrink-0 text-emerald-600" />
                    <p className="text-[11px] leading-relaxed text-emerald-700">
                      {t('cosmeticBag.shelfMatchHint', { name: shelfMatch.name })}
                    </p>
                  </div>
                )}
                {missingActions?.onMatch && (
                  <button
                    data-testid="plan-slot-missing-match"
                    onClick={() => missingActions.onMatch!(slot)}
                    className="bg-primary text-text-on-primary hover:bg-primary-dark mt-2 flex min-h-11 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors"
                  >
                    <ShoppingBag size={12} /> {t('cosmeticBag.today.findInMatch')}
                  </button>
                )}
                {missingActions?.onFill && (
                  <button
                    data-testid="plan-slot-missing-fill"
                    onClick={() => missingActions.onFill!(slot)}
                    className="border-primary/40 text-primary hover:bg-primary/10 mt-2 flex items-center gap-1.5 rounded-lg border border-dashed px-2.5 py-1.5 text-[11px] font-bold transition-colors"
                  >
                    <Plus size={12} /> {t('cosmeticBag.slotFill.addButton')}
                  </button>
                )}
              </div>
              {/* Управление рекомендацией (фидбек 11.08.2026): скрыть или
                  настроить слот — кнопки всегда видимы (мобильный UX). */}
              {missingActions && (missingActions.onDismiss || missingActions.onEdit) && (
                <div className="flex shrink-0 flex-col gap-0.5">
                  {missingActions.onEdit && (
                    <button
                      onClick={() => missingActions.onEdit!(slot)}
                      aria-label={t('cosmeticBag.slotEdit')}
                      data-testid="plan-slot-missing-edit"
                      className="text-text-tertiary hover:text-primary hover:bg-primary/10 rounded-md p-1 transition-colors"
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                  {missingActions.onDismiss && (
                    <button
                      onClick={() => missingActions.onDismiss!(slot.slotKey)}
                      aria-label={t('cosmeticBag.slotRemove')}
                      data-testid="plan-slot-missing-dismiss"
                      className="text-text-tertiary hover:text-status-danger hover:bg-status-danger/10 rounded-md p-1 transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}

interface RoutineBoardProps {
  phase: 'am' | 'pm';
  slots: PlanSlot[];
  lang: 'ru' | 'en';
  onAddProduct?: () => void;
  shelfItems?: CosmeticBagItem[];
  compact?: boolean;
  /**
   * Опциональные действия редактирования шаблона (редактировать / удалить /
   * переставить). Если переданы — каждый слот рендерит inline-кнопки,
   * позволяя пользователю править содержимое активной карточки напрямую.
   */
  slotActions?: SlotActions;
  /** Действия над жёлтыми рекомендациями (скрыть/настроить слот). */
  missingSlotActions?: MissingSlotActions;
}

/**
 * Рендер AM/PM-плана дня из результата движка. Презентационный компонент:
 * стор не читает — слоты приходят пропом из useRoutinePlan.
 */
export function RoutineBoard({
  phase,
  slots,
  lang,
  onAddProduct,
  shelfItems,
  compact = false,
  slotActions,
  missingSlotActions,
}: RoutineBoardProps) {
  const { t } = useTranslation(lang);
  const isAm = phase === 'am';

  return (
    <div
      className="border-border-main bg-surface rounded-2xl border p-4"
      data-testid={`routine-board-${phase}`}
    >
      <div className="mb-3 flex items-center gap-2">
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-full ${isAm ? 'bg-amber-50' : 'bg-indigo-50'}`}
        >
          {isAm ? (
            <Sun size={16} className="text-amber-500" />
          ) : (
            <Moon size={16} className="text-indigo-500" />
          )}
        </div>
        <h3 className="text-text-primary font-serif text-[16px] font-bold">
          {t(isAm ? 'cosmeticBag.wizardAmRoutine' : 'cosmeticBag.wizardPmRoutine')}
        </h3>
        <span className="text-text-tertiary ml-auto text-[11px]">
          {t('cosmeticBag.today.stepsCount', {
            count: slots.filter((slot) => slot.item || slot.missingSlot).length,
          })}
        </span>
      </div>

      <PlanSlotList
        slots={slots}
        lang={lang}
        compact={compact}
        shelfItems={shelfItems}
        actions={slotActions}
        missingActions={missingSlotActions}
      />

      {onAddProduct && (
        <button
          onClick={onAddProduct}
          className="border-border-light text-text-tertiary hover:border-primary hover:text-primary mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 py-2.5 text-[12px] font-medium transition-colors"
        >
          <Plus size={14} /> {t('cosmeticBag.boardAddProduct')}
        </button>
      )}
    </div>
  );
}
