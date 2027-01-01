/**
 * Откуда берутся статьи: встроенные (лёгкий список сразу, тексты по частям, когда
 * статью открыли) и серверные, которыми управляет админка. Серверная строка с тем
 * же id заменяет встроенную; без сети лента остаётся встроенной.
 */
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { datasetUrl, fetchJsonWithGzipFallback } from '../cosingDataFetch';
import { readingMinutes } from './articleText';
import { ARTICLE_KINDS, type ArticleKind, type ArticleMeta, type CoverId } from './types';

type DatasetName = Parameters<typeof datasetUrl>[0];
const partFile = (part: number) =>
  `articles-${String(part).padStart(2, '0')}.json.gz` as DatasetName;

export interface ArticleRow {
  id: string;
  kind: string;
  title: string;
  lead: string;
  cover: string;
  product_id: string | null;
  tags: string[] | null;
  body: string[] | null;
  status: string;
}

const isKind = (value: string): value is ArticleKind =>
  (ARTICLE_KINDS as readonly string[]).includes(value);

const once = <T>(load: () => Promise<T>) => {
  let pending: Promise<T> | null = null;
  const read = (): Promise<T> => {
    pending ??= load().catch((error: unknown) => {
      pending = null; // сеть вернётся — попробуем снова
      throw error;
    });
    return pending;
  };
  read.forget = () => void (pending = null);
  return read;
};

export const loadBundled = once(() =>
  fetchJsonWithGzipFallback<ArticleMeta[]>(datasetUrl('articles-index.json.gz' as DatasetName)),
);

export const toMeta = (row: ArticleRow): ArticleMeta => ({
  id: row.id,
  kind: row.kind as ArticleKind,
  title: row.title,
  lead: row.lead,
  cover: row.cover as CoverId,
  product: row.product_id ?? undefined,
  tags: row.tags ?? [],
  min: readingMinutes(row.body ?? []),
  body: row.body ?? [],
});

/** Строки сервера и id, которые администратор скрыл. */
async function loadRemote(): Promise<{ articles: ArticleMeta[]; hidden: Set<string> }> {
  const nothing = { articles: [], hidden: new Set<string>() };
  if (!isSupabaseConfigured) return nothing;
  const { data, error } = await supabase
    .from('articles')
    .select('id, kind, title, lead, cover, product_id, tags, body, status')
    .neq('status', 'draft')
    .order('updated_at', { ascending: false })
    .limit(500);
  // До миграции таблицы нет: встроенные статьи от этого пропадать не должны.
  if (error || !Array.isArray(data)) return nothing;
  const rows = (data as ArticleRow[]).filter((row) => isKind(row.kind));
  return {
    hidden: new Set(rows.filter((row) => row.status === 'hidden').map((row) => row.id)),
    articles: rows
      .filter((row) => row.status === 'published' && row.title && row.body?.length)
      .map(toMeta),
  };
}

interface SpotlightRow {
  slug: string;
  brand: string;
  product_name: string;
  catalog_product_id: string | null;
  hype_context_ru: string;
  editor_note_ru: string;
}

/** Разборы редакции из прежнего раздела: что уже записано в базу, живёт в той же ленте. */
async function loadSpotlights(): Promise<ArticleMeta[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('editorial_spotlights')
    .select('slug, brand, product_name, catalog_product_id, hype_context_ru, editor_note_ru')
    .eq('published', true)
    .order('published_at', { ascending: false })
    .limit(20);
  if (error || !Array.isArray(data)) return [];
  return (data as SpotlightRow[]).map((row) => ({
    id: `product:spot-${row.slug}`,
    kind: 'product',
    title: row.product_name,
    lead: row.hype_context_ru,
    cover: 'lab',
    product: row.catalog_product_id ?? undefined,
    brand: row.brand,
    tags: [],
    min: 1,
    body: [row.editor_note_ru],
  }));
}

type Remote = Awaited<ReturnType<typeof loadRemote>> & { spotlights: ArticleMeta[] };

function merge(bundled: ArticleMeta[], remote: Remote): ArticleMeta[] {
  const byId = new Map(bundled.map((article) => [article.id, article]));
  const about = new Set(bundled.flatMap((article) => article.product ?? []));
  for (const article of remote.spotlights) {
    // О том же средстве уже есть статья подробнее.
    if (!article.product || !about.has(article.product)) byId.set(article.id, article);
  }
  for (const article of remote.articles)
    byId.set(article.id, { brand: byId.get(article.id)?.brand, ...article });
  for (const id of remote.hidden) byId.delete(id);
  return [...byId.values()];
}

const SPOTLIGHTS_MS = 2500;
const loadUpdates = once(async (): Promise<Remote> => {
  const [remote, spotlights] = await Promise.all([
    loadRemote(),
    // Старый раздел — мелочь рядом со статьями: долго его не ждём.
    Promise.race([
      loadSpotlights().catch(() => []),
      new Promise<ArticleMeta[]>((resolve) => setTimeout(resolve, SPOTLIGHTS_MS, [])),
    ]),
  ]);
  return { ...remote, spotlights };
});

let merged: ArticleMeta[] | null = null;

/**
 * Встроенный список приходит сразу, правки сервера — когда ответит сеть: ждать её
 * ради ленты нельзя. `onUpdate` зовётся, только если сервер что-то изменил.
 */
export async function loadArticles(
  onUpdate: (articles: ArticleMeta[]) => void = () => {},
): Promise<ArticleMeta[]> {
  if (merged) return merged;
  const bundled = await loadBundled();
  loadUpdates().then(
    (remote) => {
      const fresh = merge(bundled, remote);
      if (fresh.length !== bundled.length || remote.articles.length > 0) onUpdate(fresh);
      merged = fresh;
    },
    () => {},
  );
  return bundled;
}

/** Администратор что-то поменял: в следующий раз спросим сервер заново. */
export function forgetArticles(): void {
  merged = null;
  loadUpdates.forget();
}

const parts = new Map<number, Promise<Record<string, string[]>>>();

function loadPart(part: number): Promise<Record<string, string[]>> {
  let pending = parts.get(part);
  if (!pending) {
    pending = fetchJsonWithGzipFallback<Record<string, string[]>>(datasetUrl(partFile(part)));
    parts.set(part, pending);
    pending.catch(() => parts.delete(part));
  }
  return pending;
}

export async function loadArticleBody(article: ArticleMeta): Promise<string[]> {
  if (article.body) return article.body;
  if (article.part === undefined) return [];
  return (await loadPart(article.part))[article.id] ?? [];
}

/** Подкачать текст заранее: карточку уже видно, скорее всего её и откроют. */
export function warmArticle(article: ArticleMeta): void {
  if (!article.body && article.part !== undefined) void loadPart(article.part).catch(() => {});
}
