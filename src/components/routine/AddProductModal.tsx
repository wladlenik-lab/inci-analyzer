import React, { useState } from 'react';
import { useAppStore } from '../../store';
import { CosmeticBagItem, ProductType, RoutineType } from '../../types';
import { parseCosmeticBagComposition } from '../../services';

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
};

interface AddProductModalProps {
  routineType: RoutineType;
  onClose: () => void;
}

export function AddProductModal({ routineType, onClose }: AddProductModalProps) {
  const { addToCosmeticBag } = useAppStore();
  const [name, setName] = useState('');
  const [productType, setProductType] = useState<ProductType>('serum');
  const [rawComposition, setRawComposition] = useState('');
  const [timeOfDay, setTimeOfDay] = useState<'am' | 'pm' | 'both'>(routineType);
  const [step, setStep] = useState<'info' | 'composition' | 'analyzing' | 'review'>('info');
  const [parsedIngredients, setParsedIngredients] = useState<any[]>([]);
  const [parseSummary, setParseSummary] = useState<any>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState('');

  const handleParse = async () => {
    if (!rawComposition.trim()) {
      setParsedIngredients([]);
      setParseSummary(null);
      setStep('review');
      return;
    }

    setIsParsing(true);
    setParseError('');
    setStep('analyzing');

    try {
      const result = await parseCosmeticBagComposition(rawComposition.trim(), productType);
      setParsedIngredients(result.ingredients || []);
      setParseSummary(result.summary || null);
      setStep('review');
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      setParseError(`Ошибка: ${errorMessage}. Сохранить без анализа?`);
      setStep('composition');
    } finally {
      setIsParsing(false);
    }
  };

  const handleAdd = () => {
    if (!name.trim()) return;

    const newItem: CosmeticBagItem = {
      id: Math.random().toString(36).slice(2),
      name: name.trim(),
      productType,
      ingredients: parsedIngredients,
      rawComposition: rawComposition.trim() || undefined,
      isFromCatalog: false,
      addedAt: new Date().toISOString(),
      timeOfDay,
    };

    addToCosmeticBag(newItem);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border-main">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-primary">Добавить продукт</h2>
            <button
              onClick={onClose}
              className="p-2 text-text-tertiary hover:text-secondary transition-colors"
            >
              ✕
            </button>
          </div>
        </div>

        {step === 'info' && (
          <div className="p-6 space-y-6">
            {/* Product Name */}
            <div>
              <label className="block text-sm font-medium text-primary mb-2">
                Название продукта
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Например: Увлажняющий крем"
                className="w-full px-4 py-3 rounded-xl border border-border-main focus:outline-none focus:border-primary"
              />
            </div>

            {/* Product Type */}
            <div>
              <label className="block text-sm font-medium text-primary mb-2">
                Тип продукта
              </label>
              <select
                value={productType}
                onChange={(e) => setProductType(e.target.value as ProductType)}
                className="w-full px-4 py-3 rounded-xl border border-border-main focus:outline-none focus:border-primary bg-white"
              >
                {Object.entries(PRODUCT_TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            {/* Time of Day */}
            <div>
              <label className="block text-sm font-medium text-primary mb-2">
                Когда использовать
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => setTimeOfDay('am')}
                  className={`py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                    timeOfDay === 'am'
                      ? 'bg-primary text-white'
                      : 'bg-[#F5F1ED] text-[#8B7355] hover:bg-[#E8E0D8]'
                  }`}
                >
                  Утро
                </button>
                <button
                  onClick={() => setTimeOfDay('pm')}
                  className={`py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                    timeOfDay === 'pm'
                      ? 'bg-primary text-white'
                      : 'bg-[#F5F1ED] text-[#8B7355] hover:bg-[#E8E0D8]'
                  }`}
                >
                  Вечер
                </button>
                <button
                  onClick={() => setTimeOfDay('both')}
                  className={`py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                    timeOfDay === 'both'
                      ? 'bg-primary text-white'
                      : 'bg-[#F5F1ED] text-[#8B7355] hover:bg-[#E8E0D8]'
                  }`}
                >
                  В оба
                </button>
              </div>
            </div>

            <div className="flex space-x-3 pt-4">
              <button
                onClick={onClose}
                className="flex-1 py-3 rounded-xl border border-border-main text-secondary font-medium"
              >
                Отмена
              </button>
              <button
                onClick={() => setStep('composition')}
                className="flex-1 py-3 rounded-xl bg-primary text-white font-medium"
              >
                Далее
              </button>
            </div>
          </div>
        )}

        {step === 'composition' && (
          <div className="p-6 space-y-6">
            <div>
              <label className="block text-sm font-medium text-primary mb-2">
                Состав (необязательно)
              </label>
              <p className="text-xs text-text-tertiary mb-2">
                Укажите состав для анализа. Можно скопировать с упаковки.
              </p>
              {parseError && (
                <p className="text-xs text-orange-600 mb-2">{parseError}</p>
              )}
              <textarea
                value={rawComposition}
                onChange={(e) => setRawComposition(e.target.value)}
                placeholder="Aqua, Niacinamide, Zinc PCA, Glycerin..."
                rows={5}
                className="w-full px-4 py-3 rounded-xl border border-border-main focus:outline-none focus:border-primary resize-none text-sm"
              />
            </div>

            <div className="flex space-x-3 pt-4">
              <button
                onClick={() => setStep('info')}
                className="flex-1 py-3 rounded-xl border border-border-main text-secondary font-medium"
              >
                Назад
              </button>
              <button
                onClick={handleParse}
                disabled={isParsing}
                className="flex-1 py-3 rounded-xl bg-primary text-white font-medium disabled:opacity-50"
              >
                {isParsing ? 'Анализ...' : rawComposition.trim() ? 'Анализировать' : 'Пропустить'}
              </button>
            </div>
          </div>
        )}

        {step === 'analyzing' && (
          <div className="py-12 text-center">
            <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <p className="text-secondary font-medium">Анализируем состав...</p>
            <p className="text-xs text-text-tertiary mt-2">Это займет несколько секунд</p>
          </div>
        )}

        {step === 'review' && (
          <div className="space-y-4">
            {/* Analysis Summary */}
            {parseSummary && (
              <div className="bg-[#F5F1ED] rounded-xl p-4">
                <h3 className="font-medium text-primary mb-2">Результат анализа</h3>
                <div className="flex gap-2 text-sm mb-2">
                  <span>🟢 {parseSummary.good}</span>
                  <span>🟡 {parseSummary.warning}</span>
                  <span>🔴 {parseSummary.bad}</span>
                </div>
                <p className="text-sm text-text-tertiary">{parseSummary.summary}</p>
              </div>
            )}

            {/* Product Info */}
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-primary">{name}</h3>
                  <p className="text-sm text-text-tertiary">{PRODUCT_TYPE_LABELS[productType]}</p>
                </div>
                <div className="text-right">
                  <span className={`text-xs px-2 py-1 rounded-full ${
                    timeOfDay === 'am' ? 'bg-yellow-100 text-yellow-800' :
                    timeOfDay === 'pm' ? 'bg-indigo-100 text-indigo-800' :
                    'bg-purple-100 text-purple-800'
                  }`}>
                    {timeOfDay === 'am' ? 'Утро' : timeOfDay === 'pm' ? 'Вечер' : 'Утро + Вечер'}
                  </span>
                </div>
              </div>

              {parsedIngredients.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium text-primary mb-2">Найденные ингредиенты ({parsedIngredients.length})</h4>
                  <div className="max-h-32 overflow-y-auto bg-[#F5F1ED] rounded-lg p-3">
                    <div className="space-y-1">
                      {parsedIngredients.slice(0, 10).map((ingredient, index) => (
                        <div key={index} className="text-xs">
                          <span className="font-medium">{ingredient.name}</span>
                          {ingredient.purpose && (
                            <span className="text-text-tertiary ml-2">- {ingredient.purpose}</span>
                          )}
                        </div>
                      ))}
                      {parsedIngredients.length > 10 && (
                        <div className="text-xs text-text-tertiary italic">
                          ... и еще {parsedIngredients.length - 10} ингредиентов
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-border-main flex space-x-3">
              <button
                onClick={() => setStep('composition')}
                className="flex-1 py-3 rounded-xl border border-border-main text-secondary font-medium"
              >
                Назад
              </button>
              <button
                onClick={handleAdd}
                className="flex-1 py-3 rounded-xl bg-primary text-white font-medium"
              >
                Добавить в косметичку
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
