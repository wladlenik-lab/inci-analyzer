/** «Компоненты»: справочник по целям и группам плюс поиск по всему. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import type { MatchProduct } from '../services/match/types';

const h = vi.hoisted(() => ({ fuzzy: vi.fn(), db: vi.fn() }));
vi.mock('../services/ingredientDbService', () => ({ searchIngredientFuzzy: h.fuzzy }));
vi.mock('../services/match/productDb', async (original) => ({
  ...(await original<typeof import('../services/match/productDb')>()),
  loadProductDb: h.db,
}));

import { useAppStore } from '../store';
import { SearchScreen } from './SearchScreen';

const product = (i: string, b: string, n: string): MatchProduct => ({
  i,
  b,
  n,
  c: ['cleanser'],
  ci: ['aqua'],
  tr: [],
  t: 1,
  img: '',
  q: 90,
  pop: 50,
  src: 'obf',
});

const Where = () => (
  <output data-testid="where">{decodeURIComponent(useLocation().pathname)}</output>
);
const open = (path = '/search', state?: object) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/search', search: path.split('?')[1], state }]}>
      <Where />
      <Routes>
        <Route path="/search" element={<SearchScreen />} />
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>,
  );

describe('SearchScreen', () => {
  beforeEach(() => {
    h.fuzzy.mockReset().mockResolvedValue([]);
    h.db.mockReset().mockResolvedValue({ products: [] });
    useAppStore.setState((s) => ({
      profile: { ...s.profile, language: 'ru', concerns: ['pigmentation'] },
    }));
  });

  it('без запроса: компонент дня, цели и группы; своя цель первая', async () => {
    open();
    expect(await screen.findByTestId('component-of-day')).toBeInTheDocument();
    const goals = screen.getAllByTestId(/^components-goal-/);
    expect(goals[0]).toHaveAttribute('data-testid', 'components-goal-pigment');
    expect(goals[0]).toHaveTextContent('Ваша цель');
    expect(goals).toHaveLength(6);
    fireEvent.click(screen.getByTestId('components-more-goals'));
    expect(screen.getAllByTestId(/^components-goal-/)).toHaveLength(18);
    expect(screen.getByTestId('components-rail-acid')).toBeInTheDocument();
  });

  it('цель открывает список, крестик возвращает обратно', async () => {
    open();
    fireEvent.click(await screen.findByTestId('components-goal-pigment'));
    const list = await screen.findByTestId('components-list');
    expect(within(list).getByText('Альфа-арбутин')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('components-reset'));
    expect(await screen.findByTestId('component-of-day')).toBeInTheDocument();
  });

  it('поиск: сначала наши карточки, за ними реестр без повторов', async () => {
    h.fuzzy.mockResolvedValue([
      { name: 'NIACINAMIDE', aliases: [], category: 'other' },
      { name: 'Niacinamide Ascorbate', aliases: [], category: 'other' },
    ]);
    open();
    fireEvent.change(screen.getByTestId('components-search'), { target: { value: 'niacinam' } });
    await screen.findByText('Niacinamide Ascorbate');
    const lines = screen.getAllByTestId('ingredient-line');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveTextContent('Ниацинамид');
    fireEvent.click(lines[0]);
    expect(screen.getByTestId('where')).toHaveTextContent('/ingredient/niacinamide');
  });

  it('марка из адреса находит и марку, и средства', async () => {
    h.db.mockResolvedValue({
      products: [product('a', 'CeraVe', 'Hydrating Cleanser'), product('b', 'CeraVe', 'Foam')],
    });
    open('/search?q=cerave');
    expect(await screen.findByTestId('search-brands-section')).toHaveTextContent('CeraVe');
    fireEvent.click(within(screen.getByTestId('search-products-section')).getByText('Foam'));
    expect(screen.getByTestId('where')).toHaveTextContent('/product/b');
  });

  it('пока каталог грузится, «ничего не найдено» не говорим', async () => {
    let loaded: (db: object) => void = () => {};
    h.db.mockReturnValue(new Promise((resolve) => (loaded = resolve)));
    open('/search?q=cerave');
    await waitFor(() => expect(h.fuzzy).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByTestId('search-empty')).not.toBeInTheDocument();
    await act(async () => loaded({ products: [product('a', 'CeraVe', 'Foam')] }));
    expect(screen.getByTestId('search-products-section')).toHaveTextContent('Foam');
  });

  it('каталог не загрузился — ответ всё равно есть', async () => {
    h.db.mockRejectedValue(new Error('offline'));
    open('/search?q=экскаватор');
    expect(await screen.findByTestId('search-empty')).toBeInTheDocument();
  });

  it('список открывается с начала, «назад» возвращает в раздел на то же место', async () => {
    open();
    await screen.findByTestId('component-of-day');
    const scroller = screen.getByTestId('components-screen');
    scroller.scrollTop = 900;
    fireEvent.scroll(scroller);
    fireEvent.click(screen.getByTestId('components-all-acid'));
    expect(await screen.findByTestId('components-list')).toBeInTheDocument();
    expect(scroller.scrollTop).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Назад' }));
    expect(await screen.findByTestId('component-of-day')).toBeInTheDocument();
    expect(scroller.scrollTop).toBe(900);
  });

  it('запрос из проверки косметички ищется сразу, пустой ответ говорит об этом', async () => {
    open('/search', { query: 'экскаватор' });
    expect(await screen.findByTestId('search-empty')).toBeInTheDocument();
    expect(screen.getByTestId('components-search')).toHaveValue('экскаватор');
  });
});
