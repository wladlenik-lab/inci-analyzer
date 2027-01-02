import React, { useState } from 'react';
import { useTranslation } from '../i18n';
import { useAppStore } from '../store';
import { supabase } from '../lib/supabase';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { invalidateCustomOverlayCache } from '../services/knowledgeOverlay';
import { invalidateCustomKnowledgeCache } from '../services/ingredientDbService';
import { getIngredientFamilyDossier } from '../services/ingredientFamilyDossiers';
import type { IngredientRating } from '../data/ingredientsDatabase';

interface Props {
  name: string;
  example?: string;
  language: 'ru' | 'en';
  onClose: () => void;
  onPublished: () => void;
}

const RATINGS: Array<{ value: '' | IngredientRating; labelKey: string }> = [
  { value: '', labelKey: 'admin.publishRatingUnchanged' },
  { value: 'good', labelKey: 'admin.publishRatingGood' },
  { value: 'neutral', labelKey: 'admin.publishRatingNeutral' },
  { value: 'warning', labelKey: 'admin.publishRatingWarning' },
  { value: 'bad', labelKey: 'admin.publishRatingBad' },
];

/**
 * Шаг 13: публикация записи знания из очереди верификации.
 * Замыкает цикл: очередь → запись в ingredient_knowledge_custom →
 * runtime-оверлей у всех клиентов → запись уходит из очереди.
 *
 * Что изменилось 07.10.2026 и почему. Форма писала 13 полей, а читатель
 * (`mergeCustomInto`) знал только 7 — mechanismRu, funFactRu, alternatives,
 * bestFor, avoidIf уезжали в БД мёртвым грузом, и админ, нажав «Опубликовать»,
 * не видел никаких изменений. Плюс:
 *  • не было главного критерия — `rating` (полезен/осторожно/нежелателен),
 *    не было источника, тайминга, «где встречается» и «что делать»;
 *  • любой тап «Сохранить», даже с пустой формой, ставил запись в
 *    `evidenceTier:'expert'` — то есть незапроверенное значение получало бейдж
 *    «подтверждено экспертом» у всех клиентов. Теперь бейдж только при источнике;
 *  • конфликты/синергии молча копировались из семейного досье в индивидуальную
 *    запись. Наследование осталось (это полезное предложение), но оно
 *    объявлено в интерфейсе, а не спрятано;
 *  • частичный мерж на сервере (`data = old || new`) не даёт СНЯТЬ поле —
 *    поэтому рядом появилась кнопка удаления записи (RPC
 *    `admin_delete_knowledge` существовал в SQL, но не был подключён к UI).
 */
