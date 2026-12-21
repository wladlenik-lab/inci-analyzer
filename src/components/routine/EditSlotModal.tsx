import React, { useState } from 'react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import type { ProductType } from '../../types';
import type { ActiveTag, PlanSlot } from '../../services/routine';
import { ALL_ACTIVE_TAGS } from '../../services/routine';
import { translateActiveTag } from './planUtils';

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

interface EditSlotModalProps {
  slot: PlanSlot;
  onClose: () => void;
}

/**
 * Кастомизация слота-рекомендации («что докупить»): пользователь меняет
 * желаемый тип продукта и активы — движок пересобирает шаблон (фидбек 11.08.2026).
 */
export function EditSlotModal({ slot, onClose }: EditSlotModalProps) {
  const { editSlot, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  const [productType, setProductType] = useState<ProductType>(slot.missingSlot?.type ?? 'serum');
  const [wantedTags, setWantedTags] = useState<ActiveTag[]>(slot.missingSlot?.wantedActives ?? []);

  const toggleTag = (tag: ActiveTag) => {
    setWantedTags((prev) => (prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]));
  };

  const handleSave = () => {
    editSlot(slot.slotKey, { productType, wantedTags });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-surface max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl">
        <div className="border-border-main border-b px-6 py-4">
          <div className="flex items-center justify-between">
            <h2 className="text-primary text-xl font-bold">{t('cosmeticBag.editSlotTitle')}</h2>
            <button
              onClick={onClose}
              className="text-text-tertiary hover:text-text-secondary p-2 transition-colors"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="space-y-6 p-6">
          <div>
            <label className="text-primary mb-2 block text-sm font-medium">
              {t('cosmeticBag.editSlotType')}
            </label>
            <select
              value={productType}
              onChange={(e) => setProductType(e.target.value as ProductType)}
              className="border-border-main focus:border-primary bg-surface w-full rounded-xl border px-4 py-3 focus:outline-none"
            >
              {Object.entries(PRODUCT_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-primary mb-2 block text-sm font-medium">
              {t('cosmeticBag.editSlotActives')}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_ACTIVE_TAGS.map((tag) => {
                const active = wantedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-primary border-primary text-white'
                        : 'bg-surface text-text-secondary border-border-main hover:border-primary/40'
                    }`}
                  >
                    {translateActiveTag(t, tag)}
                  </button>
                );
              })}
            </div>
            <p className="text-text-tertiary mt-2 text-xs">{t('cosmeticBag.editSlotHint')}</p>
          </div>
        </div>

        <div className="border-border-main flex space-x-3 border-t px-6 py-4">
          <button
            onClick={onClose}
            className="border-border-main text-text-secondary flex-1 rounded-xl border py-3 font-medium"
          >
            {t('cosmeticBag.editSlotCancel')}
          </button>
          <button
            onClick={handleSave}
            className="bg-primary flex-1 rounded-xl py-3 font-medium text-white"
          >
            {t('cosmeticBag.editSlotSave')}
          </button>
        </div>
      </div>
    </div>
  );
}
