import React, { useState } from 'react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import type { ProductType } from '../../types';
import type { ActiveTag, PlanSlot } from '../../services/routine';
import { ALL_ACTIVE_TAGS } from '../../services/routine';
import { translateActiveTag } from './planUtils';
import { getProductTypeLabel } from '../../utils/translationUtils';
import { useDialogA11y } from '../../hooks/useDialogA11y';

const PRODUCT_TYPES: ProductType[] = [
  'cleanser',
  'toner',
  'serum',
  'essence',
  'ampoule',
  'exfoliant',
  'retinol',
  'spot_treatment',
  'face_oil',
  'cream',
  'eye_cream',
  'mask',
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
  'pads',
];

interface EditSlotModalProps {
  slot: PlanSlot;
  onClose: () => void;
}

/**
 * Кастомизация слота-рекомендации («что докупить»): пользователь меняет
 * желаемый тип продукта и активы — движок пересобирает шаблон (фидбек 11.08.2026).
 */
export function EditSlotModal({ slot, onClose }: EditSlotModalProps) {
  const dialogRef = useDialogA11y<HTMLDivElement>(true, onClose);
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
        aria-label={String(t('cosmeticBag.editSlotTitle'))}
        tabIndex={-1}
        className="bg-surface max-h-[90dvh] w-full max-w-lg overflow-x-hidden overflow-y-auto rounded-2xl outline-none"
      >
        <div className="border-border-main border-b px-6 py-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-primary text-xl font-bold">{t('cosmeticBag.editSlotTitle')}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={String(t('common.close'))}
              className="text-text-tertiary hover:text-text-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors"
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
              className="border-border-main focus:border-primary bg-surface text-text-primary w-full rounded-xl border px-4 py-3 focus:outline-none"
            >
              {PRODUCT_TYPES.map((value) => (
                <option key={value} value={value}>
                  {getProductTypeLabel(t, value)}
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
                        ? 'bg-primary border-primary text-text-on-primary'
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

        <div className="border-border-main pb-safe-4 flex space-x-3 border-t px-6 pt-4">
          <button
            onClick={onClose}
            className="border-border-main text-text-secondary flex-1 rounded-xl border py-3 font-medium"
          >
            {t('cosmeticBag.editSlotCancel')}
          </button>
          <button
            onClick={handleSave}
            className="bg-primary text-text-on-primary flex-1 rounded-xl py-3 font-medium"
          >
            {t('cosmeticBag.editSlotSave')}
          </button>
        </div>
      </div>
    </div>
  );
}
