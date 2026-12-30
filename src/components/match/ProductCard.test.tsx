/** Карточка целиком на настоящем каталоге и настоящем движке. */
import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getTranslator } from '../../i18n';
import { useAppStore } from '../../store';
import { ensureCosingLoaded } from '../../services/cosingLoader';
import { loadProductDb } from '../../services/match/productDb';
import { toGoalResult } from '../../services/match/query/searchProducts';
import type { MatchProduct } from '../../services/match/types';
import { ProductScreen } from '../../screens/ProductScreen';
import { ProductDetailSheet } from './ProductDetailSheet';

const PEACH = 'seed:anua-peach-70-serum';
const { t } = getTranslator('ru');
const WAIT = { timeout: 20_000 };
let peach: MatchProduct;

const asResult = (product: MatchProduct) =>
  toGoalResult({
    ...{ product, score: 1, relevance: 1, bonus: 0, signals: 0, hits: 0 },
    ...{ matched: [], matchedConcerns: [], matchedTraits: [], originVerified: true },
  });

function Where() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  return (
    <button type="button" data-testid="where" onClick={() => navigate(-1)}>
      {decodeURIComponent(pathname + search)}
    </button>
  );
}

const openPage = (path: string) =>
  render(
    <MemoryRouter initialEntries={['/match', path]} initialIndex={1}>
      <Where />
      <Routes>
        <Route path="/product/:id" element={<ProductScreen />} />
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>,
  );

const setProfile = (patch: Record<string, unknown>) =>
  useAppStore.setState((state) => ({
    profile: {
      ...useAppStore.getInitialState().profile,
      ...patch,
      language: state.profile.language,
    },
  }));

describe('карточка средства', () => {
  beforeAll(async () => {
    await ensureCosingLoaded();
    peach = (await loadProductDb()).products.find((product) => product.i === PEACH)!;
  }, 60_000);
  beforeEach(() => setProfile({}));

  it('аллергик видит и высокий балл состава, и «лучше не брать»', async () => {
    setProfile({ skinType: 'dry', allergies: ['Отдушка'], personalized: true });
    openPage(`/product/${encodeURIComponent(PEACH)}`);
    const fit = await screen.findByTestId('assessment-fit', {}, WAIT);
    expect(fit).toHaveAttribute('data-status', 'avoid');
    expect(fit).toHaveTextContent('Лучше не брать');
    expect(Number(screen.getByTestId('assessment-score').textContent)).toBeGreaterThanOrEqual(8);
    expect(screen.getByTestId('fit-reasons')).toHaveTextContent('Отдушка: ваш аллерген');
    expect(screen.getByTestId('match-sheet-key-actives')).toHaveTextContent('ваш аллерген');

    fireEvent.click(fit);
    const details = await screen.findByTestId('fit-details');
    expect(details).toHaveTextContent('Почему у состава');
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('fit-details')).toBeNull());
  }, 40_000);

  it('замены не содержат аллерген человека', async () => {
    // Тот же человек, что и на макете: сухая чувствительная кожа и аллергия.
    setProfile({
      ...{ skinType: 'dry', sensitivity: 'high' },
      ...{ allergies: ['Отдушка'], personalized: true },
    });
    openPage(`/product/${encodeURIComponent(PEACH)}`);
    const list = await screen.findByTestId('fit-alternatives', {}, WAIT);
    expect(list).toHaveTextContent('Чем заменить');
    const { products } = await loadProductDb();
    const names = within(list)
      .getAllByRole('button')
      .map((button) => products.find(({ n }) => button.textContent!.includes(n))!);
    expect(names.length).toBeGreaterThan(0);
    for (const product of names) expect(product.ci).not.toContain('parfum');
  }, 40_000);

  it('пустой профиль: четыре вопроса, и ответ появляется на месте', async () => {
    openPage(`/product/${encodeURIComponent(PEACH)}`);
    const fit = await screen.findByTestId('assessment-fit', {}, WAIT);
    expect(fit).toHaveTextContent('Пока не знаем');
    fireEvent.click(fit);
    const questions = await screen.findByTestId('fit-questions');
    const save = within(questions).getByTestId('fit-questions-save');
    expect(save).toBeDisabled();
    fireEvent.click(within(questions).getByRole('button', { name: 'Жирная' }));
    const no = (group: string) =>
      fireEvent.click(
        within(within(questions).getByTestId(group)).getByRole('button', { name: 'Нет' }),
      );
    no('fit-ask-second');
    // Без ответа о беременности «да» на ретинол было бы ложным.
    expect(save).toBeDisabled();
    no('fit-ask-pregnancy');
    fireEvent.click(within(questions).getByRole('button', { name: 'Линалоол' }));
    // Пока диалог открыт, из облака приехал профиль с другого телефона.
    act(() => useAppStore.getState().updateProfile({ allergies: ['Ланолин'] }));
    fireEvent.change(within(questions).getByRole('textbox'), {
      target: { value: 'орехи и шерсть' },
    });
    fireEvent.click(save);

    expect(useAppStore.getState().profile).toMatchObject({
      skinType: 'oily',
      // «Шерсть» — это тоже ланолин, но сомнительный повтор лучше потери орехов.
      allergies: ['Ланолин', 'Линалоол', 'орехи', 'шерсть'],
      pregnancy: false,
      personalized: true,
    });
    expect(screen.queryByTestId('fit-questions')).toBeNull();
    // Каталог распознал не всю этикетку, и твёрдого «да» аллергику не обещаем.
    expect(screen.getByTestId('assessment-fit')).toHaveAttribute('data-status', 'caution');
    expect(screen.getByTestId('fit-reasons')).toHaveTextContent('Состав неполный');
  }, 40_000);

  it('каждый предложенный аллерген движок узнаёт по имени', async () => {
    const { evaluateAllergySafety } = await import('../../services/allergenSafety');
    for (const id of ['parfum', 'linalool', 'limonene', 'lanolin', 'propylene glycol'])
      expect(evaluateAllergySafety([id], [t(`fit.allergen.${id}`)]).status, id).toBe('match');
  });

  it('устаревшая ссылка объясняет, что случилось', async () => {
    openPage('/product/no-such-card');
    expect(await screen.findByTestId('product-missing', {}, WAIT)).toHaveTextContent(
      'Средства нет в каталоге',
    );
  });

  it('из карточки поверх списка «назад» с ингредиента возвращает в карточку', async () => {
    render(
      <MemoryRouter initialEntries={['/match']}>
        <Where />
        <Routes>
          <Route
            path="/match"
            element={
              <ProductDetailSheet
                result={asResult(peach)}
                inWishlist={false}
                inBag={false}
                language="ru"
                onToggleWishlist={vi.fn()}
                onAddToBag={vi.fn()}
                onCopyProduct={vi.fn()}
                onClose={vi.fn()}
                t={t}
              />
            }
          />
          <Route path="/product/:id" element={<ProductScreen />} />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>,
    );
    const rows = within(await screen.findByTestId('match-sheet-key-actives')).getAllByRole(
      'button',
    );
    fireEvent.click(rows[0]);
    expect(screen.getByTestId('where')).toHaveTextContent('/ingredient/niacinamide');
    fireEvent.click(screen.getByTestId('where'));
    expect(screen.getByTestId('where')).toHaveTextContent(`/product/${PEACH}`);
    fireEvent.click(screen.getByTestId('where'));
    expect(screen.getByTestId('where')).toHaveTextContent('/match');
  });
});
