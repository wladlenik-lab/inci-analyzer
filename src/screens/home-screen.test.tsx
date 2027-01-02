import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { useAppStore } from '../store';
import { dateKey } from '../services/care/careDay';
import { useCareLog } from '../services/care/careLog';
import type { CosmeticBagItem, ProductType } from '../types';
import { HomeScreen } from './HomeScreen';

const Where = () => {
  const { pathname, search, state } = useLocation();
  return <output data-testid="where">{`${pathname}${search} ${JSON.stringify(state)}`}</output>;
};
const open = () =>
  render(
    <MemoryRouter>
      <HomeScreen />
      <Where />
    </MemoryRouter>,
  );
const where = () => screen.getByTestId('where').textContent;

const item = (id: string, productType: ProductType, timeOfDay: CosmeticBagItem['timeOfDay']) =>
  ({ id, name: id, productType, timeOfDay, ingredients: [], addedAt: '' }) as CosmeticBagItem;

const clipboard = (readText: unknown) =>
  Object.defineProperty(navigator, 'clipboard', { value: { readText }, configurable: true });

describe('HomeScreen', () => {
  beforeEach(() => {
    localStorage.clear();
    useCareLog.getState().clear();
    useAppStore.setState({ cosmeticBag: [], scenarios: [], activeScenarioId: null, toasts: [] });
    useAppStore.getState().updateProfile({ language: 'ru', homeCare: undefined });
  });

  it('сверху поиск и разбор, прежних блоков и второй лупы нет', () => {
    open();
    expect(screen.getByTestId('home-universal-search')).toBeInTheDocument();
    for (const gone of ['Пример разбора', 'Совет дня', 'Хайп vs Состав', 'Недавние разборы'])
      expect(screen.queryByText(gone)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Поиск' })).toBeNull();

    fireEvent.click(screen.getByText('Универсальный анализ'));
    expect(where()).toContain('/input');
    expect(useAppStore.getState().selectedSubcategory?.id).toBe('universal');
  });

  it('«Вставить» сразу отправляет скопированный состав в разбор', async () => {
    clipboard(vi.fn().mockResolvedValue(' Aqua, Glycerin, Niacinamide, Panthenol '));
    open();
    await act(async () => fireEvent.click(screen.getByTestId('home-paste')));
    expect(where()).toBe('/input {"autorun":true}');
    expect(localStorage.getItem('inci-input-draft:universal')).toBe(
      'Aqua, Glycerin, Niacinamide, Panthenol',
    );
  });

  it('чужой текст из буфера в разбор не попадает', async () => {
    clipboard(vi.fn().mockResolvedValue('Привет, как дела, увидимся завтра'));
    open();
    await act(async () => fireEvent.click(screen.getByTestId('home-paste')));
    expect(where()).toBe('/input null');
    expect(localStorage.getItem('inci-input-draft:universal')).toBeNull();
    expect(useAppStore.getState().toasts.at(-1)?.message).toContain('В буфере нет состава');
  });

  it('буфер закрыт — открывает поле и объясняет, что делать', async () => {
    clipboard(vi.fn().mockRejectedValue(new Error('denied')));
    open();
    await act(async () => fireEvent.click(screen.getByTestId('home-paste')));
    expect(where()).toBe('/input null');
    expect(useAppStore.getState().toasts.at(-1)?.message).toContain('вручную');
  });

  it('островок показывает оба времени дня одинаково и отмечает шаг на месте', async () => {
    useAppStore.setState({
      cosmeticBag: [item('gel', 'cleanser', 'both'), item('spf', 'spf', 'am')],
    });
    useCareLog.getState().toggleStep(dateKey(new Date()), 'am', 'gel');
    open();
    const am = await screen.findByTestId('care-island-am');
    const pm = screen.getByTestId('care-island-pm');
    expect(am).toHaveTextContent('1/2');
    expect(pm).toHaveTextContent('0/1');

    fireEvent.click(am);
    const [, spf] = screen.getAllByTestId('care-island-step');
    expect(spf).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(spf);
    expect(spf).toHaveAttribute('aria-pressed', 'true');
    expect(useCareLog.getState().days[dateKey(new Date())].am).toEqual(['gel', 'spf']);
    // Отметить можно не уходя с главной, а в раздел ведёт отдельная кнопка.
    expect(where()).toBe('/ null');
    fireEvent.click(screen.getByTestId('care-island-open'));
    expect(where()).toContain('/cosmeticbag?time=am');
  });

  it('с островка сразу открывается добавление средства', async () => {
    useAppStore.setState({ cosmeticBag: [item('gel', 'cleanser', 'both')] });
    open();
    fireEvent.click(await screen.findByTestId('care-island-add'));
    expect(where()).toContain('/cosmeticbag?add=1');
  });

  it('пустая косметичка зовёт собрать уход', async () => {
    open();
    fireEvent.click(await screen.findByTestId('care-island-empty'));
    expect(where()).toContain('/cosmeticbag');
  });

  it('сворачивается в полоску на том же месте и разворачивается обратно, без плашек', async () => {
    useAppStore.setState({ cosmeticBag: [item('gel', 'cleanser', 'both')] });
    open();
    expect(await screen.findByTestId('care-island')).toHaveAttribute('data-open', 'true');
    fireEvent.click(screen.getByTestId('care-island-toggle'));
    expect(screen.getByTestId('care-island')).toHaveAttribute('data-open', 'false');
    expect(screen.getByTestId('care-strip')).toHaveTextContent('0 из 1');
    expect(useAppStore.getState().profile.homeCare).toBe(false);
    expect(useAppStore.getState().toasts).toEqual([]);

    fireEvent.click(screen.getByTestId('care-island-toggle'));
    expect(screen.getByTestId('care-island')).toHaveAttribute('data-open', 'true');
  });

  it('плитки ведут в сравнение, компоненты, «Что с чем» и отложенное', () => {
    open();
    const tools = within(screen.getByRole('region', { name: 'Под рукой' }));
    fireEvent.click(tools.getByTestId('home-tool-compare'));
    expect(where()).toContain('/compare');
    fireEvent.click(tools.getByTestId('home-tool-glossary'));
    expect(where()).toContain('/search');
    fireEvent.click(tools.getByTestId('home-tool-pairs'));
    expect(where()).toContain('/pairs');
    fireEvent.click(tools.getByTestId('home-tool-wishlist'));
    expect(where()).toContain('/cosmeticbag?tab=wishlist');
  });
});
