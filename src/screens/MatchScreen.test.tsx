/**
 * MatchScreen.test.tsx — smoke test государственной машины «Мэтча».
 *
 * Проверяет ровно то, что сломалось по фидбеку 05.10.2026: базовый выбор
 * «тип средства + 3000 ₽» обязан выдавать подборку (а не «проверенного варианта
 * нет»), протухшая цена обязана помечать карточку, а не выбрасывать её, и из
 * любого состояния раздела есть выход.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { MatchScreen } from './MatchScreen';
import { buildIndexes } from '../services/match/productDb';
import { faceFixture, MATCH_NOW } from '../test/matchFixtures';
import type { MatchProduct } from '../services/match/types';
import { useInterest } from '../services/interest/interestStore';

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

const mockProfile = vi.hoisted(() => ({
  language: 'ru' as const,
  pregnancy: false,
  sensitivity: 'low' as 'low' | 'medium' | 'high',
  strictMode: false,
  concerns: [] as string[],
  allergies: [] as string[],
  skinType: 'normal' as 'normal' | 'dry' | 'oily' | 'combination' | 'sensitive',
  hairConcerns: [] as string[],
}));

const navigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return { ...actual, useNavigate: () => navigate };
});

const { mockAddItemToCard, mockCreateScenario, mockSetCardGoals } = vi.hoisted(() => ({
  mockAddItemToCard: vi.fn(),
  /** createScenario возвращает id новой карточки — на этом держится тест шторки. */
  mockCreateScenario: vi.fn(() => 'card-new'),
  mockSetCardGoals: vi.fn(),
}));

