import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, EyeOff, Plus, RotateCcw } from 'lucide-react';
import { clsx } from 'clsx';
import { ArticleCover } from '../../components/articles/ArticleCover';
import { PrimaryButton } from '../../components/ui';
import {
  articleProblems,
  dropArticle,
  hideArticle,
  loadAdminArticles,
  newForm,
  paragraphs,
  saveArticle,
  toForm,
  type AdminArticle,
  type ArticleForm,
  type ArticleStatus,
} from '../../services/articles/articleAdmin';
import { readingMinutes } from '../../services/articles/articleText';
import {
  ARTICLE_KINDS,
  COVER_SCENES,
  type ArticleMeta,
  type CoverId,
} from '../../services/articles/types';
import { ALL_CATEGORIES } from '../../services/match/productDb';
import { FilterChips, SearchField } from './AdminSharedUi';
import type { AdminTranslate } from './adminTypes';

const PAGE = 30;
const FILTERS = ['all', 'edited', 'draft', 'hidden'] as const;
type Filter = (typeof FILTERS)[number];
type Toast = (message: string, type?: 'success' | 'error' | 'info') => void;

const inFilter = ({ state }: AdminArticle, filter: Filter): boolean =>
  filter === 'all' || (filter === 'edited' ? state === 'published' : state === filter);

