import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import '@testing-library/jest-dom';
import { useAppStore } from '../store';
import { ComparisonScreen } from './ComparisonScreen';

const WAIT = { timeout: 20_000 };
const A = 'seed:to-niacinamide-zinc';
const B = 'seed:cosrx-snail-96';

const Where = () => <output data-testid="where">{useLocation().search}</output>;
const open = (search: string) =>
  render(
    <MemoryRouter initialEntries={[`/compare${search}`]}>
      <ComparisonScreen />
      <Where />
    </MemoryRouter>,
  );

describe('экран сравнения', () => {
  beforeEach(() => {
    localStorage.clear();
    useAppStore.setState({ cosmeticBag: [], historyMeta: [] });
    useAppStore.getState().updateProfile({
      language: 'ru',
      personalized: true,
      skinType: 'oily',
      sensitivity: 'low',
      concerns: ['acne'],
      allergies: [],
      pregnancy: false,
    });
  });

  it('пустой экран предлагает выбрать два средства и ничего не решает', () => {
    open('');
    expect(screen.getByTestId('compare-slot-a')).toBeInTheDocument();
    expect(screen.getByTestId('compare-slot-b')).toBeInTheDocument();
    expect(screen.queryByTestId('comparison-verdict')).toBeNull();
  });

  it('два средства из адреса: вывод с причинами стоит раньше таблицы', async () => {
    open(`?src=match&a=${encodeURIComponent(A)}&b=${encodeURIComponent(B)}`);
    const verdict = await screen.findByTestId('comparison-verdict', {}, WAIT);
    const reasons = within(verdict).queryAllByTestId('comparison-reason');
    expect(reasons.length).toBeLessThanOrEqual(3);
    if (verdict.dataset.outcome === 'winner') expect(reasons.length).toBeGreaterThan(0);

    const rows = screen.getByTestId('comparison-rows');
    expect(verdict.compareDocumentPosition(rows) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Одна короткая таблица, а не четыре экрана текста.
    expect(rows.querySelectorAll('[data-testid^="comparison-row-"]').length).toBeLessThanOrEqual(6);
    expect(screen.getByTestId('comparison-together')).toBeInTheDocument();
  }, 40_000);

  it('средство меняется на месте, адрес помнит выбор', async () => {
    open(`?src=match&a=${encodeURIComponent(A)}`);
    await screen.findByTestId('compare-change-a', {}, WAIT);
    fireEvent.click(screen.getByTestId('compare-slot-b'));
    const picker = await screen.findByTestId('compare-picker');
    fireEvent.change(within(picker).getByTestId('compare-search'), {
      target: { value: 'snail 96' },
    });
    const [option] = await within(picker).findAllByTestId('compare-option', {}, WAIT);
    fireEvent.click(option);
    await waitFor(() => expect(screen.queryByTestId('compare-picker')).toBeNull());
    expect(screen.getByTestId('where').textContent).toMatch(/b=seed/);
    expect(await screen.findByTestId('comparison-verdict', {}, WAIT)).toBeInTheDocument();
  }, 40_000);
});
