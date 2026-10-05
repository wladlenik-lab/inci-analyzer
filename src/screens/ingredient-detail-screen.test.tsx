/**
 * IngredientDetailScreen Tests (Волна 0 — богатая модель + честные уровни)
 */
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { IngredientDetailScreen } from './IngredientDetailScreen';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import type { EnrichedIngredient } from '../services/knowledgeOverlay';
import '@testing-library/jest-dom';

const mockNavigate = vi.fn();

const { mockUseParams, mockGetEnriched } = vi.hoisted(() => ({
  mockUseParams: vi.fn((): { name?: string } => ({ name: 'Glycerin' })),
  mockGetEnriched: vi.fn(),
}));

vi.mock('../store', () => ({
  useAppStore: () => ({ profile: { language: 'ru' } }),
}));

vi.mock('../services/knowledgeOverlay', () => ({
  getEnrichedIngredient: mockGetEnriched,
  localizedReason: (item: { reason: string; reasonEn?: string }, lang: string) =>
    lang === 'en' ? (item.reasonEn ?? item.reason) : item.reason,
}));

vi.mock('../services/cosingLoader', () => ({
  ensureCosingLoaded: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: mockUseParams,
  };
});

const baseCosing: IngredientDBEntry = {
  name: 'Glycerin',
  aliases: [],
  category: 'humectant',
  rating: 'good',
  pregnancySafe: true,
  comedogenic: 0,
  functions: ['humectant'],
  conflicts: [],
  synergies: [],
  skinTypeFit: { oily: 0, dry: 1, sensitive: 0, acne: 0 },
  uvFilterGeneration: null,
  minEffectivePct: null,
  maxSafePct: null,
  typicalConcentration: '',
  fungalAcneSafe: null,
  endocrineDisruptor: null,
  carcinogenFlag: null,
  allergenFlag: null,
  description: '',
  notes: '',
  source: 'test',
  tier: 2,
  verified: true,
  evidenceTier: 'expert',
};

function makeEnriched(
  opts: {
    name?: string;
    rating?: string;
    pregnancySafe?: boolean | null;
    description?: string;
    conflicts?: EnrichedIngredient['conflicts'];
    synergies?: EnrichedIngredient['synergies'];
    overlay?: EnrichedIngredient['overlay'];
    cosing?: Partial<IngredientDBEntry> | null;
  } = {},
): EnrichedIngredient {
  const cosing =
    opts.cosing === null ? null : ({ ...baseCosing, ...(opts.cosing ?? {}) } as IngredientDBEntry);
  return {
    cosing,
    overlay: opts.overlay ?? null,
    name: opts.name ?? 'Glycerin',
    description: opts.description ?? 'Test humectant',
    category: 'humectant',
    rating: opts.rating ?? 'good',
    functions: ['humectant'],
    pregnancySafe: opts.pregnancySafe ?? cosing?.pregnancySafe ?? null,
    comedogenic: cosing?.comedogenic ?? 0,
    conflicts: opts.conflicts ?? [],
    synergies: opts.synergies ?? [],
    workingConcentrations: null,
    bestFor: [],
    avoidIf: [],
    usageTiming: null,
    usageTimingEn: null,
    isEnriched: true,
  };
}

