import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, NotebookPen } from 'lucide-react';
import { useNavigate, useParams } from 'react-router';
import { ArticleCard, SaveButton } from '../components/articles/ArticleCard';
import { ArticleCover } from '../components/articles/ArticleCover';
import { CatalogLine } from '../components/match/CatalogLine';
import { BackButton, PrimaryButton } from '../components/ui';
import { useArticles } from '../hooks/useArticles';
import { useCatalogPhoto } from '../hooks/useCatalogPhoto';
import { useGoBack } from '../hooks/useGoBack';
import { useTranslation } from '../i18n';
import { articleTopics, GLANCED_PART, relatedArticles } from '../services/articles/articleFeed';
import { loadArticleBody } from '../services/articles/articleLibrary';
import { NOTE_LIMIT, useArticleShelf } from '../services/articles/articleShelf';
import type { ArticleMeta } from '../services/articles/types';
import { useInterest } from '../services/interest/interestStore';
import { noteTopics } from '../services/interest/topics';
import { recordEngagement } from '../services/productEngagementService';
import { getRuIngredientDisplayName } from '../services/ruIngredientNames';
import { useAppStore } from '../store';

/** Быстрее этой доли обычного темпа текст не читают, а пролистывают. */
const SKIM = 0.3;

/** Сколько прочитано: и докрутил, и провёл здесь время. */
function useReadingProgress(article: ArticleMeta | undefined, ready: boolean) {
  const noteRead = useInterest((s) => s.noteRead);
  const scroller = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = scroller.current;
    const content = text.current;
    if (!article || !ready || !box || !content) return;
    const started = Date.now();
    let counted = false;
    const need = article.min * 60_000 * SKIM;
    const measure = () => {
      const bottom = box.getBoundingClientRect().bottom;
      const { top, height } = content.getBoundingClientRect();
      const seen = height > 0 ? (bottom - top) / height : 0;
      const part = Math.min(1, seen, (Date.now() - started) / need);
      if (part > 0.05) noteRead(article.id, Math.round(part * 100) / 100);
      if (part >= GLANCED_PART && !counted) {
        counted = true;
        noteTopics('article', articleTopics(article));
      }
    };
    const timer = setInterval(measure, 1500);
    return () => {
      clearInterval(timer);
      measure();
    };
  }, [article, ready, noteRead]);
  return { scroller, text };
}

function Note({ id }: { id: string }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const saved = useArticleShelf((s) => s.notes[id] ?? '');
  const setNote = useArticleShelf((s) => s.setNote);
  const [open, setOpen] = useState(Boolean(saved));
  const [draft, setDraft] = useState(saved);
  const latest = useRef(draft);
  latest.current = draft;
  // Ушли со страницы, не убрав курсор из поля: написанное не должно пропасть.
  useEffect(() => () => void setNote(id, latest.current), [id, setNote]);

  if (!open)
    return (
      <button
        type="button"
        data-testid="article-note-open"
        onClick={() => setOpen(true)}
        className="border-border-main text-text-primary flex min-h-12 w-full items-center gap-2.5 rounded-2xl border border-dashed px-4 text-[15px]"
      >
        <NotebookPen size={18} className="text-primary" aria-hidden />
        {t('articles.noteAdd')}
      </button>
    );
  return (
    <label className="block">
      <span className="text-text-secondary mb-2 block text-[13px] font-medium">
        {t('articles.note')}
      </span>
      <textarea
        data-testid="article-note"
        value={draft}
        maxLength={NOTE_LIMIT}
        rows={3}
        autoFocus={!saved}
        placeholder={String(t('articles.notePlaceholder'))}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => setNote(id, draft)}
        className="bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary w-full resize-none rounded-2xl border p-4 text-[16px] leading-relaxed outline-none"
      />
    </label>
  );
}

