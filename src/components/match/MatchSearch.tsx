/**
 * MatchSearch — строка поиска вверху «Мэтча»: «мне нужна умывалка от корейского
 * бренда Mamonde» → фильтры каталога, а дальше — уточнение нажатием.
 *
 * Компонент тонкий: разбор делает parseMatchQuery, выдачу — searchProducts,
 * варианты уточнения — refineQuery, «похожее/в пару» — relatedProducts (всё
 * чистое и покрыто тестами). Здесь только ввод, чипы понятых фильтров, пилюли
 * уточнения, сортировка, история запросов и честные пояснения.
 *
 * Что здесь принципиально:
 *  • чипы съёмные, пилюли — добавляемые: «нажал антиэйдж» из изначального
 *    сценария пользователя работает и без переписывания строки;
 *  • ещё до отправки видно, как мы прочитали текст (preview) — ошибка разбора
 *    заметна до результата, а не после;
 *  • уточнения считают число теми же жёсткими правилами, что и выдача, поэтому
 *    цифра на пилюле не расходится с экраном;
 *  • ответ полностью описан в URL: перезагрузка и пересланная ссылка возвращают
 *    тот же экран, включая снятые чипы и режим сортировки;
 *  • история запросов живёт только в localStorage этого устройства.
 */
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { ChevronLeft, CornerDownLeft, History, Search, Share2, X } from 'lucide-react';
import { useSearchParams } from 'react-router';
import type { GoalResult } from '../../services/match/goalEngine';
import type { MatchProduct, MatchProfileContext } from '../../services/match/types';
import {
  brandByCompact,
  parseMatchQuery,
  type ExplicitFacet,
  type MatchQueryFacets,
} from '../../services/match/query/parseMatchQuery';
import { decodeSearchState, encodeSearchState } from '../../services/match/query/queryCodec';
import { matchShareUrl } from '../../services/match/query/shareLink';
import {
  hiddenNotices,
  hideNotice,
  noticeSignature,
} from '../../services/match/query/noticeDismissals';
import {
  knownPrice,
  searchEligible,
  searchProducts,
  SEARCH_DISPLAY_CAP,
  type RelaxableFacet,
} from '../../services/match/query/searchProducts';
import {
  applyRefinement,
  canSortByPrice,
  goalLabelKey,
  mergeTypedQuery,
  refineOptions,
  sortSearchResults,
  type RefineOption,
  type SearchSortMode,
} from '../../services/match/query/refineQuery';
import {
  clearSearchHistory,
  readSearchHistory,
  rememberSearch,
} from '../../services/match/query/searchHistory';
import { relatedProducts } from '../../services/match/query/relatedProducts';
import { reportUnmatchedSearch } from '../../services/productQueueService';
import { ResultsList } from './ResultsList';

type ListProps = Omit<ComponentProps<typeof ResultsList>, 'results' | 'onNewSearch' | 'hideFooter'>;

interface Chip {
  key: string;
  label: string;
  remove: (f: MatchQueryFacets) => MatchQueryFacets;
}

/** Явный фильтр снят полностью — снимаем и пометку explicit, иначе пилюля
 *  осталась бы «строгой» без своего фильтра. */
const dropExplicit = (f: MatchQueryFacets, key: ExplicitFacet): ExplicitFacet[] =>
  f.explicit.filter((e) => e !== key);

