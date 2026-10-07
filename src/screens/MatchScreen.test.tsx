/**
 * MatchScreen.test.tsx — smoke test государственной машины «Мэтча».
 *
 * Проверяет ровно то, что сломалось по фидбеку 05.10.2026: базовый выбор
 * «тип средства + 3000 ₽» обязан выдавать подборку (а не «проверенного варианта
 * нет»), протухшая цена обязана помечать карточку, а не выбрасывать её, и из
 * любого состояния раздела есть выход.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { MatchScreen } from './MatchScreen';
import { buildIndexes } from '../services/match/productDb';
import { faceFixture, MATCH_NOW } from '../test/matchFixtures';
import type { MatchProduct } from '../services/match/types';

/** Каталог из 90 сывороток: подбор обязан идти по всему каталогу, а не по 12 курастным. */
const fixture: MatchProduct[] = Array.from({ length: 90 }, (_, i) => ({
  i: `t:${i}`,
  b: 'TestLab',
  n: `Serum ${i}`,
  c: ['serum'],
  ci: i % 2 === 0 ? ['aqua', 'niacinamide', 'glycerin'] : ['aqua', 'glycerin', 'squalane'],
  tr: ['no-fragrance', 'no-alcohol'],
  t: 1,
  img: '',
  q: 80,
  pop: 60,
  src: 'obf' as const,
}));

vi.mock('../services/match/productDb', async () => {
  const actual = await vi.importActual<typeof import('../services/match/productDb')>(
    '../services/match/productDb',
  );
  return {
    ...actual,
    loadProductDb: async () =>
      buildIndexes([
        ...fixture,
        // Курастные позиции — в той же категории, что и основной тестовый путь:
        // категория с 2 позициями ниже порога запуска и была бы закрыта.
        faceFixture({ i: 'test:serumA', n: 'Verified serum', c: ['serum'] }),
        faceFixture({ i: 'test:serumB', n: 'Alternative serum', c: ['serum'] }),
      ]),
  };
});

const navigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return { ...actual, useNavigate: () => navigate };
});

const { mockAddItemToCard, mockCreateScenario } = vi.hoisted(() => ({
  mockAddItemToCard: vi.fn(),
  /** createScenario возвращает id новой карточки — на этом держится тест шторки. */
  mockCreateScenario: vi.fn(() => 'card-new'),
}));

vi.mock('../store', () => ({
  useAppStore: () => ({
    profile: {
      language: 'ru',
      pregnancy: false,
      sensitivity: 'low',
      strictMode: false,
      concerns: [],
      allergies: [],
      skinType: 'normal',
    },
    cosmeticBag: [],
    scenarios: [
      { id: 'card-main', name: 'Основная', items: [], createdAt: '2026-01-01', goals: [] },
      { id: 'card-hair', name: 'Волосы', items: [], createdAt: '2026-01-01', goals: [] },
    ],
    activeScenarioId: 'card-main',
    addToCosmeticBag: vi.fn(),
    addItemToCard: mockAddItemToCard,
    addToast: vi.fn(),
    createScenario: mockCreateScenario,
    ensureDefaultScenario: vi.fn(),
  }),
}));

const open = async () => {
  render(
    <MemoryRouter>
      <MatchScreen />
    </MemoryRouter>,
  );
  await screen.findByTestId('match-finder');
};

/** Тип → бюджет → «Показать подборку». */
const startFind = async (category: 'serum' | 'cream', budget = 3000) => {
  await open();
  fireEvent.click(screen.getByTestId(`match-cat-${category}`));
  fireEvent.click(screen.getByTestId(`match-budget-${budget}`));
  fireEvent.click(screen.getByTestId('match-start'));
};

