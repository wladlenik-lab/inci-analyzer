/**
 * ResultScreen Tests — narrative redesign v3.
 * Проверяет последовательность нарративных секций и Pro-гейт.
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ResultScreen } from './ResultScreen';
import '@testing-library/jest-dom';

// Вызовы нужных функций поднимаем в hoisted — иначе нечем assert-ить «в историю
// не писал». state — ссылка на мутируемый синглтон мока: чтобы проверка
// «каталожный разбор не остался в currentAnalysis» читала то же, что и запись.
const mocks = vi.hoisted(() => ({
  saveAnalysis: vi.fn(),
  setCurrentAnalysis: vi.fn(),
  addToCosmeticBag: vi.fn(),
  analyzeCatalogProduct: vi.fn(),
  analyzeTextThroughAPI: vi.fn(),
  analyzeProductLocally: vi.fn(),
  loadProductDb: vi.fn(),
  tSpy: vi.fn(),
  state: { current: null as unknown },
  initialAnalysis: null as unknown,
}));

// Mock dependencies
vi.mock('../store', () => {
  const state: Record<string, unknown> = {
    profile: {
      language: 'ru',
      concerns: ['hydration'],
      pregnancy: false,
      sensitivity: 'medium',
      skinType: 'dry',
    },
    cosmeticBag: [],
    currentAnalysis: {
      id: 'test-analysis-id',
      date: '2024-01-01',
      productType: 'cleanser',
      productTypeRu: 'Очищающее средство',
      rawComposition: 'Aqua, Glycerin',
      ingredients: [
        { name: 'Aqua', displayName: 'Aqua', rating: 1, functions: [], position: 1 },
        { name: 'Glycerin', displayName: 'Glycerin', rating: 1, functions: [], position: 2 },
      ],
      overallScore: 8,
      algorithmVerdict: 'Хороший состав',
      warnings: [],
      marketingIngredients: [],
      productProfile: {
        archetype: 'hydrator',
        archetypeLabelRu: 'Увлажнитель',
        oneLiner: 'Базовое увлажнение',
        actions: [
          {
            axis: 'hydration',
            labelRu: 'Увлажнение',
            strength: 2,
            weight: 3,
            contributors: ['Glycerin'],
          },
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 0.5,
      },
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [],
        confidenceScore: 0.5,
      },
      analysisConfidence: { level: 'medium', source: 'database', score: 100 },
    },
    addToCosmeticBag: mocks.addToCosmeticBag,
    addToast: vi.fn(),
    saveAnalysis: mocks.saveAnalysis,
    setCurrentAnalysis: (analysis: unknown) => {
      state.currentAnalysis = analysis;
      mocks.setCurrentAnalysis(analysis);
    },
    loadAnalysis: vi.fn().mockResolvedValue(undefined),
    shareAnalysis: vi.fn(),
  };
  mocks.state.current = state;
  mocks.initialAnalysis = state.currentAnalysis;
  return { useAppStore: Object.assign(() => state, { getState: () => state }) };
});

vi.mock('../i18n', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      mocks.tSpy(key, params);
      return key;
    },
    tt: (key: string) => key,
  }),
}));

vi.mock('motion/react', () => ({
  motion: {
    div: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Mock only IngredientsList; narrative sections render for real.
vi.mock('../components/analysis', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../components/analysis')>();
  return {
    ...actual,
    IngredientsList: () => <div data-testid="ingredients-list">Aqua, Glycerin</div>,
  };
});

// Mock services
vi.mock('../hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../hooks')>()),
  useSubscriptionFeatures: () => ({
    hasActiveProSubscription: true,
  }),
}));

vi.mock('../services', () => ({
  saveSharedAnalysis: vi.fn(),
  analyzeTextThroughAPI: mocks.analyzeTextThroughAPI,
  analyzeProductLocally: mocks.analyzeProductLocally,
}));

vi.mock('../services/analysisDb', () => ({
  getAnalysis: vi.fn().mockResolvedValue(null),
}));

vi.mock('../services/match/catalogAnalysis', () => ({
  analyzeCatalogProduct: mocks.analyzeCatalogProduct,
  catalogTitle: (p: { b: string; n: string }) => `${p.b} · ${p.n}`.trim(),
}));

vi.mock('../services/match/productDb', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/match/productDb')>();
  return {
    ...actual,
    loadProductDb: mocks.loadProductDb,
  };
});

beforeEach(() => {
  // Стор — синглтон на весь файл: после тестов каталожного режима в нём может
  // остаться null или мутированный косметичкой список, и тогда соседние тесты
  // ловят чужое состояние.
  const state = mocks.state.current as Record<string, unknown>;
  state.currentAnalysis = mocks.initialAnalysis;
  state.cosmeticBag = [];
  mocks.analyzeTextThroughAPI.mockReset();
  mocks.analyzeProductLocally.mockReset();
  mocks.tSpy.mockClear();
  mocks.loadProductDb.mockReset();
  mocks.loadProductDb.mockResolvedValue({
    products: [],
    byCategory: new Map(),
    byIngredient: new Map(),
    byTrait: new Map(),
  });
});

describe('ResultScreen (narrative redesign)', () => {
  const renderResultScreen = (initialEntries = ['/result']) => {
    return render(
      <MemoryRouter initialEntries={initialEntries}>
        <ResultScreen />
      </MemoryRouter>,
    );
  };

  it('renders header and narrative title block', () => {
    renderResultScreen();

    expect(screen.getByText('result.analysis')).toBeTruthy();
    expect(screen.getByTestId('narrative-title-header')).toBeTruthy();
  });

  it('keeps deep narrative sections behind progressive disclosure', () => {
    renderResultScreen();

    expect(screen.getByTestId('narrative-title-header')).toBeTruthy();
    expect(screen.getByTestId('narrative-hero-card')).toBeTruthy();
    expect(screen.getByTestId('result-effect-details')).not.toHaveAttribute('open');
    expect(screen.getByTestId('result-safety-details')).not.toHaveAttribute('open');

    fireEvent.click(screen.getByText('result.detailsEffect'));
    fireEvent.click(screen.getByText('result.detailsSafety'));

    expect(screen.getByTestId('result-effect-details')).toHaveAttribute('open');
    expect(screen.getByTestId('result-safety-details')).toHaveAttribute('open');
    expect(screen.getByTestId('narrative-promises')).toBeTruthy();
    expect(screen.getByTestId('narrative-actives')).toBeTruthy();
    expect(screen.getByTestId('narrative-attention')).toBeTruthy();
    expect(screen.getByTestId('narrative-routine')).toBeTruthy();
  });

  it('limits the first screen to compact human pros and cons', () => {
    renderResultScreen();

    expect(screen.getAllByTestId('narrative-key-reason').length).toBeLessThanOrEqual(4);
    expect(screen.getAllByTestId('narrative-key-reason').length).toBeGreaterThan(0);
    expect(screen.queryAllByTestId('narrative-key-limitation').length).toBeLessThanOrEqual(3);
  });

  it('hero shows the score', () => {
    renderResultScreen();

    expect(screen.getByTestId('narrative-hero-card')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
  });

  it('does not issue a fit verdict for an empty composition', () => {
    (mocks.state.current as Record<string, unknown>).currentAnalysis = {
      ...(mocks.initialAnalysis as object),
      ingredients: [],
    };
    renderResultScreen();

    expect(screen.getByTestId('narrative-verdict')).toHaveTextContent(
      'narrative.verdictInsufficient',
    );
  });

  it('rationale is hidden until the collapse is opened', () => {
    renderResultScreen();

    expect(screen.queryByTestId('narrative-rationale')).toBeNull();
    fireEvent.click(screen.getByText('narrative.rationaleTitle'));
    expect(screen.getByTestId('narrative-rationale')).toBeTruthy();
  });

  it('renders ingredients list after clicking the INCI button', () => {
    renderResultScreen();

    expect(screen.queryByTestId('ingredients-list')).toBeNull();
    fireEvent.click(screen.getByText('narrative.fullInci'));
    expect(screen.getByTestId('ingredients-list')).toBeTruthy();
  });

  it('shows one primary action and reveals routine time on demand', () => {
    renderResultScreen();

    expect(screen.queryByText('result.addToAM')).toBeNull();
    expect(screen.queryByText('result.addToPM')).toBeNull();
    fireEvent.click(screen.getByText('result.addToRoutine'));
    expect(screen.getByText('result.addToAM')).toBeTruthy();
    expect(screen.getByText('result.addToPM')).toBeTruthy();
  });

  it('renders share without duplicating automatic save', () => {
    renderResultScreen();

    expect(screen.queryByText('result.save')).toBeNull();
    expect(screen.getByText('result.autoSaved')).toBeTruthy();
    expect(screen.getByLabelText('result.shareAriaLabel')).toBeTruthy();
  });

  it('handles different route parameters', () => {
    renderResultScreen(['/result/custom-id']);

    expect(screen.getByTestId('narrative-hero-card')).toBeTruthy();
  });

  it('возвращает на экран, с которого открыли результат', () => {
    const historyState = vi
      .spyOn(window.history, 'state', 'get')
      .mockReturnValue({ idx: 1 } as History['state']);
    render(
      <MemoryRouter initialEntries={['/input', '/result']} initialIndex={1}>
        <Routes>
          <Route path="/input" element={<div data-testid="input-target" />} />
          <Route path="/result" element={<ResultScreen />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId('result-back'));

    expect(screen.getByTestId('input-target')).toBeTruthy();
    historyState.mockRestore();
  });

  it('обычный разбор по-прежнему сохраняется молча', async () => {
    renderResultScreen();

    await waitFor(() => expect(mocks.saveAnalysis).toHaveBeenCalled());
  });

  it('hides personal strip, pros, cons, and usage bar when scoreWithheld is true', () => {
    (mocks.state.current as Record<string, unknown>).currentAnalysis = {
      ...(mocks.initialAnalysis as object),
      scoreWithheld: true,
      ingredients: [
        {
          name: 'abracadabra',
          displayName: 'abracadabra',
          rating: 'unknown',
          functions: [],
          position: 1,
        },
      ],
    };
    renderResultScreen();

    expect(screen.getByTestId('narrative-verdict')).toHaveTextContent('narrative.verdictWithheld');
    expect(screen.getByTestId('narrative-score')).toHaveTextContent('—');
    expect(screen.queryByTestId('narrative-safety-strip')).toBeNull();
    expect(screen.queryByTestId('hero-pros-section')).toBeNull();
    expect(screen.queryByTestId('hero-cons-section')).toBeNull();
    expect(screen.queryByTestId('hero-usage-bar')).toBeNull();
  });

  it('hides personal strip, pros, cons, and usage bar when every ingredient is unknown even without scoreWithheld', () => {
    (mocks.state.current as Record<string, unknown>).currentAnalysis = {
      ...(mocks.initialAnalysis as object),
      scoreWithheld: undefined,
      ingredients: [
        {
          name: 'Glycerin',
          displayName: 'Glycerin',
          rating: 'unknown',
          functions: [],
          position: 1,
        },
      ],
    };
    renderResultScreen();

    expect(screen.getByTestId('narrative-verdict')).toHaveTextContent('narrative.verdictWithheld');
    expect(screen.queryByTestId('narrative-safety-strip')).toBeNull();
    expect(screen.queryByTestId('hero-pros-section')).toBeNull();
    expect(screen.queryByTestId('hero-cons-section')).toBeNull();
    expect(screen.queryByTestId('hero-usage-bar')).toBeNull();
  });

  it('keeps verdict withheld and rationale title without score parts when scoreWithheld is true', () => {
    (mocks.state.current as Record<string, unknown>).currentAnalysis = {
      ...(mocks.initialAnalysis as object),
      scoreWithheld: true,
      scoreParts: [{ key: 'base', delta: 5 }],
      ingredients: [
        {
          name: 'abracadabra',
          displayName: 'abracadabra',
          rating: 'unknown',
          functions: [],
          position: 1,
        },
      ],
    };
    renderResultScreen();

    expect(screen.getByTestId('narrative-verdict')).toHaveTextContent('narrative.verdictWithheld');
    expect(screen.getByTestId('narrative-score')).toHaveTextContent('—');
    expect(screen.getByTestId('narrative-rationale-toggle')).toHaveTextContent(
      'narrative.rationaleTitle',
    );
    expect(screen.queryByTestId('narrative-safety-strip')).toBeNull();
    expect(screen.queryByTestId('hero-pros-section')).toBeNull();
    expect(screen.queryByTestId('hero-cons-section')).toBeNull();
    expect(screen.queryByTestId('hero-usage-bar')).toBeNull();
  });
});

/**
 * Каталогный режим (/result?src=match&id=…): карточка «Мэтча» разбирается на
 * месте, но не должна попадать в историю и не должна притворяться разбором
 * введённого пользователем состава.
 */
