import { Bookmark, Clock, NotebookPen } from 'lucide-react';
import { clsx } from 'clsx';
import { useNavigate } from 'react-router';
import { useSeen } from '../../hooks/useSeen';
import { useTranslation } from '../../i18n';
import { isRead } from '../../services/articles/articleFeed';
import { warmArticle } from '../../services/articles/articleLibrary';
import { useArticleShelf } from '../../services/articles/articleShelf';
import type { ArticleMeta } from '../../services/articles/types';
import { useInterest } from '../../services/interest/interestStore';
import { useAppStore } from '../../store';
import { ArticleCover } from './ArticleCover';

export function SaveButton({ article, className }: { article: ArticleMeta; className?: string }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const saved = useArticleShelf((s) => article.id in s.saved);
  const toggle = useArticleShelf((s) => s.toggle);
  const note = useInterest((s) => s.note);
  return (
    <button
      type="button"
      data-testid="article-save"
      aria-pressed={saved}
      aria-label={String(t(saved ? 'articles.unsave' : 'articles.save'))}
      onClick={() => note('articles', article.id, toggle(article.id) ? 'liked' : 'unliked')}
      className={clsx(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
        saved ? 'text-primary' : 'text-text-tertiary',
        className,
      )}
    >
      <Bookmark size={20} fill={saved ? 'currentColor' : 'none'} aria-hidden />
    </button>
  );
}

/** Карточка ленты: крупная с обложкой сверху или строка с обложкой сбоку. */
export function ArticleCard({ article, large = false }: { article: ArticleMeta; large?: boolean }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const navigate = useNavigate();
  const note = useInterest((s) => s.note);
  const trace = useInterest((s) => s.articles[article.id]);
  const hasNote = useArticleShelf((s) => Boolean(s.notes[article.id]));
  const ref = useSeen<HTMLElement>(article.id, (id) => {
    note('articles', id, 'shown');
    warmArticle(article);
  });
  const done = isRead(trace);

  return (
    <article
      ref={ref}
      data-testid="article-card"
      data-id={article.id}
      className={clsx(
        'bg-surface border-border-light relative overflow-hidden rounded-3xl border',
        !large && 'flex items-stretch',
      )}
    >
      <ArticleCover
        article={article}
        className={large ? 'h-48 w-full' : 'min-h-32 w-28 shrink-0 self-stretch'}
      />
      <div className={clsx('flex min-w-0 flex-1 flex-col', large ? 'p-4 pb-2' : 'p-3.5 pb-1')}>
        <p className="text-text-tertiary text-[12px] font-medium">
          {t(`articles.kind.${article.kind}`)}
        </p>
        <h3
          className={clsx(
            'text-text-primary mt-1 font-serif leading-snug font-bold',
            large ? 'text-[21px]' : 'line-clamp-3 text-[16px]',
          )}
        >
          <button
            type="button"
            data-no-press
            data-testid="article-open"
            onClick={() => navigate(`/article/${encodeURIComponent(article.id)}`)}
            // Нажимается вся карточка; закладка лежит выше.
            className="text-left after:absolute after:inset-0 after:rounded-3xl"
          >
            {article.title}
          </button>
        </h3>
        {large && (
          <p className="text-text-secondary mt-1.5 line-clamp-3 text-[14px] leading-relaxed">
            {article.lead}
          </p>
        )}
        <div className="mt-auto flex items-center gap-3 pt-1">
          <span className="text-text-tertiary flex items-center gap-1 text-[12px]">
            <Clock size={13} aria-hidden />
            {done ? t('articles.done') : t('articles.minutes', { count: article.min })}
          </span>
          {hasNote && (
            <NotebookPen
              size={14}
              className="text-primary"
              aria-label={String(t('articles.hasNote'))}
            />
          )}
          <SaveButton article={article} className="relative z-10 -mr-2 ml-auto" />
        </div>
      </div>
    </article>
  );
}
