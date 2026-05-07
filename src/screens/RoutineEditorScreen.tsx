import React, { useState } from 'react';
import { useAppStore } from '../store/appStore';
import { Plus, Trash2, X, ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../i18n';
import type { CosmeticBagItem, ProductType } from '../types';

type ProductTypeLabel = Record<ProductType, string>;

const PRODUCT_TYPE_LABELS: ProductTypeLabel = {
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

const ROUTINE_ORDER: Record<string, number> = {
  cleanser: 1, toner: 2, essence: 3, ampoule: 4,
  serum: 5, eye_cream: 6, cream: 7, mask: 8, spf: 9, other: 10
};

export function RoutineEditorScreen() {
  const { profile, history, cosmeticBag, addToCosmeticBag, updateProfile, addToast } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [routineName, setRoutineName] = useState('Моя рутина');
  const [routineType, setRoutineType] = useState<'am' | 'pm'>('am');
  const [selectedProducts, setSelectedProducts] = useState<CosmeticBagItem[]>([]);

  const availableProductsFromHistory = history.map(analysis => ({
    id: `from-history-${analysis.id}`,
    name: analysis.productTypeRu,
    productType: analysis.productType as ProductType,
    ingredients: analysis.ingredients,
    rawComposition: analysis.rawComposition,
    isFromCatalog: false,
    addedAt: new Date().toISOString(),
    timeOfDay: 'both' as const,
  }));

  const handleAddFromHistory = (item: CosmeticBagItem) => {
    if (!selectedProducts.find(p => p.id === item.id)) {
      setSelectedProducts([
        ...selectedProducts,
        { ...item, timeOfDay: routineType }
      ]);
    } else {
      addToast(t('routineEditor.productAlreadyAdded') || 'Продукт уже добавлен', 'warning');
    }
  };

  const handleRemoveProduct = (id: string) => {
    setSelectedProducts(selectedProducts.filter(p => p.id !== id));
  };

  const handleSaveRoutine = () => {
    selectedProducts.forEach(product => addToCosmeticBag(product));
    addToast(t('routineEditor.routineSaved') || 'Рутина сохранена!', 'success');
    navigate('/cosmeticbag');
  };

  const sortedProducts = [...selectedProducts].sort(
    (a, b) => (ROUTINE_ORDER[a.productType] || 99) - (ROUTINE_ORDER[b.productType] || 99)
  );

  return (
    <div className="flex-1 flex flex-col bg-background">
      {/* Header */}
      <div className="px-4 py-4 bg-surface border-b border-[#E8E8E4] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/cosmeticbag')} className="p-2 -ml-2">
            <ChevronLeft size={24} />
          </button>
          <div>
            <h1 className="text-xl font-bold text-text-primary">
              {t('routineEditor.title') || 'Редактор рутин'}
            </h1>
            <p className="text-sm text-text-secondary">
              {t('routineEditor.subtitle') || 'Создайте утреннюю или вечернюю рутину'}
            </p>
          </div>
        </div>
      </div>

      {/* Form */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {/* Routine Name */}
        <div className="mb-6">
          <label className="block text-sm font-medium text-text-primary mb-2">
            {t('routineEditor.routineName') || 'Название рутин'}
          </label>
          <input
            type="text"
            value={routineName}
            onChange={(e) => setRoutineName(e.target.value)}
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border-main focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder={t('routineEditor.routineNamePlaceholder') || 'Например: Утро лето'}
          />
        </div>

        {/* Routine Type */}
        <div className="mb-6">
          <label className="block text-sm font-medium text-text-primary mb-2">
            {t('routineEditor.routineType') || 'Тип рутины'}
          </label>
          <div className="flex gap-2">
            <button
              onClick={() => setRoutineType('am')}
              className={`flex-1 py-3 rounded-xl text-sm font-medium transition-colors ${
                routineType === 'am' 
                  ? 'bg-primary text-white' 
                  : 'bg-surface-secondary text-text-secondary'
              }`}
            >
              {t('routineEditor.morning') || 'Утро'}
            </button>
            <button
              onClick={() => setRoutineType('pm')}
              className={`flex-1 py-3 rounded-xl text-sm font-medium transition-colors ${
                routineType === 'pm' 
                  ? 'bg-primary text-white' 
                  : 'bg-surface-secondary text-text-secondary'
              }`}
            >
              {t('routineEditor.evening') || 'Вечер'}
            </button>
          </div>
        </div>

        {/* Selected Products */}
        {selectedProducts.length > 0 && (
          <div className="mb-6">
            <label className="block text-sm font-medium text-text-primary mb-2">
              {t('routineEditor.selectedProducts') || 'Выбранные продукты'}
            </label>
            <div className="space-y-2">
              {sortedProducts.map((product, index) => (
                <div
                  key={product.id}
                  className="flex items-center justify-between p-3 bg-surface border border-border-main rounded-xl"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 flex items-center justify-center bg-primary-light rounded-full text-primary font-bold text-sm">
                      {index + 1}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-text-primary">{product.name}</p>
                      <p className="text-xs text-text-secondary">
                        {PRODUCT_TYPE_LABELS[product.productType]}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleRemoveProduct(product.id)}
                    className="p-2 text-[#999999] hover:text-red-500"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Available Products From History */}
        {availableProductsFromHistory.length > 0 && (
          <div>
            <label className="block text-sm font-medium text-text-primary mb-2">
              {t('routineEditor.fromHistory') || 'Из истории'}
            </label>
            <div className="space-y-2">
              {availableProductsFromHistory.map(product => (
                <button
                  key={product.id}
                  onClick={() => handleAddFromHistory(product)}
                  className="w-full p-3 bg-surface border border-border-main rounded-xl text-left hover:bg-surface-secondary"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-sm font-medium text-text-primary">{product.name}</p>
                      <p className="text-xs text-text-secondary">
                        {PRODUCT_TYPE_LABELS[product.productType]}
                      </p>
                    </div>
                    <Plus size={18} className="text-primary" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Save Button */}
      <div className="px-4 py-4 bg-surface border-t border-[#E8E8E4]">
        <button
          onClick={handleSaveRoutine}
          disabled={selectedProducts.length === 0}
          className="w-full py-4 rounded-xl bg-primary text-white font-medium disabled:bg-gray-300 disabled:cursor-not-allowed"
        >
          {t('routineEditor.save') || 'Сохранить рутину'}
        </button>
      </div>
    </div>
  );
}