describe('ResultScreen (каталожная карточка)', () => {
  beforeEach(() => {
    // Модульные моки живут весь файл: без очистки lastCall предыдущих тестов
    // превращаются в ложные «не вызывался» / «вызывался».
    mocks.analyzeCatalogProduct.mockReset();
    mocks.saveAnalysis.mockClear();
    mocks.setCurrentAnalysis.mockClear();
    mocks.addToCosmeticBag.mockClear();
  });

  const analysis = {
    id: 'catalog-analysis',
    date: '2026-09-01',
    productType: 'serum',
    productTypeRu: 'Mamonde · Сыворотка',
    rawComposition: 'Aqua, Niacinamide',
    ingredients: [{ name: 'Aqua', displayName: 'Aqua', rating: 1, position: 1 }],
    overallScore: 7,
    warnings: [],
    marketingIngredients: [],
    productProfile: { archetype: 'hydrator', actions: [], flags: [], bestFor: [], avoidIf: [] },
    concentrationAnalysis: { detected: [], keyActives: [], activeSignals: [] },
    analysisConfidence: { level: 'medium', source: 'database', score: 60 },
  };
  const product = {
    i: 'obf:9',
    b: 'Mamonde',
    n: 'Водичка для умывания',
    c: 'fc-cleanser',
    ci: ['aqua'],
    q: 60,
    o: 10,
    p: {},
    cmp: 0.5,
  };

  const renderCatalog = (built: unknown) => {
    mocks.analyzeCatalogProduct.mockResolvedValue(built);
    return render(
      <MemoryRouter initialEntries={['/result?src=match&id=obf%3A9']}>
        <ResultScreen />
      </MemoryRouter>,
    );
  };

  it('говорит происхождение и не пишет в историю', async () => {
    renderCatalog({ product, analysis, productType: 'cleanser', completeness: 'partial' });

    expect(await screen.findByTestId('result-catalog-note')).toHaveTextContent(
      'result.catalogNote',
    );
    // Нераспознанный целиком состав обязан быть назван прямо на экране.
    expect(screen.getByTestId('result-catalog-note')).toHaveTextContent('result.catalogPartial');
    expect(screen.getByTestId('result-catalog-note')).not.toHaveTextContent(
      'result.catalogUnknown',
    );
    // Ребёнок рисует анализ из стора, но сохранение в IndexedDB — закрыто.
    expect(mocks.setCurrentAnalysis).toHaveBeenCalledWith(analysis);
    expect(mocks.saveAnalysis).not.toHaveBeenCalled();
  });

  it('неизвестную полноту списка называет отдельно от неполного распознавания', async () => {
    // Так сегодня выглядит 1411 карточка из 1423: `cmp` в дампе нет.
    renderCatalog({ product, analysis, productType: 'cleanser', completeness: 'unknown' });

    const note = await screen.findByTestId('result-catalog-note');
    expect(note).toHaveTextContent('result.catalogUnknown');
    expect(note).not.toHaveTextContent('result.catalogPartial');
  });

  it('прячет сравнение, расшарку и «сохранить» у каталожного разбора', async () => {
    renderCatalog({ product, analysis, productType: 'cleanser', completeness: 'verified' });

    await screen.findByTestId('result-catalog-note');
    expect(screen.queryByLabelText('result.shareAriaLabel')).toBeNull();
    expect(screen.queryByText('result.save')).toBeNull();
    // Пояснение про состав — только когда полнота не подтверждена.
    expect(screen.getByTestId('result-catalog-note')).not.toHaveTextContent(
      'result.catalogPartial',
    );
    expect(screen.getByTestId('result-catalog-note')).not.toHaveTextContent(
      'result.catalogUnknown',
    );
  });

  it('ушедшую из каталога карточку объясняет и ведёт обратно в «Мэтч»', async () => {
    renderCatalog(null);

    expect(await screen.findByText('result.catalogMissing')).toBeTruthy();
    expect(screen.getByText('tabs.match')).toBeTruthy();
    expect(mocks.saveAnalysis).not.toHaveBeenCalled();
  });

  it('в косметичку карточка уходит с каталожным провенансом', async () => {
    renderCatalog({ product, analysis, productType: 'cleanser', partial: true });

    await screen.findByTestId('result-catalog-note');
    fireEvent.click(screen.getByText('result.addToRoutine'));
    fireEvent.click(screen.getByText('result.addToAM'));

    const call = mocks.addToCosmeticBag.mock.lastCall;
    expect(call).toBeTruthy();
    const item = call![0];
    expect(item.isFromCatalog).toBe(true);
    expect(item.catalogProductId).toBe('obf:9');
    expect(item.compositionComplete).toBe(false);
    expect(item.timeOfDay).toBe('am');
  });

  it('без ?src=match каталожный движок не дёргается', async () => {
    render(
      <MemoryRouter initialEntries={['/result']}>
        <ResultScreen />
      </MemoryRouter>,
    );

    await screen.findByTestId('narrative-hero-card');
    expect(mocks.analyzeCatalogProduct).not.toHaveBeenCalled();
  });

  it('каталожный разбор не остаётся в сторе после выхода с экрана', async () => {
    mocks.analyzeCatalogProduct.mockResolvedValue({
      product,
      analysis,
      productType: 'cleanser',
      partial: false,
    });
    const { unmount } = render(
      <MemoryRouter initialEntries={['/result?src=match&id=obf%3A9']}>
        <ResultScreen />
      </MemoryRouter>,
    );

    await screen.findByTestId('result-catalog-note');
    expect((mocks.state.current as Record<string, unknown>).currentAnalysis).toBe(analysis);

    unmount();
    // Иначе «назад» на /result/:свой-анализ показывает чужую карточку каталога.
    expect((mocks.state.current as Record<string, unknown>).currentAnalysis).toBeNull();
  });

  it('на /result/:id чужой по id анализ в историю не сохраняется', async () => {
    // Стор ещё держит другой анализ, а адрес уже другой (back/forward).
    // Маршрут обязан быть объявлен: без <Route path="/result/:id"> useParams()
    // пуст, и экран "не знает", что его вызвали по id из истории.
    render(
      <MemoryRouter initialEntries={['/result/совсем-другой-id']}>
        <Routes>
          <Route path="/result/:id" element={<ResultScreen />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByTestId('narrative-hero-card');
    expect(mocks.saveAnalysis).not.toHaveBeenCalled();
  });

  it('?src=match без id — не обычный разбор: не сохраняется и объясняет ошибку', async () => {
    render(
      <MemoryRouter initialEntries={['/result?src=match']}>
        <ResultScreen />
      </MemoryRouter>,
    );

    expect(await screen.findByText('result.catalogMissing')).toBeTruthy();
    expect(mocks.saveAnalysis).not.toHaveBeenCalled();
  });

  it('повторное «В косметичку» той же карточки не плодит клоны', async () => {
    (mocks.state.current as Record<string, unknown>).cosmeticBag = [
      { id: 'bag-1', catalogProductId: 'obf:9' },
    ];
    renderCatalog({ product, analysis, productType: 'cleanser', partial: false });

    await screen.findByTestId('result-catalog-note');
    fireEvent.click(screen.getByText('result.addToRoutine'));
    fireEvent.click(screen.getByText('result.addToAM'));

    expect(mocks.addToCosmeticBag).not.toHaveBeenCalled();
  });
});

/**
 * Фидбек 05.10.2026: «вставил SPF Beauty of Joseon — приложение посчитало его
 * сывороткой, а про силу защиты ничего не показало». Тип выбирают до вставки
 * состава и иногда угадывают неверно, поэтому на экране разбора обязана быть
 * возможность пересчитать тем же составом другим типом.
 */
describe('ResultScreen — блок защиты и исправление типа', () => {
  const renderResult = () =>
    render(
      <MemoryRouter initialEntries={['/result']}>
        <ResultScreen />
      </MemoryRouter>,
    );

  it('не показывает блок защиты, когда фильтров в разборе нет', () => {
    renderResult();
    expect(screen.queryByTestId('narrative-uv')).toBeNull();
  });

  it('показывает распознанные UV-фильтры', () => {
    (mocks.state.current as Record<string, unknown>).currentAnalysis = {
      ...(mocks.initialAnalysis as object),
      productType: 'spf',
      uvProtection: {
        hasUVFilters: true,
        filters: [
          {
            name: 'Uvinul A Plus',
            generation: 3,
            type: 'chemical',
            uvb: false,
            uva: true,
            stable: true,
            reefSafe: true,
            endocrineRisk: false,
          },
        ],
        coverage: 'broad_spectrum',
        stability: 'stable',
        hasMineral: false,
        hasChemical: true,
        badFilters: [],
        summary: 'uv.summary',
      },
    };
    renderResult();

    expect(screen.getByTestId('narrative-uv')).toBeTruthy();
    expect(screen.getByTestId('uv-filter-Uvinul A Plus')).toBeTruthy();
  });

  it('позволяет пересчитать тот же состав другим типом', async () => {
    const base = mocks.initialAnalysis as { rawComposition: string };
    mocks.analyzeTextThroughAPI.mockResolvedValue({
      ...(mocks.initialAnalysis as object),
      id: 'reclassified-spf',
      productType: 'spf',
    });
    renderResult();

    // В базовом разборе тип — cleanser, значит SPF среди вариантов есть.
    fireEvent.click(screen.getByTestId('result-type-spf'));

    await waitFor(() => expect(mocks.analyzeTextThroughAPI).toHaveBeenCalled());
    expect(mocks.analyzeTextThroughAPI.mock.calls[0][0]).toBe(base.rawComposition);
    expect(mocks.setCurrentAnalysis).toHaveBeenCalled();
  });

  it('при недоступном сервере пересчёт идёт локально, а не падает', async () => {
    mocks.analyzeTextThroughAPI.mockRejectedValue(new Error('offline'));
    mocks.analyzeProductLocally.mockResolvedValue({
      ...(mocks.initialAnalysis as object),
      id: 'reclassified-local',
      productType: 'spf',
    });
    renderResult();

    fireEvent.click(screen.getByTestId('result-type-spf'));

    await waitFor(() => expect(mocks.analyzeProductLocally).toHaveBeenCalled());
    expect(mocks.setCurrentAnalysis).toHaveBeenCalled();
  });

  it('показывает переключатель «Разбираем как» на каталожной карточке, пересчитывает без записи в историю и обновляет тип для косметички', async () => {
    const catalogProduct = {
      i: 'obf:9',
      b: 'Torriden',
      n: 'DIVE IN Peeling Gel',
      c: ['mask'],
      ci: ['aqua', 'gluconolactone'],
    };
    mocks.analyzeCatalogProduct.mockResolvedValue({
      product: catalogProduct,
      analysis: {
        ...(mocks.initialAnalysis as object),
        id: 'catalog-obf:9',
        productType: 'mask',
        productName: undefined,
        categoryFit: {
          status: 'mismatch',
          titleRu: 'Несоответствие категории',
          titleEn: 'Category mismatch',
          explanationRu: 'Формула больше похожа на эксфолиант.',
          explanationEn: 'Formula resembles an exfoliant.',
          suggestedTypeId: 'exfoliant',
        },
      },
      productType: 'mask',
      completeness: 'verified',
    });
    mocks.analyzeTextThroughAPI.mockResolvedValue({
      ...(mocks.initialAnalysis as object),
      id: 'api-random-id',
      productType: 'exfoliant',
      productName: undefined,
    });

    render(
      <MemoryRouter initialEntries={['/result?src=match&id=obf%3A9']}>
        <ResultScreen />
      </MemoryRouter>,
    );

    await screen.findByTestId('result-catalog-note');
    expect(screen.getByTestId('result-type-details')).toBeTruthy();
    expect(screen.getByTestId('result-type-details')).toHaveTextContent('result.typeSummary');
    // NarrativeHeroCard receives onReclassify on catalog cards as well
    expect(screen.getByTestId('category-mismatch-switch')).toBeTruthy();

    mocks.saveAnalysis.mockClear();
    fireEvent.click(screen.getByTestId('result-type-exfoliant'));

    await waitFor(() => expect(mocks.analyzeTextThroughAPI).toHaveBeenCalled());
    const updated = mocks.setCurrentAnalysis.mock.lastCall?.[0] as {
      id: string;
      productType: string;
      productName?: string;
    };
    expect(updated.productType).toBe('exfoliant');
    expect(updated.id).toBe('catalog-obf:9');
    expect(updated.productName).toBe('Torriden · DIVE IN Peeling Gel');
    expect(mocks.saveAnalysis).not.toHaveBeenCalled();

    // Adding to bag after reclassifying saves the updated type, not stale catalog.productType ('mask')
    fireEvent.click(screen.getByText('result.addToRoutine'));
    fireEvent.click(screen.getByText('result.addToPM'));
    const bagCall = mocks.addToCosmeticBag.mock.lastCall?.[0] as { productType: string };
    expect(bagCall.productType).toBe('exfoliant');
  });

  it('сохраняет тип exfoliant при добавлении в уход из некаталожного разбора (карточка бренда / ручной ввод)', () => {
    mocks.addToCosmeticBag.mockClear();
    (mocks.state.current as Record<string, unknown>).currentAnalysis = {
      ...(mocks.initialAnalysis as object),
      id: 'brand-exfoliant-analysis',
      productType: 'exfoliant',
      productName: 'Torriden — DIVE IN Peeling Gel',
    };

    renderResult();

    fireEvent.click(screen.getByText('result.addToRoutine'));
    fireEvent.click(screen.getByText('result.addToPM'));

    const bagCall = mocks.addToCosmeticBag.mock.lastCall?.[0] as {
      productType: string;
      name: string;
    };
    expect(bagCall).toBeTruthy();
    expect(bagCall.productType).toBe('exfoliant');
    expect(bagCall.name).toBe('Torriden — DIVE IN Peeling Gel');
  });
});

describe('ResultScreen — Полный состав (R5) и востребованность в каталоге (R4b)', () => {
  beforeEach(() => {
    mocks.analyzeCatalogProduct.mockReset();
  });

  it('places result-full-inci outside result-accordions and toggles ingredients-list', () => {
    render(
      <MemoryRouter initialEntries={['/result']}>
        <ResultScreen />
      </MemoryRouter>,
    );

    const accordions = screen.getByTestId('result-accordions');
    const fullInci = screen.getByTestId('result-full-inci');
    const effectDetails = screen.getByTestId('result-effect-details');
    const safetyDetails = screen.getByTestId('result-safety-details');

    expect(accordions).toContainElement(effectDetails);
    expect(accordions).toContainElement(safetyDetails);
    expect(accordions).not.toContainElement(fullInci);
    expect(
      fullInci.compareDocumentPosition(accordions) & Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();

    const fullInciBtn = screen.getByRole('button', { name: 'narrative.fullInci' });
    expect(fullInci).toContainElement(fullInciBtn);
    expect(fullInciBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('ingredients-list')).toBeNull();

    fireEvent.click(fullInciBtn);
    expect(screen.getByTestId('ingredients-list')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'result.hideIngredients' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('omits result-catalog-demand for manual pasted analyses without catalog linkage', () => {
    render(
      <MemoryRouter initialEntries={['/result']}>
        <ResultScreen />
      </MemoryRouter>,
    );

    expect(screen.queryByTestId('result-catalog-demand')).toBeNull();
  });

  it('renders result-catalog-demand with dem/100 and factors for catalog.product', async () => {
    mocks.analyzeCatalogProduct.mockResolvedValue({
      product: {
        i: 'obf:42',
        b: 'SKIN1004',
        n: 'Centella Ampoule',
        c: ['serum'],
        ci: ['aqua', 'centella asiatica extract'],
        tr: [],
        t: [],
        img: '',
        src: 'curated',
        dem: 84,
        demSrc: ['retailBreadth', 'bestseller'],
      },
      analysis: {
        ...(mocks.initialAnalysis as object),
        id: 'catalog-obf:42',
        productType: 'serum',
      },
      productType: 'serum',
      completeness: 'verified',
    });

    render(
      <MemoryRouter initialEntries={['/result?src=match&id=obf%3A42']}>
        <ResultScreen />
      </MemoryRouter>,
    );

    const demandCard = await screen.findByTestId('result-catalog-demand');
    expect(demandCard).toHaveTextContent('match.results.demandTitle');
    expect(demandCard).toHaveTextContent('84/100');
    expect(screen.getByTestId('result-catalog-demand-why')).toHaveTextContent(
      'match.results.demandWhy',
    );
    expect(mocks.tSpy).toHaveBeenCalledWith('match.results.demandWhy', {
      factors: 'match.results.demandFactors.retailBreadth, match.results.demandFactors.bestseller',
    });
  });

  it('renders result-catalog-demand when opened from brand/wishlist via location.state.catalogProductId', async () => {
    mocks.loadProductDb.mockResolvedValue({
      products: [
        {
          i: 'skin1004-ampoule',
          b: 'SKIN1004',
          n: 'Hyalu-Cica Blue Serum',
          c: ['serum'],
          ci: ['aqua', 'hyaluronic acid'],
          tr: [],
          t: [],
          img: '',
          src: 'curated',
          dem: 76,
          demSrc: ['brandDepth', 'formulaEvidence'],
        },
      ],
      byCategory: new Map(),
      byIngredient: new Map(),
      byTrait: new Map(),
    });

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/result',
            state: {
              brand: { name: 'SKIN1004', slug: 'skin1004' },
              catalogProductId: 'skin1004-ampoule',
            },
          },
        ]}
      >
        <ResultScreen />
      </MemoryRouter>,
    );

    const demandCard = await screen.findByTestId('result-catalog-demand');
    expect(demandCard).toHaveTextContent('match.results.demandTitle');
    expect(demandCard).toHaveTextContent('76/100');
    expect(screen.getByTestId('result-catalog-demand-why')).toHaveTextContent(
      'match.results.demandWhy',
    );
    expect(mocks.tSpy).toHaveBeenCalledWith('match.results.demandWhy', {
      factors:
        'match.results.demandFactors.brandDepth, match.results.demandFactors.formulaEvidence',
    });
  });

  it('does not include a redundant ▲ arrow glyph in result.hideIngredients alongside ResultScreen ChevronUp icon', async () => {
    const [{ ru }, { en }] = await Promise.all([import('../locales/ru'), import('../locales/en')]);
    expect(ru.result.hideIngredients).not.toMatch(/[▲▼]/);
    expect(en.result.hideIngredients).not.toMatch(/[▲▼]/);
  });
});
