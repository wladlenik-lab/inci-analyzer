import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useAppStore } from '../../store';
import { CosmeticBagItem, ProductType, RoutineType } from '../../types';
import { parseRawCompositionLocally, autoDetectProductType } from '../../services';
import { MAX_INCI_LENGTH } from '../../utils/inciParser';
import { useTranslation } from '../../i18n';
import { getProductTypeLabel } from '../../utils/translationUtils';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { Sparkles, AlertCircle, Sun, Moon, Package, Search } from 'lucide-react';

/* Порядок чипов: лицевая «лестница ухода», затем «другое» и волосяные группы. */
const PRODUCT_TYPES: ProductType[] = [
  'cleanser',
  'toner',
  'exfoliant',
  'serum',
  'essence',
  'ampoule',
  'retinol',
  'spot_treatment',
  'cream',
  'face_oil',
  'eye_cream',
  'mask',
  'pads',
  'spf',
  'other',
  'shampoo',
  'conditioner',
  'hair_mask',
  'hair_oil',
  'hair_serum',
  'leave_in',
  'scalp_care',
  'hair_spf',
  'styling',
  'scalp_scrub',
];

interface AddProductModalProps {
  onClose: () => void;
  /** Есть в каталоге: искать по названию, а не набирать состав. */
  onFindInCatalog?: () => void;
  /** Куда по умолчанию положить средство: вкладка, с которой открыли модалку. */
  initialTimeOfDay?: RoutineType;
}

/**
 * Добавление средства в один тап (вариант А): парсинг + валидация + добавление
 * выполняются атомарно одной кнопкой, после сохранения окно закрывается,
 * кнопка «Добавить продукт» на экране остаётся на месте. В следующий раз
 * форма открывается пустой.
 */
