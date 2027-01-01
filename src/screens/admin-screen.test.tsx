import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { AdminScreen } from './AdminScreen';

const navigate = vi.fn();
const addToast = vi.fn();

/**
 * Адрес панели живёт здесь, а не в jsdom: `useSearchParams` без настоящего
 * <Router> бросает invariant и роняет весь экран (проверено — падали все 6
 * тестов файла). Моделит два важных свойства прод-поведения:
 *   1) строка запроса ПЕРЕЖИВАЕТ размонтирование компонента — это и есть F5;
 *   2) запись в адрес РЕНДЕРИТ компонент заново — иначе клик по вкладке
 *      ничего не менял бы и тесты проверяли бы не то.
 */
const url = vi.hoisted(() => ({ search: '', listeners: new Set<() => void>() }));

function pushSearch(next: URLSearchParams) {
  url.search = next.toString();
  for (const l of Array.from(url.listeners)) l();
}

const storeSnapshot = {
  profile: { language: 'ru' },
  account: { isAdmin: true },
  addToast: (...args: any[]) => addToast(...args),
};

vi.mock('../store', () => ({
  // Тот же объект на каждый вызов: в проде `account` — часть снапшота zustand
  // и не меняется от рендера к рендеру, а новый объект каждый раз запускал бы
  // эффект загрузки заново на каждое действие.
  useAppStore: vi.fn(() => storeSnapshot),
}));
vi.mock('../i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, tt: (k: string) => k }),
}));
vi.mock('react-router', async (orig) => {
  const actual: any = await orig();
  return {
    ...actual,
    useNavigate: () => navigate,
    useSearchParams: () => {
      const [snap, setSnap] = React.useState(url.search);
      React.useEffect(() => {
        const on = () => setSnap(url.search);
        url.listeners.add(on);
        // Гонка: адрес мог измениться между рендером и подпиской.
        if (url.search !== snap) setSnap(url.search);
        return () => {
          url.listeners.delete(on);
        };
      }, [snap]);
      return [
        new URLSearchParams(snap),
        (init: unknown) => {
          const base = new URLSearchParams(url.search);
          pushSearch(
            typeof init === 'function'
              ? (init as (p: URLSearchParams) => URLSearchParams)(base)
              : base,
          );
        },
      ];
    },
  };
});

// Supabase chainable mock
const mockSelect = vi.fn();
const mockOrder = vi.fn();
const mockLimit = vi.fn();
mockSelect.mockReturnValue({ order: mockOrder, limit: mockLimit });
mockOrder.mockReturnValue({ limit: mockLimit });
mockLimit.mockResolvedValue({ data: [], error: null });

/** Ответ rpc() по имени функции — чтобы тест мог моделировать «миграции нет». */
const rpc = vi.fn();
/** Перепроверка очереди: реестр в тесте не грузим, отдаём готовый ответ резолвера. */
const mockResolve = vi.fn();
const mockLoadCosing = vi.fn(async () => undefined);
vi.mock('../services/cosingLoader', () => ({ loadCosingData: () => mockLoadCosing() }));
vi.mock('../services/ingredientDbService', () => ({
  resolveIngredientsByNamesSync: (names: string[]) => mockResolve(names),
}));
// Счётчики содержимого проверены отдельно, в admin-content-tabs.test.tsx.
vi.mock('./admin/AdminContent', () => ({ AdminContent: () => null }));
vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: (...args: any[]) => rpc(...args),
    from: (table: string) => ({
      select: (..._args: any[]) =>
        table === 'profiles'
          ? { order: () => ({ limit: async () => ({ data: [], error: null }) }) }
          : {
              head: async () => ({ count: 0, error: null }),
              select: () => ({ head: async () => ({ count: 0, error: null }) }),
            },
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  },
}));

