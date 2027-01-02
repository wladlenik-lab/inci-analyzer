import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import '@testing-library/jest-dom';
import { useFavoriteActives } from '../services/ingredients/favoriteActives';
import { useAppStore } from '../store';
import { PairsScreen } from './PairsScreen';

const WAIT = { timeout: 20_000 };
const Where = () => <output data-testid="where">{decodeURIComponent(useLocation().search)}</output>;
const open = (search = '') =>
  render(
    <MemoryRouter initialEntries={[`/pairs${search}`]}>
      <PairsScreen />
      <Where />
    </MemoryRouter>,
  );

describe('«Что с чем»', () => {
  beforeEach(() => {
    useFavoriteActives.getState().clear();
    useAppStore.getState().updateProfile({ language: 'ru' });
  });

  it('два нажатия дают ответ, и он остаётся в адресе', async () => {
    open();
    const options = await screen.findAllByTestId('pairs-option', {}, WAIT);
    const by = (name: RegExp) => options.find((one) => name.test(one.textContent ?? ''))!;
    fireEvent.click(by(/^Ретинол$/));
    expect(screen.queryByTestId('pairs-answer')).toBeNull();
    fireEvent.click(by(/^Гликолевая кислота$/));
    expect(screen.getByTestId('pairs-answer')).toHaveAttribute('data-verdict', 'apart');
    expect(screen.getByTestId('pairs-split')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('a=retinol');
  }, 30_000);

  it('готовую пару открывает по ссылке и подсказывает порядок', async () => {
    open('?a=retinol&b=niacinamide');
    expect(await screen.findByTestId('pairs-answer', {}, WAIT)).toHaveAttribute(
      'data-verdict',
      'boost',
    );
    expect(screen.getByTestId('pairs-order')).toHaveTextContent(/Ниацинамид.*Ретинол/);
  }, 30_000);

  it('избранные активы стоят первыми', async () => {
    useFavoriteActives.setState({ list: [{ id: 'squalane', names: ['squalane'], addedAt: 1 }] });
    open();
    const [first] = await screen.findAllByTestId('pairs-option', {}, WAIT);
    expect(first).toHaveTextContent('Сквалан');
  }, 30_000);
});
