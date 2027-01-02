import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { ArrowRight, Bookmark, RefreshCw, Search, X } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useArticleFeed, type FeedFilter } from '../../hooks/useArticles';
import { useTranslation } from '../../i18n';
import { ARTICLE_KINDS, type ArticleMeta } from '../../services/articles/types';
import { useInterest } from '../../services/interest/interestStore';
import { useAppStore } from '../../store';
import { countForm } from '../../utils/ruCount';
import { scrollParent } from '../../utils/scrollParent';
import { PrimaryButton } from '../ui';
import { TILE } from '../ui/tiles';
import { ArticleCard } from './ArticleCard';
import { ArticleCover } from './ArticleCover';

const FILTERS: FeedFilter[] = ['all', ...ARTICLE_KINDS];
/** Каждая пятая карточка крупная: глазу есть за что зацепиться при прокрутке. */
const LARGE_EVERY = 5;

/** Начатая статья: одна строка с отметкой, сколько осталось. */
function Unfinished({ article }: { article: ArticleMeta }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const navigate = useNavigate();
  const read = useInterest((s) => s.articles[article.id]?.read ?? 0);
  return (
    <button
      type="button"
      data-testid="article-continue"
      onClick={() => navigate(`/article/${encodeURIComponent(article.id)}`)}
      className={clsx('flex w-full items-center gap-3 rounded-3xl p-2.5 text-left', TILE.sand)}
    >
      <ArticleCover article={article} className="h-16 w-16 shrink-0 rounded-2xl" />
      <span className="min-w-0 flex-1">
        <span className="text-text-secondary block text-[13px]">{t('articles.continue')}</span>
        <span className="text-text-primary line-clamp-2 text-[15px] leading-snug font-semibold">
          {article.title}
        </span>
        <span className="bg-surface mt-1.5 block h-1 overflow-hidden rounded-full" aria-hidden>
          <span
            className="bg-primary block h-full rounded-full"
            style={{ width: `${Math.round(read * 100)}%` }}
          />
        </span>
      </span>
      <ArrowRight size={18} className="text-text-secondary mr-1 shrink-0" aria-hidden />
    </button>
  );
}

