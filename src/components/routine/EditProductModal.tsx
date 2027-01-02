import React, { useState } from 'react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { CosmeticBagItem, ProductType } from '../../types';
import { parseRawCompositionLocally } from '../../services';
import { useDialogA11y } from '../../hooks/useDialogA11y';

const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  cleanser: 'Очищение',
  toner: 'Тонер',
  serum: 'Сыворотка',
  essence: 'Эссенция',
  ampoule: 'Ампула',
  exfoliant: 'Эксфолиант',
  retinol: 'Ретинол-средство',
  spot_treatment: 'Точечное средство',
  face_oil: 'Масло для лица',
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
  pads: 'Пэды для лица',
};

interface EditProductModalProps {
  product: CosmeticBagItem;
  onClose: () => void;
}

export function EditProductModal({ product, onClose }: EditProductModalProps) {
  const dialogRef = useDialogA11y<HTMLDivElement>(true, onClose);
  const { updateCosmeticBag, addToast, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const typeLabel = (value: string, fallback: string) => {
    const key = `cosmeticBag.productType.${value}`;
    const translated = t(key);
    return translated === key ? fallback : translated;
  };
  const [name, setName] = useState(product.name);
  const [productType, setProductType] = useState<ProductType>(product.productType);
  const [rawComposition, setRawComposition] = useState(product.rawComposition || '');
  const [expiryDate, setExpiryDate] = useState(product.expiryDate || '');
  const [isLoading, setIsLoading] = useState(false);

  const handleUpdate = async () => {
    if (!name.trim()) {
      addToast(t('cosmeticBag.editProduct.nameRequired'), 'warning');
      return;
    }

    setIsLoading(true);
    try {
      // Если изменился состав, парсим его
      let ingredients = product.ingredients;
      let { compositionComplete } = product;
      if (rawComposition.trim() && rawComposition !== product.rawComposition) {
        const result = await parseRawCompositionLocally(rawComposition);
        ingredients = result.ingredients;
        // Список теперь с упаковки, а не из прежнего каталога.
        compositionComplete = undefined;
      }

      await updateCosmeticBag(product.id, {
        name: name.trim(),
        productType,
        ingredients,
        rawComposition: rawComposition.trim() || undefined,
        compositionComplete,
        expiryDate: expiryDate || undefined,
      });

      onClose();
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('Error updating product:', error);
      }
      addToast(t('cosmeticBag.editProduct.updateError'), 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('cosmeticBag.editProduct.title')}
        tabIndex={-1}
        className="bg-surface max-h-[90dvh] w-full max-w-lg overflow-x-hidden overflow-y-auto rounded-2xl outline-none"
      >
        {/* Header */}
        <div className="border-border-main border-b px-6 py-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-primary text-xl font-bold">{t('cosmeticBag.editProduct.title')}</h2>
            <button
              onClick={onClose}
              aria-label={t('common.close')}
              className="text-text-tertiary hover:text-text-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="space-y-6 p-6">
          {/* Product Name */}
          <div>
            <label className="text-primary mb-2 block text-sm font-medium">
              {t('cosmeticBag.editProduct.nameLabel')}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('cosmeticBag.editProduct.namePlaceholder')}
              className="border-border-main focus:border-primary w-full rounded-xl border px-4 py-3 focus:outline-none"
            />
          </div>

          {/* Product Type */}
          <div>
            <label className="text-primary mb-2 block text-sm font-medium">
              {t('cosmeticBag.editProduct.typeLabel')}
            </label>
            <select
              value={productType}
              onChange={(e) => setProductType(e.target.value as ProductType)}
              className="border-border-main focus:border-primary bg-surface w-full rounded-xl border px-4 py-3 focus:outline-none"
            >
              {Object.entries(PRODUCT_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {typeLabel(value, label)}
                </option>
              ))}
            </select>
          </div>

          {/* Expiry Date */}
          <div>
            <label className="text-primary mb-2 block text-sm font-medium">
              {t('cosmeticBag.editProduct.expiryLabel')}
            </label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="border-border-main focus:border-primary bg-surface w-full rounded-xl border px-4 py-3 focus:outline-none"
            />
          </div>

          {/* Composition */}
          <div>
            <label className="text-primary mb-2 block text-sm font-medium">
              {t('cosmeticBag.editProduct.compositionLabel')}
            </label>
            <textarea
              value={rawComposition}
              onChange={(e) => setRawComposition(e.target.value)}
              placeholder="Aqua, Niacinamide, Zinc PCA, Glycerin..."
              rows={5}
              className="border-border-main focus:border-primary w-full resize-none rounded-xl border px-4 py-3 text-sm focus:outline-none"
            />
            <p className="text-text-tertiary mt-2 text-xs">
              {t('cosmeticBag.editProduct.compositionHint')}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="border-border-main pb-safe-4 flex space-x-3 border-t px-6 pt-4">
          <button
            onClick={onClose}
            className="border-border-main text-text-secondary flex-1 rounded-xl border py-3 font-medium"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleUpdate}
            disabled={isLoading}
            className="bg-primary text-text-on-primary flex-1 rounded-xl py-3 font-medium disabled:opacity-50"
          >
            {isLoading ? t('common.saving') : t('common.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
