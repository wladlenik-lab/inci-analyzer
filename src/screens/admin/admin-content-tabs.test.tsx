/**
 * Вкладки, которыми администратор меняет содержимое приложения: статьи, каталог,
 * объявление. Проверяем, что уходит в базу и что видно при её отказе.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

interface Call {
  table: string;
  op: string;
  row?: unknown;
  id?: string;
}
const db = vi.hoisted(() => ({
  calls: [] as { table: string; op: string; row?: unknown; id?: string }[],
  tables: {} as Record<string, object[] | null>,
  writeError: null as object | null,
}));
vi.mock('../../lib/supabase', () => {
  const read = (table: string) => {
    const query = {
      order: () => query,
      limit: async () =>
        db.tables[table]
          ? { data: db.tables[table], error: null }
          : { data: null, error: { code: '42P01' } },
    };
    return query;
  };
  const write = (table: string, op: string) => (row?: unknown) => {
    const call: Call = { table, op, row };
    db.calls.push(call);
    const result = { error: db.writeError };
    return Object.assign(Promise.resolve(result), {
      eq: async (_: string, id: string) => ((call.id = id), result),
    });
  };
  return {
    isSupabaseConfigured: true,
    supabase: {
      from: (table: string) => ({
        select: () => read(table),
        insert: write(table, 'insert'),
        update: write(table, 'update'),
        upsert: write(table, 'upsert'),
        delete: write(table, 'delete'),
      }),
    },
  };
});
vi.mock('../../services/articles/articleLibrary', async (original) => ({
  ...(await original<object>()),
  loadBundled: async () => [
    {
      id: 'story:one',
      kind: 'story',
      title: 'Встроенная статья',
      lead: 'Вступление встроенной статьи',
      cover: 'leaf',
      tags: [],
      min: 1,
      part: 0,
    },
  ],
  loadArticleBody: async () => ['Первый абзац.', 'Второй абзац.'],
}));
const product = (i: string, n: string) => ({
  i,
  n,
  b: 'Марка',
  c: ['cream'],
  t: 1,
  ci: [],
  tr: [],
  img: '',
});
vi.mock('../../services/match/productDb', () => ({
  ALL_CATEGORIES: ['serum', 'cream'],
  loadProductDb: async () => ({
    products: [product('seed:a', 'Крем А'), product('seed:b', 'Крем Б')],
  }),
  getProductDbSync: () => null,
  resetProductDb: vi.fn(),
}));

import { AdminArticlesTab } from './AdminArticlesTab';
import { AdminCatalog } from './AdminCatalog';
import { AdminContent } from './AdminContent';
import { AdminNoticeTab } from './AdminNoticeTab';

const t = (key: string) => key;
const addToast = vi.fn();
const show = (node: React.ReactElement) => render(<MemoryRouter>{node}</MemoryRouter>);

beforeEach(() => {
  db.calls.length = 0;
  db.tables = { articles: [], catalog_overrides: [], app_notice: [] };
  db.writeError = null;
  addToast.mockClear();
  localStorage.clear();
});

describe('статьи', () => {
  const open = async () => {
    show(<AdminArticlesTab refreshKey={0} t={t} addToast={addToast} />);
    fireEvent.click(await screen.findByTestId('admin-article-row'));
    return screen.findByTestId('admin-article-editor');
  };

  it('правка встроенной статьи сохраняется под тем же id', async () => {
    const form = await open();
    fireEvent.change(screen.getByTestId('admin-article-title'), {
      target: { value: 'Новый заголовок' },
    });
    fireEvent.submit(form);
    await waitFor(() => expect(addToast).toHaveBeenCalledWith('admin.articlePublished', 'success'));
    expect(db.calls[0]).toMatchObject({
      table: 'articles',
      op: 'upsert',
      row: {
        id: 'story:one',
        title: 'Новый заголовок',
        body: ['Первый абзац.', 'Второй абзац.'],
        status: 'published',
      },
    });
  });

  it('пустую не опубликовать, черновик сохранить можно', async () => {
    show(<AdminArticlesTab refreshKey={0} t={t} addToast={addToast} />);
    fireEvent.click(await screen.findByTestId('admin-article-new'));
    const publish = screen.getByText('admin.articlePublish').closest('button')!;
    expect(publish.disabled).toBe(true);
    fireEvent.change(screen.getByTestId('admin-article-title'), { target: { value: 'Задумка' } });
    expect(publish.disabled).toBe(true);
    fireEvent.click(screen.getByText('admin.articleDraft'));
    await waitFor(() => expect(db.calls).toHaveLength(1));
    expect(db.calls[0].row).toMatchObject({ status: 'draft', title: 'Задумка' });
    expect((db.calls[0].row as { id: string }).id).toMatch(/^story:a-[a-z0-9]{6,}$/);
  });

  it('скрытие встроенной хранит только её id', async () => {
    await open();
    fireEvent.click(screen.getByText('admin.articleHide'));
    await waitFor(() => expect(db.calls).toHaveLength(1));
    expect(db.calls[0]).toMatchObject({
      op: 'insert',
      row: { id: 'story:one', kind: 'story', status: 'hidden' },
    });
  });

  it('ошибка сервера не выдаётся за успех, написанное остаётся на экране', async () => {
    const form = await open();
    db.writeError = { code: '42501' };
    fireEvent.submit(form);
    await waitFor(() => expect(addToast).toHaveBeenCalledWith('admin.saveFailed', 'error'));
    expect(screen.getByTestId('admin-article-editor')).toBeTruthy();
  });

  it('таблицы нет — список виден, причина названа', async () => {
    db.tables.articles = null;
    show(<AdminArticlesTab refreshKey={0} t={t} addToast={addToast} />);
    expect(await screen.findByTestId('admin-article-row')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('admin.sourceMigration');
  });
});

describe('каталог', () => {
  const row = async (name: string) =>
    (await screen.findByText(name)).closest('[data-testid="admin-catalog-row"]') as HTMLElement;

  it('скрывает средство и возвращает его', async () => {
    show(<AdminCatalog t={t} addToast={addToast} />);
    const eye = () => row('Крем А').then((item) => within(item).getByTitle(/admin\.catalog/));
    fireEvent.click(await eye());
    await waitFor(async () => expect((await eye()).title).toBe('admin.catalogShow'));
    fireEvent.click(await eye());
    await waitFor(() => expect(db.calls).toHaveLength(2));
    expect(db.calls[0]).toMatchObject({
      op: 'upsert',
      row: { product_id: 'seed:a', hidden: true },
    });
    // Правок не осталось — строка удаляется, а не хранится пустой.
    expect(db.calls[1]).toMatchObject({ op: 'delete', id: 'seed:a' });
  });

  it('меняет класс цены, второе нажатие возвращает прежний', async () => {
    show(<AdminCatalog t={t} addToast={addToast} />);
    const lux = () => row('Крем Б').then((item) => within(item).getByText(/tiers\.luxury/));
    fireEvent.click(await lux());
    await waitFor(async () => expect((await lux()).getAttribute('aria-pressed')).toBe('true'));
    fireEvent.click(await lux());
    await waitFor(() => expect(db.calls.map(({ op }) => op)).toEqual(['upsert', 'delete']));
  });

  it('скрытое раньше видно в «Изменённых», хотя в каталоге его уже нет', async () => {
    db.tables.catalog_overrides = [{ product_id: 'seed:gone', hidden: true, price_tier: null }];
    show(<AdminCatalog t={t} addToast={addToast} />);
    await screen.findByText('Крем А');
    fireEvent.click(screen.getByText('admin.catalogFilter.changed'));
    expect(screen.getAllByTestId('admin-catalog-row')).toHaveLength(1);
    expect(screen.getByText('seed:gone')).toBeTruthy();
  });
});

describe('объявление', () => {
  it('включается только с текстом и правильной ссылкой', async () => {
    show(<AdminNoticeTab t={t} addToast={addToast} />);
    const enable = (await screen.findByText('admin.noticeEnable')).closest('button')!;
    const text = screen.getByTestId('admin-notice-textRu');
    const link = screen.getByPlaceholderText('/tops');
    await waitFor(() => expect(enable.disabled).toBe(true));
    fireEvent.change(text, { target: { value: 'Добавили 500 фото' } });
    await waitFor(() => expect(enable.disabled).toBe(false));
    fireEvent.change(link, { target: { value: 'javascript:alert(1)' } });
    expect(enable.disabled).toBe(true);
    fireEvent.change(link, { target: { value: '/match' } });
    fireEvent.click(enable);
    await waitFor(() => expect(addToast).toHaveBeenCalledWith('admin.noticeOn', 'success'));
    expect(db.calls[0]).toMatchObject({
      table: 'app_notice',
      op: 'upsert',
      row: { id: 1, text_ru: 'Добавили 500 фото', link: '/match', active: true },
    });
  });
});

describe('обзор содержимого', () => {
  const number = (id: string) => screen.getByTestId(`admin-stat-${id}`).textContent;

  it('считает каталог, статьи и скрытое', async () => {
    db.tables.articles = [
      { id: 'story:one', kind: 'story', title: '', lead: '', status: 'hidden' },
    ];
    db.tables.catalog_overrides = [{ product_id: 'seed:gone', hidden: true, price_tier: null }];
    show(<AdminContent refreshKey={0} onOpen={() => {}} t={t} />);
    await waitFor(() => expect(number('catalog')).toBe('2'));
    expect(number('articles')).toBe('0');
    expect(number('hidden')).toBe('1');
  });

  it('таблицы нет — прочерк, а не ноль', async () => {
    db.tables.catalog_overrides = null;
    show(<AdminContent refreshKey={0} onOpen={() => {}} t={t} />);
    await waitFor(() => expect(number('catalog')).toBe('2'));
    expect(number('hidden')).toBe('—');
  });
});