export function AddProductModal({
  onClose,
  onFindInCatalog,
  initialTimeOfDay = 'shelf',
}: AddProductModalProps) {
  const dialogRef = useDialogA11y<HTMLDivElement>(true, onClose);
  const addToCosmeticBag = useAppStore((s) => s.addToCosmeticBag);
  const addToast = useAppStore((s) => s.addToast);
  const language = useAppStore((s) => s.profile.language);
  const { t } = useTranslation(language);
  const tk = (key: string, params?: Record<string, unknown>) =>
    String(t(`cosmeticBag.addProduct.${key}`, params));

  const [name, setName] = useState('');
  const [productType, setProductType] = useState<ProductType>('other');
  /**
   * Человек нажимал чип типа сам. Автоопределение больше не имеет права
   * перезаписывать этот выбор: до 07.10.2026 модалка молча ставила результат
   * детектора при каждом вводе, и средство уезжало в косметичку с неверной
   * формой (а тип средства — это ещё и слот рутины, и заголовок разбора).
   */
  const [typeTouched, setTypeTouched] = useState(false);
  /** Что видно по составу, если выбор уже сделан руками — только подсказка. */
  const [suggestion, setSuggestion] = useState<ProductType | null>(null);
  const [rawComposition, setRawComposition] = useState('');
  const [timeOfDay, setTimeOfDay] = useState<RoutineType>(initialTimeOfDay);
  const [isAdding, setIsAdding] = useState(false);
  const [parseError, setParseError] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const inciRef = useRef<HTMLTextAreaElement>(null);

  const handleCompositionChange = useCallback((value: string) => {
    if (value.length > MAX_INCI_LENGTH) return; // silently ignore oversized input
    setRawComposition(value);
    setParseError('');
  }, []);

  /**
   * Форма пересчитывается по составу И по названию. Порядок ввода не предсказуем:
   * человек мог вставить INCI первым и только потом написать «Тонер …» — либо
   * наоборот. Прежняя версия детектировала лишь в обработнике вставки, поэтому
   * название, дописанное после, на тип не влияло вовсе.
   *
   * Пока чип типа не тронут руками, детектор заполняет его; после ручного выбора
   * он только предлагает вариант в один тап.
   */
  useEffect(() => {
    if (rawComposition.trim().length <= 20) {
      setSuggestion(null);
      return;
    }
    const detected = autoDetectProductType(rawComposition, name);
    if (detected === 'other') {
      setSuggestion(null);
      return;
    }
    if (typeTouched) {
      setSuggestion(detected === productType ? null : detected);
    } else {
      // Identical setState is a no-op in React, so this does not oscillate.
      setProductType(detected);
    }
  }, [rawComposition, name, typeTouched, productType]);

  const destLabel = (dest: RoutineType) =>
    dest === 'am' ? tk('destAm') : dest === 'pm' ? tk('destPm') : tk('destShelf');

  /* Единая кнопка: распознали состав → добавили. Ошибка — inline, модалка не закрывается. */
  const handleSubmit = async () => {
    if (isAdding) return;
    if (!rawComposition.trim()) {
      setParseError(tk('errorComposition'));
      return;
    }

    setIsAdding(true);
    setParseError('');

    try {
      const result = await parseRawCompositionLocally(rawComposition.trim());
      const ingredients = result?.ingredients ?? [];
      if (ingredients.length === 0) {
        setParseError(tk('errorParse'));
        return;
      }

      const finalName = name.trim() || getProductTypeLabel(t, productType);
      const newItem: CosmeticBagItem = {
        id: crypto.randomUUID(),
        name: finalName,
        productType,
        ingredients,
        rawComposition: rawComposition.trim(),
        isFromCatalog: false,
        compositionComplete: true,
        addedAt: new Date().toISOString(),
        timeOfDay,
        expiryDate: expiryDate || undefined,
      };

      addToCosmeticBag(newItem);
      addToast(tk('addedToast', { name: finalName, dest: destLabel(timeOfDay) }), 'success');
      // Вариант А: сохранили → окно закрылось, форма в следующий раз пустая.
      onClose();
    } catch {
      setParseError(tk('errorParse'));
    } finally {
      setIsAdding(false);
    }
  };

  const submitLabel =
    timeOfDay === 'am' ? tk('submitAm') : timeOfDay === 'pm' ? tk('submitPm') : tk('submitShelf');

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={tk('title')}
        tabIndex={-1}
        className="bg-surface max-h-[90dvh] w-full max-w-lg overflow-x-hidden overflow-y-auto rounded-t-2xl shadow-xl outline-none sm:rounded-2xl"
      >
        {/* Header */}
        <div className="border-border-main bg-surface sticky top-0 z-10 flex items-center justify-between border-b px-5 py-4">
          <h2 className="text-text-primary font-serif text-[20px] font-bold">{tk('title')}</h2>
          <button
            data-testid="add-product-close"
            onClick={onClose}
            className="text-text-tertiary hover:text-text-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors"
            aria-label={tk('closeAria')}
          >
            ✕
          </button>
        </div>

        <div className="space-y-5 p-5">
          {onFindInCatalog && (
            <button
              type="button"
              data-testid="add-product-catalog"
              onClick={onFindInCatalog}
              className="bg-tile-sage flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left"
            >
              <Search size={20} aria-hidden className="text-primary shrink-0" />
              <span className="min-w-0">
                <span className="text-text-primary block text-[15px] font-semibold">
                  {tk('catalogTitle')}
                </span>
                <span className="text-text-secondary block text-[13px] leading-snug">
                  {tk('catalogHint')}
                </span>
              </span>
            </button>
          )}
          {/* Name */}
          <div>
            <label className="text-text-primary mb-2 block text-sm font-medium">
              {tk('nameLabel')}
            </label>
            <input
              data-testid="add-product-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tk('namePlaceholder')}
              className="border-border-main focus:ring-primary/30 focus:border-primary bg-background text-text-primary w-full rounded-xl border px-4 py-3 focus:ring-2 focus:outline-none"
            />
          </div>

          {/* Composition — main field */}
          <div>
            <label className="text-text-primary mb-2 block text-sm font-medium">
              {tk('inciLabel')} <span className="text-status-danger">*</span>
            </label>
            <p className="text-text-tertiary mb-2 text-xs">{tk('inciHint')}</p>
            <textarea
              ref={inciRef}
              data-testid="add-product-inci"
              value={rawComposition}
              onChange={(e) => handleCompositionChange(e.target.value)}
              maxLength={MAX_INCI_LENGTH}
              placeholder="Aqua, Niacinamide, Zinc PCA, Glycerin..."
              rows={6}
              className="border-border-main focus:ring-primary/30 focus:border-primary bg-background text-text-primary w-full resize-none rounded-xl border px-4 py-3 text-sm focus:ring-2 focus:outline-none"
            />
            {parseError && (
              <div className="text-status-danger mt-2 flex items-center gap-1.5 text-xs">
                <AlertCircle size={14} />
                <span>{parseError}</span>
              </div>
            )}
          </div>

          {/* Destination segmented control */}
          <div>
            <label className="text-text-primary mb-2 block text-sm font-medium">
              {tk('destLabel')}
            </label>
            <div className="bg-surface-secondary flex gap-1.5 rounded-2xl p-1.5 shadow-inner">
              {(['am', 'pm', 'shelf'] as RoutineType[]).map((dest) => {
                const Icon = dest === 'am' ? Sun : dest === 'pm' ? Moon : Package;
                const isActive = timeOfDay === dest;
                return (
                  <button
                    key={dest}
                    type="button"
                    data-testid={`add-product-dest-${dest}`}
                    onClick={() => setTimeOfDay(dest)}
                    aria-pressed={isActive}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-[12px] font-bold transition-all ${
                      isActive
                        ? dest === 'am'
                          ? 'bg-status-warning-light text-status-warning shadow-sm'
                          : dest === 'pm'
                            ? 'bg-indigo-50 text-indigo-700 shadow-sm dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'bg-surface text-primary shadow-sm'
                        : 'text-text-tertiary hover:text-text-secondary'
                    }`}
                  >
                    <Icon size={14} />
                    {destLabel(dest)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Product Type Chips */}
          <div>
            <label className="text-text-primary mb-3 block text-sm font-medium">
              {tk('typeLabel')}
            </label>
            <div className="flex flex-wrap gap-2">
              {PRODUCT_TYPES.map((value) => {
                const isActive = productType === value;
                return (
                  <button
                    key={value}
                    type="button"
                    data-testid={`add-product-type-${value}`}
                    onClick={() => {
                      setProductType(value);
                      setTypeTouched(true);
                      setSuggestion(null);
                    }}
                    aria-pressed={isActive}
                    className={`rounded-xl border px-3.5 py-2 text-[13px] font-medium transition-all ${
                      isActive
                        ? 'bg-primary border-primary text-text-on-primary shadow-sm'
                        : 'bg-surface text-text-secondary border-border-main hover:border-primary/50'
                    }`}
                  >
                    {getProductTypeLabel(t, value)}
                  </button>
                );
              })}
            </div>
            {rawComposition.trim().length > 20 && (
              <p className="text-text-tertiary mt-2 text-xs">
                <Sparkles size={12} className="mr-1 inline" />
                {tk('autoDetected')}
              </p>
            )}
            {/* Выбор человека не переписывается: предложение — отдельный тап. */}
            {suggestion && suggestion !== productType && (
              <button
                type="button"
                data-testid="add-product-type-suggestion"
                onClick={() => {
                  setProductType(suggestion);
                  setSuggestion(null);
                }}
                className="border-primary text-primary bg-primary-soft mt-2 flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-[12px] font-medium active:scale-[0.99]"
              >
                <Sparkles size={13} className="shrink-0" />
                <span className="flex-1">
                  {tk('typeSuggestion', { type: getProductTypeLabel(t, suggestion) })}
                </span>
                <span className="font-bold">{tk('typeSuggestionApply')}</span>
              </button>
            )}
          </div>

          {/* Expiry Date */}
          <div>
            <label className="text-text-primary mb-2 block text-sm font-medium">
              {tk('expiryLabel')}
            </label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="border-border-main focus:ring-primary/30 focus:border-primary bg-background text-text-primary w-full rounded-xl border px-4 py-3 focus:ring-2 focus:outline-none"
            />
          </div>
        </div>

        {/* Actions */}
        <div className="border-border-main bg-surface pb-safe-4 sticky bottom-0 flex gap-3 border-t px-5 pt-4">
          <button
            onClick={onClose}
            className="border-border-main text-text-secondary hover:bg-surface-secondary flex-1 rounded-xl border py-3 font-medium transition-colors"
          >
            {tk('cancel')}
          </button>
          <button
            data-testid="add-product-submit"
            onClick={handleSubmit}
            disabled={isAdding}
            className="bg-primary hover:bg-primary-dark text-text-on-primary flex flex-1 items-center justify-center gap-2 rounded-xl py-3 font-medium disabled:opacity-50"
          >
            {isAdding ? (
              <>
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                {tk('adding')}
              </>
            ) : (
              submitLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
