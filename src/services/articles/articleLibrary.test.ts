import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArticleMeta } from './types';

const remote = vi.hoisted(() => ({
  rows: [] as object[],
  spots: [] as object[],
  error: null as object | null,
}));
vi.mock('../../lib/supabase', () => {
  const query = {
    select: () => query,
    neq: () => query,
    eq: () => query,
    order: () => query,
    limit: async () => ({ data: remote.error ? null : remote.rows, error: remote.error }),
  };
  const spots = { ...query, select: () => spots, eq: () => spots, order: () => spots };
  spots.limit = async () => ({ data: remote.error ? null : remote.spots, error: remote.error });
  return {
    isSupabaseConfigured: true,
    supabase: { from: (table: string) => (table === 'articles' ? query : spots) },
  };
});

const bundled: ArticleMeta[] = ['a', 'b', 'c'].map((key) => ({
  id: `story:${key}`,
  kind: 'story',
  title: key,
  lead: 'lead',
  cover: 'leaf',
  tags: [],
  min: 1,
  part: 0,
}));
const row = (patch: object) => ({
  kind: 'story',
  title: 'Новый заголовок',
  lead: 'Вступление',
  cover: 'sun',
  product_id: null,
  tags: [],
  body: ['Абзац.'],
  status: 'published',
  ...patch,
});

describe('articleLibrary', () => {
  let library: typeof import('./articleLibrary');
  beforeEach(async () => {
    vi.resetModules();
    remote.rows = [];
    remote.spots = [];
    remote.error = null;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: true,
        arrayBuffer: async () =>
          new TextEncoder().encode(
            JSON.stringify(url.includes('index') ? bundled : { 'story:a': ['Раз.', 'Два.'] }),
          ).buffer,
      })),
    );
    library = await import('./articleLibrary');
  });

  const merged = () => new Promise<ArticleMeta[]>((resolve) => void library.loadArticles(resolve));

  it('встроенные статьи приходят сразу, текст — по требованию', async () => {
    const list = await library.loadArticles();
    expect(list.map(({ id }) => id)).toEqual(['story:a', 'story:b', 'story:c']);
    expect(await library.loadArticleBody(list[0])).toEqual(['Раз.', 'Два.']);
  });

  it('сервер добавляет, правит и скрывает', async () => {
    remote.rows = [
      row({ id: 'story:new' }),
      row({ id: 'story:a' }),
      row({ id: 'story:b', status: 'hidden' }),
    ];
    const list = await merged();
    expect(list.map(({ id }) => id).sort()).toEqual(['story:a', 'story:c', 'story:new']);
    const edited = list.find(({ id }) => id === 'story:a')!;
    expect(edited.title).toBe('Новый заголовок');
    expect(await library.loadArticleBody(edited)).toEqual(['Абзац.']);
  });

  it('таблицы ещё нет — лента остаётся встроенной', async () => {
    remote.error = { code: '42P01' };
    expect(await library.loadArticles()).toHaveLength(3);
  });
});
