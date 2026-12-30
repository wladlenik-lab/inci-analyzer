import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Info, X, ClipboardPaste, Trash2, Search, FlaskConical } from 'lucide-react';
import { useAppStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { analyzeTextThroughAPI, analyzeProductLocally, autoDetectProductType } from '../services';
import { detectExplicitLabel } from '../services/autoDetectProductType';
import { FACE_CATEGORIES, HAIR_CATEGORIES, productTypeById } from '../constants/categories';
import { loadProductDb, type MatchDb } from '../services/match/productDb';
import { suggestCatalogProducts } from '../services/match/catalogAutocomplete';
import { suggestBrands } from '../services/match/brandCatalog';
import { matchProductType } from '../services/match/routineBuilder';
import type { MatchProduct } from '../services/match/types';
import { getCategoryTypeLabel } from '../utils/translationUtils';
import { MAX_INCI_LENGTH } from '../utils/inciParser';
import { clsx } from 'clsx';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from '../i18n';
import { useNavigate } from 'react-router';
import { useIOSKeyboard } from '../hooks';
import type { ProductType } from '../types';

export function InputScreen() {
  const { selectedSubcategory, setCurrentAnalysis, selectSubcategory, profile, addToast } =
    useAppStore(
      useShallow((s) => ({
        selectedSubcategory: s.selectedSubcategory,
        setCurrentAnalysis: s.setCurrentAnalysis,
        selectSubcategory: s.selectSubcategory,
        profile: s.profile,
        addToast: s.addToast,
      })),
    );
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const { isIOS } = useIOSKeyboard();
  const draftKey = `inci-input-draft:${selectedSubcategory?.id ?? 'universal'}`;
  const [text, setText] = useState(() => localStorage.getItem(draftKey) ?? '');
  const [productName, setProductName] = useState('');
  const [showBanner, setShowBanner] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [pasteError, setPasteError] = useState(false);

  // 9.1: Live fuzzy/translit/phonetic catalog autocomplete
  const [catalogQuery, setCatalogQuery] = useState('');
  const [debouncedCatalogQuery, setDebouncedCatalogQuery] = useState('');
  const [catalogDb, setCatalogDb] = useState<MatchDb | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const catalogBoxRef = useRef<HTMLDivElement>(null);

  const ensureCatalogLoaded = () => {
    if (catalogDb || catalogLoading) return;
    setCatalogLoading(true);
    loadProductDb()
      .then((loaded) => setCatalogDb(loaded))
      .catch(() => {})
      .finally(() => setCatalogLoading(false));
  };

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (catalogBoxRef.current && !catalogBoxRef.current.contains(event.target as Node)) {
        setCatalogOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  useEffect(() => {
    const trimmed = catalogQuery.trim();
    if (trimmed.length < 2) {
      setDebouncedCatalogQuery('');
      return;
    }
    const timer = setTimeout(() => setDebouncedCatalogQuery(catalogQuery), 150);
    return () => clearTimeout(timer);
  }, [catalogQuery]);

  const catalogSuggestions = useMemo(() => {
    if (!catalogDb || debouncedCatalogQuery.trim().length < 2) return [];
    return suggestCatalogProducts(catalogDb.products, debouncedCatalogQuery, 7);
  }, [catalogDb, debouncedCatalogQuery]);

  const brandSuggestions = useMemo(() => {
    if (!catalogDb || debouncedCatalogQuery.trim().length < 2) return [];
    return suggestBrands(catalogDb.products, debouncedCatalogQuery, 3);
  }, [catalogDb, debouncedCatalogQuery]);

  const allSubcategories = useMemo(() => [...FACE_CATEGORIES, ...HAIR_CATEGORIES], []);

  const handleLoadDemo = () => {
    const demoInci =
      'Aqua, Glycerin, Niacinamide, Panthenol, Sodium Hyaluronate, Ceramide NP, Centella Asiatica Extract, Allantoin, Tocopherol';
    const sub = productTypeById('serum');
    if (sub && sub.id !== selectedSubcategory?.id) {
      localStorage.setItem(`inci-input-draft:${sub.id}`, demoInci);
      selectSubcategory(sub);
    }
    setProductName('Demo Barrier Niacinamide Serum');
    setText(demoInci);
  };

  const handlePickCatalogProduct = (product: MatchProduct) => {
    const rawInci = (product.face?.rawInci?.length ? product.face.rawInci : product.ci).join(', ');
    const displayName = product.n.toLowerCase().includes(product.b.toLowerCase())
      ? product.n
      : `${product.b} — ${product.n}`;
    const mappedType = matchProductType(product);
    const sub = productTypeById(mappedType);

    setProductName(displayName);
    setCatalogQuery(displayName);
    setCatalogOpen(false);
    setActiveSuggestionIdx(-1);

    if (sub && sub.id !== selectedSubcategory?.id) {
      localStorage.setItem(`inci-input-draft:${sub.id}`, rawInci);
      selectSubcategory(sub);
    } else {
      localStorage.setItem(draftKey, rawInci);
    }
    setText(rawInci);
    addToast(String(t('input.catalogSelected', { name: displayName })), 'success');
  };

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
    if (!detectedType || detectedType === 'other' || detectedType === selectedSubcategory?.id) {
      return false;
    }
    // Если пользователь явно выбрал категорию (лицо или волосы, не universal),
    // не предлагаем кросс-доменный переход face <-> hair (например, «Шампунь»
    // поверх «Очищения») без явной этикетки в названии или шапке текста.
    if (selectedSubcategory && selectedSubcategory.id !== 'universal') {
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

  const handleAnalyze = async () => {
    // Гвард остаётся, но из интерфейса он недостижим: без типа средств кнопка
    // ведёт на выбор типа, а не молчит (см. ниже — раньше это была мёртвая кнопка).
    if (!text.trim() || !selectedSubcategory) return;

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
      navigate('/result');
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

  return (
    <div className="bg-background relative flex min-h-0 flex-1 flex-col">
      {/* Header */}
      <div className="pt-safe-2 relative mx-auto flex min-h-14 w-full max-w-5xl shrink-0 items-center px-2 pb-2 lg:px-6">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          aria-label={t('common.back')}
          data-testid="input-back-btn"
          className="absolute left-2 z-10 flex h-11 w-11 items-center justify-center rounded-xl lg:left-6"
        >
          <ChevronLeft size={24} className="text-text-primary" />
        </button>
        <div className="flex-1 text-center">
          <h1 className="text-text-primary font-sans text-[18px] font-semibold">
            {/* При прямой ссылке на /input (или после F5) тип не выбран: раньше
                заголовок был пустым, а кнопка — мёртвой. */}
            {selectedSubcategory?.title ?? t('input.pickTypeTitle')}
          </h1>
          <p className="text-text-secondary font-sans text-[12px]">{t('input.title')}</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto pb-24">
        <div className="mx-auto w-full max-w-5xl lg:grid lg:grid-cols-12 lg:items-start lg:gap-6 lg:px-6 lg:pt-4">
          <div className="lg:col-span-7">
            {/* Inline compact Product Type selector — eliminates forced /subcategory detour */}
            <div className="mx-4 mt-2 flex items-center justify-between gap-2 lg:mx-0 lg:mt-0">
              <label
                htmlFor="input-type-picker"
                className="text-text-tertiary shrink-0 font-sans text-[11px] font-semibold tracking-[0.05em] uppercase"
              >
                {t('input.typePickerLabel')}
              </label>
              <select
                id="input-type-picker"
                data-testid="input-type-picker"
                value={selectedSubcategory?.id ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  if (val === 'universal') {
                    if (text.trim()) localStorage.setItem('inci-input-draft:universal', text);
                    selectSubcategory({
                      id: 'universal',
                      title: String(t('home.universalAnalysis')),
                      description: '',
                      icon: '',
                      type: 'face',
                    });
                    return;
                  }
                  const next = productTypeById(val as ProductType);
                  if (next) {
                    if (text.trim()) localStorage.setItem(`inci-input-draft:${next.id}`, text);
                    selectSubcategory(next);
                  }
                }}
                className="border-border-light bg-surface text-text-primary focus:border-primary max-w-[230px] truncate rounded-xl border px-3 py-1.5 font-sans text-[12px] font-semibold outline-none"
              >
                <option value="" disabled>
                  {t('input.typePlaceholder')}
                </option>
                <option value="universal">
                  {t('home.universalAnalysis')} ({t('input.typeAutoBadge')})
                </option>
                {allSubcategories.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {getCategoryTypeLabel(t, sub.id)}
                  </option>
                ))}
              </select>
            </div>

            {/* Banner (mobile) */}
            <AnimatePresence>
              {showBanner && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="bg-surface-secondary border-border-main relative mx-4 mt-4 flex items-start rounded-xl border p-3 lg:hidden"
                >
                  <Info size={18} className="text-text-secondary mt-0.5 mr-2 shrink-0" />
                  <p className="text-text-secondary pr-6 font-sans text-[13px] leading-relaxed">
                    {t('input.banner')}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowBanner(false)}
                    aria-label={t('common.close')}
                    className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-lg active:opacity-50"
                  >
                    <X size={16} className="text-text-tertiary" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 9.1: Live product search & typo/translit autocomplete from local catalog */}
            <div ref={catalogBoxRef} className="relative mx-4 mt-4 lg:mx-0">
              <label
                htmlFor="input-catalog-search"
                className="text-text-secondary mb-1.5 flex items-center gap-1.5 font-sans text-[12px] font-semibold"
              >
                <Search size={13} className="text-primary" aria-hidden />
                {t('input.catalogSearchLabel')}
              </label>
              <div className="relative">
                <Search
                  size={16}
                  className="text-text-tertiary pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
                  aria-hidden
                />
                <input
                  id="input-catalog-search"
                  data-testid="input-catalog-search"
                  type="text"
                  role="combobox"
                  aria-expanded={catalogOpen && debouncedCatalogQuery.trim().length >= 2}
                  aria-controls="input-catalog-listbox"
                  aria-autocomplete="list"
                  value={catalogQuery}
                  onFocus={() => {
                    ensureCatalogLoaded();
                    if (catalogQuery.trim().length >= 2) setCatalogOpen(true);
                  }}
                  onChange={(e) => {
                    const v = e.target.value;
                    setCatalogQuery(v);
                    setActiveSuggestionIdx(-1);
                    if (v.trim().length >= 2) {
                      ensureCatalogLoaded();
                      setCatalogOpen(true);
                    } else {
                      setCatalogOpen(false);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (!catalogOpen || catalogSuggestions.length === 0) {
                      if (e.key === 'Escape') setCatalogOpen(false);
                      return;
                    }
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setActiveSuggestionIdx((idx) => (idx + 1) % catalogSuggestions.length);
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setActiveSuggestionIdx((idx) =>
                        idx <= 0 ? catalogSuggestions.length - 1 : idx - 1,
                      );
                    } else if (e.key === 'Enter' && activeSuggestionIdx >= 0) {
                      e.preventDefault();
                      handlePickCatalogProduct(catalogSuggestions[activeSuggestionIdx].product);
                    } else if (e.key === 'Escape') {
                      setCatalogOpen(false);
                    }
                  }}
                  placeholder={String(t('input.catalogSearchPlaceholder'))}
                  className="border-border-main bg-surface text-text-primary placeholder:text-text-tertiary focus:border-primary w-full rounded-2xl border py-3 pr-9 pl-10 font-sans text-[14px] outline-none"
                />
                {catalogQuery && (
                  <button
                    type="button"
                    aria-label={String(t('input.clear'))}
                    onClick={() => {
                      setCatalogQuery('');
                      setCatalogOpen(false);
                      setActiveSuggestionIdx(-1);
                    }}
                    className="text-text-tertiary absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              {catalogOpen && debouncedCatalogQuery.trim().length >= 2 && (
                <div
                  id="input-catalog-listbox"
                  role="listbox"
                  data-testid="input-catalog-suggestions"
                  className="bg-surface border-border-main absolute right-0 left-0 z-40 mt-1.5 max-h-72 overflow-y-auto rounded-2xl border p-1.5 shadow-xl"
                >
                  {catalogLoading && !catalogDb ? (
                    <p className="text-text-tertiary px-3 py-3 text-center font-sans text-[12px]">
                      {t('common.loading')}
                    </p>
                  ) : catalogSuggestions.length === 0 && brandSuggestions.length === 0 ? (
                    <p
                      className="text-text-secondary px-3 py-3 text-center font-sans text-[12px]"
                      data-testid="input-catalog-empty"
                    >
                      {t('input.catalogNoMatch')}
                    </p>
                  ) : (
                    <>
                      {brandSuggestions.length > 0 && (
                        <div className="border-border-light mb-1 border-b pb-1">
                          <div className="text-text-tertiary px-3 py-1 font-sans text-[10px] font-semibold tracking-[0.06em] uppercase">
                            {t('home.brandsGroup')}
                          </div>
                          {brandSuggestions.map(({ brand }) => (
                            <button
                              key={brand.slug}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setCatalogOpen(false);
                                navigate(`/brand/${brand.slug}`);
                              }}
                              className="hover:bg-surface-secondary flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors"
                            >
                              <span className="text-text-primary truncate font-sans text-[13px] font-semibold">
                                {brand.name}
                              </span>
                              <span className="text-primary shrink-0 font-sans text-[11px] font-semibold">
                                {brand.productCount} →
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {catalogSuggestions.map((s, idx) => {
                        const active = idx === activeSuggestionIdx;
                        const typeLabel = getCategoryTypeLabel(t, matchProductType(s.product));
                        return (
                          <button
                            key={s.product.i}
                            type="button"
                            role="option"
                            aria-selected={active}
                            data-testid={`input-catalog-option-${s.product.i}`}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handlePickCatalogProduct(s.product);
                            }}
                            className={clsx(
                              'flex w-full items-start justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-colors',
                              active ? 'bg-primary-soft' : 'hover:bg-surface-secondary',
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-text-tertiary truncate font-sans text-[10px] font-semibold tracking-wide uppercase">
                                {s.product.b}
                              </p>
                              <p className="text-text-primary line-clamp-1 font-sans text-[13px] font-semibold">
                                {s.product.n}
                              </p>
                            </div>
                            <div className="flex shrink-0 flex-col items-end gap-1">
                              <span className="bg-surface-secondary text-text-secondary rounded-full px-2 py-0.5 font-sans text-[10px] font-medium">
                                {typeLabel}
                              </span>
                              {s.matchedBy === 'fuzzy' && (
                                <span className="text-text-tertiary font-sans text-[9px]">
                                  {t('input.catalogFuzzyHint')}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Textarea */}
            <div className="relative mx-4 mt-4 lg:mx-0">
              <motion.textarea
                ref={textareaRef}
                value={text}
                maxLength={MAX_INCI_LENGTH}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v.length > MAX_INCI_LENGTH) {
                    addToast(
                      t('input.tooLong', { max: MAX_INCI_LENGTH.toLocaleString() }),
                      'warning',
                    );
                    return;
                  }
                  setText(v);
                }}
                onFocus={() => {
                  if (isIOS) {
                    // Scroll textarea into view when keyboard appears
                    setTimeout(() => {
                      textareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 300);
                  }
                }}
                transition={{ duration: 0.4 }}
                placeholder={t('input.placeholder')}
                className={clsx(
                  'bg-surface border-1.5 text-text-primary border-border-main focus:border-primary placeholder:text-text-tertiary max-h-[300px] min-h-45 w-full resize-none rounded-2xl p-3.5 font-sans text-[14px] transition-colors focus:outline-none',
                )}
              />
              <span className="text-text-tertiary absolute right-3 bottom-3 font-sans text-[11px]">
                {t('input.charCount', { count: text.length })}
              </span>
            </div>

            {/* Что видно про тип средства из самого состава — и возможность не
                разбирать SPF как сыворотку только потому, что тип угадали заранее. */}
            {typeMismatch && detectedType && (
              <div
                className="border-border-main bg-surface-secondary mx-4 mt-3 rounded-2xl border p-3 lg:mx-0"
                data-testid="input-type-suggestion"
              >
                <p className="text-text-secondary text-[12px] leading-snug">
                  {t('input.detectedType', {
                    current:
                      selectedSubcategory?.id === 'universal'
                        ? String(t('subcategory.universalAnalysis'))
                        : getCategoryTypeLabel(t, selectedSubcategory?.id ?? 'other'),
                    detected: getCategoryTypeLabel(t, detectedType),
                  })}
                </p>
                <button
                  type="button"
                  data-testid="input-type-apply"
                  onClick={() => applyDetectedType(detectedType)}
                  className="border-primary text-primary mt-2 rounded-xl border px-3 py-2 text-[13px] font-semibold"
                >
                  {t('input.detectedAction', { type: getCategoryTypeLabel(t, detectedType) })}
                </button>
              </div>
            )}

            {/* Optional product name: history and bag show it instead of «Сыворотка». */}
            <div className="mx-4 mt-3 lg:mx-0">
              <label
                htmlFor="input-product-name"
                className="text-text-secondary mb-1.5 block font-sans text-[12px] font-semibold"
              >
                {t('input.productNameLabel')}
              </label>
              <input
                id="input-product-name"
                data-testid="input-product-name"
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder={String(t('input.productNamePlaceholder'))}
                className="border-border-main bg-surface text-text-primary focus:border-primary/50 focus:ring-primary/20 w-full rounded-xl border px-4 py-3 text-[14px] outline-none focus:ring-2"
              />
            </div>

            <AnimatePresence>
              {pasteError && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="bg-status-warning-light border-status-warning-border mx-4 mt-2 flex items-center rounded-xl border p-2.5 lg:mx-0"
                >
                  <Info size={16} className="text-status-warning mr-2 shrink-0" />
                  <p className="text-status-warning font-sans text-[12px]">
                    {t('input.pasteError')}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {isAnalyzing && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 backdrop-blur-sm"
                >
                  <div className="bg-surface flex w-full max-w-70 flex-col items-center rounded-2xl p-6 text-center shadow-xl">
                    <div className="border-primary/20 border-t-primary mb-4 h-12 w-12 animate-spin rounded-full border-4" />
                    <h3 className="text-text-primary mb-1 font-sans text-[17px] font-semibold">
                      {progressText || t('input.analyzing')}
                    </h3>
                    <p className="text-text-secondary font-sans text-[13px]">
                      {t('input.pleaseWait')}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Buttons */}
            <div className="mx-4 mt-3 flex gap-2 lg:mx-0">
              <button
                type="button"
                onClick={handlePaste}
                className="bg-surface border-primary flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border"
              >
                <ClipboardPaste size={15} className="text-primary" />
                <span className="text-primary font-sans text-[13px] font-semibold">
                  {t('input.paste')}
                </span>
              </button>
              <button
                type="button"
                data-testid="input-try-demo"
                onClick={handleLoadDemo}
                className="bg-surface border-border-light text-text-secondary hover:text-text-primary flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3 font-sans text-[12px] font-semibold"
              >
                <FlaskConical size={14} className="text-primary" />
                <span>{t('input.tryDemo')}</span>
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="bg-surface border-border-light flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3"
              >
                <Trash2 size={15} className="text-text-secondary" />
                <span className="text-text-secondary font-sans text-[13px] font-medium">
                  {t('input.clear')}
                </span>
              </button>
            </div>

            {/* Analyze Button */}
            <div className="mx-4 mt-5 lg:mx-0">
              {/* FE-04: без выбранного типа кнопка ведёт на выбор типа и НЕ должна
                  блокироваться пустым полем состава — текст нужен только для разбора. */}
              <button
                type="button"
                onClick={() =>
                  selectedSubcategory ? void handleAnalyze() : navigate('/subcategory')
                }
                disabled={(!selectedSubcategory ? false : !text.trim()) || isAnalyzing}
                data-testid="input-analyze"
                className={clsx(
                  'flex h-14 w-full items-center justify-center space-x-2 rounded-2xl transition-all',
                  !isAnalyzing && (!selectedSubcategory || text.trim())
                    ? 'bg-primary text-text-on-primary shadow-md'
                    : 'bg-border-main text-[#AAAAAA]',
                )}
              >
                {!isAnalyzing && <Search size={18} />}
                <span className="font-sans text-[16px] font-semibold">
                  {isAnalyzing
                    ? progressText
                    : selectedSubcategory
                      ? t('input.analyze')
                      : t('input.pickTypeAction')}
                </span>
              </button>
            </div>
          </div>

          {/* Desktop 2nd column: format tips, quick example & detected-type guidance */}
          <aside className="hidden lg:col-span-5 lg:flex lg:flex-col lg:gap-4">
            <div className="bg-surface border-border-light rounded-2xl border p-5">
              <div className="mb-3 flex items-center gap-2">
                <Info size={18} className="text-primary shrink-0" />
                <h2 className="text-text-primary font-sans text-[15px] font-semibold">
                  {t('input.tipsTitle')}
                </h2>
              </div>
              <p className="text-text-secondary mb-3 font-sans text-[13px] leading-relaxed">
                {t('input.banner')}
              </p>
              <ul className="text-text-secondary space-y-2 font-sans text-[12.5px] leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="text-primary mt-0.5 font-bold">•</span>
                  <span>{t('input.tipComma')}</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-primary mt-0.5 font-bold">•</span>
                  <span>{t('input.tipOrder')}</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-primary mt-0.5 font-bold">•</span>
                  <span>{t('input.tipCatalog')}</span>
                </li>
              </ul>
            </div>

            <div className="bg-surface border-border-light rounded-2xl border p-5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-text-tertiary font-sans text-[11px] font-semibold tracking-wider uppercase">
                  {t('input.typePickerLabel')}
                </span>
                <span className="bg-primary-soft text-primary rounded-full px-2.5 py-0.5 font-sans text-[11px] font-semibold">
                  {selectedSubcategory
                    ? selectedSubcategory.id === 'universal'
                      ? `${t('home.universalAnalysis')} (${t('input.typeAutoBadge')})`
                      : getCategoryTypeLabel(t, selectedSubcategory.id)
                    : t('input.typePlaceholder')}
                </span>
              </div>
              <p className="text-text-secondary font-sans text-[12.5px] leading-relaxed">
                {detectedType && detectedType !== 'other'
                  ? t('input.detectedType', {
                      current:
                        selectedSubcategory?.id === 'universal'
                          ? String(t('home.universalAnalysis'))
                          : getCategoryTypeLabel(t, selectedSubcategory?.id ?? 'other'),
                      detected: getCategoryTypeLabel(t, detectedType),
                    })
                  : t('input.placeholder')}
              </p>
              <button
                type="button"
                onClick={handleLoadDemo}
                className="border-border-light bg-surface-subtle text-text-primary hover:border-primary/40 mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border font-sans text-[13px] font-semibold"
              >
                <FlaskConical size={14} className="text-primary" />
                <span>{t('input.tryDemo')}</span>
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
