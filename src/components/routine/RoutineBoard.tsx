import React from "react";
import { Sun, Moon, Plus, ShoppingBag, AlertTriangle, AlertCircle, Info, PackageCheck, Pencil, Trash2, ChevronUp, ChevronDown } from "lucide-react";
import { classifyItem } from "../../services/routine";
import type { PlanMessage, PlanSeverity, PlanSlot } from "../../services/routine";
import type { CosmeticBagItem, ProductType } from "../../types";
import { useTranslation } from "../../i18n";
import { getProductTypeLabel } from "../../utils/translationUtils";
import { resolvePlanText, translateActiveTag } from "./planUtils";

/* Цвета типов продуктов — общая визуальная система приложения. */
export const PRODUCT_TYPE_META: Record<ProductType, { bg: string; text: string; border: string; dot: string }> = {
  cleanser:  { bg: 'bg-cyan-50',  text: 'text-cyan-700',  border: 'border-cyan-200',  dot: 'bg-cyan-400' },
  toner:     { bg: 'bg-sky-50',   text: 'text-sky-700',   border: 'border-sky-200',   dot: 'bg-sky-400' },
  serum:     { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', dot: 'bg-amber-400' },
  essence:   { bg: 'bg-violet-50',text: 'text-violet-700',border: 'border-violet-200',dot: 'bg-violet-400' },
  ampoule:   { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', dot: 'bg-amber-400' },
  cream:     { bg: 'bg-rose-50', text: 'text-rose-700',  border: 'border-rose-200',  dot: 'bg-rose-400' },
  eye_cream: { bg: 'bg-rose-50', text: 'text-rose-700',  border: 'border-rose-200',  dot: 'bg-rose-400' },
  mask:      { bg: 'bg-emerald-50',text:'text-emerald-700',border:'border-emerald-200',dot: 'bg-emerald-400' },
  spf:       { bg: 'bg-orange-50',text:'text-orange-700',border:'border-orange-200', dot: 'bg-orange-400' },
  other:     { bg: 'bg-gray-50',  text: 'text-gray-700',  border: 'border-gray-200',  dot: 'bg-gray-400' },
  shampoo:     { bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200', dot: 'bg-teal-400' },
  conditioner: { bg: 'bg-lime-50', text: 'text-lime-700', border: 'border-lime-200', dot: 'bg-lime-400' },
  hair_mask:   { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', dot: 'bg-emerald-400' },
  hair_oil:    { bg: 'bg-yellow-50', text: 'text-yellow-700', border: 'border-yellow-200', dot: 'bg-yellow-400' },
  hair_serum:  { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', dot: 'bg-indigo-400' },
  leave_in:    { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200', dot: 'bg-purple-400' },
  scalp_care:  { bg: 'bg-pink-50', text: 'text-pink-700', border: 'border-pink-200', dot: 'bg-pink-400' },
  hair_spf:    { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', dot: 'bg-red-400' },
  styling:     { bg: 'bg-stone-50', text: 'text-stone-700', border: 'border-stone-200', dot: 'bg-stone-400' },
  scalp_scrub: { bg: 'bg-zinc-50', text: 'text-zinc-700', border: 'border-zinc-200', dot: 'bg-zinc-400' },
};

const SEVERITY_STYLES: Record<PlanSeverity, { box: string; icon: React.ReactNode }> = {
  critical: { box: "bg-red-50 border-red-100 text-red-700", icon: <AlertTriangle size={14} className="text-red-500" /> },
  warning: { box: "bg-amber-50 border-amber-100 text-amber-700", icon: <AlertCircle size={14} className="text-amber-500" /> },
  info: { box: "bg-blue-50 border-blue-100 text-blue-700", icon: <Info size={14} className="text-blue-500" /> },
};

/**
 * Карточки предупреждений/подсказок движка (critical/warning/info).
 * Используется и на экране косметички, и в предпросмотре мастера.
 */
export function PlanMessages({ messages, lang, titleKey }: {
  messages: PlanMessage[];
  lang: "ru" | "en";
  titleKey?: string;
}) {
  const { t } = useTranslation(lang);
  if (messages.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="plan-messages">
      {titleKey && (
        <p className="text-[11px] font-bold text-text-tertiary uppercase tracking-widest">{t(titleKey)}</p>
      )}
      {messages.map((message, idx) => {
        const style = SEVERITY_STYLES[message.severity] ?? SEVERITY_STYLES.info;
        return (
          <div key={`${message.key}-${idx}`} className={`flex items-start gap-2 rounded-xl p-3 border text-[12px] leading-relaxed ${style.box}`}>
            <span className="shrink-0 mt-0.5">{style.icon}</span>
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
  onReorder?: (item: CosmeticBagItem, direction: "up" | "down") => void;
}

/**
 * Список слотов фазы (AM или PM) из результата buildRoutinePlan:
 * свои средства с причинами выбора + missingSlot как «что докупить».
 */
export function PlanSlotList({ slots, lang, emptyTextKey, shelfItems, actions }: {
  slots: PlanSlot[];
  lang: "ru" | "en";
  emptyTextKey?: string;
  shelfItems?: CosmeticBagItem[];
  actions?: SlotActions;
}) {
  const { t } = useTranslation(lang);

  if (slots.length === 0) {
    return (
      <p className="text-[12px] text-text-tertiary italic px-1" data-testid="plan-slots-empty">
        {t(emptyTextKey ?? "cosmeticBag.cards.emptyPlan")}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {slots.map((slot, index) => {
        if (slot.item) {
          const meta = PRODUCT_TYPE_META[slot.item.productType] ?? PRODUCT_TYPE_META.other;
          const canMoveUp = slots.slice(0, index).some((s) => s.item);
          const canMoveDown = slots.slice(index + 1).some((s) => s.item);
          return (
            <div
              key={slot.slotKey}
              data-testid="plan-slot-item"
              className="group relative flex items-start gap-3 rounded-xl p-3 border border-border-main bg-surface shadow-sm"
            >
              <div className={`w-8 h-8 rounded-full ${meta.bg} ${meta.text} flex items-center justify-center font-bold text-[12px] shrink-0`}>
                {index + 1}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-0.5">
                  <span className={`text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md ${meta.bg} ${meta.text}`}>
                    {getProductTypeLabel(t, slot.item.productType)}
                  </span>
                  {slot.tags.map((tag) => (
                    <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                      {translateActiveTag(t, tag)}
                    </span>
                  ))}
                </div>
                <p className="text-[14px] font-medium text-text-primary">{slot.item.name}</p>
                {slot.reasons.length > 0 && (
                  <div className="mt-1 space-y-0.5">
                    {slot.reasons.map((reason, rIdx) => (
                      <p key={rIdx} className="text-[11px] text-text-secondary leading-relaxed">
                        {resolvePlanText(t, reason)}
                      </p>
                    ))}
                  </div>
                )}
              </div>
              {/* Inline-действия редактирования шаблона. Скрываются по
                  умолчанию и появляются при hover/фокусе на карточке —
                  визуальный шум минимален, но все кнопки под рукой. */}
              {actions && (actions.onEdit || actions.onRemove || actions.onReorder) && (
                <div className="flex flex-col gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                  {actions.onReorder && (
                    <button
                      onClick={() => actions.onReorder!(slot.item!, "up")}
                      disabled={!canMoveUp}
                      aria-label={t("cosmeticBag.slotMoveUp")}
                      data-testid="plan-slot-move-up"
                      className="p-1 rounded-md text-text-tertiary hover:text-primary hover:bg-primary/10 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                    >
                      <ChevronUp size={14} />
                    </button>
                  )}
                  {actions.onEdit && (
                    <button
                      onClick={() => actions.onEdit!(slot.item!)}
                      aria-label={t("cosmeticBag.slotEdit")}
                      data-testid="plan-slot-edit"
                      className="p-1 rounded-md text-text-tertiary hover:text-primary hover:bg-primary/10 transition-colors"
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                  {actions.onRemove && (
                    <button
                      onClick={() => actions.onRemove!(slot.item!)}
                      aria-label={t("cosmeticBag.slotRemove")}
                      data-testid="plan-slot-remove"
                      className="p-1 rounded-md text-text-tertiary hover:text-status-danger hover:bg-status-danger/10 transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                  {actions.onReorder && (
                    <button
                      onClick={() => actions.onReorder!(slot.item!, "down")}
                      disabled={!canMoveDown}
                      aria-label={t("cosmeticBag.slotMoveDown")}
                      data-testid="plan-slot-move-down"
                      className="p-1 rounded-md text-text-tertiary hover:text-primary hover:bg-primary/10 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                    >
                      <ChevronDown size={14} />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        }

        if (slot.missingSlot) {
          const shelfMatch = shelfItems && shelfItems.length > 0
            ? findFittingShelfItem(shelfItems, slot.missingSlot.type, slot.missingSlot.wantedActives)
            : null;
          return (
            <div
              key={slot.slotKey}
              data-testid="plan-slot-missing"
              className="flex items-start gap-3 rounded-xl p-3 border border-dashed border-amber-300 bg-amber-50/50"
            >
              <div className="w-8 h-8 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
                <ShoppingBag size={15} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold text-text-primary">
                  {getProductTypeLabel(t, slot.missingSlot.type)}
                </p>
                {slot.missingSlot.wantedActives.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {slot.missingSlot.wantedActives.map((tag) => (
                      <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                        {translateActiveTag(t, tag)}
                      </span>
                    ))}
                  </div>
                )}
                {slot.reasons.map((reason, rIdx) => (
                  <p key={rIdx} className="text-[11px] text-text-secondary leading-relaxed mt-1">
                    {resolvePlanText(t, reason)}
                  </p>
                ))}
                {shelfMatch && (
                  <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-emerald-50 border border-emerald-100 px-2.5 py-2" data-testid="plan-slot-shelf-hint">
                    <PackageCheck size={13} className="text-emerald-600 shrink-0 mt-0.5" />
                    <p className="text-[11px] text-emerald-700 leading-relaxed">
                      {t("cosmeticBag.shelfMatchHint", { name: shelfMatch.name })}
                    </p>
                  </div>
                )}
              </div>
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}

interface RoutineBoardProps {
  phase: "am" | "pm";
  slots: PlanSlot[];
  lang: "ru" | "en";
  onAddProduct: () => void;
  shelfItems?: CosmeticBagItem[];
  /**
   * Опциональные действия редактирования шаблона (редактировать / удалить /
   * переставить). Если переданы — каждый слот рендерит inline-кнопки,
   * позволяя пользователю править содержимое активной карточки напрямую.
   */
  slotActions?: SlotActions;
}

/**
 * Рендер AM/PM-плана дня из результата движка. Презентационный компонент:
 * стор не читает — слоты приходят пропом из useRoutinePlan.
 */
export function RoutineBoard({ phase, slots, lang, onAddProduct, shelfItems, slotActions }: RoutineBoardProps) {
  const { t } = useTranslation(lang);
  const isAm = phase === "am";

  return (
    <div className="rounded-2xl border border-border-main bg-surface p-4" data-testid={`routine-board-${phase}`}>
      <div className="flex items-center gap-2 mb-3">
        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${isAm ? "bg-amber-50" : "bg-indigo-50"}`}>
          {isAm ? <Sun size={16} className="text-amber-500" /> : <Moon size={16} className="text-indigo-500" />}
        </div>
        <h3 className="font-serif font-bold text-[16px] text-text-primary">
          {t(isAm ? "cosmeticBag.wizardAmRoutine" : "cosmeticBag.wizardPmRoutine")}
        </h3>
      </div>

      <PlanSlotList slots={slots} lang={lang} shelfItems={shelfItems} actions={slotActions} />

      <button
        onClick={onAddProduct}
        className="mt-3 w-full rounded-xl border border-dashed border-border-light px-3 py-2.5 flex items-center justify-center gap-1.5 text-text-tertiary hover:border-primary hover:text-primary transition-colors text-[12px] font-medium"
      >
        <Plus size={14} /> {t("cosmeticBag.boardAddProduct")}
      </button>
    </div>
  );
}
