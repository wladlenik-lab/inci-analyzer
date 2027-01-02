import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ClipboardPaste, PackageSearch, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { ReadingLine } from '../components/input/ReadingLine';
import { Mascot } from '../components/mascot/Mascot';
import { ProductPickerSheet } from '../components/match/ProductPickerSheet';
import { PrimaryButton, Row, RowGroup, ScreenHeader } from '../components/ui';
import {
  FACE_CATEGORIES,
  HAIR_CATEGORIES,
  productTypeById,
  universalSubcategory,
} from '../constants/categories';
import { useGoBack } from '../hooks/useGoBack';
import { useIOSKeyboard } from '../hooks/useIOSKeyboard';
import { useLabelReading } from '../hooks/useLabelReading';
import { useTranslation } from '../i18n';
import { analyzeProductLocally, analyzeTextThroughAPI, autoDetectProductType } from '../services';
import { detectExplicitLabel } from '../services/autoDetectProductType';
import { applyFix } from '../services/labelReading';
import { useAppStore } from '../store';
import type { ProductType } from '../types';
import { MAX_INCI_LENGTH } from '../utils/inciParser';
import { getCategoryTypeLabel } from '../utils/translationUtils';

const TYPES = [...FACE_CATEGORIES, ...HAIR_CATEGORIES];

