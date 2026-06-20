import React, { useState, useCallback } from 'react';
import { useAppStore } from '../../store';
import { CosmeticBagItem, ProductType } from '../../types';
import { parseRawCompositionLocally, autoDetectProductType } from '../../services';
import { MAX_INCI_LENGTH } from '../../utils/inciParser';
import { Sparkles, AlertCircle } from 'lucide-react';

const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  cleanser: 'Очищение',
  toner: 'Тонер',
  serum: 'Сыворотка',
  essence: 'Эссенция',
  ampoule: 'Ампула',
  cream: 'Крем',
  eye_cream: 'Крем для глаз',
  mask: 'Маска',
  spf: 'SPF',
  other: 'Другое',
  shampoo: 'Шампунь',
  conditioner: 'Кондиционер',
  hair_mask: 'Маска для волос',
  hair_oil: 'Масло для волос',
  hair_serum: 'Сыворотка для волос',
  leave_in: 'Несмываемый уход',
  scalp_care: 'Уход за кожей головы',
  hair_spf: 'SPF для волос',
  styling: 'Стайлинг',
  scalp_scrub: 'Скраб для кожи головы',
};

interface AddProductModalProps {
  onClose: () => void;
}

export function AddProductModal({ onClose }: AddProductModalProps) {
  const { addToCosmeticBag } = useAppStore();
  const [name, setName] = useState('');
  const [productType, setProductType] = useState<ProductType>('other');
  const [rawComposition, setRawComposition] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState('');
  const [parsedIngredients, setParsedIngredients] = useState<any[]>([]);
  const [parseSummary, setParseSummary] = useState<{ total: number; known: number } | null>(null);
  const [expiryDate, setExpiryDate] = useState('');

  const handleCompositionChange = useCallback((value: string) => {
    if (value.length > MAX_INCI_LENGTH) return; // silently ignore oversized input
    setRawComposition(value);
    setParseError('');
    if (value.trim().length > 20) {
      const detected = autoDetectProductType(value);
      setProductType(detected);
    }
  }, []);

  const handleParse = async () => {
    if (!rawComposition.trim()) {
      setParseError('Состав обязателен. Вставьте INCI с упаковки.');
      return;
    }

    setIsParsing(true);
    setParseError('');

    try {
      const result = await parseRawCompositionLocally(rawComposition.trim());
      setParsedIngredients(result.ingredients || []);
      setParseSummary(result.summary || null);

      const detected = autoDetectProductType(rawComposition);
      setProductType(detected);

      if (!name.trim()) {
        setName(PRODUCT_TYPE_LABELS[detected]);
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      setParseError('Не удалось распознать состав. Проверьте формат и попробуйте снова.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleAdd = () => {
    if (!name.trim()) {
      setParseError('Введите название продукта');
      return;
    }
    if (!rawComposition.trim()) {
      setParseError('Состав обязателен');
      return;
    }
    if (parsedIngredients.length === 0) {
      setParseError('Сначала проанализируйте состав');
      return;
    }

    const newItem: CosmeticBagItem = {
      id: crypto.randomUUID(),
      name: name.trim(),
      productType,
      ingredients: parsedIngredients,
      rawComposition: rawComposition.trim(),
      isFromCatalog: false,
      addedAt: new Date().toISOString(),
      timeOfDay: 'shelf',
      expiryDate: expiryDate || undefined,
    };

    addToCosmeticBag(newItem);
    onClose();
  };

  const canAdd = name.trim() && rawComposition.trim() && parsedIngredients.length > 0;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-60">
      <div className="bg-surface rounded-t-2xl sm:rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-border-main flex items-center justify-between sticky top-0 bg-surface z-10">
          <h2 className="font-serif font-bold text-[20px] text-text-primary">Добавить продукт</h2>
          <button
            onClick={onClose}
            className="p-2 text-text-tertiary hover:text-text-secondary transition-colors"
            aria-label="Закрыть"
          >
            ✕
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Name */}
          <div>
            <label className="block text-sm font-medium text-text-primary mb-2">
              Название продукта
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Например: The Ordinary Niacinamide"
              className="w-full px-4 py-3 rounded-xl border border-border-main focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary bg-background text-text-primary"
            />
          </div>

          {/* Composition — main field */}
          <div>
            <label className="block text-sm font-medium text-text-primary mb-2">
              Состав (INCI) <span className="text-status-danger">*</span>
            </label>
            <p className="text-xs text-text-tertiary mb-2">
              Скопируйте состав с упаковки или сайта и вставьте (Ctrl+V). Состав обязателен для анализа.
            </p>
            <textarea
              value={rawComposition}
              onChange={(e) => handleCompositionChange(e.target.value)}
              maxLength={MAX_INCI_LENGTH}
              placeholder="Aqua, Niacinamide, Zinc PCA, Glycerin..."
              rows={6}
              className="w-full px-4 py-3 rounded-xl border border-border-main focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary resize-none text-sm bg-background text-text-primary"
            />
            {parseError && (
              <div className="flex items-center gap-1.5 mt-2 text-xs text-status-danger">
                <AlertCircle size={14} />
                <span>{parseError}</span>
              </div>
            )}
          </div>

          {/* Product Type Chips */}
          <div>
            <label className="block text-sm font-medium text-text-primary mb-3">
              Тип продукта
            </label>
            <div className="flex flex-wrap gap-2">
              {(Object.entries(PRODUCT_TYPE_LABELS) as [ProductType, string][]).map(([value, label]) => {
                const isActive = productType === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setProductType(value)}
                    className={`px-3.5 py-2 rounded-xl text-[13px] font-medium border transition-all ${
                      isActive
                        ? "bg-primary text-white border-primary shadow-sm"
                        : "bg-surface text-text-secondary border-border-main hover:border-primary/50"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {rawComposition.trim().length > 20 && (
              <p className="text-xs text-text-tertiary mt-2">
                <Sparkles size={12} className="inline mr-1" />
                Определено автоматически по составу
              </p>
            )}
          </div>

          {/* Expiry Date */}
          <div>
            <label className="block text-sm font-medium text-text-primary mb-2">
              Срок годности (необязательно)
            </label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-border-main focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary bg-background text-text-primary"
            />
          </div>

          {/* Parse result preview */}
          {parsedIngredients.length > 0 && (
            <div className="bg-surface-secondary rounded-xl p-4 border border-border-light">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-text-primary">
                  Распознано {parsedIngredients.length} ингредиентов
                </span>
                {parseSummary && (
                  <span className="text-xs text-text-tertiary">
                    {parseSummary.known} из {parseSummary.total} в базе
                  </span>
                )}
              </div>
              <div className="max-h-24 overflow-y-auto space-y-1">
                {parsedIngredients.slice(0, 8).map((ing, idx) => (
                  <div key={idx} className="text-xs text-text-secondary">
                    <span className={
                      ing.rating === 'good' ? 'text-green-600' :
                      ing.rating === 'bad' ? 'text-red-500' :
                      ing.rating === 'warning' ? 'text-orange-500' :
                      'text-text-tertiary'
                    }>
                      {ing.name}
                    </span>
                  </div>
                ))}
                {parsedIngredients.length > 8 && (
                  <div className="text-xs text-text-tertiary italic">
                    ...и еще {parsedIngredients.length - 8}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="px-5 py-4 border-t border-border-main sticky bottom-0 bg-surface flex gap-3 pb-safe">
          <button
            onClick={onClose}
            className="flex-1 py-3 rounded-xl border border-border-main text-text-secondary font-medium hover:bg-surface-secondary transition-colors"
          >
            Отмена
          </button>
          {!parsedIngredients.length ? (
            <button
              onClick={handleParse}
              disabled={isParsing || !rawComposition.trim()}
              className="flex-1 py-3 rounded-xl bg-primary text-white font-medium disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isParsing ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Анализ...
                </>
              ) : (
                <>
                  <Sparkles size={18} />
                  Анализировать
                </>
              )}
            </button>
          ) : (
            <button
              onClick={handleAdd}
              disabled={!canAdd}
              className="flex-1 py-3 rounded-xl bg-primary text-white font-medium disabled:opacity-50"
            >
              Добавить на Полку
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
