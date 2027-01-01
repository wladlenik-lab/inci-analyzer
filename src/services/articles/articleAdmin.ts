/** Управление статьями из админки. Права проверяет база, клиент — нет. */
import { supabase } from '../../lib/supabase';
import {
  forgetArticles,
  loadArticleBody,
  loadBundled,
  toMeta,
  type ArticleRow,
} from './articleLibrary';
import type { ArticleKind, ArticleMeta, CoverId } from './types';

export type ArticleStatus = 'draft' | 'published' | 'hidden';

/** Строка списка: встроенная статья, её правка на сервере или совсем новая. */
export interface AdminArticle {
  meta: ArticleMeta;
  /** bundled — с сервера ничего не меняли. */
  state: 'bundled' | ArticleStatus;
  /** Встроенный текст есть: правку можно отменить и вернуть его. */
  original: boolean;
}

export interface ArticleForm {
  id: string;
  kind: ArticleKind;
  title: string;
  lead: string;
  cover: CoverId;
  product: string;
  tags: string[];
  /** Абзацы через пустую строку, как в исходниках. */
  text: string;
}

const COLUMNS = 'id, kind, title, lead, cover, product_id, tags, body, status';

export const paragraphs = (text: string): string[] =>
  text
    .split(/\n\s*\n/)
    .map((part) => part.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);

/** Чего не хватает, чтобы опубликовать. Пределы те же, что в таблице. */
export function articleProblems(form: ArticleForm): ('title' | 'lead' | 'text')[] {
  const body = paragraphs(form.text);
  const title = form.title.trim().length;
  const lead = form.lead.trim().length;
  return [
    ...(title < 4 || title > 140 ? (['title'] as const) : []),
    ...(lead < 10 || lead > 400 ? (['lead'] as const) : []),
    ...(body.length < 1 || body.length > 30 || body.join(' ').length > 11_000
      ? (['text'] as const)
      : []),
  ];
}

/** null — таблица недоступна: править нечего, но встроенный список показать можно. */
export async function loadAdminArticles(): Promise<{ articles: AdminArticle[]; remote: boolean }> {
  const [bundled, { data, error }] = await Promise.all([
    loadBundled(),
    supabase.from('articles').select(COLUMNS).order('updated_at', { ascending: false }).limit(500),
  ]);
  const own = new Map(bundled.map((meta) => [meta.id, meta]));
  const rows = error || !Array.isArray(data) ? [] : (data as ArticleRow[]);
  const edited = rows.map((row): AdminArticle => {
    const original = own.get(row.id);
    return {
      // Скрытая без правок хранит только id: показываем её встроенный вид.
      meta: row.title ? { brand: original?.brand, ...toMeta(row) } : (original ?? toMeta(row)),
      state: row.status as ArticleStatus,
      original: Boolean(original),
    };
  });
  const touched = new Set(rows.map((row) => row.id));
  return {
    remote: !error,
    articles: [
      ...edited,
      ...bundled
        .filter((meta) => !touched.has(meta.id))
        .map((meta): AdminArticle => ({ meta, state: 'bundled', original: true })),
    ],
  };
}

export async function toForm({ meta }: AdminArticle): Promise<ArticleForm> {
  return {
    id: meta.id,
    kind: meta.kind,
    title: meta.title,
    lead: meta.lead,
    cover: meta.cover,
    product: meta.product ?? '',
    tags: meta.tags,
    text: (await loadArticleBody(meta)).join('\n\n'),
  };
}

export const newForm = (): ArticleForm => ({
  id: '',
  kind: 'story',
  title: '',
  lead: '',
  cover: 'leaf',
  product: '',
  tags: [],
  text: '',
});

/** Новой статье адрес даёт время создания: заголовок потом можно менять. */
const newId = (kind: ArticleKind): string => `${kind}:a-${Date.now().toString(36)}`;

export async function saveArticle(form: ArticleForm, status: ArticleStatus): Promise<boolean> {
  const { error } = await supabase.from('articles').upsert({
    id: form.id || newId(form.kind),
    kind: form.kind,
    title: form.title.trim(),
    lead: form.lead.trim(),
    cover: form.cover,
    product_id: form.product.trim() || null,
    tags: form.tags.slice(0, 12),
    body: paragraphs(form.text),
    status,
  });
  if (!error) forgetArticles();
  return !error;
}

/** Убрать статью из ленты, не трогая текст. */
export async function hideArticle({ meta, state }: AdminArticle): Promise<boolean> {
  const { error } =
    state === 'bundled'
      ? await supabase.from('articles').insert({ id: meta.id, kind: meta.kind, status: 'hidden' })
      : await supabase.from('articles').update({ status: 'hidden' }).eq('id', meta.id);
  if (!error) forgetArticles();
  return !error;
}

/** Удалить серверную строку: встроенная статья вернётся к исходному виду, новая исчезнет. */
export async function dropArticle(id: string): Promise<boolean> {
  const { error } = await supabase.from('articles').delete().eq('id', id);
  if (!error) forgetArticles();
  return !error;
}
