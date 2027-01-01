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

  it('островок показывает шаги дня и сделанное, нажатие открывает нужное время', async () => {
    useAppStore.setState({
      cosmeticBag: [item('gel', 'cleanser', 'both'), item('spf', 'spf', 'am')],
    });
    useCareLog.getState().toggleStep(dateKey(new Date()), 'am', 'gel');
    open();
    const am = await screen.findByTestId('care-island-am');
    expect(am).toHaveTextContent('1 из 2 сделано');
    expect(screen.getByTestId('care-island-pm')).toHaveTextContent('1 шаг');
    fireEvent.click(am);
    expect(where()).toContain('/cosmeticbag?time=am');
  });

  it('пустая косметичка зовёт собрать уход', async () => {
    open();
    fireEvent.click(await screen.findByTestId('care-island-empty'));
    expect(where()).toContain('/cosmeticbag');
  });

  it('убранный островок сворачивается в значок, и его можно вернуть', async () => {
    open();
    expect(screen.queryByTestId('home-care-shortcut')).toBeNull();
    fireEvent.click(await screen.findByTestId('care-island-hide'));
    expect(screen.queryByTestId('care-island')).toBeNull();
    expect(useAppStore.getState().profile.homeCare).toBe(false);

    act(() => useAppStore.getState().toasts.at(-1)?.action?.onClick());
    expect(await screen.findByTestId('care-island')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('care-island-hide'));
    fireEvent.click(screen.getByTestId('home-care-shortcut'));
    expect(where()).toContain('/cosmeticbag');
  });

  it('плитки ведут в сравнение, компоненты, советы и отложенное', () => {
    open();
    const tools = within(screen.getByRole('region', { name: 'Под рукой' }));
    fireEvent.click(tools.getByTestId('home-tool-compare'));
    expect(where()).toContain('/compare');
    fireEvent.click(tools.getByTestId('home-tool-glossary'));
    expect(where()).toContain('/search');
    fireEvent.click(tools.getByTestId('home-tool-advice'));
    expect(where()).toBe('/profile {"advice":true}');
    fireEvent.click(tools.getByTestId('home-tool-wishlist'));
    expect(where()).toContain('/cosmeticbag?tab=wishlist');
  });
});
