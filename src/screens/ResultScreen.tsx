import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Share2,
  Scale,
  Plus,
} from 'lucide-react';
import { useAppStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { useTranslation } from '../i18n';
import { normalizeBagProductType, getCategoryTypeLabel } from '../utils/translationUtils';
import { ruCountForm } from '../utils/ruCount';
import { getDomainForProductType } from '../constants/categoryRegistry';
import { productTypeById } from '../constants/categories';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { encodeSharePreview } from '../utils/sharePreview';
import { saveSharedAnalysis, analyzeTextThroughAPI, analyzeProductLocally } from '../services';
import { buildNarrative } from '../services/narrative';
import {
  analyzeCatalogProduct,
  catalogTitle,
  type CatalogAnalysis,
} from '../services/match/catalogAnalysis';
import { toBagItem } from '../services/match/routineBuilder';
import { loadProductDb, type MatchDb } from '../services/match/productDb';
import { ReadingDensityProvider } from '../components/common/ReadingDensity';
import { MetricPill } from '../components/common';
import { ReportIssueButton } from '../components/common/ReportIssueButton';
import { ShelfCompatibilityCard } from '../components/result/ShelfCompatibilityCard';
import { QuickContextChips } from '../components/result/QuickContextChips';
import { PersonalFitBanner } from '../components/fit/PersonalFitBanner';
import type { ContextLensId } from '../services/scoring/contextLens';
import { ComparePickerModal } from '../components/result/ComparePickerModal';
import {
  brandSlugForProduct,
  canonicalBrandOf,
  suggestBrands,
} from '../services/match/brandCatalog';
import {
  anchorFromAnalysis,
  shelfForAnalysis,
  similarForAnalysis,
} from '../services/match/analysisAnchor';
import { allBagItems, findBagDuplicate } from '../services/bagIdentity';
import { toMatchProfileContext } from '../services/match/profileContext';
import { parseMatchQuery } from '../services/match/query/parseMatchQuery';
import { encodeSearchState } from '../services/match/query/queryCodec';
import type { CosmeticBagItem, ProductType, Subcategory } from '../types';

import {
  IngredientsList,
  // Narrative redesign v3 — story sections
  ResultTitleHeader,
  NarrativeHeroCard,
  ClaimRealityCard,
  SkinPromisesSection,
  ActivesDosesSection,
  UVProtectionSection,
  AttentionSection,
  RoutinePlacementSection,
  SimilarProductsSection,
} from '../components/analysis';
import { formulaView } from '../services/scoring/formulaView';
import { useAdvisable } from '../hooks/useAdvisable';

/** Сколько средств в блоке «Также вам может подойти». */
const SIMILAR_SHOWN = 3;

export function ResultScreen() {
  const {
    currentAnalysis,
    setCurrentAnalysis,
    saveAnalysis,
    loadAnalysis,
    profile,
    addToast,
    addToCosmeticBag,
    cosmeticBag,
  } = useAppStore(
    useShallow((s) => ({
      currentAnalysis: s.currentAnalysis,
      setCurrentAnalysis: s.setCurrentAnalysis,
      saveAnalysis: s.saveAnalysis,
      loadAnalysis: s.loadAnalysis,
      profile: s.profile,
      addToast: s.addToast,
      addToCosmeticBag: s.addToCosmeticBag,
      cosmeticBag: s.cosmeticBag,
    })),
  );
  const { t, lang } = useTranslation(profile.language);
  const navigate = useNavigate();
  const location = useLocation();
  const { id: routeId } = useParams();
  const [searchParams] = useSearchParams();
  /**
   * /result?src=match&id=… — разбор карточки каталога «Мэтча». Он считается на
   * месте и в историю НЕ пишется: просмотр чужой карточки не должен выглядеть
   * как анализ, который человек ввёл сам. Дети читают анализ из стора, поэтому
   * кладём его в currentAnalysis, а автосохранение ниже прикрыто.
   */
  const catalogRequested = searchParams.get('src') === 'match';
  const catalogId = catalogRequested ? (searchParams.get('id') ?? '') : '';
  const [catalog, setCatalog] = useState<CatalogAnalysis | null>(null);
  const [catalogMissing, setCatalogMissing] = useState(false);
  // Первая отрисовка по каталожной ссылке: разбор ещё не посчитан, и показать
  // «Анализ не найден» — значит соврать человеку, открывшему ссылку или F5.
  const [isLoading, setIsLoading] = useState(catalogRequested);
  const [showFullInci, setShowFullInci] = useState(false);
  const [showBagChoices, setShowBagChoices] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [selectedContexts, setSelectedContexts] = useState<ContextLensId[]>([]);
  /** Пересчёт разбора другим типом средства (см. секцию «Тип разбора»). */
  const [reclassifying, setReclassifying] = useState(false);
  const catalogDocIdRef = useRef<string | null>(null);

  useEffect(() => {
    setCatalog(null);
    catalogDocIdRef.current = null;
    if (!catalogRequested) {
      setCatalogMissing(false);
      return;
    }
    // «src=match» без id — это не обычный разбор: молча возвращаться в прошлый
    // анализ нельзя, иначе чужой состав сохранится как наш.
    if (!catalogId) {
      setCatalogMissing(true);
      setIsLoading(false);
      return;
    }
    let alive = true;
    setCatalogMissing(false);
    setIsLoading(true);
    analyzeCatalogProduct(catalogId, profile)
      .then((built) => {
        if (!alive) return;
        if (built) {
          setCatalog(built);
          catalogDocIdRef.current = built.analysis.id;
          setCurrentAnalysis(built.analysis);
        } else {
          setCatalogMissing(true);
        }
      })
      .catch(() => {
        if (alive) setCatalogMissing(true);
      })
      .finally(() => {
        if (alive) setIsLoading(false);
      });
    return () => {
      alive = false;
    };
    // profile намеренно вне зависимостей: разбор тяжёлый, а профиль пишется часто.
  }, [catalogRequested, catalogId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Каталожный разбор не должен переживать выход с экрана: дети читают
  // currentAnalysis из стора, и «назад» на /result/:свой-анализ иначе показывает
  // чужую карточку из каталога.
  useEffect(
    () => () => {
      const { currentAnalysis: held, setCurrentAnalysis: reset } = useAppStore.getState();
      if (catalogDocIdRef.current && held?.id === catalogDocIdRef.current) reset(null);
      catalogDocIdRef.current = null;
    },
    [],
  );

  // Load analysis from IndexedDB when navigating via /result/:id
  useEffect(() => {
    if (routeId && !catalogId && (!currentAnalysis || currentAnalysis.id !== routeId)) {
      let cancelled = false;
      setIsLoading(true);
      loadAnalysis(routeId)
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }
    return undefined;
  }, [routeId, catalogId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-save analysis so user never loses it when navigating back.
  // Две оговорки: каталожная карточка — не «наш анализ» (см. выше), а на
  // /result/:id в сторе ещё может лежать другой анализ — сохранять его под
  // этим адресом нельзя (back/forward плодил бы чужую запись в истории).
  const isOwnAnalysis = !routeId || !currentAnalysis || currentAnalysis.id === routeId;
  useEffect(() => {
    if (currentAnalysis && !catalogRequested && isOwnAnalysis) {
      void saveAnalysis(currentAnalysis);
    }
  }, [currentAnalysis, catalogRequested, isOwnAnalysis, saveAnalysis]);

  // Reset temporary context lenses when switching to another analysis
  useEffect(() => {
    setSelectedContexts([]);
  }, [currentAnalysis?.id]);

  // Narrative model: human-readable story over the computed analysis.
  const narrative = useMemo(() => {
    if (!currentAnalysis) return null;
    try {
      return buildNarrative(formulaView(currentAnalysis), profile, cosmeticBag);
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('Failed to build narrative:', error);
      }
      return null;
    }
  }, [currentAnalysis, profile, cosmeticBag]);

  /**
   * «Также вам может подойти». Каталог грузится только если типу разбора
   * соответствует хотя бы одна полка: тянуть 1.2 МБ ради заведомо пустого блока
   * — значит замедлить каждый разбор впустую.
   */
  const locationState = location.state as {
    brand?: { name: string; slug: string };
    catalogProductId?: string;
  } | null;
  const stateBrand = locationState?.brand;
  const stateCatalogId = locationState?.catalogProductId;

  const [db, setDb] = useState<MatchDb | null>(null);
  // Полку считает одна функция на двоих (здесь и в якоре): если экран возьмёт
  // её из productType, а якорь — из детектора, «посмотреть ещё» уйдёт на одну
  // полку, а блок показывал другую.
  const shelf = useMemo(
    () => (currentAnalysis ? shelfForAnalysis(currentAnalysis) : null),
    [currentAnalysis],
  );
  useEffect(() => {
    if ((!shelf && !stateCatalogId) || db) return;
    let alive = true;
    loadProductDb()
      .then((loaded) => {
        if (alive) setDb(loaded);
      })
      .catch(() => {
        /* каталог недоступен: блок не покажется, разбору это не мешает */
      });
    return () => {
      alive = false;
    };
  }, [shelf, stateCatalogId, db]);

  const demandProduct = useMemo(() => {
    if (catalog?.product) return catalog.product;
    if (stateCatalogId && db) {
      return db.products.find((p) => p.i === stateCatalogId) ?? null;
    }
    return null;
  }, [catalog, stateCatalogId, db]);

  // Разбор карточки каталога — та же карточка и есть якорь (с настоящими cf и
  // ролью); ручной ввод получает синтетический якорь из analysisAnchor.
  const anchor = useMemo(() => {
    if (!db || !currentAnalysis) return null;
    if (catalog?.product) return catalog.product;
    if (!shelf) return null;
    return anchorFromAnalysis(
      currentAnalysis,
      db.products.filter((p) => p.c.includes(shelf.cat)),
    );
  }, [db, currentAnalysis, catalog, shelf]);

  // Берём с запасом: блок обещает «может подойти», поэтому неподходящие человеку отпадут.
  const similarPool = useMemo(() => {
    if (!db || !currentAnalysis || !anchor) return [];
    return similarForAnalysis(db.products, {
      analysis: currentAnalysis,
      catalogAnchor: anchor,
      profile: toMatchProfileContext(profile),
      limit: SIMILAR_SHOWN * 4,
    });
  }, [db, currentAnalysis, anchor, profile]);
  const similar = useAdvisable(similarPool, SIMILAR_SHOWN);

  /**
   * «Посмотреть ещё» ведёт в тот же «Мэтч» с той же полкой, а не на отдельный
   * экран-клон. Активы в запрос не кладём: маркеры классификатора («aha»,
   * «retinoid») — не INCI-имена, и фасет `ingredients` ждал бы каноническое
   * название; молча подмешать туда неверный словарь — значит получить пустую
   * выдачу, объяснения которой человек не поймёт.
   */
  const openAllSimilar = () => {
    if (!db || !shelf) return;
    const facets = { ...parseMatchQuery('', db.products), category: shelf.cat };
    const params = new URLSearchParams(encodeSearchState(facets, 'relevance')).toString();
    navigate(`/match?${params}`);
  };

  const matchedBrand = useMemo(() => {
    if (stateBrand?.slug && stateBrand?.name) {
      return stateBrand;
    }
    if (catalog?.product) {
      const slug = brandSlugForProduct(catalog.product);
      return slug ? { name: canonicalBrandOf(catalog.product), slug } : null;
    }
    if (!db || !currentAnalysis?.productName) return null;
    const head = currentAnalysis.productName.split(/[—–-]/)[0]?.trim() ?? '';
    if (head.length < 2) return null;
    const hit = suggestBrands(db.products, head, 1)[0];
    if (!hit || hit.matchedBy === 'fuzzy') return null;
    return { name: hit.brand.name, slug: hit.brand.slug };
  }, [stateBrand, catalog, db, currentAnalysis?.productName]);

  if (isLoading) {
    return (
      <div className="bg-background flex flex-1 items-center justify-center">
        <div className="text-primary animate-pulse">{t('common.loading')}</div>
      </div>
    );
  }

  if (!currentAnalysis || catalogMissing) {
    // Белый экран — не вариант: запись могла быть удалена/pruned из IndexedDB,
    // а карточка каталога — исчезнуть из свежей сборки каталога.
    return (
      <div className="bg-background flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-text-secondary text-[14px] leading-relaxed">
          {t(catalogMissing ? 'result.catalogMissing' : 'result.notFoundAnalysis')}
        </p>
        <button
          onClick={() => navigate(catalogId ? '/match' : '/history')}
          className="bg-primary text-text-on-primary rounded-xl px-4 py-2 text-[13px] font-bold active:scale-95"
        >
          {t(catalogId ? 'tabs.match' : 'tabs.history')}
        </button>
      </div>
    );
  }

  const handleCompare = () => {
    if (currentAnalysis) {
      setCompareOpen(true);
    }
  };

  /**
   * Пересчитать этот же состав другим типом средства.
   *
   * Тип выбирается ДО вставки INCI и иногда угадан неверно, а анализатор (и
   * вся оценка) зависят именно от типа: один и тот же состав как SPF и как
   * сыворотка оценивается по-разному. Без этой кнопки человек был бы вынужден
   * идти назад и вставлять состав заново.
   */
  const reclassify = async (sub: Subcategory) => {
    const raw = currentAnalysis.rawComposition;
    if (!raw || reclassifying || sub.id === currentAnalysis.productType) return;
    setReclassifying(true);
    try {
      let analysis;
      const localizedTypeTitle = getCategoryTypeLabel(t, sub.id);
      const localizedSub: Subcategory = { ...sub, title: localizedTypeTitle };
      // Название переносим в повторный разбор: без него заявленный брендом
      // процент («Niacinamide 10%») терялся, и доза снова считалась по позиции.
      const declaredName =
        currentAnalysis.productName?.trim() ||
        (catalog ? catalogTitle(catalog.product) : undefined);
      try {
        analysis = await analyzeTextThroughAPI(raw, localizedSub, profile, declaredName);
      } catch {
        analysis = await analyzeProductLocally(
          raw,
          sub.id,
          localizedTypeTitle,
          profile,
          declaredName,
        );
        addToast(String(t('input.offlineFallback')), 'warning');
      }
      if (declaredName) analysis.productName = declaredName;
      if (catalogId) {
        analysis.id = currentAnalysis.id;
        catalogDocIdRef.current = analysis.id;
      }
      setCurrentAnalysis(analysis);
      addToast(String(t('result.reclassified', { type: localizedTypeTitle })), 'success');
    } catch {
      addToast(String(t('input.analysisError')), 'error');
    } finally {
      setReclassifying(false);
    }
  };

  /**
   * Каталогный разбор открыт из шторки «Мэтча», где ответ живёт в URL: возврат
   * должен вести назад к выдаче, а не на главный экран (иначе поиск потерян).
   */
  const handleBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    if (typeof idx === 'number' && idx > 0) {
      navigate(-1);
      return;
    }
    navigate(catalogId ? '/match' : routeId ? '/history' : '/');
  };

  const handleAddToBag = (timeOfDay: 'am' | 'pm') => {
    const effectiveType: ProductType = productTypeById(currentAnalysis.productType)
      ? (currentAnalysis.productType as ProductType)
      : normalizeBagProductType(currentAnalysis.productType);
    // Карточка каталога уходит в косметичку со своим провенансом (isFromCatalog,
    // catalogProductId, compositionComplete) — наставник должен отличать её от
    // состава, который человек ввёл сам.
    if (catalog) {
      // Повторное «В косметичку» с того же разбора не должно плодить клоны:
      // у toBagItem каждый раз новый id, а addToCosmeticBag не дедуплицирует.
      if (
        findBagDuplicate(allBagItems(useAppStore.getState()), {
          catalogProductId: catalog.product.i,
        })
      ) {
        addToast(t('match.detail.inBag'), 'info');
        return;
      }
      addToCosmeticBag(toBagItem(catalog.product, effectiveType, timeOfDay));
      addToast(timeOfDay === 'am' ? t('result.addedToAM') : t('result.addedToPM'), 'success');
      return;
    }
    const bagItem: CosmeticBagItem = {
      id:
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : Math.random().toString(36).substring(2, 11),
      name:
        currentAnalysis.productName ??
        (t(`categories.${currentAnalysis.productType}.title`) as string),
      productType: effectiveType,
      ingredients: currentAnalysis.ingredients,
      rawComposition: currentAnalysis.rawComposition,
      addedAt: new Date().toISOString(),
      timeOfDay,
    };

    if (
      findBagDuplicate(allBagItems(useAppStore.getState()), {
        rawComposition: bagItem.rawComposition,
        productType: bagItem.productType,
      })
    ) {
      addToast(t('match.detail.inBag'), 'info');
      return;
    }

    addToCosmeticBag(bagItem);
    addToast(timeOfDay === 'am' ? t('result.addedToAM') : t('result.addedToPM'), 'success');
  };

  const handleShare = async () => {
    // Build a lightweight preview payload so recipients without local history
    // can still see basic analysis info (score, title, date).
    const previewPayload = {
      id: currentAnalysis.id,
      title: t(`categories.${currentAnalysis.productType}.title`) as string,
      // ENG-03: получатель ссылки не должен видеть балл-гадание.
      // По ссылке уходит балл формулы: сниженный выдал бы беременность отправителя.
      score: currentAnalysis.scoreWithheld ? null : formulaView(currentAnalysis).overallScore,
      withheld: currentAnalysis.scoreWithheld === true,
      date: currentAnalysis.date,
    };

    const previewParam = encodeSharePreview(previewPayload);
    const sharedSaved = await saveSharedAnalysis(currentAnalysis.id, formulaView(currentAnalysis));
    const shareUrl = sharedSaved
      ? `${window.location.origin}/analysis/${currentAnalysis.id}`
      : `${window.location.origin}/analysis/${currentAnalysis.id}?p=${previewParam}`;
    // Скрытый балл (мало распознано) не публикуем и в тексте ссылки.
    const shareText = previewPayload.withheld
      ? `INCI Analyzer: ${previewPayload.title}`
      : `INCI Analyzer: ${previewPayload.title} — ${previewPayload.score}/10`;
    const shareDescription = previewPayload.withheld
      ? shareText
      : t('result.shareOgDescription').replace('{{score}}', String(previewPayload.score));

    const setMetaContent = (selector: string, content: string) => {
      const tag = document.head.querySelector(selector);
      if (tag) {
        tag.setAttribute('content', content);
      }
    };

    setMetaContent('meta[property="og:title"]', `INCI Analyzer: ${previewPayload.title}`);
    setMetaContent('meta[property="og:description"]', shareDescription);
    setMetaContent('meta[property="og:url"]', shareUrl);
    setMetaContent('meta[name="twitter:title"]', `INCI Analyzer: ${previewPayload.title}`);
    setMetaContent('meta[name="twitter:description"]', shareDescription);

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'INCI Analyzer',
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled share or browser blocked, fallback below
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      addToast(sharedSaved ? t('result.linkCopied') : t('result.linkCopiedPreview'), 'success');
    } catch {
      addToast(t('result.shareError'), 'error');
    }
  };

  // Варианты исправления типа: только внутри того же домена из categoryRegistry (9.6b).
  const typeChoices = getDomainForProductType(currentAnalysis.productType).subcategories;

  return (
    <ReadingDensityProvider>
      <div className="bg-background relative flex min-h-0 flex-1 flex-col overflow-y-auto pb-24">
        {/* Sticky header: back / title+date / compare+share+save */}
        <div className="bg-background/95 border-border-main/50 pt-safe sticky top-0 z-20 flex min-h-14 shrink-0 items-center gap-1 border-b px-2 py-2 backdrop-blur-sm">
          <button
            onClick={handleBack}
            className="flex h-11 w-11 shrink-0 items-center justify-center active:opacity-50"
            aria-label={t('result.back')}
            data-testid="result-back"
          >
            <ChevronLeft size={24} className="text-text-primary" />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <h1 className="text-text-primary truncate font-sans text-[16px] font-semibold">
              {t('result.analysis')}
            </h1>
            <p className="text-text-secondary font-sans text-[13px]">
              {(() => {
                const d = new Date(currentAnalysis.date);
                return isNaN(d.getTime())
                  ? currentAnalysis.date
                  : d.toLocaleDateString(profile.language === 'ru' ? 'ru-RU' : 'en-US', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    });
              })()}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!catalogId && (
              <>
                <button
                  onClick={handleCompare}
                  className="bg-surface-secondary text-text-secondary flex h-11 w-11 items-center justify-center rounded-lg active:opacity-70"
                  aria-label={t('result.compare')}
                >
                  <Scale size={16} />
                </button>
                <button
                  onClick={handleShare}
                  className="bg-surface-secondary text-text-secondary flex h-11 w-11 items-center justify-center rounded-lg active:opacity-70"
                  aria-label={t('result.shareAriaLabel')}
                >
                  <Share2 size={16} />
                </button>
              </>
            )}
          </div>
        </div>

        {catalogId && (
          <p
            className="bg-surface-secondary text-text-secondary px-4 py-2 font-sans text-[11px] leading-snug"
            data-testid="result-catalog-note"
          >
            {t('result.catalogNote')}
            {catalog?.completeness === 'partial' ? ` ${t('result.catalogPartial')}` : ''}
            {catalog?.completeness === 'unknown' ? ` ${t('result.catalogUnknown')}` : ''}
          </p>
        )}

        {/* Responsive 2-column desktop workspace: verdict & primary action stay
            anchored on the left while deep disclosures & full INCI scroll on the right. */}
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6 lg:px-6 lg:pt-4">
          <div className="lg:sticky lg:top-16 lg:col-span-5">
            {/* ===== Section 0–1: header chip row + serif title ===== */}
            {narrative && <ResultTitleHeader narrative={narrative} />}

            {matchedBrand && (
              <div className="mx-4 mt-2 lg:mx-0">
                <button
                  type="button"
                  data-testid="result-brand-link"
                  onClick={() => navigate(`/brand/${matchedBrand.slug}`)}
                  className="bg-primary-soft text-primary border-primary/20 hover:bg-primary hover:text-text-on-primary inline-flex min-h-8 items-center gap-1 rounded-full border px-3 py-1 font-sans text-[12px] font-semibold transition-colors"
                >
                  {t('resultV2.openBrandLink', { brand: matchedBrand.name })} →
                </button>
              </div>
            )}

            {/* ===== Section 1.5: тип разбора ===== — его выбирают ДО вставки состава
              или берут из эвристики каталога, поэтому в обоих потоках даём исправить
              тип без возвращения назад (при наличии сырого состава). ===== */}
            {Boolean(currentAnalysis.rawComposition) && (
              <details
                className="border-border-main bg-surface mx-4 mt-4 rounded-2xl border p-3 lg:mx-0"
                data-testid="result-type-details"
              >
                <summary className="text-text-secondary cursor-pointer text-[12px] font-semibold">
                  {t('result.typeSummary', {
                    type: getCategoryTypeLabel(t, currentAnalysis.productType),
                  })}
                </summary>
                <p className="text-text-tertiary mt-2 text-[11px] leading-snug">
                  {t('result.typeNote')}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {typeChoices.map((c) => {
                    const active = c.id === currentAnalysis.productType;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={reclassifying || active}
                        aria-pressed={active}
                        data-testid={`result-type-${c.id}`}
                        onClick={() => reclassify(c)}
                        className={
                          active
                            ? 'border-primary bg-primary-soft text-primary min-h-11 rounded-full border px-3 text-[12px] font-semibold'
                            : 'border-border-light bg-surface-secondary text-text-primary min-h-11 rounded-full border px-3 text-[12px] font-medium active:scale-95 disabled:opacity-50'
                        }
                      >
                        {getCategoryTypeLabel(t, c.id)}
                      </button>
                    );
                  })}
                </div>
              </details>
            )}

            {/* Ответ для этого человека — отдельно от оценки формулы под ним. */}
            {currentAnalysis.ingredients.length > 0 && (
              <PersonalFitBanner
                analysis={currentAnalysis}
                productName={
                  currentAnalysis.productName ||
                  getCategoryTypeLabel(t, currentAnalysis.productType)
                }
                // Свой состав человек вставил сам; у каталога список бывает неполным.
                compositionComplete={!catalog || catalog.completeness === 'verified'}
                onEditProfile={() => navigate('/profile')}
                t={t}
              />
            )}

            {/* ===== Section 2–3: hero verdict + personal strip + rationale ===== */}
            {narrative && (
              <NarrativeHeroCard
                narrative={narrative}
                onReclassify={
                  currentAnalysis.rawComposition
                    ? (typeId) => {
                        const sub = productTypeById(typeId);
                        if (sub) void reclassify(sub);
                      }
                    : undefined
                }
                reclassifying={reclassifying}
              />
            )}

            {/* Instant Context Lenses: works for BOTH manual analyses and Match catalog cards (0 ms) */}
            <QuickContextChips
              analysis={currentAnalysis}
              selected={selectedContexts}
              onChange={setSelectedContexts}
              language={profile.language === 'en' ? 'en' : 'ru'}
              t={t}
            />

            {/* Stage D5 (4.1): Live compatibility with user's active shelf */}
            <ShelfCompatibilityCard
              ingredients={currentAnalysis.ingredients}
              cosmeticBag={cosmeticBag}
              language={profile.language === 'en' ? 'en' : 'ru'}
              t={t}
            />

            <div className="mx-4 mt-4 lg:mx-0" data-testid="result-primary-action">
              <button
                type="button"
                onClick={() => setShowBagChoices((open) => !open)}
                aria-expanded={showBagChoices}
                className="bg-primary text-text-on-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-[14px] font-bold shadow-sm active:scale-[0.99]"
              >
                <Plus size={18} />
                {t('result.addToRoutine')}
              </button>
              {showBagChoices && (
                <div className="bg-surface border-border-main mt-2 rounded-2xl border p-3">
                  <p className="text-text-secondary mb-2 text-center text-[12px] font-medium">
                    {t('result.chooseRoutineTime')}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowBagChoices(false);
                        handleAddToBag('am');
                      }}
                      className="min-h-11 rounded-xl border border-amber-200 bg-amber-50 px-3 text-[13px] font-bold text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200"
                    >
                      {t('result.addToAM')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowBagChoices(false);
                        handleAddToBag('pm');
                      }}
                      className="min-h-11 rounded-xl border border-indigo-200 bg-indigo-50 px-3 text-[13px] font-bold text-indigo-900 dark:border-indigo-900/40 dark:bg-indigo-950/30 dark:text-indigo-200"
                    >
                      {t('result.addToPM')}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBagChoices(false)}
                    className="text-text-secondary mt-2 min-h-11 w-full text-[12px] font-medium"
                  >
                    {t('result.cancel')}
                  </button>
                </div>
              )}
              {!catalogId && (
                <p className="text-text-tertiary mt-2 text-center text-[11px]">
                  {t('result.autoSaved')}
                </p>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="mx-4 mt-4 space-y-3 lg:mx-0 lg:mt-0" data-testid="result-accordions">
              <details
                className="border-border-main bg-surface rounded-2xl border"
                data-testid="result-effect-details"
              >
                <summary className="text-text-primary cursor-pointer p-4 text-[13px] font-semibold">
                  {t('result.detailsEffect')}
                </summary>
                <div className="pb-4">
                  {/* ===== Section 3.5: claimed purpose vs what the formula actually does ===== */}
                  {narrative && <ClaimRealityCard narrative={narrative} />}

                  {/* ===== Section 4: what it will do for skin/hair ===== */}
                  {narrative && <SkinPromisesSection narrative={narrative} />}

                  {/* ===== Section 5: actives and their doses ===== */}
                  {narrative && <ActivesDosesSection narrative={narrative} />}

                  {/* ===== Section 5.5: UV-фильтры — показываем, когда они есть в составе,
                а не только когда человек сам выбрал тип «SPF» (без фильтров компонент
                молчит). ===== */}
                  {currentAnalysis.uvProtection && (
                    <UVProtectionSection uv={currentAnalysis.uvProtection} />
                  )}
                </div>
              </details>

              <details
                className="border-border-main bg-surface rounded-2xl border"
                data-testid="result-safety-details"
              >
                <summary className="text-text-primary cursor-pointer p-4 text-[13px] font-semibold">
                  {t('result.detailsSafety')}
                </summary>
                <div className="pb-4">
                  {/* ===== Section 6: what to watch for ===== */}
                  {narrative && <AttentionSection narrative={narrative} />}

                  {/* ===== Section 7: routine placement ===== */}
                  {narrative && <RoutinePlacementSection narrative={narrative} />}
                </div>
              </details>

              {/* ===== Section 8.5: также вам может подойти ===== */}
              {similar.length >= 2 && (
                <details
                  className="border-border-main bg-surface rounded-2xl border"
                  data-testid="result-similar-details"
                >
                  <summary className="text-text-primary cursor-pointer p-4 text-[13px] font-semibold">
                    {t('result.detailsSimilar')}
                  </summary>
                  <div className="pb-4">
                    <SimilarProductsSection
                      items={similar}
                      onOpenProduct={(productId) =>
                        navigate(`/result?src=match&id=${encodeURIComponent(productId)}`)
                      }
                      onSeeMore={openAllSimilar}
                    />
                  </div>
                </details>
              )}
            </div>

            {/* ===== Section 8: Full INCI ===== */}
            <div className="mt-4" data-testid="result-full-inci">
              <div className="mx-4 lg:mx-0">
                <button
                  type="button"
                  aria-expanded={showFullInci}
                  onClick={() => setShowFullInci(!showFullInci)}
                  className="border-primary/25 bg-primary-soft text-primary hover:bg-primary/15 inline-flex items-center gap-2 rounded-full border px-4 py-2 font-sans text-[13px] font-semibold transition-colors"
                >
                  <FlaskConical size={15} aria-hidden />
                  <span>
                    {showFullInci
                      ? t('result.hideIngredients')
                      : (() => {
                          const count = currentAnalysis.ingredients.length;
                          const forms = t('narrative.componentForms') as unknown as
                            | [string, string, string]
                            | string;
                          const unit =
                            Array.isArray(forms) && forms.length === 3
                              ? lang === 'en'
                                ? Math.abs(Math.trunc(count)) === 1
                                  ? forms[0]
                                  : forms[2]
                                : ruCountForm(count, forms)
                              : '';
                          return t('narrative.fullInci', { count, unit });
                        })()}
                  </span>
                  {showFullInci ? (
                    <ChevronUp size={15} aria-hidden />
                  ) : (
                    <ChevronDown size={15} aria-hidden />
                  )}
                </button>
              </div>

              {showFullInci && (
                <div className="animate-in fade-in slide-in-from-top-2 mt-3 duration-300 lg:-mx-4">
                  <IngredientsList defaultExpanded hideHeaderToggle />
                </div>
              )}
            </div>

            {demandProduct?.dem != null && (
              <div
                className="border-border-main bg-surface mx-4 mt-4 rounded-2xl border p-4 lg:mx-0"
                data-testid="result-catalog-demand"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-text-primary font-sans text-[13px] font-semibold">
                    {t('match.results.demandTitle')}
                  </h2>
                  <MetricPill value={`${demandProduct.dem}/100`} tone="neutral" />
                </div>
                {(demandProduct.demSrc ?? []).length > 0 && (
                  <p
                    className="text-text-tertiary mt-1.5 font-sans text-[12px] leading-relaxed"
                    data-testid="result-catalog-demand-why"
                  >
                    {t('match.results.demandWhy', {
                      factors: (demandProduct.demSrc ?? [])
                        .map((factor) => String(t(`match.results.demandFactors.${factor}`)))
                        .join(', '),
                    })}
                  </p>
                )}
              </div>
            )}

            <div className="mt-4 flex justify-center">
              <ReportIssueButton
                targetType={catalog ? 'catalog' : 'formula'}
                label={
                  catalog
                    ? `${catalog.product.b} — ${catalog.product.n}`
                    : (currentAnalysis.productName ??
                      getCategoryTypeLabel(t, currentAnalysis.productType))
                }
                brand={catalog?.product.b}
                testId="result-report-issue"
              />
            </div>

            <p
              data-testid="medical-disclaimer"
              className="text-text-tertiary mx-4 mt-5 px-2 text-center font-sans text-[11px] leading-relaxed lg:mx-0"
            >
              {t('legal.inlineDisclaimer')}
            </p>
          </div>
        </div>

        <ComparePickerModal
          isOpen={compareOpen}
          currentAnalysis={currentAnalysis}
          onClose={() => setCompareOpen(false)}
          t={t}
        />
      </div>
    </ReadingDensityProvider>
  );
}
