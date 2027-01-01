import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { Bookmark, RefreshCw } from 'lucide-react';
import { useArticleFeed, type FeedFilter } from '../../hooks/useArticles';
import { useTranslation } from '../../i18n';
import { ARTICLE_KINDS } from '../../services/articles/types';
import { useAppStore } from '../../store';
import { countForm } from '../../utils/ruCount';
import { PrimaryButton } from '../ui';
import { ArticleCard } from './ArticleCard';

const FILTERS: FeedFilter[] = ['all', ...ARTICLE_KINDS, 'saved'];
/** Каждая пятая карточка крупная: глазу есть за что зацепиться при прокрутке. */
const LARGE_EVERY = 5;

/** «Хайп и состав»: лента коротких статей, у каждого своя. */
export function ArticleFeed({
  filter,
  onFilter,
}: {
  filter: FeedFilter;
  onFilter: (filter: FeedFilter) => void;
}) {
  const { t, lang } = useTranslation(useAppStore((s) => s.profile.language));
  const feed = useArticleFeed(filter);
  const { page, hasMore, more } = feed;
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = end.current;
    if (!element || !hasMore || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) more();
      },
      { rootMargin: '600px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasMore, more, page?.length]);

  const [spin, setSpin] = useState(false);

  return (
    <div className="space-y-4" data-testid="article-feed">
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
              'flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[14px] font-medium',
              filter === id
                ? 'bg-primary border-primary text-text-on-primary'
                : 'bg-surface border-border-main text-text-primary',
            )}
          >
            {id === 'saved' && <Bookmark size={15} aria-hidden />}
            {t(`articles.filter.${id}`)}
            {id === 'saved' && feed.savedCount > 0 && (
              <span className="metric-value opacity-75">{feed.savedCount}</span>
            )}
          </button>
        ))}
      </div>

      {filter === 'all' && feed.total > 0 && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-text-secondary text-[14px]" data-testid="article-unread">
            {t('articles.unread', {
              count: feed.unread,
              unit: countForm(
                feed.unread,
                t('articles.forms') as unknown as [string, string, string],
                lang,
              ),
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
      ) : page.length === 0 ? (
        <p className="text-text-secondary py-12 text-center text-[15px] leading-relaxed">
          {t(filter === 'saved' ? 'articles.savedEmpty' : 'articles.empty')}
        </p>
      ) : (
        <div className="grid gap-3.5 lg:grid-cols-2 lg:items-start">
          {page.map((article, index) => (
            <ArticleCard
              key={article.id}
              article={article}
              large={filter !== 'saved' && index % LARGE_EVERY === 0}
            />
          ))}
        </div>
      )}
      {hasMore && <div ref={end} className="h-10" aria-hidden />}
    </div>
  );
}