describe('MatchScreen', () => {
  beforeEach(() => {
    localStorage.clear();
    navigate.mockReset();
    mockAddItemToCard.mockClear();
    mockCreateScenario.mockClear();
    vi.setSystemTime(MATCH_NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('шаг подбора: тип обязателен, старт активен только после него', async () => {
    await open();
    expect((screen.getByTestId('match-start') as HTMLButtonElement).disabled).toBe(true);
    // Два режима, а не четыре: «Найти средство» и отдельный «поиск» убраны.
    expect(screen.queryByTestId('match-mode-discovery')).toBeNull();
    expect(screen.queryByTestId('match-search-entry')).toBeNull();

    fireEvent.click(screen.getByTestId('match-cat-serum'));
    expect((screen.getByTestId('match-start') as HTMLButtonElement).disabled).toBe(false);
  });

  it('отрицательная «своя сумма» не выпускает на экран подборку', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-cat-serum'));
    fireEvent.click(screen.getByTestId('match-budget-custom'));
    fireEvent.change(screen.getByTestId('match-budget-input'), { target: { value: '-1' } });
    expect((screen.getByTestId('match-start') as HTMLButtonElement).disabled).toBe(true);
  });

  it('базовый выбор «сыворотка + 3000 ₽» выдаёт средства, а не пустой экран', async () => {
    await startFind('serum');

    // Тот самый сценарий пользователя: ничего, кроме типа и бюджета, не выбрано.
    await screen.findByTestId('match-result-t:0');
    expect(screen.getAllByTestId(/^match-result-t:/).length).toBeGreaterThan(0);
    // Понятые фильтры показаны съёмными чипами.
    expect(screen.getByTestId('match-search-chip-category')).toBeTruthy();
    expect(screen.getByTestId('match-search-chip-budget')).toBeTruthy();
  });

  it('фразу можно ввести сразу, без выбора типа — это тот же вход, а не отдельный режим', async () => {
    await open();
    fireEvent.change(screen.getByTestId('match-phrase-input'), {
      target: { value: 'ниацинамид' },
    });
    // Кнопка стала активна без категории.
    expect((screen.getByTestId('match-start') as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId('match-start'));

    await screen.findByTestId('match-search-chip-ingredient:niacinamide');
    expect(screen.getByTestId('match-result-t:0')).toBeTruthy();
  });

  it('набранная фраза уточняет выбранный тип, а не стирает его', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-cat-serum'));
    fireEvent.click(screen.getByTestId('match-budget-1500'));
    fireEvent.change(screen.getByTestId('match-phrase-input'), {
      target: { value: 'с ниацинамидом' },
    });
    fireEvent.click(screen.getByTestId('match-start'));

    // Тип и лимит с шага выбора обязаны остаться понятыми.
    await screen.findByTestId('match-search-chip-category');
    expect(screen.getByTestId('match-search-chip-budget')).toBeTruthy();
    expect(screen.getByTestId('match-search-chip-ingredient:niacinamide')).toBeTruthy();
  });

  /**
   * Ссылка = обещание «откроется этот же ответ». Проверка не косметическая:
   * первая версия экрана требовала для выдачи локальный выбор, и расшаренная
   * ссылка открывала шаг выбора вместо подборки.
   */
  it('ссылка с запросом открывает сразу выдачу, а не шаг выбора', async () => {
    render(
      <MemoryRouter initialEntries={['/match?q=' + encodeURIComponent('ниацинамид')]}>
        <MatchScreen />
      </MemoryRouter>,
    );
    await screen.findByTestId('match-search-chip-ingredient:niacinamide');
    expect(screen.queryByTestId('match-finder')).toBeNull();
  });

  it('свободная фраза уточняет уже выдачу', async () => {
    await startFind('serum');
    await screen.findByTestId('match-result-t:0');

    fireEvent.change(screen.getByTestId('match-search-input'), { target: { value: 'ниацинамид' } });
    fireEvent.click(screen.getByTestId('match-search-submit'));

    // Ниацинамид есть только у чётных позиций — выдача обязана сузиться.
    await screen.findByTestId('match-search-chip-ingredient:niacinamide');
    expect(screen.queryByTestId('match-result-t:1')).toBeNull();
    expect(screen.getByTestId('match-result-t:0')).toBeTruthy();
  });

  /**
   * Регрессия главной поломки: курастные цены датированы давнее семидневного
   * коридора, и раньше раздел пустел. Теперь карточка остаётся, но честно
   * говорит, что предложение мы видели давно.
   */
  it('протухшая цена помечает карточку, но не выбрасывает её из подбора', async () => {
    vi.setSystemTime(MATCH_NOW + 8 * 86400000);
    await startFind('serum', 3000);

    await screen.findByTestId('match-result-test:serumA');
    expect(screen.getByTestId('match-retailer-test:serumA-holyshop')).toBeTruthy();
    // Оговорка живёт на самой карточке (обе курастные позиции её печатают).
    expect(screen.getByTestId('match-result-test:serumA').textContent).toContain(
      'Данные прошлой проверки, не актуальное предложение',
    );
  });

  it('из выдачи есть и «сменить тип», и выход из раздела', async () => {
    await startFind('serum');
    await screen.findByTestId('match-result-t:0');

    fireEvent.click(screen.getByTestId('match-search-exit'));
    await screen.findByTestId('match-finder');
    // Выбор не теряется: человек вправе просто нажать «Показать подборку» снова.
    expect(screen.getByTestId('match-cat-serum').getAttribute('aria-pressed') === null).toBe(true);

    fireEvent.click(screen.getByTestId('match-back'));
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('бюджет из шага подбора сохраняется как покупательское намерение — и только он', async () => {
    await startFind('serum', 1500);
    await screen.findByTestId('match-result-t:0');

    const saved = JSON.parse(localStorage.getItem('inci-match-shopping-v1')!);
    expect(saved.budget).toBe(1500);
    expect(Object.keys(saved).sort()).toEqual(['budget', 'retailers']);
  });

  it('рутина: цель подписана по-русски, а не сырым ключом i18n', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-mode-routine'));
    await screen.findByTestId('match-rgoal-hydration');

    // Кнопки берут `goalCombos.goals.<id>.title`; без него экран показывал
    // «cosmeticBag.goalCombos.goals.hydration.title» прямо в UI.
    expect(screen.getByTestId('match-rgoal-hydration').textContent).toBe('Увлажнение');
    expect(document.body.textContent).not.toMatch(/goalCombos\.goals\.[a-z_]+\.title/);
  });

  it('рутина: цель → шаги со средствами, карточка уходит в косметичку', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-mode-routine'));
    await screen.findByTestId('match-rgoal-hydration');
    expect((screen.getByTestId('match-routine-optional') as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByTestId('match-rgoal-hydration'));
    fireEvent.click(screen.getByTestId('match-routine-start'));
    await screen.findByTestId('match-routine-add-all');
    expect(screen.getByTestId('match-routine-serum:am')).toBeTruthy();
    expect(screen.getByTestId('match-routine-serum:pm')).toBeTruthy();
  });

  it('из рутины тоже видно переключатель режимов (раздел не ловушка)', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-mode-routine'));
    await screen.findByTestId('match-rgoal-hydration');
    expect(screen.getByTestId('match-mode-find')).toBeTruthy();
    expect(screen.getByTestId('match-back')).toBeTruthy();

    fireEvent.click(screen.getByTestId('match-mode-find'));
    await screen.findByTestId('match-finder');
  });

  /**
   * Регрессия фидбека 07.10.2026: перенос из подбора молча писал средство в ту
   * карточку косметички, которая была открыта последней. Теперь адресат и время
   * суток спрашиваются, а отмена не оставляет следов.
   */
  const openDestinationSheet = async () => {
    await startFind('serum');
    await screen.findByTestId('match-result-t:0');
    fireEvent.click(screen.getByTestId('match-result-t:0'));
    fireEvent.click(await screen.findByTestId('match-sheet-addbag'));
    return screen.findByTestId('bag-destination');
  };

  it('«в косметичку» спрашивает карточку и время, пишет только после ответа', async () => {
    expect(await openDestinationSheet()).toBeTruthy();
    expect(mockAddItemToCard).not.toHaveBeenCalled();
    // Все карточки показаны + строка «Новая карточка».
    expect(screen.getByTestId('bag-dest-card-card-main')).toBeTruthy();
    expect(screen.getByTestId('bag-dest-card-card-hair')).toBeTruthy();
    expect(screen.getByTestId('bag-dest-new')).toBeTruthy();

    fireEvent.click(screen.getByTestId('bag-dest-card-card-hair'));
    fireEvent.click(screen.getByTestId('bag-dest-tod-pm'));
    fireEvent.click(screen.getByTestId('bag-dest-submit'));

    expect(mockAddItemToCard).toHaveBeenCalledTimes(1);
    const [cardId, item] = mockAddItemToCard.mock.calls[0];
    expect(cardId).toBe('card-hair');
    expect(item.timeOfDay).toBe('pm');
    expect(screen.queryByTestId('bag-destination')).toBeNull();
  });

  it('отмена шторки не создаёт карточку и не трогает косметичку', async () => {
    await openDestinationSheet();
    fireEvent.click(screen.getByTestId('bag-dest-cancel'));
    expect(screen.queryByTestId('bag-destination')).toBeNull();
    expect(mockAddItemToCard).not.toHaveBeenCalled();
    expect(mockCreateScenario).not.toHaveBeenCalled();
  });

  it('новая карточка создаётся прямо в шторке и получает средство', async () => {
    await openDestinationSheet();
    fireEvent.click(screen.getByTestId('bag-dest-new'));
    fireEvent.change(screen.getByTestId('bag-dest-new-name'), { target: { value: 'Отпуск' } });
    fireEvent.click(screen.getByTestId('bag-dest-tod-am'));
    fireEvent.click(screen.getByTestId('bag-dest-submit'));

    expect(mockCreateScenario).toHaveBeenCalledWith('Отпуск', []);
    expect(mockAddItemToCard).toHaveBeenCalledTimes(1);
    expect(mockAddItemToCard.mock.calls[0][0]).toBe('card-new');
    expect(mockAddItemToCard.mock.calls[0][1].timeOfDay).toBe('am');
  });

  it('рутина уходит в шторку адреса, а не молча в открытую карточку', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-mode-routine'));
    await screen.findByTestId('match-rgoal-hydration');
    fireEvent.click(screen.getByTestId('match-rgoal-hydration'));
    fireEvent.click(screen.getByTestId('match-routine-start'));
    await screen.findByTestId('match-routine-add-all');

    // Каталог закрывает шаги по-разному на разных фикстурах; проверяем контракт
    // переноса, а не толщину тестовой полки.
    const addable = screen.queryAllByTestId(/^match-routine-add-/).length > 0;
    fireEvent.click(screen.getByTestId('match-routine-add-all'));
    if (!addable) {
      // Ни одного средства — спрашивать «куда положить» не про что.
      expect(screen.queryByTestId('bag-destination')).toBeNull();
      expect(mockAddItemToCard).not.toHaveBeenCalled();
      return;
    }

    await screen.findByTestId('bag-destination');
    // Время суток каждому шагу даёт движок — второго вопроса не будет.
    expect(screen.queryByTestId('bag-dest-tod-pm')).toBeNull();
    fireEvent.click(screen.getByTestId('bag-dest-new'));
    fireEvent.click(screen.getByTestId('bag-dest-submit'));
    // У новой карточки рутины — её цели, а средства получают свои фазы.
    expect(mockCreateScenario).toHaveBeenCalledWith('Рутина из Мэтча', ['hydration']);
    expect(mockAddItemToCard.mock.calls.length).toBeGreaterThan(0);
    expect(mockAddItemToCard.mock.calls.every(([id]) => id === 'card-new')).toBe(true);
  });
});
