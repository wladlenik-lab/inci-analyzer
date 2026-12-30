import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { ProductDetailSheet } from './ProductDetailSheet';
import { buildCatalogFormulaSummary, buildCatalogShortDescription } from './catalogFormulaSummary';
import type { GoalResult } from '../../services/match/goalEngine';
import type { MatchProduct } from '../../services/match/types';
import type { CuratedFaceProduct, FaceAssessment } from '../../services/match/faceTypes';

vi.mock('motion/react', () => ({
  motion: {
    div: ({ children, ...rest }: React.HTMLAttributes<HTMLDivElement>) => (
      <div {...rest}>{children}</div>
    ),
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const LONG_CI = [
  'aqua',
  'dipropylene glycol',
  'cellulose',
  'butylene glycol',
  '1,2-hexanediol',
  'gluconolactone',
  'sodium hyaluronate',
  'hydrolyzed hyaluronic acid',
  'panthenol',
  'allantoin',
  'ceramide np',
  'betaine',
  'trehalose',
  'madecassoside',
  'centella asiatica extract',
  'portulaca oleracea extract',
  'chamomilla recutita flower extract',
  'malachite extract',
  'polyglyceryl-10 laurate',
  'carbomer',
  'tromethamine',
  'ethylhexylglycerin',
  'xanthan gum',
  'disodium edta',
  'propanediol',
  'pentylene glycol',
  'glycerin',
  'sodium acetylated hyaluronate',
  'hydrolyzed sodium hyaluronate',
  'potassium hyaluronate',
  'hydroxypropyltrimonium hyaluronate',
  'sodium hyaluronate crosspolymer',
  'caprylyl glycol',
  'tocopherol',
  'cholesterol',
  'hydrogenated lecithin',
  'stearic acid',
  'phytosphingosine',
];

function makeGoalResult(over: Partial<MatchProduct> = {}, matched: string[] = []): GoalResult {
  const product: MatchProduct = {
    i: 'seed:torriden-dive-in-peeling-gel',
    b: 'Torriden',
    n: 'DIVE IN Peeling Gel',
    c: ['exfoliant'],
    ci: LONG_CI,
    hero: ['gluconolactone', 'sodium hyaluronate', 'panthenol'],
    tr: ['no-fragrance', 'no-alcohol'],
    t: 1,
    img: '',
    q: 92,
    src: 'seed',
    ...over,
  };
  return {
    product,
    score: 90,
    percent: 85,
    matchedMarkers: matched.length,
    totalSignals: matched.length,
    matched,
    matchedTraits: ['no-fragrance'],
    matchedConcerns: [],
  };
}

const t = (key: string, params?: Record<string, unknown>) => {
  if (params && 'count' in params) return `${key}:${params.count}`;
  return key;
};

describe('buildCatalogFormulaSummary', () => {
  it('возвращает до 6 ключевых активов и не смешивает их с POSITIVE_TRAITS', () => {
    const res = makeGoalResult({}, ['hc:exfoliant', 'no-fragrance', 'gluconolactone']);
    const summary = buildCatalogFormulaSummary(res.product, new Set(res.matched), 'ru');

    expect(summary.totalCount).toBe(LONG_CI.length);
    expect(summary.keyActives.length).toBeGreaterThan(0);
    expect(summary.keyActives.length).toBeLessThanOrEqual(6);
    expect(summary.keyActives[0]).toBe('gluconolactone');
    expect(summary.keyActives).not.toContain('hc:exfoliant');
    expect(summary.keyActives).not.toContain('no-fragrance');

    expect(summary.highlights.length).toBeGreaterThanOrEqual(2);
    expect(summary.highlights.length).toBeLessThanOrEqual(4);
    const highlightLabels = summary.highlights.map((h) => h.label).join(' | ');
    expect(highlightLabels).toMatch(/Отшелушивание.*PHA/);
    expect(highlightLabels).not.toMatch(/отдушек|спирта/i);
  });
});

describe('ProductDetailSheet', () => {
  const renderSheet = (result: GoalResult | null, language: 'ru' | 'en' = 'ru') =>
    render(
      <MemoryRouter initialEntries={['/match']}>
        <Routes>
          <Route
            path="/match"
            element={
              <ProductDetailSheet
                result={result}
                inWishlist={false}
                inBag={false}
                language={language}
                onToggleWishlist={vi.fn()}
                onAddToBag={vi.fn()}
                onCopyProduct={vi.fn()}
                onClose={vi.fn()}
                t={t}
              />
            }
          />
          <Route path="/result" element={<div data-testid="result-route" />} />
          <Route path="/ingredient/:name" element={<div data-testid="ingredient-route" />} />
        </Routes>
      </MemoryRouter>,
    );

  it('по умолчанию показывает компактную сводку и дисклеймер без стены из 38 пиллов', () => {
    renderSheet(makeGoalResult());

    expect(screen.getByTestId('match-composition-note')).toBeVisible();
    expect(screen.getByTestId('match-sheet-ingredient-count')).toHaveTextContent(
      `match.detail.ingredientsRecognized:${LONG_CI.length}`,
    );
    expect(screen.getByTestId('match-sheet-key-actives').querySelectorAll('button').length).toBe(6);
    expect(screen.getByTestId('match-sheet-highlights')).toBeInTheDocument();

    const toggle = screen.getByTestId('match-sheet-toggle-ingredients');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent(`match.detail.showAllIngredients:${LONG_CI.length}`);
    expect(screen.queryByTestId('match-inci-disodium edta')).toBeNull();
    expect(screen.getByTestId('match-sheet-full-analysis')).toBeVisible();
  });

  it('раскрывает и сворачивает полный список ингредиентов по кнопке', () => {
    renderSheet(makeGoalResult());

    const toggle = screen.getByTestId('match-sheet-toggle-ingredients');
    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent('match.detail.hideAllIngredients');
    expect(screen.getByTestId('match-inci-disodium edta')).toBeInTheDocument();
    expect(screen.getByTestId('match-inci-phytosphingosine')).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('match-inci-disodium edta')).toBeNull();
  });

  it('сбрасывает раскрытие полного списка при переключении на другой товар', () => {
    const first = makeGoalResult({ i: 'seed:first', n: 'First Product' });
    const second = makeGoalResult({ i: 'seed:second', n: 'Second Product' });

    const { rerender } = render(
      <MemoryRouter initialEntries={['/match']}>
        <ProductDetailSheet
          result={first}
          inWishlist={false}
          inBag={false}
          language="ru"
          onToggleWishlist={vi.fn()}
          onAddToBag={vi.fn()}
          onCopyProduct={vi.fn()}
          onClose={vi.fn()}
          t={t}
        />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId('match-sheet-toggle-ingredients'));
    expect(screen.getByTestId('match-sheet-toggle-ingredients')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByTestId('match-inci-disodium edta')).toBeInTheDocument();

    rerender(
      <MemoryRouter initialEntries={['/match']}>
        <ProductDetailSheet
          result={second}
          inWishlist={false}
          inBag={false}
          language="ru"
          onToggleWishlist={vi.fn()}
          onAddToBag={vi.fn()}
          onCopyProduct={vi.fn()}
          onClose={vi.fn()}
          t={t}
        />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('match-sheet-toggle-ingredients')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.queryByTestId('match-inci-disodium edta')).toBeNull();
  });

  it('кнопка «Разобрать состав целиком» ведёт на /result?src=match&id=...', () => {
    renderSheet(makeGoalResult());

    fireEvent.click(screen.getByTestId('match-sheet-full-analysis'));
    expect(screen.getByTestId('result-route')).toBeInTheDocument();
  });

  it('не рендерит блок «Востребованность в каталоге» (match-sheet-demand) и показывает описание над СОСТАВ', () => {
    renderSheet(
      makeGoalResult({
        dem: 84,
        demSrc: ['retailBreadth', 'seed'],
        description: '  Мягкий пилинг-гель с PHA-кислотой и гиалуронатом натрия.  ',
      }),
    );

    expect(screen.queryByTestId('match-sheet-demand')).toBeNull();
    expect(screen.queryByTestId('match-sheet-demand-why')).toBeNull();

    const descBlock = screen.getByTestId('match-sheet-description');
    expect(descBlock).toHaveTextContent('match.detail.aboutProduct');
    expect(descBlock).toHaveTextContent('Мягкий пилинг-гель с PHA-кислотой и гиалуронатом натрия.');

    const ingredientsHeading = screen.getByText('match.results.ingredients');
    expect(
      descBlock.compareDocumentPosition(ingredientsHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('использует локализованный description по текущему языку', () => {
    renderSheet(
      makeGoalResult({
        description: {
          ru: 'Русское описание сыворотки.',
          en: 'English serum description.',
        },
      }),
      'en',
    );

    expect(screen.getByTestId('match-sheet-description')).toHaveTextContent(
      'English serum description.',
    );
  });

  it('не дублирует face.support.reason, когда FaceEvidence уже отрендерен, и использует его при !result.face', () => {
    const faceReasonRu = 'Ниацинамид 5% и центелла для ровного тона.';
    const faceProduct: CuratedFaceProduct = {
      id: 'face:test',
      brand: 'Torriden',
      name: 'DIVE IN Cream',
      formulaVersion: '1',
      market: 'RU',
      category: 'cream',
      role: 'moisturizer',
      rinseOff: false,
      rawInci: ['aqua', 'niacinamide'],
      formulaSource: { url: 'https://example.com', checkedAt: '2026-01-01', kind: 'manufacturer' },
      complete: true,
      support: [
        {
          goal: 'marks',
          level: 'direct',
          basis: 'formula',
          sources: [],
          reason: { ru: faceReasonRu, en: 'Niacinamide 5% and centella for tone.' },
        },
      ],
      comfort: ['combination'],
      activeLevel: 'basic',
      pregnancy: 'not-assessed',
      caveat: { ru: 'Только для наружного применения.', en: 'For external use only.' },
      offers: [],
    };
    const faceAssessment: FaceAssessment = {
      support: faceProduct.support[0],
      status: 'eligible',
      components: { fit: 1, tolerance: 1, value: 1, popularity: 1, retailer: 1 },
    };

    const withFace = makeGoalResult({
      c: ['cream'],
      ci: ['aqua', 'niacinamide'],
      hero: ['niacinamide'],
      face: faceProduct,
    });
    withFace.face = faceAssessment;

    const { unmount } = renderSheet(withFace, 'ru');
    expect(screen.getByTestId(`match-evidence-reason-${withFace.product.i}`)).toHaveTextContent(
      faceReasonRu,
    );
    expect(screen.getByTestId('match-sheet-description')).not.toHaveTextContent(faceReasonRu);
    unmount();

    const withoutFaceResult = makeGoalResult({
      c: ['cream'],
      ci: ['aqua', 'niacinamide'],
      hero: ['niacinamide'],
      face: faceProduct,
    });
    renderSheet(withoutFaceResult, 'ru');
    expect(screen.getByTestId('match-sheet-description')).toHaveTextContent(faceReasonRu);
  });

  it('генерирует падежно-безопасный RU/EN fallback при отсутствии description, включая other и ci=[]', () => {
    const res = makeGoalResult({
      c: ['spf'],
      spf: 50,
      ci: ['aqua', 'niacinamide', 'sodium hyaluronate'],
      hero: ['niacinamide', 'sodium hyaluronate'],
      tr: ['no-fragrance'],
    });
    const summaryRu = buildCatalogFormulaSummary(res.product, new Set(), 'ru');
    const descRu = buildCatalogShortDescription(res.product, summaryRu, 'ru');
    expect(descRu).toContain('Солнцезащитное средство (SPF 50)');
    expect(descRu).toContain('без отдушек');
    expect(descRu).toContain('Ключевые компоненты:');
    expect(descRu).toContain('Ниацинамид');
    expect(descRu).not.toMatch(/(?:^|\s)с\s+[А-ЯЁ]/u);
    expect(descRu).not.toMatch(/no-fragrance|hair_mask|hc:/);

    const summaryEn = buildCatalogFormulaSummary(res.product, new Set(), 'en');
    const descEn = buildCatalogShortDescription(res.product, summaryEn, 'en');
    expect(descEn).toContain('Sunscreen (SPF 50)');
    expect(descEn).toContain('fragrance-free');
    expect(descEn).toContain('Key actives:');

    // 'other' category + ci.length === 0: no "0 компонентов" and non-empty text
    const emptyOther = makeGoalResult({
      c: [],
      ci: [],
      hero: [],
      tr: [],
    });
    const emptyRu = buildCatalogShortDescription(
      emptyOther.product,
      buildCatalogFormulaSummary(emptyOther.product, new Set(), 'ru'),
      'ru',
    );
    expect(emptyRu).toBe('Косметическое средство.');
    expect(emptyRu).not.toMatch(/0\s+компонент/i);

    const emptyEn = buildCatalogShortDescription(
      emptyOther.product,
      buildCatalogFormulaSummary(emptyOther.product, new Set(), 'en'),
      'en',
    );
    expect(emptyEn).toBe('Skincare product.');

    // Both keyActives & highlights empty, ci.length > 0: recognized count sentence
    const inertOnly = makeGoalResult({
      c: ['toner'],
      ci: ['aqua', 'carbomer', 'disodium edta'],
      hero: [],
      tr: [],
    });
    const inertRu = buildCatalogShortDescription(
      inertOnly.product,
      buildCatalogFormulaSummary(inertOnly.product, new Set(), 'ru'),
      'ru',
    );
    expect(inertRu).toContain('Тонер.');
    expect(inertRu).toContain('3 распознанных компонента');

    const inertEn = buildCatalogShortDescription(
      inertOnly.product,
      buildCatalogFormulaSummary(inertOnly.product, new Set(), 'en'),
      'en',
    );
    expect(inertEn).toContain('Toner.');
    expect(inertEn).toContain('3 recognized ingredients.');

    // Hair sub-category uses human label, never raw snake_case key
    const hairMask = makeGoalResult({
      c: ['hair'],
      hc: 'hair_mask',
      ci: [],
      hero: [],
      tr: [],
    });
    const hairDescRu = buildCatalogShortDescription(
      hairMask.product,
      buildCatalogFormulaSummary(hairMask.product, new Set(), 'ru'),
      'ru',
    );
    expect(hairDescRu).toBe('Маска для волос.');
    expect(hairDescRu).not.toContain('hair_mask');

    // Leading uppercase acronyms like 'UV filter system' must keep their casing in EN
    const uvbOnly = makeGoalResult({
      c: ['spf'],
      spf: 30,
      ci: ['aqua', 'ethylhexyl methoxycinnamate', 'glycerin'],
      hero: [],
      tr: [],
    });
    const uvbSummaryEn = buildCatalogFormulaSummary(uvbOnly.product, new Set(), 'en');
    expect(uvbSummaryEn.highlights.some((h) => h.label === 'UV filter system')).toBe(true);
    const uvbDescEn = buildCatalogShortDescription(uvbOnly.product, uvbSummaryEn, 'en');
    expect(uvbDescEn).toContain('UV filter system');
    expect(uvbDescEn).toContain('hydrating base');
    expect(uvbDescEn).not.toContain('uV filter system');
  });
});