export function ArticleScreen() {
  const { id = '' } = useParams();
  const { t, lang } = useTranslation(useAppStore((s) => s.profile.language));
  const navigate = useNavigate();
  const goBack = useGoBack('/tops?tab=hype');
  const { articles, failed, reload } = useArticles();
  const article = articles?.find((item) => item.id === id);
  const [body, setBody] = useState<{ id: string; text: string[] } | null>(null);
  const [broken, setBroken] = useState(false);
  const note = useInterest((s) => s.note);
  const product = useCatalogPhoto(article?.product);
  const ready = body?.id === article?.id && Boolean(body);
  const { scroller, text } = useReadingProgress(article, ready);

  useEffect(() => {
    if (!article) return;
    let alive = true;
    setBroken(false);
    scroller.current?.scrollTo?.({ top: 0 });
    note('articles', article.id, 'opened');
    loadArticleBody(article)
      .then((loaded) => alive && setBody({ id: article.id, text: loaded }))
      .catch(() => alive && setBroken(true));
    return () => {
      alive = false;
    };
  }, [article, note]); // eslint-disable-line react-hooks/exhaustive-deps

  const next = useMemo(
    () =>
      article && articles
        ? relatedArticles(article, articles, useInterest.getState().articles)
        : [],
    [article, articles],
  );

  const trouble = failed || broken;
  return (
    <div
      ref={scroller}
      data-testid="article-screen"
      className="bg-background scroll-stable min-h-0 flex-1 overflow-y-auto pb-10"
    >
      <header className="bg-background/95 pt-safe-1 sticky top-0 z-20 flex items-center px-2 pb-1 backdrop-blur-sm">
        <BackButton onClick={goBack} data-testid="article-back" />
        <span className="flex-1" />
        {article && <SaveButton article={article} />}
      </header>

      {!article ? (
        <div className="px-8 pt-20 text-center">
          {trouble || articles ? (
            <>
              <h1 className="text-text-primary text-[19px] font-bold">
                {t(trouble ? 'articles.failed' : 'articles.missing')}
              </h1>
              <PrimaryButton
                tone="soft"
                className="mx-auto mt-5 max-w-60"
                onClick={trouble ? reload : () => navigate('/tops?tab=hype', { replace: true })}
              >
                {t(trouble ? 'articles.retry' : 'articles.toFeed')}
              </PrimaryButton>
            </>
          ) : (
            <p className="text-text-secondary animate-pulse">{t('common.loading')}</p>
          )}
        </div>
      ) : (
        <div className="mx-auto max-w-2xl px-5">
          <ArticleCover article={article} className="h-60 w-full rounded-[28px]" />
          <p className="text-text-tertiary mt-5 text-[13px] font-medium">
            {t(`articles.kind.${article.kind}`)} · {t('articles.minutes', { count: article.min })}
          </p>
          <h1 className="text-text-primary mt-1.5 font-serif text-[28px] leading-[1.18] font-bold">
            {article.title}
          </h1>
          <p className="text-text-primary mt-3 text-[17px] leading-relaxed font-medium">
            {article.lead}
          </p>

          <div ref={text} data-testid="article-body" className="mt-4 space-y-4">
            {ready ? (
              body!.text.map((paragraph, index) => (
                <p key={index} className="text-text-primary text-[16.500px] leading-[1.65]">
                  {paragraph}
                </p>
              ))
            ) : broken ? (
              <p className="text-text-secondary">{t('articles.bodyFailed')}</p>
            ) : (
              [0, 1, 2].map((row) => (
                <div key={row} className="bg-surface-secondary h-20 animate-pulse rounded-2xl" />
              ))
            )}
          </div>

          {product && (
            <section className="mt-7">
              <CatalogLine
                product={product}
                testId="article-product"
                onOpen={() => {
                  recordEngagement(product.i, 'card_view', product.b);
                  navigate(`/product/${encodeURIComponent(product.i)}`);
                }}
                note={
                  <span className="text-primary flex items-center gap-1.5 font-semibold">
                    {t('articles.openProduct')}
                    <ArrowRight size={16} aria-hidden />
                  </span>
                }
              />
            </section>
          )}

          {article.tags.length > 0 && (
            <section className="mt-7">
              <h2 className="text-text-secondary mb-2.5 text-[13px] font-medium">
                {t('articles.ingredients')}
              </h2>
              <div className="flex flex-wrap gap-2">
                {article.tags.map((inci) => (
                  <button
                    key={inci}
                    type="button"
                    onClick={() => navigate(`/ingredient/${encodeURIComponent(inci)}`)}
                    className="bg-primary-soft text-primary min-h-11 rounded-full px-4 text-[14px] font-semibold first-letter:uppercase"
                  >
                    {(lang === 'ru' && getRuIngredientDisplayName(inci)) || inci}
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="mt-7">
            <Note key={article.id} id={article.id} />
          </section>

          {next.length > 0 && (
            <section className="mt-9">
              <h2 className="text-text-primary mb-3 font-serif text-[21px] font-bold">
                {t('articles.next')}
              </h2>
              <div className="space-y-3">
                {next.map((item) => (
                  <ArticleCard key={item.id} article={item} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