/** Все источники живые: панель обязана показать данные, а не баннеры. */
function healthyBackend() {
  rpc.mockImplementation(async (name: string) => {
    if (name === 'admin_search_users') {
      return {
        data: [
          {
            user_id: 'u-1',
            email: 'qoder-audit-admin@example.com',
            created_at: '2026-10-15T00:00:00Z',
            is_admin: true,
            auth_provider: 'email',
            total_count: 137,
          },
        ],
        error: null,
      };
    }
    if (name === 'admin_dashboard_stats') {
      return {
        data: [
          {
            total_users: 137,
            premium_users: 4,
            new_users_7d: 12,
            admins: 1,
            shared_analyses_7d: 3,
            queue_pending: 44,
            error_events_24h: 7,
          },
        ],
        error: null,
      };
    }
    if (name === 'admin_list_verification_queue') {
      return {
        data: [{ name: 'polyglyceryl-3 distearate', count: 175, status: 'pending' }],
        error: null,
      };
    }
    if (name === 'admin_list_error_logs') {
      return {
        data: [
          {
            fingerprint: 'Cannot read properties of undefined',
            message: 'Cannot read properties of undefined (reading "map")',
            occurrences: 21,
            distinct_users: 3,
            last_seen: '2026-10-14T00:00:00Z',
            sample_stack: 'at ResultScreen',
            sample_url: 'https://app/result',
          },
        ],
        error: null,
      };
    }
    // Очередь средств: mock воспроизводит СОСТОЯНИЕ «функции нет в базе»
    // (PGRST202), чтобы проверить честную деградацию панели. К самой живой БД
    // это уже не относится: миграция 013 применена 18.10.2026, и в проде RPC
    // есть — здесь же проверяется ветка «источник недоступен» вместо прежней
    // лжи «никто ничего не искал».
    if (name === 'admin_list_product_queue') {
      return {
        data: null,
        error: {
          code: 'PGRST202',
          message: 'Could not find the function public.admin_list_product_queue(p_limit)',
        },
      };
    }
    return { data: [], error: null };
  });
}

/**
 * Включает очередь средств в состояние «миграция 013 применена, строки есть».
 * По умолчанию healthyBackend() моделирует обратное — отсутствие RPC, и этот
 * файл проверяет на нём честную деградацию.
 */
function productQueueReady(rows: Array<Record<string, unknown>>) {
  const base = rpc.getMockImplementation() as (...args: any[]) => Promise<unknown>;
  rpc.mockImplementation(async (name: string, ...rest: any[]) => {
    if (name === 'admin_list_product_queue') return { data: rows, error: null };
    return base(name, ...rest);
  });
}

