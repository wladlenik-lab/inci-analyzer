import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useAppStore } from '../../store';
import { CosmeticBagItem, ProductType } from '../../types';
import { parseRawCompositionLocally, autoDetectProductType } from '../../services';
import type { PlanSlot } from '../../services/routine';
import { loadProductDb } from '../../services/match/productDb';
import { advisableOnly, CHECKED_TOP } from '../../services/match/fitFirst';
import { recommendForSlot, toBagItem } from '../../services/match/routineBuilder';
import { faceIntentFromProfile } from '../../services/match/faceRanking';
import { readShoppingPreferences } from '../../services/match/shoppingPreferences';
import type { MatchProduct, MatchProfileContext } from '../../services/match/types';
import { MAX_INCI_LENGTH } from '../../utils/inciParser';
import { useTranslation } from '../../i18n';
import { getProductTypeLabel } from '../../utils/translationUtils';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { AlertCircle, Sparkles, ArrowRightLeft, Search } from 'lucide-react';

/** Сколько средств каталога предлагаем на шаг. */
const SHOWN = 6;

interface SlotFillModalProps {
  slot: PlanSlot;
  onClose: () => void;
}

/**
 * Вставка состава прямо в слот шаблона: название + INCI, авто-определение
 * типа. Тип совпал со слотом — средство встаёт в него; не совпал — создаётся
 * с фактическим типом, и движок ставит его в правильный слот (тост объясняет).
 */
