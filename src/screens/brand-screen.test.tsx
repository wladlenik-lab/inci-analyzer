import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import '@testing-library/jest-dom';
import { BrandScreen } from './BrandScreen';
import { buildIndexes } from '../services/match/productDb';
import type { MatchProduct } from '../services/match/types';

if (typeof Element !== 'undefined') {
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (!Element.prototype.releasePointerCapture) {
    Element.prototype.releasePointerCapture = () => {};
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
}

const mockNavigate = vi.fn();
const mockSetCurrentAnalysis = vi.fn();

vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: () => ({ slug: 'torriden' }),
  };
});

vi.mock('../store', () => ({
  useAppStore: () => ({
    profile: { language: 'ru', skinType: 'normal', sensitivity: 'low', pregnancy: false },
    setCurrentAnalysis: mockSetCurrentAnalysis,
    addToCosmeticBag: vi.fn(),
    addToast: vi.fn(),
  }),
}));

vi.mock('../services/localAnalysisService', () => ({
  analyzeProductLocally: vi.fn(
    async (_inci: string, _type: string, _label: string, _p: unknown, name: string) => ({
      id: 'mock-analysis',
      productName: name,
      ingredients: [],
      overallScore: 88,
      safetyVerdict: 'safe',
    }),
  ),
}));

vi.mock('../services/match/wishlistStore', () => ({
  useWishlistStore: (selector: (s: unknown) => unknown) =>
    selector({
      items: [],
      addToWishlist: vi.fn(),
      removeFromWishlist: vi.fn(),
    }),
}));

vi.mock('../services/productEngagementService', () => ({
  recordEngagement: vi.fn(),
}));

vi.mock('../components/match/ProductDetailSheet', () => ({
  ProductDetailSheet: () => null,
}));

const sampleProducts: MatchProduct[] = [
  {
    i: 'seed:torriden-dive-in-peeling-gel',
    b: 'Torriden',
    n: 'DIVE IN Peeling Gel',
    c: ['exfoliant'],
    ci: ['aqua', 'panthenol', 'allantoin'],
    tr: ['no-fragrance'],
    t: 1,
    img: 'https://example.com/peeling.png',
    imgs: ['https://example.com/peeling.png'],
    q: 92,
    pop: 80,
    src: 'seed',
  },
  {
    i: 'seed:torriden-balanceful-cica-mask',
    b: 'Torriden',
    n: 'BALANCEFUL Cica Mask',
    c: ['mask'],
    ci: ['aqua', 'centella asiatica extract', 'niacinamide'],
    tr: ['no-fragrance'],
    t: 1,
    img: 'https://example.com/mask.png',
    q: 95,
    pop: 90,
    src: 'seed',
  },
  {
    i: 'seed:torriden-dive-in-serum',
    b: 'Torriden',
    n: 'DIVE IN Low Molecular Hyaluronic Acid Serum',
    c: ['serum'],
    ci: ['aqua', 'sodium hyaluronate', 'panthenol'],
    tr: ['no-fragrance'],
    t: 1,
    img: 'https://example.com/serum.png',
    q: 94,
    pop: 95,
    src: 'seed',
  },
  {
    i: 'seed:torriden-cellmazing-cream',
    b: 'Torriden',
    n: 'CELLMAZING Firming Cream',
    c: ['cream'],
    ci: ['aqua', 'niacinamide', 'adenosine'],
    tr: ['no-fragrance'],
    t: 1,
    img: 'https://example.com/cream.png',
    q: 91,
    pop: 70,
    src: 'seed',
  },
];

let activeProducts: MatchProduct[] = sampleProducts;

vi.mock('../services/match/productDb', async () => {
  const actual = await vi.importActual<typeof import('../services/match/productDb')>(
    '../services/match/productDb',
  );
  return {
    ...actual,
    loadProductDb: async () => buildIndexes(activeProducts),
  };
});