describe('AdminScreen', () => {
  beforeEach(() => {
    navigate.mockClear();
    addToast.mockClear();
    rpc.mockReset();
    url.search = '';
    url.listeners.clear();
    // По умолчанию ни одна строка не покрыта: тесты про покрытие сами
    // возвращают нужную карту, остальным важен только список очереди.
    mockResolve.mockReset();
    mockResolve.mockReturnValue(new Map());
    mockLoadCosing.mockReset();
    mockLoadCosing.mockResolvedValue(undefined);
    healthyBackend();
  });

  it('обзор начинается со списка дел, и каждое дело открывает свою вкладку', async () => {
    render(<AdminScreen />);
    fireEvent.click(await screen.findByText('admin.todoErrors'));
    expect(url.search).toContain('tab=errors');
    await waitFor(() => expect(screen.getByText(/admin\.errorsSeen/)).toBeTruthy());
  });

  it('поиск людей идёт в базу, а не по первой странице списка', async () => {
    url.search = 'tab=users';
    render(<AdminScreen />);
    await waitFor(() => expect(screen.getByText('qoder-audit-admin@example.com')).toBeTruthy());
    fireEvent.change(screen.getByTestId('admin-user-search'), { target: { value: ' Аня ' } });
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith(
        'admin_search_users',
        expect.objectContaining({ p_query: 'Аня', p_offset: 0 }),
      ),
    );
  });

  it('медленный ответ на старый запрос не затирает новый', async () => {
    url.search = 'tab=users';
    const base = rpc.getMockImplementation() as (...args: any[]) => Promise<unknown>;
    let releaseOld: (v: unknown) => void = () => {};
    const person = (email: string) => ({
      data: [{ user_id: email, email, created_at: '2026-01-01', total_count: 1 }],
      error: null,
    });
    rpc.mockImplementation((name: string, params: any) => {
      if (name !== 'admin_search_users') return base(name, params);
      if (params.p_query === 'old') return new Promise((resolve) => (releaseOld = resolve));
      return Promise.resolve(person(params.p_query === 'new' ? 'new@x' : 'first@x'));
    });
    render(<AdminScreen />);
    const input = await screen.findByTestId('admin-user-search');
    fireEvent.change(input, { target: { value: 'old' } });
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith(
        'admin_search_users',
        expect.objectContaining({ p_query: 'old' }),
      ),
    );
    fireEvent.change(input, { target: { value: 'new' } });
    await waitFor(() => expect(screen.getByText('new@x')).toBeTruthy());
    releaseOld(person('old@x'));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText('old@x')).toBeNull();
  });

  it('redirects non-admin to home', async () => {
    const { useAppStore } = await import('../store');
    (useAppStore as any).mockReturnValueOnce({
      profile: { language: 'ru' },
      account: { isAdmin: false },
      addToast,
    });
    render(<AdminScreen />);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/', { replace: true }));
  });

  it('счётчики берутся с сервера, а не из длины первой страницы списка', async () => {
    render(<AdminScreen />);
    await waitFor(() => expect(screen.getByText('137')).toBeTruthy());
    expect(screen.getByText('44')).toBeTruthy(); // очередь верификации
    expect(screen.getByText('7')).toBeTruthy(); // ошибок за сутки
  });

  it('отсутствующая миграция — это баннер «источник недоступен», а не пустой список', async () => {
    render(<AdminScreen />);
    await waitFor(() => expect(screen.getByTestId('admin-tab-products')).toBeTruthy());
    fireEvent.click(screen.getByTestId('admin-tab-products'));

    await waitFor(() => expect(screen.getByTestId('admin-source-products')).toBeTruthy());
    // Диагноз и следующий шаг: какой источник и какая миграция.
    expect(screen.getByTestId('admin-source-products').textContent).toContain(
      'admin.sourceMissing',
    );
    expect(screen.getByTestId('admin-source-products').textContent).toContain(
      'admin.sourceMigration',
    );
    // Вкладка «Средства» больше не врёт «пока никто не искал».
    expect(screen.getByText('admin.productQueueUnavailable')).toBeTruthy();
    expect(screen.queryByText('admin.productQueueEmpty')).toBeNull();
  });

  it('ошибки клиента показываются отдельной вкладкой с числом повторов', async () => {
    render(<AdminScreen />);
    await waitFor(() => expect(screen.getByTestId('admin-tab-errors')).toBeTruthy());
    fireEvent.click(screen.getByTestId('admin-tab-errors'));
    await waitFor(() =>
      expect(screen.getByText(/Cannot read properties of undefined/)).toBeTruthy(),
    );
    expect(screen.getByText(/admin\.errorsSeen/)).toBeTruthy();
  });

  it('поиск по очереди фильтрует список, а пустой результат отличается от пустой очереди', async () => {
    render(<AdminScreen />);
    await waitFor(() => expect(screen.getByTestId('admin-tab-ingredients')).toBeTruthy());
    fireEvent.click(screen.getByTestId('admin-tab-ingredients'));
    const input = await screen.findByPlaceholderText('admin.queueSearch');
    fireEvent.change(input, { target: { value: 'polyglyceryl' } });
    expect(screen.getByText('polyglyceryl-3 distearate')).toBeTruthy();
    fireEvent.change(input, { target: { value: 'нет-такого' } });
    await waitFor(() => expect(screen.getByText('admin.queueNoMatches')).toBeTruthy());
  });

  it('покрытые строки помечены и не считаются работой', async () => {
    mockResolve.mockReturnValue(
      new Map([['polyglyceryl-3 distearate', { evidenceTier: 'expert' }]]),
    );
    render(<AdminScreen />);
    await waitFor(() => expect(screen.getByTestId('admin-tab-ingredients')).toBeTruthy());
    // До открытия вкладки покрытие не посчитано — бейдж показывает работу (1).
    expect(screen.getByTestId('admin-tab-ingredients').querySelector('span')).toBeTruthy();

    fireEvent.click(screen.getByTestId('admin-tab-ingredients'));

    await waitFor(() => expect(screen.getByText('admin.queueCoveredBadge')).toBeTruthy());
    expect(screen.getByText('admin.queueAllCovered')).toBeTruthy();
    // Вкладка больше не показывает объём работы: он нулевой.
    expect(screen.getByTestId('admin-tab-ingredients').querySelector('span')).toBeNull();
  });

  it('отказ загрузки реестра — это ошибка, а не молчание', async () => {
    // Постоянный отказ, а не once: первый вызов делает эффект покрытия
    // (при открытии вкладки), второй — сама кнопка.
    mockLoadCosing.mockRejectedValue(new Error('offline'));
    render(<AdminScreen />);
    await waitFor(() => expect(screen.getByTestId('admin-tab-ingredients')).toBeTruthy());
    fireEvent.click(screen.getByTestId('admin-tab-ingredients'));
    await waitFor(() => expect(screen.getByText('polyglyceryl-3 distearate')).toBeTruthy());

    fireEvent.click(screen.getByText('admin.queueRecheck'));

    await waitFor(() => expect(addToast).toHaveBeenCalledWith('admin.removeFailed', 'error'));
    expect(rpc).not.toHaveBeenCalledWith('admin_purge_verification_entries', expect.anything());
  });

  it('«Перепроверить очередь» удаляет строки, которые уже экспертны', async () => {
    mockResolve.mockReturnValue(
      new Map([['polyglyceryl-3 distearate', { evidenceTier: 'expert' }]]),
    );
    const base = rpc.getMockImplementation() as (...args: any[]) => Promise<unknown>;
    rpc.mockImplementation(async (name: string, ...rest: any[]) => {
      if (name === 'admin_purge_verification_entries') return { data: 1, error: null };
      return base(name, ...rest);
    });

    render(<AdminScreen />);
    await waitFor(() => expect(screen.getByTestId('admin-tab-ingredients')).toBeTruthy());
    fireEvent.click(screen.getByTestId('admin-tab-ingredients'));
    await waitFor(() => expect(screen.getByText('polyglyceryl-3 distearate')).toBeTruthy());

    fireEvent.click(screen.getByText('admin.queueRecheck'));

    await waitFor(() => expect(addToast).toHaveBeenCalledWith('admin.queueRecheckDone', 'success'));
    expect(rpc).toHaveBeenCalledWith('admin_purge_verification_entries', {
      p_names: ['polyglyceryl-3 distearate'],
    });
    await waitFor(() => expect(screen.queryByText('polyglyceryl-3 distearate')).toBeNull());
  });

  /**
   * Регресс проклика 18.10.2026: вкладка жила в `useState`, и F5 возвращал
   * админа на «Пользователей» посреди работы с очередью средств.
   */
  it('выбранная вкладка переживает перезагрузку страницы', async () => {
    const first = render(<AdminScreen />);
    await waitFor(() => expect(screen.getByTestId('admin-tab-products')).toBeTruthy());
    fireEvent.click(screen.getByTestId('admin-tab-products'));
    expect(url.search).toContain('tab=products');
    expect(screen.getByTestId('admin-tab-products').getAttribute('aria-pressed')).toBe('true');

    // «F5»: компонент размонтирован и смонтирован заново, адрес остался.
    first.unmount();
    render(<AdminScreen />);
    await waitFor(() => expect(screen.getByTestId('admin-tab-products')).toBeTruthy());
    expect(screen.getByTestId('admin-tab-products').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('admin-tab-users').getAttribute('aria-pressed')).toBe('false');
  });

  it('неизвестная вкладка в адресе — это «Обзор», а не пустой экран', async () => {
    url.search = 'tab=%3Cscript%3E';
    render(<AdminScreen />);
    await waitFor(() => expect(screen.getByTestId('admin-tab-overview')).toBeTruthy());
    expect(screen.getByTestId('admin-tab-overview').getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(screen.getByText('137')).toBeTruthy());
  });

  /**
   * Счётчик на вкладке — объём работы. Если бы он повторял видимый список,
   * набранный фильтр «не-такого» показывал бы админу пустую очередь.
   */
  it('фильтр не обнуляет счётчик на вкладке', async () => {
    render(<AdminScreen />);
    await waitFor(() => expect(screen.getByTestId('admin-tab-ingredients')).toBeTruthy());
    expect(screen.getByTestId('admin-tab-ingredients').textContent).toContain('1');

    fireEvent.click(screen.getByTestId('admin-tab-ingredients'));
    const input = await screen.findByPlaceholderText('admin.queueSearch');
    fireEvent.change(input, { target: { value: 'нет-такого' } });
    await waitFor(() => expect(screen.getByText('admin.queueNoMatches')).toBeTruthy());
    expect(screen.getByTestId('admin-tab-ingredients').textContent).toContain('1');
  });

  it('очередь средств имеет поиск: заголовок считает видимое, вкладка — всё', async () => {
    productQueueReady([
      {
        query: 'Kerastase shampoo',
        brand: 'kerastase',
        count: 9,
        last_seen: '2026-10-17T00:00:00Z',
      },
      {
        query: 'CeraVe moisturising cream',
        brand: 'cerave',
        count: 4,
        last_seen: '2026-10-16T00:00:00Z',
      },
    ]);
    render(<AdminScreen />);
    await waitFor(() => expect(screen.getByTestId('admin-tab-products')).toBeTruthy());
    fireEvent.click(screen.getByTestId('admin-tab-products'));

    const input = await screen.findByPlaceholderText('admin.productQueueSearch');
    expect(screen.getByText('CeraVe moisturising cream')).toBeTruthy();
    // Вкладка считает всё: 2 строки спроса.
    expect(screen.getByTestId('admin-tab-products').textContent).toContain('2');

    fireEvent.change(input, { target: { value: 'cerave' } });
    await waitFor(() => expect(screen.getByText('CeraVe moisturising cream')).toBeTruthy());
    expect(screen.queryByText('Kerastase shampoo')).toBeNull();
    // Видно одну строку из двух.
    expect(screen.getAllByTestId(/^admin-product-entry-/)).toHaveLength(1);
    // …а вкладка всё ещё помнит про обе строки.
    expect(screen.getByTestId('admin-tab-products').textContent).toContain('2');

    fireEvent.change(input, { target: { value: 'пыль' } });
    await waitFor(() => expect(screen.getByText('admin.queueNoMatches')).toBeTruthy());
    expect(screen.queryByText('admin.productQueueEmpty')).toBeNull();
  });

  /**
   * Кнопка «Скопировать список» на пустом видимом списке буфер не трогала,
   * но орала «Список скопирован».
   */
  it('экспорт очереди блокируется, когда показывать нечего', async () => {
    render(<AdminScreen />);
    await waitFor(() => expect(screen.getByTestId('admin-tab-ingredients')).toBeTruthy());
    fireEvent.click(screen.getByTestId('admin-tab-ingredients'));
    const exportBtn = await screen.findByText('admin.exportQueue');
    expect((exportBtn as HTMLButtonElement).disabled).toBe(false);

    const input = await screen.findByPlaceholderText('admin.queueSearch');
    fireEvent.change(input, { target: { value: 'нет-такого' } });
    await waitFor(() => expect((exportBtn as HTMLButtonElement).disabled).toBe(true));

    fireEvent.click(exportBtn);
    expect(addToast).not.toHaveBeenCalled();
  });

  /** Карточки «админов» и «расшарено за 7 дней» — тоже с сервера. */
  it('новые счётчики панели показываются числами из admin_dashboard_stats', async () => {
    render(<AdminScreen />);
    await waitFor(() => expect(screen.getByTestId('admin-stat-admins')).toBeTruthy());
    expect(screen.getByTestId('admin-stat-admins').textContent).toBe('1');
    expect(screen.getByTestId('admin-stat-shared7d').textContent).toBe('3');
  });
});