/** «Журнал»: короткие статьи с поиском, порядок ленты у каждого свой. */
export function ArticleFeed({
  filter,
  onFilter,
  query,
  onQuery,
}: {
  filter: FeedFilter;
  onFilter: (filter: FeedFilter) => void;
  query: string;
  onQuery: (query: string) => void;
}) {
  const { t, lang } = useTranslation(useAppStore((s) => s.profile.language));
  const [text, setText] = useState(query);
  const [typing, setTyping] = useState(false);
  const feed = useArticleFeed(filter, query);
  const { page, hasMore, more } = feed;
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

  // Пишут быстро: адрес и выдача ждут паузы.
  useEffect(() => {
    if (text.trim() === query) return;
    const timer = setTimeout(() => onQuery(text.trim()), 200);
    return () => clearTimeout(timer);
  }, [text, query, onQuery]);

  useEffect(() => {
    const element = end.current;
    if (!element || !hasMore || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) more();
      },
      { root: scrollParent(element), rootMargin: '600px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasMore, more, page?.length]);

  const [spin, setSpin] = useState(false);
  const saved = filter === 'saved';
  const nothing = Boolean(query) && page?.length === 0;
  const count = (value: number, forms: string) =>
    countForm(value, t(forms) as unknown as [string, string, string], lang);

  const topics = (
    <div className="space-y-2.5" data-testid="article-topics">
      <p className="text-text-secondary text-[13px] font-medium">{t('articles.topics')}</p>
      <div className="flex flex-wrap gap-2">
        {(t('articles.topic') as unknown as string[]).map((topic) => (
          <button
            key={topic}
            type="button"
            // Нажатие раньше, чем поле потеряет фокус и спрячет темы.
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => {
              setText(topic);
              onQuery(topic);
              field.current?.blur();
            }}
            className="bg-surface border-border-main text-text-primary min-h-11 rounded-full border px-4 text-[14px] font-medium"
          >
            {topic}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-4" data-testid="article-feed">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            size={18}
            className="text-text-tertiary pointer-events-none absolute top-1/2 left-4 -translate-y-1/2"
            aria-hidden
          />
          <input
            ref={field}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            data-testid="article-search"
            value={text}
            onFocus={() => setTyping(true)}
            onBlur={() => setTyping(false)}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              onQuery(text.trim());
              field.current?.blur();
            }}
            placeholder={String(t('articles.search'))}
            aria-label={String(t('articles.search'))}
            className="bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary h-12 w-full rounded-2xl border pr-11 pl-11 text-[16px] outline-none"
          />
          {text && (
            <button
              type="button"
              data-testid="article-search-clear"
              aria-label={String(t('articles.searchClear'))}
              onClick={() => {
                setText('');
                onQuery('');
              }}
              className="text-text-tertiary absolute top-1/2 right-0.5 flex h-11 w-11 -translate-y-1/2 items-center justify-center"
            >
              <X size={17} aria-hidden />
            </button>
          )}
        </div>
        <button
          type="button"
          data-testid="article-filter-saved"
          aria-pressed={saved}
          aria-label={`${t('articles.filter.saved')}: ${feed.savedCount}`}
          onClick={() => {
            setText('');
            onFilter(saved ? 'all' : 'saved');
          }}
          className={clsx(
            'relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border',
            saved
              ? 'bg-primary border-primary text-text-on-primary'
              : 'bg-surface border-border-main text-text-primary',
          )}
        >
          <Bookmark size={19} fill={saved ? 'currentColor' : 'none'} aria-hidden />
          {feed.savedCount > 0 && !saved && (
            <span className="metric-value bg-primary text-text-on-primary absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold">
              {feed.savedCount}
            </span>
          )}
        </button>
      </div>

      {typing && !text
        ? topics
        : query
          ? !nothing &&
            page && (
              <p className="text-text-secondary text-[14px]" data-testid="article-found">
                {t('articles.found', {
                  count: feed.count,
                  unit: count(feed.count, 'articles.foundForms'),
                })}
              </p>
            )
          : !saved && (
              <div
                role="tablist"
                aria-label={String(t('articles.filters'))}
                className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5"
              >
                {FILTERS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={filter === id}
                    data-testid={`article-filter-${id}`}
                    onClick={() => onFilter(id)}
                    className={clsx(
                      'flex min-h-11 shrink-0 items-center rounded-full border px-4 text-[14px] font-medium',
                      filter === id
                        ? 'bg-primary border-primary text-text-on-primary'
                        : 'bg-surface border-border-main text-text-primary',
                    )}
                  >
                    {t(`articles.filter.${id}`)}
                  </button>
                ))}
              </div>
            )}

      {saved && !query && (
        <h2 className="text-text-primary font-serif text-[21px] font-bold">
          {t('articles.filter.saved')}
        </h2>
      )}

      {filter === 'all' && !query && feed.total > 0 && (
        <>
          {feed.unfinished && <Unfinished article={feed.unfinished} />}
          <div className="flex items-center justify-between gap-3">
            <p className="text-text-secondary text-[14px]" data-testid="article-unread">
              {t('articles.unread', {
                count: feed.unread,
                unit: count(feed.unread, 'articles.forms'),
              })}
            </p>
            <button
              type="button"
              data-testid="article-refresh"
              onClick={() => {
                setSpin(true);
                feed.refresh();
                setTimeout(() => setSpin(false), 500);
              }}
              className="text-primary -my-2 flex min-h-11 shrink-0 items-center gap-1.5 text-[14px] font-semibold"
            >
              <RefreshCw size={15} className={spin ? 'animate-spin' : undefined} aria-hidden />
              {t('match.picks.refresh')}
            </button>
          </div>
        </>
      )}
      {lang === 'en' && (
        <p className="text-text-tertiary text-[13px]">Articles are in Russian for now.</p>
      )}

      {feed.failed ? (
        <div className="py-12 text-center">
          <p className="text-text-secondary text-[15px]">{t('articles.failed')}</p>
          <PrimaryButton tone="soft" className="mx-auto mt-4 max-w-56" onClick={feed.reload}>
            {t('articles.retry')}
          </PrimaryButton>
        </div>
      ) : !page ? (
        <div className="space-y-4" aria-busy>
          <div className="bg-surface-secondary h-80 animate-pulse rounded-3xl" />
          <div className="bg-surface-secondary h-32 animate-pulse rounded-3xl" />
          <div className="bg-surface-secondary h-32 animate-pulse rounded-3xl" />
        </div>
      ) : nothing ? (
        <div className="space-y-5 pt-4">
          <p className="text-text-primary text-[16px] leading-relaxed">{t('articles.notFound')}</p>
          {topics}
        </div>
      ) : page.length === 0 ? (
        <p className="text-text-secondary py-12 text-center text-[15px] leading-relaxed">
          {t(saved ? 'articles.savedEmpty' : 'articles.empty')}
        </p>
      ) : (
        <div className="grid gap-3.5 lg:grid-cols-2 lg:items-start">
          {page.map((article, index) => (
            <ArticleCard
              key={article.id}
              article={article}
              large={!saved && !query && index % LARGE_EVERY === 0}
            />
          ))}
        </div>
      )}
      {hasMore && <div ref={end} className="h-10" aria-hidden />}
    </div>
  );
}