export function PublishKnowledgeModal({ name, example, language, onClose, onPublished }: Props) {
  const { t } = useTranslation(language);
  const { addToast } = useAppStore();

  // Автопрефилл (шаг 13): семейное досье подсказывает безопасность и профиль.
  // Синхронно: досье — локальный реестр, без сети.
  const [dossier] = useState(() => getIngredientFamilyDossier(name));
  const ov = dossier?.overlay;

  const [descriptionRu, setDescriptionRu] = useState(ov?.descriptionRu ?? '');
  // Семейное досье знает RU-тексты и безопасность, но НЕ знает EN-пар, механизма,
  // «где встречается», «что делать», функции и источник — эти поля начинаются
  // пустыми и заполняются человеком (прежняя форма их вовсе не имела).
  const [descriptionEn, setDescriptionEn] = useState('');
  const [rating, setRating] = useState<'' | IngredientRating>('');
  const [pregnancy, setPregnancy] = useState<'unknown' | 'safe' | 'unsafe'>(
    ov?.pregnancySafe === true ? 'safe' : ov?.pregnancySafe === false ? 'unsafe' : 'unknown',
  );
  const [comedogenic, setComedogenic] = useState<string>(
    ov?.comedogenic !== undefined ? String(ov.comedogenic) : '',
  );
  const [alternatives, setAlternatives] = useState('');
  const [bestFor, setBestFor] = useState((ov?.bestFor ?? []).join(', '));
  const [avoidIf, setAvoidIf] = useState((ov?.avoidIf ?? []).join(', '));
  const [typical, setTypical] = useState(ov?.workingConcentrations?.typical ?? '');
  const [minConc, setMinConc] = useState(
    ov?.workingConcentrations?.min != null ? String(ov.workingConcentrations.min) : '',
  );
  const [maxConc, setMaxConc] = useState(
    ov?.workingConcentrations?.max != null ? String(ov.workingConcentrations.max) : '',
  );
  const [mechanismRu, setMechanismRu] = useState('');
  const [mechanismEn, setMechanismEn] = useState('');
  const [funFactRu, setFunFactRu] = useState('');
  const [funFactEn, setFunFactEn] = useState('');
  const [usageTiming, setUsageTiming] = useState(ov?.usageTiming ?? '');
  const [foundInRu, setFoundInRu] = useState('');
  const [actionRu, setActionRu] = useState('');
  const [functions, setFunctions] = useState('');
  const [source, setSource] = useState('');
  const [evidenceGrade, setEvidenceGrade] = useState<'' | 'A' | 'B' | 'C'>('');
  const [busy, setBusy] = useState(false);
  /**
   * Подтверждение удаления — внутренний шаг, а не `window.confirm`. Нативный
   * confirm блокирует всю страницу (ESC по нему не работает, а шторка поверх
   * формы остаётся живой) и не переносится в перевод/тему.
   */
  const [askDelete, setAskDelete] = useState(false);
  /** Пустая публикация: раньше «Опубликовать» была активна при всех пустых полях. */
  const [validateError, setValidateError] = useState(false);

  // Escape + focus trap (соглашение проекта, hooks/useDialogA11y).
  const dialogRef = useDialogA11y<HTMLDivElement>(true, onClose);

  const commaList = (v: string) =>
    v
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  const num = (v: string): number | null => {
    const n = Number(v);
    return v.trim() !== '' && Number.isFinite(n) ? n : null;
  };

  const handlePublish = async () => {
    // Минимум смысла: запись без описания и без оценки не меняет разбор, но
    // получает evidenceTier:'expert' — то есть украшает пустоту бейджем.
    const hasContent =
      descriptionRu.trim() !== '' ||
      descriptionEn.trim() !== '' ||
      rating !== '' ||
      mechanismRu.trim() !== '' ||
      actionRu.trim() !== '';
    if (!hasContent) {
      setValidateError(true);
      return;
    }
    setValidateError(false);

    setBusy(true);
    try {
      const data: Record<string, unknown> = {};
      if (descriptionRu.trim()) data.descriptionRu = descriptionRu.trim();
      if (descriptionEn.trim()) data.descriptionEn = descriptionEn.trim();
      if (rating !== '') data.rating = rating;
      if (pregnancy !== 'unknown') data.pregnancySafe = pregnancy === 'safe';
      if (comedogenic !== '') data.comedogenic = Number(comedogenic);
      const typicalValue = typical.trim();
      const min = num(minConc);
      const max = num(maxConc);
      if (typicalValue || min !== null || max !== null) {
        // min/max раньше выставлялись в null на каждой публикации: рабочий
        // диапазон, загруженный админом, стирался при каждом сохранении.
        data.workingConcentrations = { min, max, typical: typicalValue };
      }
      const alts = commaList(alternatives);
      if (alts.length > 0) data.alternatives = alts;
      const best = commaList(bestFor);
      if (best.length > 0) data.bestFor = best;
      const avoid = commaList(avoidIf);
      if (avoid.length > 0) data.avoidIf = avoid;
      // Семейные взаимодействия наследуются (предложение), но это видно в UI.
      // Досье хранит причину и тяжесть без EN-варианта — отсюда только то, что есть.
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
      if (mechanismRu.trim()) data.mechanismRu = mechanismRu.trim();
      if (mechanismEn.trim()) data.mechanismEn = mechanismEn.trim();
      if (funFactRu.trim()) data.funFactRu = funFactRu.trim();
      if (funFactEn.trim()) data.funFactEn = funFactEn.trim();
      if (usageTiming.trim()) data.usageTiming = usageTiming.trim();
      if (foundInRu.trim()) data.foundInRu = foundInRu.trim();
      if (actionRu.trim()) data.actionRu = actionRu.trim();
      const fns = commaList(functions).map((s) => s.replace(/\s+/g, '_'));
      if (fns.length > 0) data.functions = fns;
      // Источник — единственное, что даёт записи статус «проверено экспертом».
      if (source.trim()) {
        data.source = source.trim();
        if (evidenceGrade !== '') data.evidenceGrade = evidenceGrade;
        data.lastReviewed = new Date().toISOString().slice(0, 10);
      }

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
      // FE-04: НЕ закрываем модалку сами — onPublished продвигает пакетную
      // очередь к следующей записи; прежнее onClose() обрывал проход после
      // первой же позиции. Пустая очередь размонтирует модалку в AdminScreen.
      onPublished();
    } catch (err) {
      if (import.meta.env.DEV) console.error('Publish knowledge failed:', err);
      addToast(t('admin.publishFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  /** Снять опубликованную запись: RPC был в БД, но не был подключён к UI. */
  const handleDelete = async () => {
    setBusy(true);
    try {
      const { error } = await supabase.rpc('admin_delete_knowledge', { p_name: name });
      if (error) throw error;
      invalidateCustomOverlayCache();
      invalidateCustomKnowledgeCache();
      addToast(t('admin.publishDeleted'), 'info');
      // FE-04: пакетный проход продолжается (см. handlePublish).
      onPublished();
    } catch (err) {
      if (import.meta.env.DEV) console.error('Delete knowledge failed:', err);
      addToast(t('admin.deleteFailed'), 'error');
      setAskDelete(false);
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'border-border-main bg-background text-text-primary focus:border-primary w-full rounded-xl border px-3 py-2.5 text-[13px] focus:outline-none';
  const label = 'text-text-secondary mb-1 block text-[12px] font-medium';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      // Тап по подложке закрывает форму (как шторка средства); тап внутри — нет.
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('admin.publishTitle')}
        tabIndex={-1}
        className="bg-surface max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl outline-none"
      >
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
          <button
            onClick={onClose}
            aria-label={t('common.close')}
            className="text-text-tertiary flex h-9 min-h-11 w-9 items-center justify-center rounded-lg p-2 active:opacity-50"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4 p-5">
          {dossier && (
            <div className="border-status-warning-border bg-status-warning-light rounded-xl border px-3 py-2.5">
              <p className="text-status-warning text-[12px] leading-relaxed">
                {t('admin.publishSuggestedBanner')}{' '}
                <span className="font-semibold">«{dossier.displayNameRu}»</span>.{' '}
                {t('admin.publishSuggestedHint')}
              </p>
              {/* Раньше наследование семейных взаимодействий было невидимым:
                  админ думал, что редактирует индивидуальную запись. */}
              {(ov?.conflicts?.length || ov?.synergies?.length) && (
                <p className="mt-1 text-[11px] leading-snug text-amber-700">
                  {t('admin.publishInherited', { family: dossier.displayNameRu })}
                </p>
              )}
            </div>
          )}

          <div>
            <label className={label}>{t('admin.publishDescRu')}</label>
            <textarea
              value={descriptionRu}
              onChange={(e) => setDescriptionRu(e.target.value)}
              rows={3}
              className={`${inputCls} resize-none`}
            />
          </div>

          <div>
            <label className={label}>{t('admin.publishDescEn')}</label>
            <textarea
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              rows={2}
              className={`${inputCls} resize-none`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label}>{t('admin.publishRating')}</label>
              <select
                value={rating}
                onChange={(e) => setRating(e.target.value as '' | IngredientRating)}
                className={inputCls}
              >
                {RATINGS.map((r) => (
                  <option key={r.value || 'unchanged'} value={r.value}>
                    {t(r.labelKey)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>{t('admin.publishPregnancy')}</label>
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
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label}>{t('admin.publishComedogenic')}</label>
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
            <div>
              <label className={label}>{t('admin.publishEvidence')}</label>
              <select
                value={evidenceGrade}
                onChange={(e) => setEvidenceGrade(e.target.value as '' | 'A' | 'B' | 'C')}
                className={inputCls}
              >
                <option value="">—</option>
                {(['A', 'B', 'C'] as const).map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={label}>{t('admin.publishSource')}</label>
            <input
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="SCCS/1625/21"
              data-testid="admin-publish-source"
              className={inputCls}
            />
            <p className="text-text-tertiary mt-1 text-[11px] leading-snug">
              {t('admin.publishSourceHint')}
            </p>
            {/* Честное предупреждение вместо прежнего молчаливого «expert». */}
            {!source.trim() && (
              <p
                role="status"
                className="border-border-main bg-surface-secondary text-text-secondary mt-2 rounded-lg border px-2 py-1.5 text-[11px]"
                data-testid="admin-publish-no-source"
              >
                {t('admin.publishNoSource')}
              </p>
            )}
          </div>

          <div>
            <label className={label}>{t('admin.publishConcentration')}</label>
            <input
              value={typical}
              onChange={(e) => setTypical(e.target.value)}
              placeholder="2–5%"
              className={inputCls}
            />
            <div className="mt-2 grid grid-cols-2 gap-3">
              <input
                type="number"
                inputMode="decimal"
                min="0"
                value={minConc}
                onChange={(e) => setMinConc(e.target.value)}
                aria-label={t('admin.publishMinConc')}
                placeholder={t('admin.publishMinConc')}
                className={inputCls}
              />
              <input
                type="number"
                inputMode="decimal"
                min="0"
                value={maxConc}
                onChange={(e) => setMaxConc(e.target.value)}
                aria-label={t('admin.publishMaxConc')}
                placeholder={t('admin.publishMaxConc')}
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className={label}>{t('admin.publishBestFor')}</label>
            <input
              value={bestFor}
              onChange={(e) => setBestFor(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className={label}>{t('admin.publishAvoidIf')}</label>
            <input
              value={avoidIf}
              onChange={(e) => setAvoidIf(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className={label}>{t('admin.publishAlternatives')}</label>
            <input
              value={alternatives}
              onChange={(e) => setAlternatives(e.target.value)}
              placeholder="Bakuchiol, Peptides"
              className={inputCls}
            />
          </div>

          <div>
            <label className={label}>{t('admin.publishFunctions')}</label>
            <input
              value={functions}
              onChange={(e) => setFunctions(e.target.value)}
              placeholder="anti_aging, soothing"
              className={inputCls}
            />
          </div>

          <div>
            <label className={label}>{t('admin.publishUsage')}</label>
            <input
              value={usageTiming}
              onChange={(e) => setUsageTiming(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className={label}>{t('admin.publishFoundIn')}</label>
            <input
              value={foundInRu}
              onChange={(e) => setFoundInRu(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className={label}>{t('admin.publishAction')}</label>
            <input
              value={actionRu}
              onChange={(e) => setActionRu(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className={label}>{t('admin.publishMechanism')}</label>
            <textarea
              value={mechanismRu}
              onChange={(e) => setMechanismRu(e.target.value)}
              rows={2}
              className={`${inputCls} resize-none`}
            />
            <textarea
              value={mechanismEn}
              onChange={(e) => setMechanismEn(e.target.value)}
              rows={2}
              aria-label={t('admin.publishMechanismEn')}
              placeholder={t('admin.publishMechanismEn')}
              className={`${inputCls} mt-2 resize-none`}
            />
          </div>

          <div>
            <label className={label}>{t('admin.publishFunFact')}</label>
            <input
              value={funFactRu}
              onChange={(e) => setFunFactRu(e.target.value)}
              className={inputCls}
            />
            <input
              value={funFactEn}
              onChange={(e) => setFunFactEn(e.target.value)}
              aria-label={t('admin.publishFunFactEn')}
              placeholder={t('admin.publishFunFactEn')}
              className={`${inputCls} mt-2`}
            />
          </div>
        </div>

        <div className="border-border-main flex gap-3 border-t px-5 py-4">
          {askDelete ? (
            /*
             * Второе нажатие подтверждает удаление прямо в футере: нативный
             * confirm блокировал страницу и не был ни переведён, ни стилизован.
             */
            <>
              <span className="text-status-danger flex-1 self-center text-[12px] leading-snug">
                {t('admin.publishDeleteConfirm', { name })}
              </span>
              <button
                onClick={() => setAskDelete(false)}
                className="border-border-main text-text-secondary rounded-xl border px-3 py-3 text-[13px] font-medium"
              >
                {t('cosmeticBag.editSlotCancel')}
              </button>
              <button
                onClick={handleDelete}
                disabled={busy}
                data-testid="admin-publish-delete-confirm"
                className="bg-status-danger rounded-xl px-3 py-3 text-[13px] font-semibold text-white disabled:opacity-50"
              >
                {t('admin.publishDelete')}
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setAskDelete(true)}
                disabled={busy}
                data-testid="admin-publish-delete"
                className="border-status-danger/40 text-status-danger rounded-xl border px-3 py-3 text-[13px] font-medium disabled:opacity-50"
              >
                {t('admin.publishDelete')}
              </button>
              <button
                onClick={onClose}
                className="border-border-main text-text-secondary flex-1 rounded-xl border py-3 text-[13px] font-medium"
              >
                {t('cosmeticBag.editSlotCancel')}
              </button>
              <button
                onClick={handlePublish}
                disabled={busy}
                data-testid="admin-publish-save"
                className="bg-primary text-text-on-primary flex-1 rounded-xl py-3 text-[13px] font-semibold disabled:opacity-50"
              >
                {t('admin.publishSave')}
              </button>
            </>
          )}
        </div>
        {validateError && (
          <p role="alert" className="text-status-danger px-5 pb-4 text-[12px] leading-snug">
            {t('admin.publishNeedsContent')}
          </p>
        )}
      </div>
    </div>
  );
}
