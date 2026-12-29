import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import * as Services from '../services';
import { SharedAnalysisScreen } from './SharedAnalysisScreen';
import { encodeSharePreview } from '../utils/sharePreview';

vi.mock('../store', () => ({
  useAppStore: vi.fn(() => ({
    setCurrentAnalysis: vi.fn(),
    isAuthenticated: false,
    profile: { language: 'ru' },
  })),
}));
vi.mock('../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../services', () => ({ getSharedAnalysisById: vi.fn(async () => null) }));
vi.mock('../services/analysisDb', () => ({
  getAnalysis: vi.fn().mockResolvedValue(null),
}));

const navigate = vi.fn();
const params: Record<string, string> = { id: 'abc' };
const searchParams = new URLSearchParams();

vi.mock('react-router', async (orig) => {
  const actual: any = await orig();
  return {
    ...actual,
    useNavigate: () => navigate,
    useParams: () => params,
    useSearchParams: () => [searchParams],
  };
});

const getSharedAnalysisById = Services.getSharedAnalysisById as unknown as ReturnType<typeof vi.fn>;

describe('SharedAnalysisScreen', () => {
  beforeEach(() => {
    (getSharedAnalysisById as any).mockClear?.();
    navigate.mockClear();
  });

  it('shows loading then not found when remote returns null', async () => {
    render(<SharedAnalysisScreen />);
    expect(screen.getByText('result.sharedLoading')).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText('result.sharedNotFound')).toBeTruthy();
    });
  });

  it('shows preview card when remote resolves with metadata', async () => {
    (getSharedAnalysisById as any).mockResolvedValueOnce({
      id: 'abc',
      productTypeRu: 'Сыворотка',
      overallScore: 8,
    });
    render(<SharedAnalysisScreen />);
    await waitFor(() => {
      // Should display the product name from remote metadata
      expect(screen.getByText('Сыворотка')).toBeTruthy();
    });
    // Should NOT navigate to result page (full data lives in owner's IndexedDB)
    expect(navigate).not.toHaveBeenCalled();
  });

  it('FE-01: показывает реальную дату шары (created_at), а не «сегодня»', async () => {
    (getSharedAnalysisById as any).mockResolvedValueOnce({
      id: 'abc',
      productTypeRu: 'Крем',
      overallScore: 6,
      createdAt: '2026-01-15T10:00:00.000Z',
    });
    render(<SharedAnalysisScreen />);
    await waitFor(() => {
      expect(screen.getByText('15.01.2026')).toBeTruthy();
    });
  });

  it('FE-01: без даты не фабрикует текущую (блок даты скрыт)', async () => {
    (getSharedAnalysisById as any).mockResolvedValueOnce({
      id: 'abc',
      productTypeRu: 'Крем',
      overallScore: 6,
      createdAt: null,
    });
    render(<SharedAnalysisScreen />);
    await waitFor(() => {
      expect(screen.getByText('Крем')).toBeTruthy();
    });
    const today = new Date().toLocaleDateString('ru-RU');
    expect(screen.queryByText(today)).toBeNull();
  });

  it('гостевая ссылка показывает карточку сразу, а подделанный балл проигрывает серверу', async () => {
    searchParams.set(
      'p',
      decodeURIComponent(
        encodeSharePreview({ id: 'abc', title: 'Тоник', score: 10, withheld: false, date: '' }),
      ),
    );
    let answer: (value: unknown) => void = () => {};
    (getSharedAnalysisById as any).mockReturnValueOnce(new Promise((done) => (answer = done)));
    render(<SharedAnalysisScreen />);
    expect(screen.getByText('Тоник')).toBeTruthy();
    await waitFor(() => expect(getSharedAnalysisById).toHaveBeenCalled());
    answer({ id: 'abc', productTypeRu: 'Крем', overallScore: 4 });
    await waitFor(() => expect(screen.getByText('Крем')).toBeTruthy());
    expect(screen.queryByText('10')).toBeNull();
    searchParams.delete('p');
  });
});