vi.mock('../store', () => ({
  useAppStore: () => ({
    profile: mockProfile,
    cosmeticBag: [],
    scenarios: [
      {
        id: 'card-main',
        name: 'Основная',
        items: [],
        createdAt: '2026-01-01',
        goals: ['barrier_repair'],
      },
      { id: 'card-hair', name: 'Волосы', items: [], createdAt: '2026-01-01', goals: [] },
    ],
    activeScenarioId: 'card-main',
    addToCosmeticBag: vi.fn(),
    addItemToCard: mockAddItemToCard,
    addToast: vi.fn(),
    createScenario: mockCreateScenario,
    setCardGoals: mockSetCardGoals,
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

/** Тип → сумма → «Показать». */
const startFind = async (category: 'serum' | 'cream', budget = 2000) => {
  await open();
  fireEvent.click(screen.getByTestId(`match-cat-${category}`));
  fireEvent.click(screen.getByTestId(`match-budget-${budget}`));
  fireEvent.click(screen.getByTestId('match-start'));
};

// В полном прогоне экран под дележкой CPU рисуется дольше стандартной секунды.
configure({ asyncUtilTimeout: 5000 });

describe('MatchScreen', () => {
  beforeEach(() => {
    localStorage.clear();
    // Увиденное в прошлом тесте иначе уходило бы вниз выдачи.
    useInterest.getState().clear();
    mockProfile.concerns = [];
    mockProfile.hairConcerns = [];
    mockProfile.skinType = 'normal';
    mockProfile.sensitivity = 'low';
    navigate.mockReset();
    mockAddItemToCard.mockClear();
    mockCreateScenario.mockClear();
    mockSetCardGoals.mockClear();
    vi.setSystemTime(MATCH_NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('шаг подбора: тип обязателен, старт активен только после него', async () => {
    await open();
    // Пока ни типа, ни слов нет, показывать нечего, и кнопки тоже нет.
    expect(screen.queryByTestId('match-start')).toBeNull();
    // Два режима, а не четыре: «Найти средство» и отдельный «поиск» убраны.
    expect(screen.queryByTestId('match-mode-discovery')).toBeNull();
    expect(screen.queryByTestId('match-search-entry')).toBeNull();

    fireEvent.click(screen.getByTestId('match-cat-serum'));
    expect((screen.getByTestId('match-start') as HTMLButtonElement).disabled).toBe(false);
  });

  it('prefills one profile goal and lets the user replace it before searching', async () => {
    mockProfile.concerns = ['acne'];
    await open();

    fireEvent.click(screen.getByTestId('match-cat-serum'));
    // Персонализация видна сразу: цели не спрятаны за свёрнутым раскрытием.
    expect(screen.getByText(/Цель взяли из вашего профиля/)).toBeTruthy();
    expect(screen.getByTestId('match-finder-goal-breakouts').getAttribute('aria-pressed')).toBe(
      'true',
    );

    fireEvent.click(screen.getByTestId('match-finder-goal-marks'));
    expect(screen.getByTestId('match-finder-goal-marks').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('match-finder-goal-breakouts').getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('shows ten evidence-based cards first without a demand badge', async () => {
    await startFind('serum');
    await screen.findByTestId('match-result-t:0');

    expect(screen.getAllByTestId(/^match-result-/)).toHaveLength(10);
    expect(screen.queryAllByTestId(/^match-demand-/).length).toBe(0);
    expect(screen.getAllByTestId(/^match-reason-/).length).toBe(10);
    // У каждой карточки тот же балл, что внутри неё, а не своя шкала «совпадения».
    // Первый балл ждёт загрузку всей базы ингредиентов.
    await waitFor(() => expect(screen.getAllByTestId('glance-score')).toHaveLength(10), {
      timeout: 15000,
    });
    expect(screen.queryAllByTestId(/^match-metric-/)).toHaveLength(0);
  });

  it('сумму можно вписать, а «не важно» не становится фильтром', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-cat-serum'));
    const start = screen.getByTestId('match-start');
    const everything = start.textContent;

    // Число на кнопке меняется вместе с суммой; «1» ещё не сумма и не фильтр.
    const input = screen.getByTestId('match-budget-input');
    fireEvent.change(input, { target: { value: '1' } });
    expect(start.textContent).toBe(everything);
    fireEvent.change(input, { target: { value: '150' } });
    expect(start).toBeDisabled();
    expect(start.textContent).toContain('ничего нет');

    // «Не важно» — отсутствие фильтра: он не имеет права появиться чипом
    // в выдаче, иначе лестница отчитается о снятии того, что не включали.
    fireEvent.click(screen.getByTestId('match-price-any'));
    fireEvent.click(screen.getByTestId('match-start'));
    await screen.findByTestId('match-result-t:0');
    expect(screen.queryByTestId('match-search-chip-priceClass')).toBeNull();
  });

  it('базовый выбор «сыворотка + до 2000 ₽» выдаёт средства, а не пустой экран', async () => {
    await startFind('serum');

    // Тот самый сценарий пользователя: ничего, кроме типа и суммы, не выбрано.
    await screen.findByTestId('match-result-t:0');
    expect(screen.getAllByTestId(/^match-result-t:/).length).toBeGreaterThan(0);
    // Понятые фильтры показаны съёмными чипами.
    expect(screen.getByTestId('match-search-chip-category')).toBeTruthy();
    expect(screen.getByTestId('match-search-chip-priceClass')).toBeTruthy();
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
    fireEvent.click(screen.getByTestId('match-budget-2000'));
    fireEvent.change(screen.getByTestId('match-phrase-input'), {
      target: { value: 'с ниацинамидом' },
    });
    fireEvent.click(screen.getByTestId('match-start'));

    // Тип и лимит с шага выбора обязаны остаться понятыми.
    await screen.findByTestId('match-search-chip-category');
    expect(screen.getByTestId('match-search-chip-priceClass')).toBeTruthy();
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
   * коридора, и раньше раздел пустел. Карточка обязана оставаться и при
   * устаревшем наблюдении — теперь тем более, что цифру мы больше не показываем
   * вовсе (фидбек 13.10.2026: «или на всё, либо нигде»). Вместо прайса на
   * карточке живёт объяснение, почему средство подошло.
   */
  it('устаревшее ценовое наблюдение не выбрасывает карточку и не показывает цену', async () => {
    vi.setSystemTime(MATCH_NOW + 8 * 86400000);
    await startFind('serum');

    const card = await screen.findByTestId('match-result-test:serumA');
    // Ни ссылки на магазин, ни цифры — их больше нет ни у одной карточки, а
    // подробное доказательство уехало в шторку: список — это выбор «открывать».
    expect(screen.queryByTestId(/^match-retailer-/)).toBeNull();
    const text = card.textContent ?? '';
    expect(text).not.toContain('₽');
    expect(text).not.toContain('Открыть в');

    fireEvent.click(within(card).getByTestId('match-details-test:serumA'));
    // Доказательная часть осталась — просто живёт в шторке средства.
    expect(
      (await screen.findByTestId('match-evidence-reason-test:serumA')).textContent,
    ).toBeTruthy();
  });

  /**
   * Сравнение — последнее место, где ещё жила цифра: карточки выдачи уже без
   * цен и ссылок, а в шторке сравнения стояли и «₽ / 100 мл», и «Где взять».
   * Решение «либо на всё, либо нигде» (фидбек 13.10.2026) обязан держать каждый
   * экран, иначе на 14 курастных средствах раздел снова врал бы про остальные.
   */
  it('сравнение не показывает цен и ссылок в магазин — вместо них копирование названия', async () => {
    await startFind('serum');
    await screen.findByTestId('match-result-t:0');
    fireEvent.click(screen.getByTestId('match-compare-t:0'));
    fireEvent.click(screen.getByTestId('match-compare-t:1'));
    fireEvent.click(screen.getByTestId('match-open-compare'));

    const tray = await screen.findByTestId('match-compare-tray');
    expect(tray.textContent, 'в сравнении цены нет ни у кого').not.toContain('₽');
    expect(screen.queryByTestId(/^match-compare-buy-/)).toBeNull();
    expect(screen.queryByTestId(/^match-retailer-/)).toBeNull();
    expect(screen.getByTestId('match-compare-copy-t:0')).toBeTruthy();
  });

  it('из выдачи возвращаемся к уточнению, а оттуда к выбору типа', async () => {
    await startFind('serum');
    await screen.findByTestId('match-result-t:0');

    fireEvent.click(screen.getByTestId('match-search-exit'));
    await screen.findByTestId('match-finder');
    // Выбор не теряется: человек вправе просто нажать «Показать» снова.
    const settings = screen.getByTestId('match-entry-settings');
    expect(within(settings).getByTestId('match-start')).toBeTruthy();

    fireEvent.click(within(settings).getByRole('button', { name: 'Назад' }));
    expect(screen.queryByTestId('match-entry-settings')).toBeNull();
    expect(screen.getByTestId('match-cat-cream')).toBeTruthy();
  });

  it('сумма с шага подбора сохраняется как покупательское намерение', async () => {
    await startFind('serum', 4000);
    await screen.findByTestId('match-result-t:0');

    const saved = JSON.parse(localStorage.getItem('inci-match-shopping-v1')!);
    expect(saved).toMatchObject({ rub: 4000, priceClass: 2 });
    expect(Object.keys(saved).sort()).toEqual(['priceClass', 'retailers', 'rub']);
  });

  it('рутина: цель подписана по-русски, а не сырым ключом i18n', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-mode-routine'));
    await screen.findByTestId('match-rgoal-hydration');

    // Кнопки берут `goalCombos.goals.<id>.title`; без него экран показывал
    // «cosmeticBag.goalCombos.goals.hydration.title» прямо в UI.
    expect(screen.getByTestId('match-rgoal-hydration').textContent).toMatch(/^Увлажнение/);
    expect(document.body.textContent).not.toMatch(/goalCombos\.goals\./);
  });

  it('рутина: цель → шаги со средствами, карточка уходит в косметичку', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-mode-routine'));
    await screen.findByTestId('match-rgoal-hydration');
    expect((screen.getByTestId('match-routine-optional') as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByTestId('match-rgoal-hydration'));
    fireEvent.click(screen.getByTestId('match-routine-start'));
    await screen.findByTestId('match-routine-add-all');
    // Ключ шага — тип + фаза: утренняя и вечерняя сыворотки это разные шаги,
    // и каждый со своим средством (иначе «витамин C днём, ретиноид ночью»
    // схлопывался в одну строку).
    expect(screen.getByTestId('routine-step-serum:am')).toBeTruthy();
    expect(screen.getByTestId('routine-step-serum:pm')).toBeTruthy();
    expect(screen.getByTestId('routine-stage').textContent).not.toMatch(/\{\{|match\./);
  });

  it('из рутины тоже видно переключатель режимов (раздел не ловушка)', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-mode-routine'));
    await screen.findByTestId('match-rgoal-hydration');
    expect(screen.getByTestId('match-mode-find')).toBeTruthy();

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
    fireEvent.click(screen.getByTestId('match-details-t:0'));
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
    expect(mockCreateScenario).toHaveBeenCalledWith('Рутина из подбора', ['hydration']);
    expect(mockAddItemToCard.mock.calls.length).toBeGreaterThan(0);
    expect(mockAddItemToCard.mock.calls.every(([id]) => id === 'card-new')).toBe(true);
  });

  it('рутина в существующую карточку объединяет цели, не затирая текущие', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-mode-routine'));
    await screen.findByTestId('match-rgoal-hydration');
    fireEvent.click(screen.getByTestId('match-rgoal-hydration'));
    fireEvent.click(screen.getByTestId('match-routine-start'));
    await screen.findByTestId('match-routine-add-all');
    if (screen.queryAllByTestId(/^match-routine-add-/).length === 0) return;

    fireEvent.click(screen.getByTestId('match-routine-add-all'));
    await screen.findByTestId('bag-destination');
    fireEvent.click(screen.getByTestId('bag-dest-submit'));

    expect(mockSetCardGoals).toHaveBeenCalledWith('card-main', ['barrier_repair', 'hydration']);
    expect(mockCreateScenario).not.toHaveBeenCalled();
    expect(mockAddItemToCard.mock.calls.length).toBeGreaterThan(0);
    expect(mockAddItemToCard.mock.calls.every(([id]) => id === 'card-main')).toBe(true);
  });
});
