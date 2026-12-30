import React from 'react';
import {
  Sun,
  Moon,
  Plus,
  AlertTriangle,
  AlertCircle,
  Info,
  PackageCheck,
  Pencil,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { classifyItem } from '../../services/routine';
import type { PlanMessage, PlanSeverity, PlanSlot } from '../../services/routine';
import type { CosmeticBagItem, ProductType } from '../../types';
import { useTranslation } from '../../i18n';
import { getProductTypeLabel } from '../../utils/translationUtils';
import { resolvePlanText, translateActiveTag, type TranslateFn } from './planUtils';

const SEVERITY_STYLES: Record<PlanSeverity, { box: string; icon: React.ReactNode }> = {
  critical: {
    box: 'bg-status-danger-light border-transparent text-text-primary',
    icon: <AlertTriangle size={16} className="text-status-danger" />,
  },
  warning: {
    box: 'bg-tile-sand border-transparent text-text-primary',
    icon: <AlertCircle size={16} className="text-status-warning" />,
  },
  info: {
    box: 'bg-tile-sky border-transparent text-text-primary',
    icon: <Info size={16} className="text-status-info" />,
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
            className={`flex items-start gap-2 rounded-2xl border p-3.5 text-[14px] leading-snug ${style.box}`}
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
    <div className="space-y-2.5">
      {slots.map((slot, index) => {
        if (slot.item) {
          const { item } = slot;
          return (
            <div
              key={slot.slotKey}
              data-testid="plan-slot-item"
              className="border-border-light bg-surface-subtle flex items-start gap-3 rounded-2xl border p-3"
            >
              <StepNumber>{index + 1}</StepNumber>
              <div className="min-w-0 flex-1">
                <p className="text-text-secondary text-[13px]">
                  {getProductTypeLabel(t, item.productType)}
                </p>
                <p className="text-text-primary text-[15px] leading-snug font-semibold">
                  {item.name}
                </p>
                <ActiveTags tags={compact ? slot.tags.slice(0, 1) : slot.tags} t={t} />
                {(compact ? slot.reasons.slice(0, 1) : slot.reasons).map((reason, rIdx) => (
                  <p key={rIdx} className="text-text-secondary mt-1 text-[13px] leading-snug">
                    {resolvePlanText(t, reason)}
                  </p>
                ))}
              </div>
              {/* Кнопки видны всегда: на телефоне навести курсор нечем. */}
              {(actions?.onEdit || actions?.onRemove) && (
                <div className="-my-1.5 -mr-2 flex shrink-0 flex-col">
                  {actions.onEdit && (
                    <SlotButton
                      icon={Pencil}
                      label={t('cosmeticBag.slotEdit')}
                      testId="plan-slot-edit"
                      onClick={() => actions.onEdit!(item)}
                    />
                  )}
                  {actions.onRemove && (
                    <SlotButton
                      icon={Trash2}
                      label={t('cosmeticBag.slotRemove')}
                      testId="plan-slot-remove"
                      onClick={() => actions.onRemove!(item)}
                    />
                  )}
                </div>
              )}
            </div>
          );
        }

        if (!slot.missingSlot) return null;
        const { missingSlot } = slot;
        const shelfMatch = shelfItems?.length
          ? findFittingShelfItem(shelfItems, missingSlot.type, missingSlot.wantedActives)
          : null;
        return (
          <div
            key={slot.slotKey}
            data-testid="plan-slot-missing"
            className="border-border-main flex items-start gap-3 rounded-2xl border border-dashed p-3"
          >
            <StepNumber muted>{index + 1}</StepNumber>
            <div className="min-w-0 flex-1">
              <p className="text-text-primary text-[15px] font-semibold">
                {getProductTypeLabel(t, missingSlot.type)}
              </p>
              <ActiveTags tags={missingSlot.wantedActives} t={t} />
              {(compact ? slot.reasons.slice(0, 1) : slot.reasons).map((reason, rIdx) => (
                <p key={rIdx} className="text-text-secondary mt-1 text-[13px] leading-snug">
                  {resolvePlanText(t, reason)}
                </p>
              ))}
              {shelfMatch && (
                <p
                  className="bg-tile-sage text-text-primary mt-2 flex items-start gap-2 rounded-xl px-3 py-2 text-[13px] leading-snug"
                  data-testid="plan-slot-shelf-hint"
                >
                  <PackageCheck size={15} aria-hidden className="text-primary mt-0.5 shrink-0" />
                  <span>{t('cosmeticBag.shelfMatchHint', { name: shelfMatch.name })}</span>
                </p>
              )}
              {(missingActions?.onMatch || missingActions?.onFill) && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {missingActions.onMatch && (
                    <button
                      type="button"
                      data-testid="plan-slot-missing-match"
                      onClick={() => missingActions.onMatch!(slot)}
                      className="bg-primary-soft text-primary min-h-11 rounded-full px-4 text-[14px] font-semibold"
                    >
                      {t('cosmeticBag.today.findInMatch')}
                    </button>
                  )}
                  {missingActions.onFill && (
                    <button
                      type="button"
                      data-testid="plan-slot-missing-fill"
                      onClick={() => missingActions.onFill!(slot)}
                      className="border-border-main text-text-primary min-h-11 rounded-full border px-4 text-[14px] font-medium"
                    >
                      {t('cosmeticBag.slotFill.addButton')}
                    </button>
                  )}
                </div>
              )}
            </div>
            {(missingActions?.onDismiss || missingActions?.onEdit) && (
              <div className="-my-1.5 -mr-2 flex shrink-0 flex-col">
                {missingActions.onEdit && (
                  <SlotButton
                    icon={Pencil}
                    label={t('cosmeticBag.slotEdit')}
                    testId="plan-slot-missing-edit"
                    onClick={() => missingActions.onEdit!(slot)}
                  />
                )}
                {missingActions.onDismiss && (
                  <SlotButton
                    icon={Trash2}
                    label={t('cosmeticBag.slotRemove')}
                    testId="plan-slot-missing-dismiss"
                    onClick={() => missingActions.onDismiss!(slot.slotKey)}
                  />
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function StepNumber({ children, muted = false }: { children: React.ReactNode; muted?: boolean }) {
  return (
    <span
      className={`metric-value flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold ${
        muted ? 'bg-surface-secondary text-text-tertiary' : 'bg-primary-soft text-primary'
      }`}
    >
      {children}
    </span>
  );
}

function ActiveTags({ tags, t }: { tags: PlanSlot['tags']; t: TranslateFn }) {
  if (tags.length === 0) return null;
  return (
    <p className="text-primary mt-0.5 text-[13px] leading-snug">
      {tags.map((tag) => translateActiveTag(t, tag)).join(', ')}
    </p>
  );
}

function SlotButton({
  icon: Icon,
  label,
  testId,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  testId: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      data-testid={testId}
      className="text-text-tertiary flex h-11 w-11 items-center justify-center rounded-full"
    >
      <Icon size={17} aria-hidden />
    </button>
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

  const Icon = isAm ? Sun : Moon;
  return (
    <div
      className="border-border-main bg-surface rounded-3xl border p-4"
      data-testid={`routine-board-${phase}`}
    >
      <div className="mb-3 flex items-center gap-2.5">
        <Icon size={20} aria-hidden className={isAm ? 'text-morning' : 'text-evening'} />
        <h3 className="text-text-primary font-serif text-[19px] font-bold">
          {t(isAm ? 'cosmeticBag.wizardAmRoutine' : 'cosmeticBag.wizardPmRoutine')}
        </h3>
        <span className="text-text-secondary ml-auto text-[13px]">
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
          className="bg-primary-soft text-primary mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-semibold"
        >
          <Plus size={16} aria-hidden /> {t('cosmeticBag.boardAddProduct')}
        </button>
      )}
    </div>
  );
}
