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
import {
  ArrowUpDown,
  ChevronLeft,
  CornerDownLeft,
  History,
  Search,
  Share2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useSearchParams } from 'react-router';
import type { GoalResult } from '../../services/match/goalEngine';
import type { MatchProduct, MatchProfileContext } from '../../services/match/types';
import {
  brandByCompact,
  compactOf,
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
  searchEligible,
  searchProducts,
  type RelaxableFacet,
} from '../../services/match/query/searchProducts';
import { priceClassLabelKey } from '../../services/match/productsCompile';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import {
  applyRefinement,
  goalLabelKey,
  mergeTypedQuery,
  refineOptions,
  sortSearchResults,
  type RefineGroup,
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
import { FilterSheet } from './FilterSheet';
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

/**
 * Подпись актива в чипе. Канонический INCI — внутренний id: карточка средства
 * объясняет совпадение по-русски («Активы под цель: ниацинамид»), а чип
 * понятного фильтра показывал сырое `niacinamide` (замечено живым вводом
 * «сыворотка с ниацинамидом» 15.10.2026). Тот же словарь подписей, что и в
 * строке карточки; для английского остаётся канон — он там и есть подпись.
 */
const ingredientChipLabel = (language: 'ru' | 'en', inci: string): string =>
  language === 'ru' ? (getRuIngredientDisplayName(inci) ?? inci) : inci;

function chipsFor(
  facets: MatchQueryFacets,
  t: ListProps['t'],
  language: ListProps['language'],
): Chip[] {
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
      label: ingredientChipLabel(language, ingredient),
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
  if (facets.priceClass !== undefined) {
    // Подпись класса + названная сумма: человек написал «до 2000», и чип обязан
    // показать, как именно мы это прочли, а не молча выдать «средний» класс.
    out.push({
      key: 'priceClass',
      label:
        facets.statedBudget != null
          ? `≤ ${facets.statedBudget} ₽ · ${String(t(priceClassLabelKey(facets.priceClass)))}`
          : `≤ ${String(t(priceClassLabelKey(facets.priceClass)))}`,
      remove: (f) => ({
        ...f,
        priceClass: undefined,
        statedBudget: undefined,
        explicit: dropExplicit(f, 'priceClass'),
      }),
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

/**
 * Компактный счётчик для ряда над списком: «20 из 211» вместо
 * «211 совпадений · показано 20 из 211». Разница не в эстетике: полная
 * формулировка занимает 210 px из 280 доступных на 320 px, и из-за неё кнопка
 * сортировки уезжала за правый край (замер 16.10.2026). Число при этом то же,
 * а полная формулировка остаётся в шторке и в футере «показать ещё».
 */
const compactCounter = (
  t: (key: string, params?: Record<string, unknown>) => string,
  shown: number,
  total: number,
): string =>
  total > shown
    ? String(t('match.search.shownCompact', { shown, total }))
    : String(
        t(total === 1 ? 'match.search.resultsCount' : 'match.search.resultsCountMany', {
          count: total,
        }),
      );

/**
 * Сколько карточек показывать сразу. Причина не в эстетике: 30 карточек — это
 * 14 экранов прокрутки (замер 09.10.2026), и дальше первого выдача уже не
 * читается, а листается. Потолок самого поиска (SEARCH_DISPLAY_CAP) при
 * этом не меняется — мы не прячем совпадения, а показываем их по мере интереса.
 *
 * С 20 карточек, а не с 10: фидбек 13.10.2026 был про то, что список «мал и
 * повторяется», и порция в 10 при 240 найденных только подтверждала это —
 * человек успевал её просмотреть до первого «показать ещё».
 */
const RESULTS_PAGE = 20;

export function MatchSearch({
  products,
  matchProfile,
  listProps,
  onComparePair,
  onShare,
  onRequestBrand,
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
   * «Запросить марку»: человек назвал бренд, которого у нас нет, и это заявка в
   * очередь каталога (`productQueueService`). Кнопка обязана быть: молча
   * зарегистрировать запрос в тишине — значит лишить человека ощущения, что его
   * услышали.
   */
  onRequestBrand: (brand: string) => void;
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
        f.priceClass == null;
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
  /** Шторка фильтров: уточнения и сброс живут там, а не пятью блоками над списком. */
  const [filtersOpen, setFiltersOpen] = useState(false);
  /**
   * Новый запрос или новая сортировка — новая выдача. Оставлять раскрытые
   * «ещё 20» от предыдущего поиска нельзя: человек уже смотрит на другой
   * список, а заголовок говорит о нём.
   */
  useEffect(() => {
    setShownCount(RESULTS_PAGE);
  }, [facets, sort]);
  const page = useMemo(() => visible.slice(0, shownCount), [visible, shownCount]);
  /** Рейка «аналоги/в пару» строим вокруг первой карточки текущего вида. */
  const anchor = visible[0]?.product;
  const related = useMemo(
    // 4 — размер рейки по плану E: «посмотреть что ещё» не имеет права съедать
    // больше одной полосы, а четвёртый кандидат почти никогда не дочитывают.
    () => (anchor ? relatedProducts(products, anchor, matchProfile, 4) : null),
    [products, anchor, matchProfile],
  );
  const chips = useMemo(
    () => (facets ? chipsFor(facets, t, listProps.language) : []),
    [facets, t, listProps.language],
  );
  const relaxedKey = noticeSignature('relaxed', outcome?.relaxed ?? []);
  const originLabel = facets?.origin ? t(`match.search.origins.${facets.origin}`) : '';

  /**
   * Сколько служебных пояснений накопилось. Экран ответа — про средства, а не
   * про отчёт движка: раньше снятые фильтры, нераспознанные слова, отсутствующий
   * бренд и покрытие ценами шли пятью блоками между чипами и списком, и
   * человек видел служебный шум вместо выдачи. Всё это осталось, но под одним
   * раскрытием — ровно для тех случаев, когда есть что сказать.
   */
  const showRelaxed = !!outcome && outcome.relaxed.length > 0 && !hidden.has(relaxedKey);
  const diagnosticsCount =
    (showRelaxed ? 1 : 0) + (outcome && outcome.unmatchedTerms.length > 0 ? 1 : 0);

  /** Как мы прочтём текст, если человек нажмёт «найти» прямо сейчас. */
  const preview = useMemo(() => {
    const raw = text.trim();
    if (!raw || raw === facets?.raw) return [];
    return chipsFor(parseMatchQuery(raw, products), t, listProps.language);
  }, [text, facets?.raw, products, t, listProps.language]);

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
    'bg-surface-secondary text-text-secondary flex min-h-11 items-center gap-1 rounded-full px-3 py-1 font-sans text-[11px]';

  /**
   * Панель уточнений уехала в шторку, но пустой ответ обязан открыть её сам:
   * на пустом экране это единственная дорога наружу, и прятать её за тапом
   * нельзя (тот же закон, что и с кнопкой «сменить тип» в шапке выдачи).
   */
  const recovering = !!outcome && outcome.results.length === 0;
  useEffect(() => {
    if (recovering) setFiltersOpen(true);
  }, [recovering]);

  /** Один обработчик на чипы и пилюли: состояния в шторке и на ответе — одни и те же. */
  const toggleByKind = (kind: RefineGroup['kind'], value: string) => {
    const group = groups.find((g) => g.kind === kind);
    const option = group?.options.find((o) => o.value === value);
    if (option) toggle(option);
  };

  const removeChipByKey = (key: string) => {
    const chip = chips.find((c) => c.key === key);
    if (chip) setFacets((prev) => (prev ? chip.remove(prev) : prev));
  };

  /** Полный сброс: оставляем только текст запроса, фильтры — нуль. */
  const resetFacets = () =>
    setFacets((prev) =>
      prev
        ? {
            ...prev,
            category: undefined,
            hairSub: undefined,
            brand: undefined,
            brandCompact: undefined,
            origin: undefined,
            goals: [],
            traits: [],
            ingredients: [],
            priceClass: undefined,
            statedBudget: undefined,
            makeupRemover: false,
            eyeOnly: false,
            pregnancySafe: false,
            comfort: undefined,
            reactive: undefined,
            tierHint: undefined,
            explicit: [],
          }
        : prev,
    );

  /**
   * Ряд над списком — единственные «служебные» строки на экране ответа:
   * счётчик, кнопка шторки фильтров и сегменты сортировки. Раньше их было пять
   * блоков («что поняли», «уточнить», сортировка в select, «снятые фильтры»,
   * «не учли»), и до первой карточки человек доскролливал не список, а отчёт
   * движка (замер 09.10.2026: 65 px только заголовка карточки и 14 экранов на
   * 30 карточек).
   */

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
        {/* `min-w-0` на поле обязателен: без него у flex-элемента минимальная
            ширина равна внутренней (≈190 px), и на 320–390 px поле не сжимается,
            а ВЫТЕСНЯЕТ кнопку «Найти» за правый край. Замер прокликом 16.10.2026:
            кнопка лежала на 370→414 px — при 390 была видна на 20 px, при 320 не
            видна вовсе. `toBeVisible()` этого не ловит (размер у элемента есть),
            как не ловит и проверка «торчит только текст»: в кнопке — иконка. */}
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
          className="text-text-primary placeholder:text-text-tertiary min-h-11 min-w-0 flex-1 border-0 bg-inherit bg-transparent text-[14px] outline-none"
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
            className="text-text-tertiary flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:scale-90"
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
        <div className="px-5 pt-2">
          {/* Одна строка понятых фильтров вместо заголовка + списка: снять
              фильтр должно быть можно прямо на ответе, прятать это за тапом
              нельзя — человек убирает лишнее сразу, а не из шторки. */}
          <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5" data-testid="match-search-chips">
            {chips.length === 0 ? (
              <span className="text-text-tertiary shrink-0 font-sans text-[12px]">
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
                  className={`${pill} shrink-0 active:scale-95`}
                >
                  {chip.label}
                  <X size={12} aria-hidden />
                </button>
              ))
            )}
          </div>

          {/* Марка, прочитанная не буквально: человек написал «косрикс», мы нашли
              COSRX. Фильтр применён, и это обязано быть сказано — иначе
              «почему мне показали не то, что я просил» остаётся без ответа. */}
          {facets.brandSuggested && facets.brand && (
            <p
              className="text-text-tertiary mt-2 font-sans text-[11px] leading-snug"
              data-testid="match-search-brand-suggested"
            >
              {t('match.search.brandSuggested', {
                written: facets.brandSuggested,
                brand: facets.brand,
              })}
            </p>
          )}

          {/* Марки в каталоге нет — это не «ничего не найдено», а другой ответ, у
              которого есть выход: заявить марку в очередь и посмотреть ближайшие.
              Без этой строки догадка о бренде снова превращалась в пустой экран. */}
          {facets.brandGuess && (
            <div
              className="bg-primary-soft mt-2 rounded-xl px-3 py-2"
              data-testid="match-search-brand-missing"
            >
              <p className="text-primary font-sans text-[12px] font-semibold">
                {t('match.search.noBrandTitle', { brand: facets.brandGuess })}
              </p>
              <p className="text-text-secondary mt-0.5 font-sans text-[11px] leading-snug">
                {t('match.search.noBrandText')}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  data-testid="match-search-request-brand"
                  onClick={() => onRequestBrand(facets.brandGuess ?? '')}
                  className={`${pill} bg-surface active:scale-95`}
                >
                  {t('match.search.requestBrand')}
                </button>
                {(facets.brandSuggestions ?? []).map((name) => (
                  <button
                    key={name}
                    type="button"
                    data-testid={`match-search-brand-suggest-${compactOf(name)}`}
                    onClick={() =>
                      setFacets((prev) =>
                        prev
                          ? {
                              ...prev,
                              brand: name,
                              brandCompact: compactOf(name),
                              brandGuess: undefined,
                              brandSuggestions: undefined,
                            }
                          : prev,
                      )
                    }
                    className={`${pill} active:scale-95`}
                  >
                    {t('match.search.tryBrand', { brand: name })}
                  </button>
                ))}
              </div>
            </div>
          )}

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
              {/* Пустой экран обязан иметь выход: шторка фильтров открывается
                  сама, но кнопка нужна и здесь — иначе человек не понимает, где
                  именно ему искать другой вариант. */}
              <button
                type="button"
                data-testid="match-search-open-filters"
                onClick={() => setFiltersOpen(true)}
                className="bg-primary text-text-on-primary flex min-h-11 items-center gap-1.5 rounded-2xl px-4 font-sans text-[13px] font-semibold active:scale-95"
              >
                <SlidersHorizontal size={15} aria-hidden />
                {t('match.search.refineTitle')}
              </button>
              {recovering && (
                <p className="text-text-tertiary max-w-72 font-sans text-[11px] leading-snug">
                  {t('match.search.refineRecoverNote')}
                </p>
              )}
            </div>
          ) : (
            <>
              <div className="px-5 pt-2">
                {/* Одна строка, а не две: счётчик, кнопка фильтров и кнопка
                    сортировки. Три правила, без которых этот ряд развалился бы
                    (замер 16.10.2026 на реальных 211 карточках):
                     • здесь нет `overflow-x-auto`. Семь сегментов сортировки в
                       горизонтальном скролле дали 1523 px против 320 px вьюпорта:
                       активный режим уезжал за правый край, а `toBeVisible()`
                       этого не видит — у элемента просто есть размер;
                     • ничего не обрезается многоточием. Раньше счётчику было
                       разрешено сжиматься, и на 320 px он резался до «20 из…» —
                       многоточие на строке с числами это тот же дефект, что и
                       обрезанный заголовок;
                     • если всем втроём не хватило места — ряд ПЕРЕНОСИТСЯ
                       (`flex-wrap`), а не прячет управляющий элемент. */}
                <div className="flex flex-wrap items-center gap-1.5 pb-1">
                  <span
                    className="text-text-secondary shrink-0 font-sans text-[12px]"
                    data-testid="match-search-count"
                  >
                    {compactCounter(t, page.length, visible.length)}
                  </span>
                  <button
                    type="button"
                    data-testid="match-search-open-filters"
                    onClick={() => setFiltersOpen(true)}
                    className="border-border-light text-text-secondary flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 font-sans text-[11px] font-medium active:scale-95"
                  >
                    <SlidersHorizontal size={13} aria-hidden />
                    {t('match.search.filter.button', { count: chips.length })}
                  </button>
                  {visible.length > 1 && (
                    <button
                      type="button"
                      data-testid="match-search-open-sort"
                      aria-label={t('match.search.sortCurrent', {
                        mode: t(`match.search.sort.${sort}`),
                      })}
                      onClick={() => setFiltersOpen(true)}
                      className="bg-primary text-text-on-primary flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 font-sans text-[11px] font-semibold active:scale-95"
                    >
                      <ArrowUpDown size={13} aria-hidden />
                      {/* Здесь намеренно нет `truncate`. По замеру на 320 px
                          самый длинный короткий ярлык («Востребованность»,
                          113 px) влезает и в `max-w-28`, то есть живой обрезки
                          не было — но оставлять обрезанное до многоточия имя
                          режима, под которым человек выбирает сортировку, нельзя,
                          а ряд при нехватке места переносится. Проверено
                          e2e-инвариантом на всех трёх ширинах и для самого
                          длинного режима. */}
                      <span>{t(`match.search.sortShort.${sort}`)}</span>
                    </button>
                  )}
                </div>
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
                    className="bg-surface border-border-main text-text-primary flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border py-3 font-sans text-[13px] font-semibold active:scale-95"
                  >
                    {t('match.search.showMore', { count: visible.length - page.length })}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="match-search-share"
                  onClick={() => onShare(matchShareUrl(outcome.facets, sort))}
                  aria-label={t('match.search.share')}
                  className="text-text-tertiary flex min-h-11 items-center justify-center gap-1.5 font-sans text-[11px] active:scale-95"
                >
                  <Share2 size={13} aria-hidden />
                  {t('match.search.share')}
                </button>
              </div>
              {related && (related.similar.length > 0 || related.pairs.length > 0) && (
                <div className="px-5 pb-2">
                  {/* План E, спейс-инжиниринг: две ГОРИЗОНТАЛЬНЫЕ рейки по 4
                      карточки вместо двух вертикальных списков. Прежний вид
                      добавлял после списка до пяти строк (~280 px) с заголовками
                      и пояснениями — между «показать ещё» и концом экрана
                      вырастал второй каталог, не имеющий отношения к запросу. */}
                  {anchor && related.similar.length > 0 && (
                    <section className="mb-3" data-testid="match-search-similar">
                      <p className="text-text-primary mb-1 font-sans text-[13px] font-semibold">
                        {t('match.search.similarTitle')}
                      </p>
                      <p className="text-text-tertiary mb-2 font-sans text-[11px] leading-snug">
                        {t('match.search.similarNote')}
                      </p>
                      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
                        {related.similar.map((r) => (
                          <div
                            key={r.product.i}
                            data-testid={`match-search-similar-${r.product.i}`}
                            className="bg-surface-secondary flex w-44 shrink-0 flex-col gap-1 rounded-xl p-2.5"
                          >
                            <p className="text-text-tertiary truncate font-sans text-[10px] uppercase">
                              {r.product.b}
                            </p>
                            <p className="text-text-primary line-clamp-2 font-sans text-[12px] font-medium">
                              {r.product.n}
                            </p>
                            <button
                              type="button"
                              onClick={() => onComparePair(visible[0], r)}
                              className="border-border-primary text-primary mt-auto self-start rounded-full border px-2.5 py-1 font-sans text-[11px] font-semibold active:scale-95"
                              data-testid={`match-search-compare-${r.product.i}`}
                            >
                              {t('match.search.similarCompare')}
                            </button>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                  {related.pairs.length > 0 && (
                    <section data-testid="match-search-pairs">
                      <p className="text-text-primary mb-2 font-sans text-[13px] font-semibold">
                        {t('match.search.pairsTitle')}
                      </p>
                      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
                        {related.pairs.map(({ result, reasonKey }) => (
                          <div
                            key={result.product.i}
                            data-testid={`match-search-pair-${result.product.i}`}
                            className="bg-surface-secondary flex w-44 shrink-0 flex-col gap-1 rounded-xl p-2.5"
                          >
                            <p className="text-text-tertiary truncate font-sans text-[10px] uppercase">
                              {result.product.b}
                            </p>
                            <p className="text-text-primary line-clamp-2 font-sans text-[12px] font-medium">
                              {result.product.n}
                            </p>
                            <p className="text-text-secondary truncate font-sans text-[11px]">
                              {t(reasonKey)}
                            </p>
                            <button
                              type="button"
                              onClick={() => listProps.onToggleCompare(result)}
                              className="border-border-light text-text-secondary mt-auto self-start rounded-full border px-2.5 py-1 font-sans text-[11px] active:scale-95"
                            >
                              {t('match.results.compare')}
                            </button>
                          </div>
                        ))}
                      </div>
                    </section>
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

      {/* Шторка фильтров: уточнения, сброс и снятие понятых фильтров — здесь,
          а не пятью раскрытыми блоками над списком. */}
      {facets && (
        <FilterSheet
          open={filtersOpen}
          chips={chips.map((c) => ({ key: c.key, label: c.label }))}
          groups={groups}
          total={visible.length}
          sort={sort}
          // Смена порядка закрывает шторку: человек обязан сразу увидеть новый
          // список, а не доказывать себе, что сортировка применилась.
          onSort={(mode) => {
            setSort(mode);
            setFiltersOpen(false);
          }}
          onToggle={toggleByKind}
          onRemoveChip={removeChipByKey}
          onReset={resetFacets}
          onClose={() => setFiltersOpen(false)}
          t={t}
        />
      )}
    </section>
  );
}

export default MatchSearch;