function chipsFor(facets: MatchQueryFacets, t: ListProps['t']): Chip[] {
  const out: Chip[] = [];
  if (facets.brand) {
    out.push({
      key: 'brand',
      label: facets.brand,
      remove: (f) => ({ ...f, brand: undefined, brandCompact: undefined }),
    });
  }
  if (facets.origin) {
    out.push({
      key: 'origin',
      label: t(`match.search.origins.${facets.origin}`),
      remove: (f) => ({ ...f, origin: undefined, explicit: dropExplicit(f, 'origin') }),
    });
  }
  if (facets.category) {
    out.push({
      key: 'category',
      label: facets.makeupRemover
        ? `${t(`match.picker.categories.${facets.category}`)} · ${t('match.search.makeupRemover')}`
        : t(`match.picker.categories.${facets.category}`),
      remove: (f) => ({
        ...f,
        category: undefined,
        hairSub: undefined,
        makeupRemover: false,
        explicit: dropExplicit(f, 'category'),
      }),
    });
  }
  if (facets.hairSub) {
    out.push({
      key: 'hairSub',
      label: t(`match.hairSub.${facets.hairSub}`),
      remove: (f) => ({ ...f, hairSub: undefined }),
    });
  }
  if (facets.eyeOnly) {
    out.push({
      key: 'eye',
      label: t('match.filters.eye'),
      remove: (f) => ({ ...f, eyeOnly: false, explicit: dropExplicit(f, 'eyeOnly') }),
    });
  }
  for (const goal of facets.goals) {
    out.push({
      key: `goal:${goal}`,
      // Подпись берём тем же помощником, что и пилюли уточнений: волосная цель
      // живёт в `match.goals.<id>.title`, и собранный вручную ключ показал бы
      // вместо «Против перхоти и зуда» сырой `match.quick.goals.hair-dandruff`.
      label: t(goalLabelKey(goal)),
      remove: (f) => {
        const goals = f.goals.filter((g) => g !== goal);
        return { ...f, goals, explicit: goals.length ? f.explicit : dropExplicit(f, 'goals') };
      },
    });
  }
  for (const ingredient of facets.ingredients) {
    out.push({
      key: `ingredient:${ingredient}`,
      label: ingredient,
      remove: (f) => {
        const ingredients = f.ingredients.filter((i) => i !== ingredient);
        return {
          ...f,
          ingredients,
          explicit: ingredients.length ? f.explicit : dropExplicit(f, 'ingredients'),
        };
      },
    });
  }
  for (const trait of facets.traits) {
    out.push({
      key: `trait:${trait}`,
      label: t(`match.traits.${trait}`),
      remove: (f) => {
        const traits = f.traits.filter((x) => x !== trait);
        return { ...f, traits, explicit: traits.length ? f.explicit : dropExplicit(f, 'traits') };
      },
    });
  }
  if (facets.budget != null) {
    out.push({
      key: 'budget',
      label: `≤ ${facets.budget} ₽`,
      remove: (f) => ({ ...f, budget: undefined, explicit: dropExplicit(f, 'budget') }),
    });
  }
  if (facets.tierHint) {
    out.push({
      key: 'tier',
      label: t(`match.search.tier.${facets.tierHint}`),
      remove: (f) => ({ ...f, tierHint: undefined }),
    });
  }
  if (facets.reactive === 'yes') {
    out.push({
      key: 'reactive',
      label: t('match.quick.reactions.yes'),
      remove: (f) => ({ ...f, reactive: undefined }),
    });
  }
  if (facets.pregnancySafe) {
    out.push({
      key: 'pregnancy',
      label: t('match.search.pregnancySafe'),
      remove: (f) => ({ ...f, pregnancySafe: false }),
    });
  }
  return out;
}

const countLabel = (n: number) => (n > SEARCH_DISPLAY_CAP ? `${SEARCH_DISPLAY_CAP}+` : String(n));

/**
 * Сколько карточек показывать сразу. Причина не в эстетике: 30 карточек — это
 * 14 экранов прокрутки (замер 09.10.2026), и дальше первого экрана выдача уже
 * не читается, а листается. Потолок самого поиска (SEARCH_DISPLAY_CAP) при
 * этом не меняется — мы не прячем совпадения, а показываем их по мере интереса.
 */
const RESULTS_PAGE = 10;