describe('IngredientDetailScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseParams.mockReturnValue({ name: 'Glycerin' });
    mockGetEnriched.mockResolvedValue(makeEnriched());
  });

  const renderScreen = () =>
    render(
      <MemoryRouter>
        <IngredientDetailScreen />
      </MemoryRouter>,
    );

  it('shows not found when ingredient is missing from database', async () => {
    mockGetEnriched.mockResolvedValue(null);
    renderScreen();
    await waitFor(() => {
      expect(screen.getByText('Ингредиент не найден')).toBeTruthy();
    });
    expect(mockGetEnriched).toHaveBeenCalled();
  });

  it('shows not found when route name param is missing', async () => {
    mockUseParams.mockReturnValue({});
    mockGetEnriched.mockClear();
    renderScreen();
    await waitFor(() => {
      expect(screen.getByText('Ингредиент не найден')).toBeTruthy();
    });
    expect(mockGetEnriched).not.toHaveBeenCalled();
  });

  it('renders expert ingredient with safe pregnancy and expert badges', async () => {
    renderScreen();
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Глицерин' })).toBeTruthy();
    });
    expect(screen.getByText('Glycerin')).toBeTruthy();
    expect(screen.getByText('безопасно')).toBeTruthy();
    expect(screen.getByText('Беременность')).toBeTruthy();
    // Честный бейдж источника + рейтинг только для экспертных записей.
    expect(screen.getByText('Курировано экспертом')).toBeTruthy();
    expect(screen.getByText('Безопасен')).toBeTruthy();
  });

  it('renders RED unsafe (not caution) when pregnancySafe is false', async () => {
    mockGetEnriched.mockResolvedValue(
      makeEnriched({ cosing: { pregnancySafe: false }, pregnancySafe: false }),
    );
    renderScreen();
    await waitFor(() => {
      expect(screen.getByText('избегать')).toBeTruthy();
    });
    // Не должно быть жёлтой «осторожности» для небезопасного ингредиента.
    expect(screen.queryByText('с осторожностью')).toBeNull();
  });

  it('renders caution for salicylic acid (caution pattern)', async () => {
    mockUseParams.mockReturnValue({ name: 'Salicylic Acid' });
    mockGetEnriched.mockResolvedValue(
      makeEnriched({
        name: 'Salicylic Acid',
        cosing: { pregnancySafe: null },
        pregnancySafe: null,
      }),
    );
    renderScreen();
    await waitFor(() => {
      expect(screen.getByText('с осторожностью')).toBeTruthy();
    });
  });

  it('renders pregnancy unknown when data is missing', async () => {
    mockGetEnriched.mockResolvedValue(
      makeEnriched({ cosing: { pregnancySafe: null }, pregnancySafe: null }),
    );
    renderScreen();
    await waitFor(() => {
      expect(screen.getByText('нет данных')).toBeTruthy();
    });
    expect(screen.getByText('Беременность')).toBeTruthy();
  });

  it('does NOT claim expert safety for class_inferred entries', async () => {
    mockGetEnriched.mockResolvedValue(
      makeEnriched({
        name: 'Acetyl Hexapeptide-8',
        cosing: { evidenceTier: 'class_inferred', verified: false, pregnancySafe: true },
        pregnancySafe: true,
      }),
    );
    renderScreen();
    await waitFor(() => {
      expect(screen.getByText('Оценка по классу вещества')).toBeTruthy();
    });
    // Класс-наследие не даёт ни «Безопасен», ни «Проверено экспертами», ни «безопасно».
    expect(screen.getByText('Нет экспертной оценки')).toBeTruthy();
    expect(screen.queryByText('Безопасен')).toBeNull();
    expect(screen.queryByText('Проверено экспертами')).toBeNull();
    expect(screen.getByText('нет данных')).toBeTruthy();
  });

  it('shows registry-only badge for bare COSING entries', async () => {
    mockGetEnriched.mockResolvedValue(
      makeEnriched({
        name: 'Some Rare Inci',
        rating: 'unknown',
        cosing: { evidenceTier: 'registry_only', verified: false, pregnancySafe: null },
        pregnancySafe: null,
        description: '',
      }),
    );
    renderScreen();
    await waitFor(() => {
      expect(screen.getByText('Только реестр COSING')).toBeTruthy();
    });
    expect(screen.queryByText('Проверено экспертами')).toBeNull();
  });

  it('renders conflicts and synergies with reasons and severity', async () => {
    mockGetEnriched.mockResolvedValue(
      makeEnriched({
        name: 'L-Ascorbic Acid',
        conflicts: [{ with: 'Niacinamide', reason: 'Разный pH', severity: 'medium' }],
        synergies: [{ with: 'Tocopherol', reason: 'Стабилизация' }],
      }),
    );
    mockUseParams.mockReturnValue({ name: 'L-Ascorbic Acid' });
    renderScreen();
    await waitFor(() => {
      expect(screen.getByText('Конфликты')).toBeTruthy();
    });
    expect(screen.getByText('Niacinamide')).toBeTruthy();
    expect(screen.getByText('Разный pH')).toBeTruthy();
    expect(screen.getByText('средняя')).toBeTruthy();
    expect(screen.getByText('Синергии')).toBeTruthy();
    expect(screen.getByText('Tocopherol')).toBeTruthy();
    expect(screen.getByText('Стабилизация')).toBeTruthy();
  });

  it('НЕ показывает комедогенность как проверенную для class_inferred (Ступень 1)', async () => {
    mockUseParams.mockReturnValue({ name: 'Acetyl Hexapeptide-8' });
    mockGetEnriched.mockResolvedValue(
      makeEnriched({
        name: 'Acetyl Hexapeptide-8',
        cosing: { evidenceTier: 'class_inferred', verified: false, comedogenic: 0 },
      }),
    );
    renderScreen();
    await waitFor(() => {
      expect(screen.getByText('Оценка по классу вещества')).toBeTruthy();
    });
    // class_inferred comedogenic=0 не должен выдаваться за верифицированное «0/5».
    expect(screen.queryByText('0/5')).toBeNull();
  });

  it('показывает комедогенность для экспертной записи', async () => {
    mockGetEnriched.mockResolvedValue(makeEnriched({ cosing: { comedogenic: 2 } }));
    renderScreen();
    await waitFor(() => {
      expect(screen.getByText('2/5')).toBeTruthy();
    });
  });
});
