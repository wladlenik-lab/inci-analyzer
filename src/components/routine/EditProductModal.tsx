import React, { useState } from 'react';
import { useAppStore } from '../../store';
import { CosmeticBagItem, ProductType } from '../../types';
import { parseRawCompositionLocally } from '../../services';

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

interface EditProductModalProps {
  product: CosmeticBagItem;
  onClose: () => void;
}

export function EditProductModal({ product, onClose }: EditProductModalProps) {
  const { updateCosmeticBag, addToast } = useAppStore();
  const [name, setName] = useState(product.name);
  const [productType, setProductType] = useState<ProductType>(product.productType);
  const [rawComposition, setRawComposition] = useState(product.rawComposition || '');
  const [expiryDate, setExpiryDate] = useState(product.expiryDate || '');
  const [isLoading, setIsLoading] = useState(false);

  const handleUpdate = async () => {
    if (!name.trim()) {
      addToast('Введите название продукта', 'warning');
      return;
    }

    setIsLoading(true);
    try {
      // Если изменился состав, парсим его
      let ingredients = product.ingredients;
      if (rawComposition.trim() && rawComposition !== product.rawComposition) {
        const result = await parseRawCompositionLocally(rawComposition);
        ingredients = result.ingredients;
      }

      await updateCosmeticBag(product.id, {
        name: name.trim(),
        productType,
        ingredients,
        rawComposition: rawComposition.trim() || undefined,
        expiryDate: expiryDate || undefined,
      });

      onClose();
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('Error updating product:', error);
      }
      addToast('Ошибка при обновлении продукта. Попробуйте снова.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border-main">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-primary">Редактировать продукт</h2>
            <button
              onClick={onClose}
              className="p-2 text-text-tertiary hover:text-secondary transition-colors"
            >
              ✕
            </button>
          </div>
        </div>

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

          {/* Expiry Date */}
          <div>
            <label className="block text-sm font-medium text-primary mb-2">
              Срок годности
            </label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-border-main focus:outline-none focus:border-primary bg-white"
            />
          </div>

          {/* Composition */}
          <div>
            <label className="block text-sm font-medium text-primary mb-2">
              Состав (необязательно)
            </label>
            <textarea
              value={rawComposition}
              onChange={(e) => setRawComposition(e.target.value)}
              placeholder="Aqua, Niacinamide, Zinc PCA, Glycerin..."
              rows={5}
              className="w-full px-4 py-3 rounded-xl border border-border-main focus:outline-none focus:border-primary resize-none text-sm"
            />
            <p className="text-xs text-text-tertiary mt-2">
              Можно скопировать состав с упаковки. Если оставить пустым, состав не изменится.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="px-6 py-4 border-t border-border-main flex space-x-3">
          <button
            onClick={onClose}
            className="flex-1 py-3 rounded-xl border border-border-main text-secondary font-medium"
          >
            Отмена
          </button>
          <button
            onClick={handleUpdate}
            disabled={isLoading}
            className="flex-1 py-3 rounded-xl bg-primary text-white font-medium disabled:opacity-50"
          >
            {isLoading ? 'Сохранение...' : 'Сохранить'}
          </button>
        </div>
      </div>
    </div>
  );
}