export function MatchSearch({
  products,
  matchProfile,
  listProps,
  onComparePair,
  onShare,
  initialFacets,
  onExit,
}: {
  products: MatchProduct[];
  matchProfile: MatchProfileContext;
  listProps: ListProps;
  /** Положить анкер и аналог в сравнение одним нажатием. */
  onComparePair: (anchor: GoalResult, other: GoalResult) => void;
  /** Копирование ссылки на текущий ответ (и тост) — забота экрана, не виджета. */
  onShare: (url: string) => void;
  /**
   * Фасеты, с которыми экран открыт (выбор типа и бюджета из шага подбора).
   * Ссылка из URL важнее: она описывает полное состояние ответа, а выбор на
   * шаге — только начало.
   */
  initialFacets?: MatchQueryFacets | null;
  /** Вернуться к выбору типа и бюджета. Без неё экран ловушка: выход один. */
  onExit?: () => void;
}) {
  const { t } = listProps;
  const [searchParams, setSearchParams] = useSearchParams();
  /** Ссылка — полное состояние ответа: перезагрузка или пересланная ссылка
   *  возвращают ровно тот же экран, включая снятые чипы и выбранный вид. */
  const [boot] = useState(() => {
    const decoded = decodeSearchState(searchParams, (compact) => brandByCompact(compact, products));
    if (decoded) {
      if (decoded.unknownBrand) decoded.facets.brandGuess = decoded.unknownBrand;
      const f = decoded.facets;
      const bare =
        !decoded.serialized &&
        f.raw.length > 0 &&
        !f.category &&
        !f.brand &&
        !f.origin &&
        f.goals.length === 0 &&
        f.traits.length === 0 &&
        f.ingredients.length === 0 &&
        f.budget == null;
      // Ссылка вида /match?q=корейская умывалка (набранная человеком, не экраном)
      // должна вести себя как живой запрос: текст разбирается заново.
      return bare ? { ...decoded, facets: parseMatchQuery(f.raw, products) } : decoded;
    }
    return initialFacets
      ? { facets: initialFacets, sort: 'relevance' as SearchSortMode, serialized: false }
      : null;
  });
  const [text, setText] = useState(boot?.facets.raw ?? '');
  const [facets, setFacets] = useState<MatchQueryFacets | null>(boot?.facets ?? null);
  const [sort, setSort] = useState<SearchSortMode>(boot?.sort ?? 'relevance');
  const [openUnverified, setOpenUnverified] = useState(false);
  const [history, setHistory] = useState<string[]>(() => readSearchHistory());
  /** какие пояснения о снятых фильтрах человек уже закрыл в этой вкладке */
  const [hidden, setHidden] = useState<Set<string>>(() => new Set(hiddenNotices()));

  useEffect(() => {
    const next = new URLSearchParams(facets ? encodeSearchState(facets, sort) : {});
    if (next.toString() === searchParams.toString()) return;
    // replace: уточнения пилюлями не должны превращаться в историю «назад».
    setSearchParams(next, { replace: true });
  }, [facets, sort, searchParams, setSearchParams]);

  const outcome = useMemo(
    () => (facets ? searchProducts(products, facets, matchProfile) : null),
    [products, facets, matchProfile],
  );
  /** Тот же набор «можно показать», на котором считает и refineOptions. */
  const eligible = useMemo(
    () => (facets ? searchEligible(products, matchProfile, facets).eligible : []),
    [products, matchProfile, facets],
  );
  const groups = useMemo(() => (facets ? refineOptions(eligible, facets) : []), [facets, eligible]);
  const visible = useMemo(
    () => (outcome ? sortSearchResults(outcome.results, sort) : []),
    [outcome, sort],
  );
  const [shownCount, setShownCount] = useState(RESULTS_PAGE);
  /**
   * Новый запрос или новая сортировка — новая выдача. Оставлять раскрытые
   * «ещё 20» от предыдущего поиска нельзя: человек уже смотрит на другой
   * список, а заголовок говорит о нём.
   */
  useEffect(() => {
    setShownCount(RESULTS_PAGE);
  }, [facets, sort]);
  const page = useMemo(() => visible.slice(0, shownCount), [visible, shownCount]);
  /**
   * Сколько карточек имеют цену, которую мы вообще видели. Без этой цифры
   * фильтр «до 3000 ₽» выглядел бы обещанием на тех позициях, где цена нам
   * неизвестна (то есть на всём каталоге, кроме курастных 12).
   */
  const pricedCount = useMemo(
    () => visible.filter((r) => knownPrice(r.product) !== undefined).length,
    [visible],
  );
  /** Рейка «аналоги/в пару» строим вокруг первой карточки текущего вида. */
  const anchor = visible[0]?.product;
  const related = useMemo(
    () => (anchor ? relatedProducts(products, anchor, matchProfile) : null),
    [products, anchor, matchProfile],
  );
  const chips = useMemo(() => (facets ? chipsFor(facets, t) : []), [facets, t]);
  const relaxedKey = noticeSignature('relaxed', outcome?.relaxed ?? []);
  const originLabel = facets?.origin ? t(`match.search.origins.${facets.origin}`) : '';

  /**
   * Сколько служебных пояснений накопилось. Экран ответа — про средства, а не
   * про отчёт движка: раньше снятые фильтры, нераспознанные слова, отсутствующий
   * бренд и покрытие ценами шли пятью блоками между чипами и списком, и
   * человек видел служебный шум вместо выдачи. Всё это осталось, но под одним
   * раскрытием — ровно для тех случаев, когда есть что сказать.
   */
  const showPriceCoverage =
    !!outcome && outcome.facets.budget != null && pricedCount < visible.length;
  const showRelaxed = !!outcome && outcome.relaxed.length > 0 && !hidden.has(relaxedKey);
  const diagnosticsCount =
    (showRelaxed ? 1 : 0) +
    (outcome && outcome.unmatchedTerms.length > 0 ? 1 : 0) +
    (facets?.brandGuess ? 1 : 0) +
    (showPriceCoverage ? 1 : 0);

  /** Как мы прочтём текст, если человек нажмёт «найти» прямо сейчас. */
  const preview = useMemo(() => {
    const raw = text.trim();
    if (!raw || raw === facets?.raw) return [];
    return chipsFor(parseMatchQuery(raw, products), t);
  }, [text, facets?.raw, products, t]);

  // Запрос попадает в историю только если он что-то нашёл (см. searchHistory).
  useEffect(() => {
    if (outcome && outcome.results.length > 0 && outcome.facets.raw)
      setHistory(rememberSearch(outcome.facets.raw, outcome.results.length));
  }, [outcome]);

  /**
   * Незамеченный спрос — в очередь средств (миграция 013): без неё админ видел,
   * каких ИМЁН не хватает базе знаний, но не видел, каких СРЕДСТВ не хватает
   * каталогу. Пишем два случая: пустой ответ и марка, которой нет в каталоге
   * (её человек назвал сам, и молча проходить мимо неё нельзя).
   *
   * Подпись на строку запроса обязательна: `outcome` пересоздаётся при смене
   * сортировки и профиля, и без защиты счётчик рос бы на каждом рендере.
   */
  const reportedRef = useRef<string | null>(null);
  useEffect(() => {
    const query = facets?.raw.trim() ?? '';
    if (!outcome || !query) return;
    const brand = facets?.brandGuess;
    const answered = outcome.results.length > 0 || outcome.unverified.length > 0;
    if (answered && !brand) return;
    const signature = `${query}::${brand ?? ''}`;
    if (reportedRef.current === signature) return;
    reportedRef.current = signature;
    reportUnmatchedSearch(query, brand);
  }, [outcome, facets]);

  const submit = (value?: string) => {
    const raw = (value ?? text).trim();
    if (!raw) {
      setFacets(null);
      return;
    }
    if (value !== undefined) setText(value);
    // Текст уточняет выбор, сделанный на шаге подбора, а не обнуляет его.
    setFacets((prev) => mergeTypedQuery(parseMatchQuery(raw, products), prev));
    setSort('relevance');
    setOpenUnverified(false);
  };

  const toggle = (option: RefineOption) =>
    setFacets((prev) => (prev ? applyRefinement(prev, option) : prev));

  const pill =
    'bg-surface-secondary text-text-secondary flex min-h-[44px] items-center gap-1 rounded-full px-3 py-1 font-sans text-[11px]';
  const activePill =
    'border-primary bg-primary-soft text-primary flex items-center gap-1 rounded-full border px-2.5 py-1 font-sans text-[11px] font-semibold';

  const refineLabel = (o: RefineOption) =>
    o.kind === 'budget' ? t(o.labelKey, { value: o.value }) : t(o.labelKey);

  /**
   * Панель уточнений: одна и та же и под ответом, и на пустом экране — во
   * втором случае она единственная дорога наружу, и прятать её нельзя.
   */
  const recovering = !!outcome && outcome.results.length === 0;
  const refinePanel =
    groups.length > 0 ? (
      <details
        open={recovering}
        className="px-5 pt-1 pb-2 text-left"
        data-testid="match-search-refine"
      >
        <summary className="text-text-primary cursor-pointer py-1 font-sans text-[13px] font-semibold">
          {t('match.search.refineTitle')}
        </summary>
        <p className="text-text-tertiary mt-1 mb-2 font-sans text-[11px] leading-snug">
          {t(recovering ? 'match.search.refineRecoverNote' : 'match.search.refineNote')}
        </p>
        {groups.map((group) => (
          <div key={group.kind} data-testid={`match-search-refine-${group.kind}`}>
            <p className="text-text-tertiary mt-2 mb-1 font-sans text-[10px] font-semibold tracking-wide uppercase">
              {t(group.labelKey)}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {group.options.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  aria-pressed={option.active}
                  aria-label={
                    option.mode === 'swap'
                      ? `${t('match.search.refineSwapAria')} ${refineLabel(option)}`
                      : refineLabel(option)
                  }
                  data-testid={`match-search-pill-${option.key}`}
                  data-mode={option.mode}
                  onClick={() => toggle(option)}
                  className={`${option.active ? activePill : pill} active:scale-95`}
                >
                  {refineLabel(option)}
                  <span className="text-text-tertiary font-sans text-[10px]">
                    {option.mode === 'swap' ? '→' : ''}
                    {countLabel(option.count)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </details>
    ) : null;

  return (
    <section className="min-h-0 flex-1 overflow-y-auto pb-4" data-testid="match-search">
      <form
        className="border-border-light bg-surface flex items-center gap-2 border-b px-4 py-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {onExit && (
          <button
            type="button"
            data-testid="match-search-exit"
            onClick={onExit}
            aria-label={t('match.search.exit')}
            className="text-text-secondary -ml-1 flex h-11 shrink-0 items-center gap-0.5 px-1 font-sans text-[12px] active:scale-95"
          >
            <ChevronLeft size={16} aria-hidden />
            {t('match.search.exit')}
          </button>
        )}
        <label className="sr-only" htmlFor="match-search-input">
          {t('match.search.label')}
        </label>
        <Search size={17} className="text-text-tertiary shrink-0" aria-hidden />
        <input
          id="match-search-input"
          data-testid="match-search-input"
          type="search"
          inputMode="search"
          autoComplete="off"
          value={text}
          placeholder={t('match.search.placeholder')}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setText('');
              setFacets(null);
            }
          }}
          className="text-text-primary placeholder:text-text-tertiary min-h-11 flex-1 border-0 bg-inherit bg-transparent text-[14px] outline-none"
        />
        {text && (
          <button
            type="button"
            data-testid="match-search-clear"
            onClick={() => {
              setText('');
              setFacets(null);
            }}
            aria-label={t('match.search.clear')}
            className="text-text-tertiary flex h-11 w-11 items-center justify-center rounded-full active:scale-90"
          >
            <X size={17} />
          </button>
        )}
        <button
          type="submit"
          data-testid="match-search-submit"
          aria-label={t('match.search.submit')}
          className="bg-primary text-text-on-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:scale-90"
        >
          <CornerDownLeft size={17} />
        </button>
      </form>

      {!!preview.length && (
        <div
          className="border-border-light bg-surface px-5 py-2"
          data-testid="match-search-preview"
        >
          <p className="text-text-tertiary text-[10px] font-semibold tracking-wide uppercase">
            {t('match.search.previewTitle')}
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {preview.map((chip) => (
              <span key={chip.key} className={pill}>
                {chip.label}
              </span>
            ))}
          </div>
        </div>
      )}

      {!facets && (
        <div className="px-5 pt-4">
          <p className="text-text-secondary text-[13px]">{t('match.search.hint')}</p>
          {history.length > 0 && (
            <div className="mt-3" data-testid="match-search-history">
              <div className="text-text-tertiary flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase">
                <History size={12} aria-hidden />
                {t('match.search.recentTitle')}
                <button
                  type="button"
                  data-testid="match-search-history-clear"
                  onClick={() => {
                    clearSearchHistory();
                    setHistory([]);
                  }}
                  className="text-text-secondary ml-auto font-sans text-[11px] font-normal normal-case underline"
                >
                  {t('match.search.recentClear')}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {history.map((q, i) => (
                  <button
                    key={q}
                    type="button"
                    data-testid={`match-search-recent-${i + 1}`}
                    onClick={() => submit(q)}
                    className={`${pill} bg-surface border-border-light border active:scale-95`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="mt-3 flex flex-col gap-2">
            {['match.search.example1', 'match.search.example2', 'match.search.example3'].map(
              (key, i) => (
                <button
                  key={key}
                  type="button"
                  data-testid={`match-search-example-${i + 1}`}
                  onClick={() => submit(String(t(key)))}
                  className="border-border-light bg-surface text-text-secondary rounded-2xl border px-3 py-2 text-left font-sans text-[12px] active:scale-[0.99]"
                >
                  {t(key)}
                </button>
              ),
            )}
          </div>
          <p className="text-text-tertiary mt-4 text-[11px] leading-relaxed">
            {t('match.search.safetyNote')}
          </p>
        </div>
      )}

      {facets && (
        <div className="px-5 pt-3">
          <p className="text-text-tertiary text-[11px] font-semibold tracking-wide uppercase">
            {t('match.search.understood')}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {chips.length === 0 ? (
              <span className="text-text-tertiary font-sans text-[12px]">
                {t('match.search.noFilters')}
              </span>
            ) : (
              chips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  data-testid={`match-search-chip-${chip.key}`}
                  aria-label={t('match.search.chipRemove')}
                  onClick={() => setFacets((prev) => (prev ? chip.remove(prev) : prev))}
                  className={`${pill} active:scale-95`}
                >
                  {chip.label}
                  <X size={12} aria-hidden />
                </button>
              ))
            )}
          </div>

          {diagnosticsCount > 0 && (
            <details className="mt-3" data-testid="match-search-diagnostics">
              <summary className="text-text-tertiary cursor-pointer list-none font-sans text-[11px] underline decoration-dotted">
                {t('match.search.diagnosticsTitle', { count: diagnosticsCount })}
              </summary>
              <div className="mt-2 space-y-2">
                {showRelaxed && outcome && (
                  <p
                    className="bg-primary-soft text-primary rounded-xl px-3 py-2 font-sans text-[12px] leading-snug"
                    data-testid="match-search-relaxed"
                  >
                    {t('match.search.relaxed', {
                      facet: outcome.relaxed
                        .map((f: RelaxableFacet) => t(`match.search.relaxedFacets.${f}`))
                        .join(', '),
                    })}
                    <button
                      type="button"
                      data-testid="match-search-dismiss-relaxed"
                      aria-label={t('match.search.dismissNotice')}
                      onClick={() => setHidden(new Set(hideNotice(relaxedKey)))}
                      className="text-text-tertiary float-right ml-2 active:scale-90"
                    >
                      <X size={13} aria-hidden />
                    </button>
                  </p>
                )}

                {outcome && outcome.unmatchedTerms.length > 0 && (
                  <p
                    className="text-text-tertiary font-sans text-[11px]"
                    data-testid="match-search-unmatched"
                  >
                    {`${t('match.search.unmatched', { terms: `«${outcome.unmatchedTerms.join('», «')}»` })} ${t('match.search.unmatchedNote')}`}
                  </p>
                )}

                {facets.brandGuess && (
                  <p
                    className="text-text-secondary font-sans text-[12px]"
                    data-testid="match-search-no-brand"
                  >
                    {t('match.search.noBrandTitle', { brand: facets.brandGuess })}{' '}
                    {t('match.search.noBrandText')}
                  </p>
                )}

                {showPriceCoverage && outcome && (
                  <p
                    className="text-text-tertiary font-sans text-[11px]"
                    data-testid="match-search-price-coverage"
                  >
                    {t('match.search.priceCoverage', {
                      known: pricedCount,
                      total: visible.length,
                    })}
                  </p>
                )}
              </div>
            </details>
          )}
        </div>
      )}

      {outcome && (
        <div data-testid="match-search-results" aria-live="polite">
          {outcome.results.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-5 py-8 text-center">
              <p className="text-text-primary font-serif text-[18px] font-bold">
                {t('match.search.emptyTitle')}
              </p>
              <p className="text-text-secondary max-w-72 font-sans text-[13px]">
                {t('match.search.emptyText')}
              </p>
              {/* Пустой экран обязан иметь выход: панель уточнений ниже. */}
              {refinePanel}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 px-5 pt-3">
                <p className="text-text-secondary font-sans text-[12px]">
                  {t(
                    outcome.results.length === 1
                      ? 'match.search.resultsCount'
                      : 'match.search.resultsCountMany',
                    { count: visible.length },
                  )}
                </p>
                {/* Бюджет выбран руками — обязано быть сказано, на каких
                    позициях он опирается на цену, а на каких только на класс.
                    Само пояснение живёт в раскрытии «что учли и что сняли». */}
                {visible.length > 1 && (
                  <label className="text-text-secondary flex items-center gap-1.5 font-sans text-[11px]">
                    {t('match.search.sortLabel')}
                    <select
                      data-testid="match-search-sort"
                      value={sort}
                      onChange={(e) => setSort(e.target.value as SearchSortMode)}
                      className="bg-surface border-border-light text-text-primary rounded-lg border px-1.5 py-1 font-sans text-[11px]"
                    >
                      <option value="relevance">{t('match.search.sortRelevance')}</option>
                      <option value="quality">{t('match.search.sortQuality')}</option>
                      <option value="popularity">{t('match.search.sortPopularity')}</option>
                      {canSortByPrice(outcome.results) && (
                        <option value="price">{t('match.search.sortPrice')}</option>
                      )}
                    </select>
                  </label>
                )}
              </div>
              {/*
               * «Поделиться» убрано из этого ряда: второстепенное действие не
               * должно стоять над первой карточкой. Раньше здесь оно выглядело
               * подписанной кнопкой в покупательском потоке, а когда я сделала
               * его иконкой — осиротевшим кружком на второй строке (ряд
               * flex-wrap, а select забирает ширину). Теперь оно внизу, рядом с
               * «показать ещё».
               */}
              <ResultsList
                {...listProps}
                results={page}
                hideFooter
                onNewSearch={() => setFacets(null)}
              />
              <div className="flex flex-col items-stretch gap-2 px-5 pb-3">
                {page.length < visible.length && (
                  <button
                    type="button"
                    data-testid="match-search-show-more"
                    onClick={() => setShownCount((n) => n + RESULTS_PAGE)}
                    className="bg-surface border-border-main text-text-primary flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border py-3 font-sans text-[13px] font-semibold active:scale-95"
                  >
                    {t('match.search.showMore', { count: visible.length - page.length })}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="match-search-share"
                  onClick={() => onShare(matchShareUrl(outcome.facets, sort))}
                  aria-label={t('match.search.share')}
                  className="text-text-tertiary flex min-h-[44px] items-center justify-center gap-1.5 font-sans text-[11px] active:scale-95"
                >
                  <Share2 size={13} aria-hidden />
                  {t('match.search.share')}
                </button>
              </div>
              {refinePanel}
              {related && (related.similar.length > 0 || related.pairs.length > 0) && (
                <div className="px-5 pb-2">
                  {anchor && related.similar.length > 0 && (
                    <details open data-testid="match-search-similar">
                      <summary className="text-text-primary cursor-pointer py-2 font-sans text-[13px] font-semibold">
                        {t('match.search.similarTitle')}
                      </summary>
                      <p className="text-text-tertiary pb-2 font-sans text-[11px] leading-snug">
                        {t('match.search.similarNote')}
                      </p>
                      <div className="flex flex-col gap-2">
                        {related.similar.map((r) => (
                          <div
                            key={r.product.i}
                            data-testid={`match-search-similar-${r.product.i}`}
                            className="bg-surface-secondary flex items-center gap-2 rounded-xl p-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-text-tertiary truncate font-sans text-[10px] uppercase">
                                {r.product.b}
                              </p>
                              <p className="text-text-primary truncate font-sans text-[13px]">
                                {r.product.n}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onComparePair(visible[0], r)}
                              className="border-border-primary text-primary shrink-0 rounded-full border px-2.5 py-1 font-sans text-[11px] font-semibold active:scale-95"
                              data-testid={`match-search-compare-${r.product.i}`}
                            >
                              {t('match.search.similarCompare')}
                            </button>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                  {related.pairs.length > 0 && (
                    <div data-testid="match-search-pairs">
                      <p className="text-text-primary mt-4 mb-1 font-sans text-[13px] font-semibold">
                        {t('match.search.pairsTitle')}
                      </p>
                      <div className="flex flex-col gap-2">
                        {related.pairs.map(({ result, reasonKey }) => (
                          <div
                            key={result.product.i}
                            data-testid={`match-search-pair-${result.product.i}`}
                            className="bg-surface-secondary flex items-center gap-2 rounded-xl p-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-text-tertiary truncate font-sans text-[10px] uppercase">
                                {result.product.b}
                              </p>
                              <p className="text-text-primary truncate font-sans text-[13px]">
                                {result.product.n}
                              </p>
                              <p className="text-text-secondary truncate font-sans text-[11px]">
                                {t(reasonKey)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => listProps.onToggleCompare(result)}
                              className="border-border-light text-text-secondary shrink-0 rounded-full border px-2.5 py-1 font-sans text-[11px] active:scale-95"
                            >
                              {t('match.results.compare')}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
              {outcome.unverified.length > 0 && (
                <div className="px-5 pb-2" data-testid="match-search-unverified">
                  <button
                    type="button"
                    onClick={() => setOpenUnverified(!openUnverified)}
                    className="text-text-secondary w-full py-2 text-left font-sans text-[13px]"
                  >
                    {t('match.search.unverified', { count: outcome.unverified.length })}
                  </button>
                  {openUnverified && (
                    <>
                      <p className="text-text-tertiary font-sans text-[11px] leading-snug">
                        {t('match.search.unverifiedNote', { origin: originLabel })}
                      </p>
                      <ResultsList
                        {...listProps}
                        results={outcome.unverified}
                        hideFooter
                        onNewSearch={() => setFacets(null)}
                      />
                    </>
                  )}
                </div>
              )}
            </>
          )}
          <p className="text-text-tertiary px-5 pt-2 text-[11px] leading-relaxed">
            {t('match.search.legacyNote')}
          </p>
        </div>
      )}
    </section>
  );
}

export default MatchSearch;
