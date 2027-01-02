/** Экран компонента: одна карточка вместо десятка справочных блоков. */
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';

const h = vi.hoisted(() => ({ find: vi.fn() }));
vi.mock('../services/ingredientDbService', () => ({ findIngredientByName: h.find }));
vi.mock('../services/cosingLoader', () => ({ ensureCosingLoaded: async () => {} }));
vi.mock('../hooks/useProductsWith', () => ({ useProductsWith: () => [] }));
vi.mock('../hooks/useArticles', () => ({ useArticles: () => ({ articles: [] }) }));

import { useInterest } from '../services/interest/interestStore';
import { useAppStore } from '../store';
import { IngredientDetailScreen } from './IngredientDetailScreen';

const entry = (patch: Partial<IngredientDBEntry>): IngredientDBEntry =>
  ({ name: 'X', aliases: [], category: 'other', functions: [], ...patch }) as IngredientDBEntry;

const open = (name: string) =>
  render(
    <MemoryRouter initialEntries={[`/ingredient/${encodeURIComponent(name)}`]}>
      <Routes>
        <Route path="/ingredient/:name" element={<IngredientDetailScreen />} />
      </Routes>
    </MemoryRouter>,
  );

describe('IngredientDetailScreen', () => {
  beforeEach(() => {
    h.find.mockReset().mockResolvedValue(null);
    useInterest.getState().clear();
    useAppStore.setState((s) => ({ profile: { ...s.profile, language: 'ru' } }));
  });

  it('актив: имя, роль, доза, как работает, зачем и цели', async () => {
    h.find.mockResolvedValue(entry({ name: 'Niacinamide' }));
    open('Niacinamide');
    expect(await screen.findByRole('heading', { name: 'Ниацинамид' })).toBeInTheDocument();
    expect(screen.getByTestId('ingredient-role')).toHaveTextContent('Витамин');
    expect(screen.getByTestId('ingredient-dose')).toHaveTextContent('2-5 %');
    expect(screen.getByRole('heading', { name: 'Как работает' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Зачем в уходе' })).toBeInTheDocument();
    expect(screen.getByTestId('ingredient-goals')).toHaveTextContent('Поры');
    // Мусора из прежней карточки больше нет.
    expect(document.body.textContent).not.toMatch(/Синерги|Комедогенность|COSING|Источник/);
    // Страница учит подбор.
    expect(Object.keys(useInterest.getState().topics)).toEqual(['page|a:niacinamide']);
  });

  it('основа формулы: одна фраза без разделов', async () => {
    h.find.mockResolvedValue(entry({ name: 'Carbomer' }));
    open('Carbomer');
    expect(await screen.findByTestId('ingredient-role')).toHaveTextContent('Загуститель');
    expect(screen.queryByText('Как работает')).toBeNull();
    expect(screen.queryByTestId('ingredient-goals')).toBeNull();
  });

  it('ретинол при беременности — прямой запрет', async () => {
    h.find.mockResolvedValue(entry({ name: 'Retinol', pregnancySafe: false }));
    open('Retinol');
    expect(await screen.findByTestId('ingredient-important')).toHaveTextContent(
      'Во время беременности и кормления не используют',
    );
  });

  it('из реестра, но без карточки: назначение коротко', async () => {
    h.find.mockResolvedValue(entry({ name: 'Passiflora Edulis Seed Oil' }));
    open('Passiflora Edulis Seed Oil');
    expect(await screen.findByTestId('ingredient-role')).toHaveTextContent('Масло');
    expect(screen.getByTestId('ingredient-what').textContent!.length).toBeLessThan(160);
  });

  it('о чём не знаем, о том не сочиняем', async () => {
    open('UnknownMagic');
    expect(await screen.findByText('Ингредиент не найден')).toBeInTheDocument();
  });

  it('сбой сети не выдаёт себя за «не найден»', async () => {
    h.find.mockRejectedValue(new Error('сеть'));
    open('Niacinamide');
    expect(await screen.findByRole('button', { name: 'Ещё раз' })).toBeInTheDocument();
    expect(screen.queryByText('Ингредиент не найден')).toBeNull();
  });
});