export function InputScreen() {
  const { chosenSubcategory, setCurrentAnalysis, selectSubcategory, profile, addToast, history } =
    useAppStore(
      useShallow((s) => ({
        chosenSubcategory: s.selectedSubcategory,
        setCurrentAnalysis: s.setCurrentAnalysis,
        selectSubcategory: s.selectSubcategory,
        profile: s.profile,
        addToast: s.addToast,
        history: s.historyMeta,
      })),
    );
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const goBack = useGoBack();
  const autorun = (useLocation().state as { autorun?: boolean } | null)?.autorun === true;
  const { isIOS } = useIOSKeyboard();
  // Тип не выбран (прямая ссылка, обновление страницы): определяем его по составу.
  const universal = useMemo(() => universalSubcategory(String(t('home.universalAnalysis'))), [t]);
  const selectedSubcategory = chosenSubcategory ?? universal;
  const draftKey = `inci-input-draft:${selectedSubcategory.id}`;
  const [text, setText] = useState(() => localStorage.getItem(draftKey) ?? '');
  const [productName, setProductName] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [pasteError, setPasteError] = useState(false);
  const [picking, setPicking] = useState(false);
  const reading = useLabelReading(text);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const syncedDraftKeyRef = useRef(draftKey);

  useEffect(() => {
    if (syncedDraftKeyRef.current !== draftKey) {
      const savedDraft = localStorage.getItem(draftKey) ?? '';
      if (text !== savedDraft) {
        setText(savedDraft);
        return;
      }
      syncedDraftKeyRef.current = draftKey;
    }
    if (text.trim()) {
      localStorage.setItem(draftKey, text);
      return;
    }
    localStorage.removeItem(draftKey);
  }, [draftKey, text]);

  /**
   * Тип средства по самому составу. Человек обязан выбрать тип ДО вставки INCI
   * и часто угадывает: реальный фидбек 05.10.2026 — санскрин с современными
   * фильтрами разобрали как «сыворотку», и оценка была про сыворотку, а не про
   * защиту. Показываем, что видно по составу, и даём один тап на исправление.
   */
  const detectedType = useMemo(
    () => (text.trim().length > 20 ? autoDetectProductType(text, productName) : null),
    [text, productName],
  );
  const explicitLabelType = useMemo(
    () => (text.trim().length > 20 ? detectExplicitLabel(text, productName) : null),
    [text, productName],
  );
  const typeMismatch = useMemo(() => {
    if (!detectedType || detectedType === 'other' || detectedType === selectedSubcategory.id) {
      return false;
    }
    // Если пользователь явно выбрал категорию (лицо или волосы, не universal),
    // не предлагаем кросс-доменный переход face <-> hair (например, «Шампунь»
    // поверх «Очищения») без явной этикетки в названии или шапке текста.
    if (selectedSubcategory.id !== 'universal') {
      const detectedSub = productTypeById(detectedType);
      const currentSubType =
        selectedSubcategory.type ?? productTypeById(selectedSubcategory.id)?.type;
      if (detectedSub && currentSubType && detectedSub.type !== currentSubType) {
        const explicitSub = explicitLabelType ? productTypeById(explicitLabelType) : null;
        if (!explicitSub || explicitSub.type !== detectedSub.type) {
          return false;
        }
      }
    }
    return true;
  }, [detectedType, explicitLabelType, selectedSubcategory]);

  const applyDetectedType = (type: ProductType) => {
    const sub = productTypeById(type);
    if (!sub) return;
    // Черновик хранится под id типа: без переноса текста смена типа очищала
    // поле, и человек терял только что вставленный состав.
    localStorage.setItem(`inci-input-draft:${sub.id}`, text);
    selectSubcategory(sub);
    addToast(String(t('input.typeApplied', { type: getCategoryTypeLabel(t, sub.id) })), 'info');
  };

  const handlePaste = async () => {
    try {
      setPasteError(false);
      // Fallback for browsers with strict Clipboard API permissions (like Safari/Firefox in some modes)
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        throw new Error('Clipboard access blocked');
      }
      const clipboardText = await navigator.clipboard.readText();
      if (clipboardText) {
        insertTextAtCursor(clipboardText);
      } else {
        // If clipboard is empty or access denied without error
        addToast(t('input.pasteError'), 'warning');
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to read clipboard contents: ', err);
      }
      setPasteError(true);
      textareaRef.current?.focus();
    }
  };

  useEffect(() => {
    if (!pasteError) return;
    const timer = setTimeout(() => setPasteError(false), 8000);
    return () => clearTimeout(timer);
  }, [pasteError]);

  const insertTextAtCursor = (insertedText: string) => {
    const el = textareaRef.current;
    if (!el) {
      const next = text + insertedText;
      if (next.length > MAX_INCI_LENGTH) {
        addToast(t('input.tooLong', { max: MAX_INCI_LENGTH.toLocaleString() }), 'warning');
        return;
      }
      setText(next);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const nextValue = text.slice(0, start) + insertedText + text.slice(end);
    if (nextValue.length > MAX_INCI_LENGTH) {
      addToast(t('input.tooLong', { max: MAX_INCI_LENGTH.toLocaleString() }), 'warning');
      return;
    }
    setText(nextValue);

    // Restore focus and selection
    requestAnimationFrame(() => {
      el.focus();
      const nextPos = start + insertedText.length;
      el.setSelectionRange(nextPos, nextPos);

      // Auto-scroll on mobile
      if (isIOS) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  };

  const handleClear = () => {
    setText('');
    localStorage.removeItem(draftKey);
    textareaRef.current?.focus();
  };

  const pickType = (id: string) => {
    const next = id === 'universal' ? universal : productTypeById(id as ProductType);
    if (!next) return;
    // Черновик переезжает вместе с типом, иначе поле опустело бы.
    if (text.trim()) localStorage.setItem(`inci-input-draft:${next.id}`, text);
    selectSubcategory(next);
  };

  const openPicked = (id: string) =>
    navigate(
      history?.some((item) => item.id === id)
        ? `/result/${id}`
        : `/result?src=match&id=${encodeURIComponent(id)}`,
    );

  const handleAnalyze = async () => {
    if (!text.trim()) return;

    setIsAnalyzing(true);

    const steps = [t('input.step1'), t('input.step2'), t('input.step3'), t('input.step4')];

    // Quick fake progress indication for UX
    const timer = setInterval(() => {
      setProgressText((prev) => {
        const idx = steps.indexOf(prev);
        return idx >= 0 && idx < steps.length - 1 ? steps[idx + 1] : prev;
      });
    }, 800);
    setProgressText(steps[0]);

    const effectiveSubcategory =
      selectedSubcategory.id === 'universal' && detectedType && detectedType !== 'other'
        ? (productTypeById(detectedType) ?? selectedSubcategory)
        : selectedSubcategory;

    try {
      let analysis;
      try {
        analysis = await analyzeTextThroughAPI(
          text,
          effectiveSubcategory,
          profile,
          productName.trim(),
        );
      } catch {
        // Fallback to local analysis when backend is unavailable or offline
        analysis = await analyzeProductLocally(
          text,
          effectiveSubcategory.id,
          effectiveSubcategory.title,
          profile,
          productName.trim(),
        );
        addToast(t('input.offlineFallback'), 'warning');
      }
      // Имя средства едет в историю и косметичку вместо безликой категории.
      if (productName.trim()) analysis.productName = productName.trim();
      setCurrentAnalysis(analysis);
      localStorage.removeItem(draftKey);
      // После «Вставить» с главной возвращаться в это поле незачем.
      navigate('/result', { replace: autorun });
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Analysis Error:', err);
      }
      addToast(t('input.analysisError'), 'error');
    } finally {
      clearInterval(timer);
      setIsAnalyzing(false);
    }
  };

  // Состав пришёл с главной уже готовым: разбор начинается сам, один раз.
  const autorunDone = useRef(false);
  useEffect(() => {
    if (!autorun || autorunDone.current) return;
    autorunDone.current = true;
    void handleAnalyze();
  }, [autorun]); // eslint-disable-line react-hooks/exhaustive-deps

  const empty = !text.trim();
  const auto = selectedSubcategory.id === 'universal';
  const found = auto && detectedType && detectedType !== 'other' ? detectedType : null;

  return (
    <div className="bg-background relative flex min-h-0 flex-1 flex-col">
      <ScreenHeader title={String(t('input.title'))} onBack={goBack} backTestId="input-back-btn" />

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-2xl space-y-4 px-5 pt-[52px] pb-6">
          <div className="relative">
            {/* Инка выглядывает из-за карточки. */}
            <span aria-hidden className="pointer-events-none absolute -top-[52px] right-7">
              <Mascot pose="peek" className="h-18 w-18" />
            </span>
            <section className="bg-surface border-border-main focus-within:border-primary relative rounded-[28px] border transition-colors">
              <div className="flex min-h-12 items-center justify-between pt-2 pr-2 pl-5">
                <label
                  htmlFor="input-composition"
                  className="text-text-primary text-[16px] font-semibold"
                >
                  {t('input.fieldLabel')}
                </label>
                {!empty && (
                  <button
                    type="button"
                    data-testid="input-clear"
                    onClick={handleClear}
                    className="text-text-secondary flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[14px]"
                  >
                    <X size={16} aria-hidden />
                    {t('input.clear')}
                  </button>
                )}
              </div>
              <textarea
                id="input-composition"
                ref={textareaRef}
                value={text}
                maxLength={MAX_INCI_LENGTH}
                onChange={(e) => setText(e.target.value)}
                onFocus={() => {
                  if (!isIOS) return;
                  // Клавиатура выезжает не сразу: поле подтягиваем после неё.
                  setTimeout(() => {
                    textareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }, 300);
                }}
                placeholder={String(t('input.placeholder'))}
                className="text-text-primary placeholder:text-text-tertiary block min-h-44 w-full resize-none bg-transparent px-5 pt-1 pb-4 text-[16px] leading-relaxed outline-none lg:min-h-56"
              />
              <div className="px-5 pb-5">
                {empty ? (
                  <>
                    <PrimaryButton tone="soft" data-testid="input-paste" onClick={handlePaste}>
                      <ClipboardPaste size={19} aria-hidden />
                      {t('input.paste')}
                    </PrimaryButton>
                    <p
                      role={pasteError ? 'alert' : undefined}
                      className={`mt-3 text-[13px] leading-snug ${pasteError ? 'text-status-warning' : 'text-text-secondary'}`}
                    >
                      {t(pasteError ? 'input.pasteError' : 'input.fieldHint')}
                    </p>
                  </>
                ) : (
                  reading && (
                    <ReadingLine
                      reading={reading}
                      onFix={(name) => setText((typed) => applyFix(typed, name))}
                    />
                  )
                )}
              </div>
            </section>
          </div>

          {/* Тип выбрали заранее и промахнулись: по составу это видно. */}
          {!auto && typeMismatch && detectedType && (
            <div
              className="bg-tile-sand animate-in fade-in rounded-3xl p-4 duration-300"
              data-testid="input-type-suggestion"
            >
              <p className="text-text-primary text-[15px] leading-snug">
                {t('input.detectedType', {
                  current: getCategoryTypeLabel(t, selectedSubcategory.id),
                  detected: getCategoryTypeLabel(t, detectedType),
                })}
              </p>
              <button
                type="button"
                data-testid="input-type-apply"
                onClick={() => applyDetectedType(detectedType)}
                className="bg-surface text-primary mt-3 min-h-11 rounded-full px-4 text-[15px] font-semibold"
              >
                {t('input.detectedAction', { type: getCategoryTypeLabel(t, detectedType) })}
              </button>
            </div>
          )}

          <RowGroup>
            <label className="relative flex min-h-14 items-center justify-between gap-3 px-4">
              <span className="text-text-primary shrink-0 text-[15px] font-medium">
                {t('input.typePickerLabel')}
              </span>
              <span className="text-primary flex min-w-0 items-center gap-1 text-[15px] font-medium">
                <span className="truncate">
                  {found
                    ? t('input.typeAutoFound', { type: getCategoryTypeLabel(t, found) })
                    : auto
                      ? t('input.typeAuto')
                      : getCategoryTypeLabel(t, selectedSubcategory.id)}
                </span>
                <ChevronDown size={18} aria-hidden className="shrink-0" />
              </span>
              {/* Системный список удобнее своего, поэтому он лежит прозрачным поверх строки. */}
              <select
                data-testid="input-type-picker"
                value={selectedSubcategory.id}
                onChange={(e) => pickType(e.target.value)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              >
                <option value="universal">{t('input.typeAuto')}</option>
                {TYPES.map(({ id }) => (
                  <option key={id} value={id}>
                    {getCategoryTypeLabel(t, id)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-h-14 items-center gap-3 px-4">
              <span className="text-text-primary shrink-0 text-[15px] font-medium">
                {t('input.productNameLabel')}
              </span>
              <input
                data-testid="input-product-name"
                type="text"
                value={productName}
                maxLength={120}
                onChange={(e) => setProductName(e.target.value)}
                placeholder={String(t('input.productNamePlaceholder'))}
                className="text-text-primary placeholder:text-text-tertiary min-w-0 flex-1 bg-transparent py-3 text-right text-[16px] outline-none"
              />
            </label>
          </RowGroup>

          {empty && (
            <RowGroup>
              <Row
                icon={PackageSearch}
                title={String(t('input.fromCatalog'))}
                hint={String(t('input.fromCatalogHint'))}
                testId="input-from-catalog"
                onClick={() => setPicking(true)}
              />
            </RowGroup>
          )}
        </div>
      </div>

      <div className="border-border-light bg-background shrink-0 border-t">
        <div className="pb-safe-4 mx-auto w-full max-w-2xl px-5 pt-3">
          <PrimaryButton
            data-testid="input-analyze"
            disabled={empty || isAnalyzing}
            onClick={() => void handleAnalyze()}
          >
            {t('input.analyze')}
          </PrimaryButton>
        </div>
      </div>

      <AnimatePresence>
        {isAnalyzing && (
          <motion.div
            role="status"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="bg-background fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 p-6"
          >
            <Mascot pose="think" className="h-32 w-32" />
            <p className="text-text-primary font-serif text-[22px] font-bold">
              {progressText || t('input.analyzing')}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {picking && (
        <ProductPickerSheet
          title={String(t('input.fromCatalogTitle'))}
          onPick={openPicked}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}
