import React, { useState } from 'react';
import { useTranslation } from '../i18n';
import { useAppStore } from '../store';
import { supabase } from '../lib/supabase';
import { invalidateCustomOverlayCache } from '../services/spirit/knowledgeOverlay';
import { invalidateCustomKnowledgeCache } from '../services/ingredientDbService';
import { getIngredientFamilyDossier } from '../services/ingredientFamilyDossiers';

interface Props {
  name: string;
  example?: string;
  language: 'ru' | 'en';
  onClose: () => void;
  onPublished: () => void;
}

/**
 * Шаг 13: публикация записи знания из очереди верификации.
 * Замыкает цикл: очередь → запись в ingredient_knowledge_custom →
 * runtime-оверлей у всех клиентов → запись уходит из очереди.
 */
export function PublishKnowledgeModal({ name, example, language, onClose, onPublished }: Props) {
  const { t } = useTranslation(language);
  const { addToast } = useAppStore();

  // Автопрефилл (шаг 13): семейное досье подсказывает безопасность и профиль.
  // Синхронно: досье — локальный реестр, без сети.
  const [dossier] = useState(() => getIngredientFamilyDossier(name));
  const ov = dossier?.overlay;

  const [descriptionRu, setDescriptionRu] = useState(ov?.descriptionRu ?? '');
  const [pregnancy, setPregnancy] = useState<'unknown' | 'safe' | 'unsafe'>(
    ov?.pregnancySafe === true ? 'safe' : ov?.pregnancySafe === false ? 'unsafe' : 'unknown',
  );
  const [comedogenic, setComedogenic] = useState<string>(
    ov?.comedogenic !== undefined ? String(ov.comedogenic) : '',
  );
  const [alternatives, setAlternatives] = useState('');
  const [typical, setTypical] = useState(ov?.workingConcentrations?.typical ?? '');
  const [mechanismRu, setMechanismRu] = useState('');
  const [funFactRu, setFunFactRu] = useState('');
  const [functions, setFunctions] = useState('');
  const [busy, setBusy] = useState(false);

  const handlePublish = async () => {
    setBusy(true);
    try {
      const data: Record<string, unknown> = {};
      if (descriptionRu.trim()) data.descriptionRu = descriptionRu.trim();
      if (pregnancy !== 'unknown') data.pregnancySafe = pregnancy === 'safe';
      if (comedogenic !== '') data.comedogenic = Number(comedogenic);
      if (typical.trim())
        data.workingConcentrations = { min: null, max: null, typical: typical.trim() };
      const alts = alternatives
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (alts.length > 0) data.alternatives = alts;
      // Семейные взаимодействия наследуются автоматически (префилл).
      if (ov?.conflicts?.length) {
        data.conflicts = ov.conflicts.map((c) => ({
          with: c.with,
          reason: c.reason,
          severity: c.severity === 'low' || c.severity === 'high' ? c.severity : 'medium',
        }));
      }
      if (ov?.synergies?.length) {
        data.synergies = ov.synergies.map((s) => ({ with: s.with, reason: s.reason }));
      }
      if (ov?.bestFor?.length) data.bestFor = ov.bestFor;
      if (ov?.avoidIf?.length) data.avoidIf = ov.avoidIf;
      if (mechanismRu.trim()) data.mechanismRu = mechanismRu.trim();
      if (funFactRu.trim()) data.funFactRu = funFactRu.trim();
      const fns = functions
        .split(',')
        .map((s) => s.trim().replace(/\s+/g, '_'))
        .filter(Boolean);
      if (fns.length > 0) data.functions = fns;

      const { error } = await supabase.rpc('admin_upsert_knowledge', {
        p_name: name,
        p_data: data,
      });
      if (error) throw error;

      // Запись опубликована — убираем из очереди и сбрасываем кэши слоёв.
      await supabase.rpc('admin_remove_verification_entry', { p_name: name });
      invalidateCustomOverlayCache();
      invalidateCustomKnowledgeCache();
      addToast(t('admin.publishSaved'), 'success');
      onPublished();
      onClose();
    } catch (err) {
      if (import.meta.env.DEV) console.error('Publish knowledge failed:', err);
      addToast('Failed to publish. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'w-full px-3 py-2.5 rounded-xl border border-border-main bg-background text-[13px] text-text-primary focus:outline-none focus:border-primary';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-surface max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl">
        <div className="border-border-main flex items-center justify-between border-b px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-text-primary truncate font-sans text-[16px] font-semibold">
              {t('admin.publishTitle')}
            </h2>
            <p className="text-text-tertiary truncate font-sans text-[12px]">
              {name}
              {example ? ` · ${example}` : ''}
            </p>
          </div>
          <button onClick={onClose} className="text-text-tertiary p-2 active:opacity-50">
            ✕
          </button>
        </div>

        <div className="space-y-4 p-5">
          {dossier && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
              <p className="text-[12px] leading-relaxed text-amber-800">
                {t('admin.publishSuggestedBanner')}{' '}
                <span className="font-semibold">«{dossier.displayNameRu}»</span>.{' '}
                {t('admin.publishSuggestedHint')}
              </p>
            </div>
          )}
          <div>
            <label className="text-text-secondary mb-1 block text-[12px] font-medium">
              {t('admin.publishDescRu')}
            </label>
            <textarea
              value={descriptionRu}
              onChange={(e) => setDescriptionRu(e.target.value)}
              rows={3}
              className={`${inputCls} resize-none`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-text-secondary mb-1 block text-[12px] font-medium">
                {t('admin.publishPregnancy')}
              </label>
              <select
                value={pregnancy}
                onChange={(e) => setPregnancy(e.target.value as typeof pregnancy)}
                className={inputCls}
              >
                <option value="unknown">{t('admin.publishPregnancyUnknown')}</option>
                <option value="safe">{t('admin.publishPregnancySafe')}</option>
                <option value="unsafe">{t('admin.publishPregnancyUnsafe')}</option>
              </select>
            </div>
            <div>
              <label className="text-text-secondary mb-1 block text-[12px] font-medium">
                {t('admin.publishComedogenic')}
              </label>
              <select
                value={comedogenic}
                onChange={(e) => setComedogenic(e.target.value)}
                className={inputCls}
              >
                <option value="">—</option>
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={String(n)}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-text-secondary mb-1 block text-[12px] font-medium">
              {t('admin.publishConcentration')}
            </label>
            <input
              value={typical}
              onChange={(e) => setTypical(e.target.value)}
              placeholder="0.1–1%"
              className={inputCls}
            />
          </div>

          <div>
            <label className="text-text-secondary mb-1 block text-[12px] font-medium">
              {t('admin.publishAlternatives')}
            </label>
            <input
              value={alternatives}
              onChange={(e) => setAlternatives(e.target.value)}
              placeholder="Bakuchiol, Peptides"
              className={inputCls}
            />
          </div>

          <div>
            <label className="text-text-secondary mb-1 block text-[12px] font-medium">
              {t('admin.publishFunctions')}
            </label>
            <input
              value={functions}
              onChange={(e) => setFunctions(e.target.value)}
              placeholder="anti_aging, soothing"
              className={inputCls}
            />
          </div>

          <div>
            <label className="text-text-secondary mb-1 block text-[12px] font-medium">
              {t('admin.publishMechanism')}
            </label>
            <textarea
              value={mechanismRu}
              onChange={(e) => setMechanismRu(e.target.value)}
              rows={2}
              className={`${inputCls} resize-none`}
            />
          </div>

          <div>
            <label className="text-text-secondary mb-1 block text-[12px] font-medium">
              {t('admin.publishFunFact')}
            </label>
            <input
              value={funFactRu}
              onChange={(e) => setFunFactRu(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div className="border-border-main flex gap-3 border-t px-5 py-4">
          <button
            onClick={onClose}
            className="border-border-main text-text-secondary flex-1 rounded-xl border py-3 text-[13px] font-medium"
          >
            {t('cosmeticBag.editSlotCancel')}
          </button>
          <button
            onClick={handlePublish}
            disabled={busy}
            className="bg-primary flex-1 rounded-xl py-3 text-[13px] font-semibold text-white disabled:opacity-50"
          >
            {t('admin.publishSave')}
          </button>
        </div>
      </div>
    </div>
  );
}