/** Статьи ленты «Хайп и состав»: найти, поправить, скрыть, написать свою. */
export function AdminArticlesTab({
  refreshKey,
  t,
  addToast,
}: {
  refreshKey: number;
  t: AdminTranslate;
  addToast: Toast;
}) {
  const [articles, setArticles] = useState<AdminArticle[] | null>(null);
  const [remote, setRemote] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [shown, setShown] = useState(PAGE);
  const [editing, setEditing] = useState<{ form: ArticleForm; from: AdminArticle | null } | null>(
    null,
  );

  const reload = useCallback(async () => {
    try {
      const loaded = await loadAdminArticles();
      setArticles(loaded.articles);
      setRemote(loaded.remote);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => void reload(), [reload, refreshKey]);

  const found = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (articles ?? []).filter((article) => {
      const text = `${article.meta.title} ${article.meta.lead} ${article.meta.brand ?? ''}`;
      return inFilter(article, filter) && words.every((word) => text.toLowerCase().includes(word));
    });
  }, [articles, filter, query]);
  useEffect(() => setShown(PAGE), [filter, query]);

  const open = async (article: AdminArticle) => {
    try {
      setEditing({ form: await toForm(article), from: article });
    } catch {
      addToast(t('articles.bodyFailed'), 'error');
    }
  };

  /** Любая правка: сказать, чем кончилось, и перечитать список. */
  const run = async (action: Promise<boolean>, done: string) => {
    const ok = await action.catch(() => false);
    addToast(t(ok ? done : 'admin.saveFailed'), ok ? 'success' : 'error');
    if (!ok) return;
    setEditing(null);
    void reload();
  };

  if (editing)
    return (
      <ArticleEditor
        key={editing.form.id}
        initial={editing.form}
        from={editing.from}
        t={t}
        onBack={() => setEditing(null)}
        onSave={(form, status) =>
          run(
            saveArticle(form, status),
            status === 'draft' ? 'admin.articleDrafted' : 'admin.articlePublished',
          )
        }
        onHide={(from) => run(hideArticle(from), 'admin.articleHidden')}
        onDrop={(from) =>
          run(
            dropArticle(from.meta.id),
            from.original ? 'admin.articleRestored' : 'admin.articleDeleted',
          )
        }
      />
    );

  return (
    <div className="space-y-3" data-testid="admin-articles-tab">
      {!remote && (
        <p
          role="alert"
          className="border-status-warning-border bg-status-warning-light text-status-warning rounded-2xl border p-4 text-[13px] leading-relaxed"
        >
          {t('admin.sourceMissing')}{' '}
          {t('admin.sourceMigration', { migration: '20270101120000_articles.sql' })}
        </p>
      )}
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <SearchField
            value={query}
            onChange={setQuery}
            label={t('admin.articlesSearch')}
            testId="admin-article-search"
          />
        </div>
        <button
          type="button"
          data-testid="admin-article-new"
          onClick={() => setEditing({ form: newForm(), from: null })}
          className="bg-primary text-text-on-primary flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-4 text-[14px] font-semibold"
        >
          <Plus size={16} aria-hidden /> {t('admin.articleNew')}
        </button>
      </div>
      <FilterChips
        options={FILTERS.map((id) => ({ id, label: t(`admin.articleFilter.${id}`) }))}
        value={filter}
        onChange={setFilter}
      />
      <p className="text-text-tertiary px-1 text-[12px]" aria-live="polite">
        {failed
          ? t('articles.failed')
          : articles
            ? t('admin.shownOf', { shown: Math.min(shown, found.length), total: found.length })
            : t('admin.loadingList')}
      </p>
      {found.length > 0 && (
        <ul className="bg-surface border-border-light divide-border-light divide-y overflow-hidden rounded-2xl border">
          {found.slice(0, shown).map((article) => (
            <li key={article.meta.id}>
              <button
                type="button"
                data-testid="admin-article-row"
                onClick={() => void open(article)}
                className="hover:bg-surface-secondary/40 flex min-h-18 w-full items-center gap-3 px-3 py-2.5 text-left transition-colors"
              >
                <ArticleCover article={article.meta} className="h-13 w-13 shrink-0 rounded-xl" />
                <span className="min-w-0 flex-1">
                  <span className="text-text-primary line-clamp-2 text-[14px] leading-snug font-semibold">
                    {article.meta.title}
                  </span>
                  <span className="text-text-tertiary block truncate text-[12px]">
                    {t(`articles.kind.${article.meta.kind}`)}
                    {article.meta.brand ? ` · ${article.meta.brand}` : ''}
                  </span>
                </span>
                {article.state !== 'bundled' && <StateBadge article={article} t={t} />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {articles && found.length === 0 && (
        <p className="text-text-tertiary py-10 text-center text-[13px]">{t('articles.empty')}</p>
      )}
      {found.length > shown && (
        <button
          type="button"
          onClick={() => setShown((count) => count + PAGE)}
          className="border-border-main text-text-secondary hover:bg-surface-secondary min-h-11 w-full rounded-2xl border text-[13px] font-semibold transition-colors"
        >
          {t('admin.showMore')}
        </button>
      )}
    </div>
  );
}

function StateBadge({ article, t }: { article: AdminArticle; t: AdminTranslate }) {
  return (
    <span
      className={clsx(
        'shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold',
        article.state === 'published'
          ? 'bg-status-good-light text-status-good'
          : 'bg-surface-secondary text-text-secondary',
      )}
    >
      {t(
        article.state === 'published' && !article.original
          ? 'admin.articleState.own'
          : `admin.articleState.${article.state}`,
      )}
    </span>
  );
}

const field =
  'bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary w-full rounded-xl border px-3.5 py-3 text-[16px] focus:outline-none sm:text-[15px]';

function ArticleEditor({
  initial,
  from,
  t,
  onBack,
  onSave,
  onHide,
  onDrop,
}: {
  initial: ArticleForm;
  from: AdminArticle | null;
  t: AdminTranslate;
  onBack: () => void;
  onSave: (form: ArticleForm, status: ArticleStatus) => Promise<void>;
  onHide: (from: AdminArticle) => Promise<void>;
  onDrop: (from: AdminArticle) => Promise<void>;
}) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const set = <K extends keyof ArticleForm>(key: K, value: ArticleForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const problems = articleProblems(form);
  const body = paragraphs(form.text);
  const preview: ArticleMeta = {
    id: form.id || 'preview',
    kind: form.kind,
    title: form.title,
    lead: form.lead,
    cover: form.cover,
    product: form.product || undefined,
    tags: form.tags,
    min: readingMinutes(body),
  };
  const act = (work: Promise<void>) => {
    setBusy(true);
    void work.finally(() => setBusy(false));
  };

  return (
    <form
      className="space-y-4"
      data-testid="admin-article-editor"
      onSubmit={(event) => {
        event.preventDefault();
        if (problems.length === 0) act(onSave(form, 'published'));
      }}
    >
      <button
        type="button"
        onClick={onBack}
        className="text-primary -ml-1 flex min-h-11 items-center gap-1 text-[14px] font-semibold"
      >
        <ChevronLeft size={18} aria-hidden /> {t('admin.articlesBack')}
      </button>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_280px]">
        <div className="space-y-4">
          <Field label={t('admin.articleTitle')} count={form.title.length} max={140}>
            <input
              value={form.title}
              maxLength={140}
              data-testid="admin-article-title"
              onChange={(event) => set('title', event.target.value)}
              className={field}
            />
          </Field>
          <Field label={t('admin.articleLead')} count={form.lead.length} max={400}>
            <textarea
              value={form.lead}
              maxLength={400}
              rows={2}
              onChange={(event) => set('lead', event.target.value)}
              className={field}
            />
          </Field>
          <Field
            label={t('admin.articleText')}
            hint={t('admin.articleTextHint', { min: preview.min })}
          >
            <textarea
              value={form.text}
              rows={12}
              data-testid="admin-article-text"
              onChange={(event) => set('text', event.target.value)}
              className={`${field} leading-relaxed`}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('admin.articleKind')}>
              <select
                value={form.kind}
                // Вид зашит в адрес статьи: у готовой его не сменить.
                disabled={Boolean(form.id)}
                onChange={(event) => set('kind', event.target.value as ArticleForm['kind'])}
                className={`${field} disabled:opacity-60`}
              >
                {ARTICLE_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {t(`articles.kind.${kind}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('admin.articleProduct')}>
              <input
                value={form.product}
                maxLength={120}
                placeholder="seed:cosrx-snail-96"
                onChange={(event) => set('product', event.target.value)}
                className={field}
              />
            </Field>
          </div>
          <Field label={t('admin.articleTags')}>
            <input
              value={form.tags.join(', ')}
              placeholder="niacinamide, panthenol"
              onChange={(event) =>
                set(
                  'tags',
                  event.target.value.split(',').map((tag) => tag.trimStart().toLowerCase()),
                )
              }
              onBlur={() => set('tags', form.tags.map((tag) => tag.trim()).filter(Boolean))}
              className={field}
            />
          </Field>
        </div>

        <aside className="space-y-3">
          <div className="bg-surface border-border-light overflow-hidden rounded-3xl border">
            <ArticleCover article={preview} className="h-40 w-full" />
            <div className="p-4">
              <p className="text-primary text-[12px] font-semibold">
                {t(`articles.kind.${form.kind}`)}
              </p>
              <p className="text-text-primary mt-1 font-serif text-[18px] leading-snug font-bold">
                {form.title || t('admin.articleTitle')}
              </p>
              <p className="text-text-secondary mt-1 line-clamp-3 text-[13px] leading-snug">
                {form.lead}
              </p>
            </div>
          </div>
          <div
            role="group"
            aria-label={t('admin.articleCover')}
            className="grid grid-cols-7 gap-1.5 lg:grid-cols-6"
          >
            {([...COVER_SCENES, ...ALL_CATEGORIES] as CoverId[]).map((cover) => (
              <button
                key={cover}
                type="button"
                aria-label={cover}
                aria-pressed={form.cover === cover}
                onClick={() => set('cover', cover)}
                className={clsx(
                  'overflow-hidden rounded-xl border-2',
                  form.cover === cover ? 'border-primary' : 'border-transparent',
                )}
              >
                <ArticleCover
                  article={{ ...preview, id: cover, cover, product: undefined }}
                  className="aspect-square w-full"
                />
              </button>
            ))}
          </div>
        </aside>
      </div>

      {problems.length > 0 && (
        <p className="text-text-secondary text-[13px]" data-testid="admin-article-problems">
          {t('admin.articleNeeds', {
            list: problems.map((key) => t(`admin.articleNeed.${key}`)).join(', '),
          })}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <PrimaryButton type="submit" disabled={busy || problems.length > 0}>
          {t('admin.articlePublish')}
        </PrimaryButton>
        <PrimaryButton
          tone="soft"
          disabled={busy || !form.title.trim()}
          onClick={() => act(onSave(form, 'draft'))}
        >
          {t('admin.articleDraft')}
        </PrimaryButton>
      </div>
      {from && (
        <div className="flex flex-wrap gap-2">
          {from.state !== 'hidden' && (
            <SmallAction icon={EyeOff} disabled={busy} onClick={() => act(onHide(from))}>
              {t('admin.articleHide')}
            </SmallAction>
          )}
          {from.state !== 'bundled' && (
            <SmallAction
              icon={RotateCcw}
              danger={sure}
              disabled={busy}
              // Свою статью вернуть неоткуда: просим нажать второй раз.
              onClick={() => (from.original || sure ? act(onDrop(from)) : setSure(true))}
            >
              {t(
                from.original
                  ? 'admin.articleRestore'
                  : sure
                    ? 'admin.articleDeleteSure'
                    : 'admin.articleDelete',
              )}
            </SmallAction>
          )}
        </div>
      )}
      {from?.state === 'bundled' && (
        <p className="text-text-tertiary text-[13px] leading-snug">{t('admin.articleDraftNote')}</p>
      )}
    </form>
  );
}

function Field({
  label,
  hint,
  count,
  max,
  children,
}: {
  label: string;
  hint?: string;
  count?: number;
  max?: number;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-text-secondary mb-1.5 flex justify-between text-[13px] font-semibold">
        {label}
        {max !== undefined && (
          <span className="text-text-tertiary font-normal tabular-nums">
            {count} / {max}
          </span>
        )}
      </span>
      {children}
      {hint && <span className="text-text-tertiary mt-1 block text-[12px]">{hint}</span>}
    </label>
  );
}

function SmallAction({
  icon: Icon,
  danger = false,
  children,
  ...rest
}: {
  icon: typeof EyeOff;
  danger?: boolean;
  children: React.ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={clsx(
        'flex min-h-11 items-center gap-2 rounded-full border px-4 text-[14px] font-semibold disabled:opacity-50',
        danger ? 'border-status-danger text-status-danger' : 'border-border-main text-text-primary',
      )}
      {...rest}
    >
      <Icon size={16} aria-hidden /> {children}
    </button>
  );
}