export function SlotFillModal({ slot, onClose }: SlotFillModalProps) {
  const dialogRef = useDialogA11y<HTMLDivElement>(true, onClose);
  const addToCosmeticBag = useAppStore((s) => s.addToCosmeticBag);
  const addToast = useAppStore((s) => s.addToast);
  const language = useAppStore((s) => s.profile.language);
  const { t } = useTranslation(language);

  const slotType: ProductType = slot.missingSlot?.type ?? 'other';
  const phase: 'am' | 'pm' = slot.slotKey.startsWith('pm') ? 'pm' : 'am';
  const slotLabel = getProductTypeLabel(t, slotType);
  // Активы, которые наставник хочет в этом слоте (finding #7: раньше передавали [],
  // и рекомендация игнорировала требование слота — движок всё равно браковал выбор).
  const wantedActives = useMemo(() => slot.missingSlot?.wantedActives ?? [], [slot.missingSlot]);
  const activeMode = slot.missingSlot?.activeMode ?? 'anyOf';

  const [name, setName] = useState('');
  const [rawComposition, setRawComposition] = useState('');
  const [detected, setDetected] = useState<ProductType | null>(null);
  /**
   * Предложение принято тапом. Без этого флажка тип слота считался определённым
   * из состава (`detected ?? autoDetect(...)`), и крем, вставленный в слот
   * «тоник», уезжал в косметичку с формой, названной детектором в 35% случаев.
   */
  const [acceptDetected, setAcceptDetected] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState('');

  // «Match catalog» tab: recommend real products for this slot (plan B6).
  const [tab, setTab] = useState<'manual' | 'catalog'>('manual');
  const [recs, setRecs] = useState<MatchProduct[] | null>(null);
  const [recsFailed, setRecsFailed] = useState(false);
  const appProfile = useAppStore((s) => s.profile);
  useEffect(() => {
    if (tab !== 'catalog' || recs !== null) return;
    let alive = true;
    (async () => {
      const db = await loadProductDb();
      const ctx: MatchProfileContext = {
        pregnancy: appProfile.pregnancy,
        sensitivity: appProfile.sensitivity,
        strictMode: appProfile.strictMode,
        allergies: appProfile.allergies,
        concerns: appProfile.concerns,
      };
      const list = recommendForSlot(
        db,
        slotType,
        wantedActives,
        ctx,
        { faceIntent: { ...faceIntentFromProfile(appProfile), ...readShoppingPreferences() } },
        CHECKED_TOP,
        activeMode,
      );
      const suitable = await advisableOnly(list, (product) => product, appProfile, SHOWN);
      if (alive) setRecs(suitable);
    })().catch(() => {
      if (!alive) return;
      setRecsFailed(true);
      setRecs([]);
    });
    return () => {
      alive = false;
    };
  }, [tab, recs, slotType, wantedActives, activeMode, appProfile]);

  const handleCatalogAdd = (p: MatchProduct) => {
    addToCosmeticBag(toBagItem(p, slotType, phase));
    addToast(String(t('match.bag.added', { name: p.n })), 'success');
    onClose();
  };

  const handleCompositionChange = useCallback(
    (value: string) => {
      if (value.length > MAX_INCI_LENGTH) return;
      setRawComposition(value);
      setError('');
      // Название — сильнейший признак формы, его надо давать детектору.
      if (value.trim().length > 20) setDetected(autoDetectProductType(value, name));
    },
    [name],
  );

  const handleSubmit = async () => {
    if (isAdding) return;
    if (!rawComposition.trim()) {
      setError(String(t('cosmeticBag.addProduct.errorComposition')));
      return;
    }
    setIsAdding(true);
    setError('');
    try {
      const result = await parseRawCompositionLocally(rawComposition.trim());
      const ingredients = result?.ingredients ?? [];
      if (ingredients.length === 0) {
        setError(String(t('cosmeticBag.addProduct.errorParse')));
        return;
      }
      // Слот важнее догадки: форму меняет только явный тап по подсказке.
      const finalType = detected && acceptDetected ? detected : slotType;
      const finalName = name.trim() || getProductTypeLabel(t, finalType);
      const item: CosmeticBagItem = {
        id: crypto.randomUUID(),
        name: finalName,
        productType: finalType,
        ingredients,
        rawComposition: rawComposition.trim(),
        isFromCatalog: false,
        compositionComplete: true,
        addedAt: new Date().toISOString(),
        timeOfDay: phase,
      };
      addToCosmeticBag(item);
      if (finalType === slotType) {
        addToast(
          String(t('cosmeticBag.slotFill.matchedToast', { name: finalName, slot: slotLabel })),
          'success',
        );
      } else {
        addToast(
          String(
            t('cosmeticBag.slotFill.retypedToast', {
              name: finalName,
              type: getProductTypeLabel(t, finalType),
            }),
          ),
          'info',
        );
      }
      onClose();
    } catch {
      setError(String(t('cosmeticBag.addProduct.errorParse')));
    } finally {
      setIsAdding(false);
    }
  };

  const detectedDiffers = detected !== null && detected !== slotType;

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
        aria-label={String(t('cosmeticBag.slotFill.title', { slot: slotLabel }))}
        tabIndex={-1}
        className="bg-surface max-h-[90dvh] w-full max-w-lg overflow-x-hidden overflow-y-auto rounded-t-2xl shadow-xl outline-none sm:rounded-2xl"
      >
        <div className="border-border-main bg-surface sticky top-0 z-10 flex items-center justify-between gap-2 border-b px-5 py-4">
          <h2 className="text-text-primary font-serif text-[18px] font-bold">
            {String(t('cosmeticBag.slotFill.title', { slot: slotLabel }))}
          </h2>
          <button
            data-testid="slot-fill-close"
            onClick={onClose}
            className="text-text-tertiary hover:text-text-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors"
            aria-label={String(t('cosmeticBag.addProduct.closeAria'))}
          >
            ✕
          </button>
        </div>

        {/* Tabs: manual paste vs Match catalog recommendations */}
        <div className="border-border-light flex gap-2 border-b px-5 py-2">
          <button
            data-testid="slot-tab-manual"
            onClick={() => setTab('manual')}
            className={
              tab === 'manual'
                ? 'bg-primary text-text-on-primary flex-1 rounded-full py-1.5 text-sm font-semibold'
                : 'bg-surface-secondary text-text-secondary flex-1 rounded-full py-1.5 text-sm'
            }
          >
            {t('cosmeticBag.slotFill.tabManual')}
          </button>
          <button
            data-testid="slot-tab-catalog"
            onClick={() => setTab('catalog')}
            className={
              tab === 'catalog'
                ? 'bg-primary text-text-on-primary flex-1 rounded-full py-1.5 text-sm font-semibold'
                : 'bg-surface-secondary text-text-secondary flex-1 rounded-full py-1.5 text-sm'
            }
          >
            {t('cosmeticBag.slotFill.tabCatalog')}
          </button>
        </div>
        {tab === 'manual' && (
          <>
            <div className="space-y-5 p-5">
              <div>
                <label className="text-text-primary mb-2 block text-sm font-medium">
                  {t('cosmeticBag.addProduct.nameLabel')}
                </label>
                <input
                  data-testid="slot-fill-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={String(t('cosmeticBag.addProduct.namePlaceholder'))}
                  className="border-border-main focus:ring-primary/30 focus:border-primary bg-background text-text-primary w-full rounded-xl border px-4 py-3 focus:ring-2 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-text-primary mb-2 block text-sm font-medium">
                  {t('cosmeticBag.addProduct.inciLabel')}{' '}
                  <span className="text-status-danger">*</span>
                </label>
                <p className="text-text-tertiary mb-2 text-xs">
                  {t('cosmeticBag.addProduct.inciHint')}
                </p>
                <textarea
                  data-testid="slot-fill-inci"
                  value={rawComposition}
                  onChange={(e) => handleCompositionChange(e.target.value)}
                  maxLength={MAX_INCI_LENGTH}
                  placeholder="Aqua, Niacinamide, Zinc PCA, Glycerin..."
                  rows={5}
                  className="border-border-main focus:ring-primary/30 focus:border-primary bg-background text-text-primary w-full resize-none rounded-xl border px-4 py-3 text-sm focus:ring-2 focus:outline-none"
                />
                {error && (
                  <div className="text-status-danger mt-2 flex items-center gap-1.5 text-xs">
                    <AlertCircle size={14} />
                    <span>{error}</span>
                  </div>
                )}
              </div>

              {/* Авто-определение расходится со слотом: предупреждаем и даём
                  один тап, чтобы человек сам решил, кого слушать. */}
              {detectedDiffers && (
                <div
                  data-testid="slot-fill-retyped-note"
                  className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 dark:border-blue-900 dark:bg-blue-950/40"
                >
                  <ArrowRightLeft
                    size={15}
                    className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-300"
                  />
                  <p className="text-[12px] leading-relaxed text-blue-700 dark:text-blue-200">
                    {String(
                      t('cosmeticBag.slotFill.detectedDiff', {
                        type: getProductTypeLabel(t, detected),
                        slot: slotLabel,
                      }),
                    )}
                  </p>
                  <button
                    type="button"
                    data-testid="slot-fill-accept-detected"
                    aria-pressed={acceptDetected}
                    onClick={() => setAcceptDetected((prev) => !prev)}
                    className={`ml-auto shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                      acceptDetected
                        ? 'border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-500'
                        : 'border-blue-300 text-blue-700 dark:border-blue-700 dark:text-blue-200'
                    }`}
                  >
                    {String(
                      t(
                        acceptDetected
                          ? 'cosmeticBag.slotFill.detectedAccepted'
                          : 'cosmeticBag.slotFill.detectedApply',
                        { type: getProductTypeLabel(t, detected) },
                      ),
                    )}
                  </button>
                </div>
              )}
            </div>

            <div className="border-border-main bg-surface pb-safe-4 sticky bottom-0 flex gap-3 border-t px-5 pt-4">
              <button
                onClick={onClose}
                className="border-border-main text-text-secondary hover:bg-surface-secondary flex-1 rounded-xl border py-3 font-medium transition-colors"
              >
                {t('cosmeticBag.addProduct.cancel')}
              </button>
              <button
                data-testid="slot-fill-submit"
                onClick={handleSubmit}
                disabled={isAdding}
                className="bg-primary hover:bg-primary-dark text-text-on-primary flex flex-1 items-center justify-center gap-2 rounded-xl py-3 font-medium disabled:opacity-50"
              >
                {isAdding ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    {t('cosmeticBag.addProduct.adding')}
                  </>
                ) : (
                  <>
                    <Sparkles size={16} />
                    {String(t('cosmeticBag.slotFill.submit', { slot: slotLabel }))}
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {tab === 'catalog' && (
          <div className="pb-safe-5 flex flex-col gap-2 px-5 pt-5">
            {recs === null ? (
              <p className="text-text-tertiary py-6 text-center text-sm">{t('match.loading')}</p>
            ) : recs.length === 0 ? (
              <p className="text-text-tertiary py-6 text-center text-sm">
                {t(recsFailed ? 'match.error' : 'match.routine.nothing')}
              </p>
            ) : (
              recs.map((p) => (
                <div
                  key={p.i}
                  data-testid={`slot-rec-${p.i}`}
                  className="bg-surface-secondary flex items-center gap-3 rounded-xl p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-text-tertiary truncate text-[11px] uppercase">{p.b}</p>
                    <p className="text-text-primary truncate text-sm font-medium">{p.n}</p>
                  </div>
                  <button
                    onClick={() => handleCatalogAdd(p)}
                    className="bg-primary text-text-on-primary flex items-center gap-1 rounded-lg px-3 py-1.5 text-[12px] font-semibold"
                  >
                    <Search size={14} /> {t('match.routine.add')}
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