describe('BrandScreen R4 mobile & desktop layout contracts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    activeProducts = sampleProducts;
  });

  it('uses single-row horizontal chip scroll, lg:px-6 container, and lg: hero breakpoints without sm:', async () => {
    render(
      <MemoryRouter>
        <BrandScreen />
      </MemoryRouter>,
    );

    const filterList = await screen.findByTestId('brand-category-filters');
    expect(filterList).toHaveClass('scrollbar-hide');
    expect(filterList).toHaveClass('flex-nowrap');
    expect(filterList).toHaveClass('overflow-x-auto');
    expect(filterList).toHaveClass('lg:mx-0');
    expect(filterList).toHaveClass('lg:px-0');
    expect(filterList).not.toHaveClass('chip-scroll');
    expect(filterList).not.toHaveClass('lg:flex-wrap');
    expect(filterList.parentElement).toHaveClass('flex-col');
    expect(filterList.parentElement).toHaveClass('gap-2.5');
    expect(filterList.parentElement).not.toHaveClass('lg:flex-row');
    expect(filterList.parentElement).not.toHaveClass('sm:flex-row');

    const tabs = within(filterList).getAllByRole('tab');
    for (const tab of tabs) {
      expect(tab).toHaveClass('min-h-9');
      expect(tab).toHaveClass('shrink-0');
      expect(tab).toHaveClass('whitespace-nowrap');
    }

    const hero = screen.getByTestId('brand-hero');
    const mainContainer = hero.parentElement;
    expect(mainContainer).toHaveClass('px-4');
    expect(mainContainer).toHaveClass('lg:px-6');
    expect(mainContainer).not.toHaveClass('sm:px-6');

    const topActivesBox = screen.getByTestId('brand-top-actives').parentElement;
    expect(topActivesBox).toHaveClass('col-span-2');
    expect(topActivesBox).toHaveClass('lg:col-span-1');
    expect(topActivesBox).not.toHaveClass('sm:col-span-1');
    expect(hero.querySelector('.grid-cols-2')).toHaveClass('lg:grid-cols-3');
  });

  it('renders custom left-aligned Radix Select sort control (no native select) and re-sorts products', async () => {
    activeProducts = [
      {
        i: 'seed:torriden-zeta-cream',
        b: 'Torriden',
        n: 'Zeta Cream',
        c: ['cream'],
        ci: ['aqua', 'glycerin', 'fragrance'],
        tr: ['fragrance'],
        t: 1,
        img: 'https://example.com/zeta.png',
        q: 98,
        src: 'seed',
      },
      {
        i: 'seed:torriden-alpha-cream',
        b: 'Torriden',
        n: 'Alpha Cream',
        c: ['cream'],
        ci: ['aqua', 'glycerin', 'parfum'],
        tr: ['fragrance'],
        t: 1,
        img: 'https://example.com/alpha.png',
        q: 75,
        src: 'seed',
      },
      {
        i: 'seed:torriden-beta-cream',
        b: 'Torriden',
        n: 'Beta Cream',
        c: ['cream'],
        ci: ['aqua', 'panthenol'],
        tr: ['no-fragrance', 'no-essential-oils'],
        t: 1,
        img: 'https://example.com/beta.png',
        q: 88,
        src: 'seed',
      },
    ];

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <BrandScreen />
      </MemoryRouter>,
    );

    const sortTrigger = await screen.findByTestId('brand-sort-trigger');
    expect(document.querySelector('select')).toBeNull();
    expect(sortTrigger).toHaveAttribute('aria-label', 'Сортировка');
    expect(sortTrigger.parentElement).toHaveClass('justify-start');
    expect(sortTrigger.parentElement).not.toHaveClass('self-end');

    const getRowTitles = () =>
      screen
        .getAllByTestId('brand-product-row')
        .map((row) => row.querySelector('button.line-clamp-2')?.textContent);

    // Default sort: score descending (98, 88, 75)
    expect(getRowTitles()).toEqual(['Zeta Cream', 'Beta Cream', 'Alpha Cream']);

    // Switch to alphabetical A-Z
    await user.click(sortTrigger);
    await user.click(await screen.findByRole('option', { name: 'По названию А–Я' }));
    expect(getRowTitles()).toEqual(['Alpha Cream', 'Beta Cream', 'Zeta Cream']);

    // Switch to fragrance-free first
    await user.click(sortTrigger);
    await user.click(await screen.findByRole('option', { name: 'Сначала без отдушек' }));
    expect(getRowTitles()[0]).toBe('Beta Cream');
  });

  it('omits filter/sort controls when categories <= 1 and productCount <= 2', async () => {
    activeProducts = [
      {
        i: 'seed:torriden-one',
        b: 'Torriden',
        n: 'Only Cream One',
        c: ['cream'],
        ci: ['aqua', 'glycerin'],
        tr: ['no-fragrance'],
        t: 1,
        img: 'https://example.com/one.png',
        q: 90,
        src: 'seed',
      },
      {
        i: 'seed:torriden-two',
        b: 'Torriden',
        n: 'Only Cream Two',
        c: ['cream'],
        ci: ['aqua', 'panthenol'],
        tr: ['no-fragrance'],
        t: 1,
        img: 'https://example.com/two.png',
        q: 88,
        src: 'seed',
      },
    ];

    render(
      <MemoryRouter>
        <BrandScreen />
      </MemoryRouter>,
    );

    await screen.findAllByTestId('brand-product-row');
    expect(screen.queryByTestId('brand-category-filters')).toBeNull();
    expect(screen.queryByTestId('brand-sort-trigger')).toBeNull();
  });

  it('renders brand-lines in a 2-column grid with enlarged cards', async () => {
    render(
      <MemoryRouter>
        <BrandScreen />
      </MemoryRouter>,
    );

    const linesSection = await screen.findByTestId('brand-lines');
    const grid = linesSection.querySelector('.grid');
    expect(grid).not.toBeNull();
    expect(grid).toHaveClass('grid-cols-2');
    expect(grid).toHaveClass('gap-3');
    expect(grid).toHaveClass('lg:gap-4');
    expect(grid).not.toHaveClass('lg:grid-cols-4');

    const lineButton = within(linesSection).getByRole('button', { name: /DIVE-IN/i });
    expect(lineButton).toHaveClass('w-full');
    expect(lineButton).not.toHaveClass('w-38');
    expect(lineButton).not.toHaveClass('shrink-0');

    const imageBox = lineButton.firstElementChild;
    expect(imageBox).toHaveClass('h-36');
    expect(imageBox).toHaveClass('lg:h-44');
  });

  it('passes catalogProductId in router navigation state when analyzing a product', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <BrandScreen />
      </MemoryRouter>,
    );

    const rows = await screen.findAllByTestId('brand-product-row');
    const firstRowAnalyzeBtn = within(rows[0]).getByRole('button', { name: /Разобрать|Analyze/i });
    await user.click(firstRowAnalyzeBtn);

    expect(mockSetCurrentAnalysis).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith('/result', {
      state: {
        brand: { name: 'Torriden', slug: 'torriden' },
        catalogProductId: expect.any(String),
      },
    });
  });

  it('renders 2-tier mobile product cards without break-words on titles and keeps visible analyze labels', async () => {
    render(
      <MemoryRouter>
        <BrandScreen />
      </MemoryRouter>,
    );

    const rows = await screen.findAllByTestId('brand-product-row');
    expect(rows.length).toBeGreaterThanOrEqual(4);

    for (const row of rows) {
      expect(row).toHaveClass('flex-col');
      expect(row).toHaveClass('lg:flex-row');
    }

    const titleBtn = screen
      .getAllByRole('button', { name: 'BALANCEFUL Cica Mask' })
      .find((el) => el.className.includes('line-clamp-2'));
    expect(titleBtn).toBeDefined();
    expect(titleBtn).not.toHaveClass('break-words');

    const topHitRows = screen.getAllByTestId('brand-top-hit-row');
    expect(topHitRows.length).toBe(4);
    for (const hit of topHitRows) {
      expect(hit).toHaveClass('flex-col');
      expect(hit).toHaveClass('lg:flex-row');
      expect(within(hit).getByRole('button', { name: /Разобрать|Analyze/i })).toBeInTheDocument();
      expect(within(hit).getByRole('button', { name: /Сравнить|Compare/i })).toBeInTheDocument();
    }
  });

  it('places Torriden DIVE IN Peeling Gel in exfoliant group instead of mask', async () => {
    render(
      <MemoryRouter>
        <BrandScreen />
      </MemoryRouter>,
    );

    const exfoliantGroup = await screen.findByTestId('brand-group-exfoliant');
    expect(within(exfoliantGroup).getByText('DIVE IN Peeling Gel')).toBeInTheDocument();

    const maskGroup = screen.getByTestId('brand-group-mask');
    expect(within(maskGroup).queryByText('DIVE IN Peeling Gel')).not.toBeInTheDocument();
  });
});
