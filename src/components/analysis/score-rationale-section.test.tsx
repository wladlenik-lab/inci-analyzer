/**
 * Разбор балла в hero-карточке: строки слагаемых + итог.
 *
 * Отдельный тест нужен потому, что разбор — это единственное место, где
 * приложение обещает объяснить число. Если rows не отрендерятся (или итог
 * поедет), пользователь получит «8 из 10» без объяснения — ровно то, что
 * чинит эта фича.
 */
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ScoreRationaleSection } from './ScoreRationaleSection';
import { useAppStore } from '../../store';
import type { NarrativeModel } from '../../services/narrative';
import type { ScorePart } from '../../types';

vi.mock('../../store', () => ({ useAppStore: vi.fn() }));
vi.mock('../../i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, tt: (k: string) => k }),
}));

const mockUseAppStore = vi.mocked(useAppStore);

const narrative = {
  rationale: [
    { id: 'goal', title: 'Соответствие вашей цели', score: 8, subline: 'x', contributors: [] },
  ],
} as unknown as NarrativeModel;

const parts: ScorePart[] = [
  { id: 'base', labelKey: 'scorePart.base', points: 5 },
  { id: 'actives', labelKey: 'scorePart.actives', points: 2.4 },
  { id: 'irritants', labelKey: 'scorePart.irritants', points: -0.8 },
  { id: 'rounding', labelKey: 'scorePart.rounding', points: 0.4 },
];

describe('ScoreRationaleSection · разбор балла', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue({
      profile: { language: 'ru' },
      currentAnalysis: { overallScore: 7, scoreParts: parts },
    } as any);
  });

  it('рендерит каждую строку слагаемых и подпись из i18n', () => {
    render(<ScoreRationaleSection narrative={narrative} />);
    expect(screen.getByTestId('narrative-score-math-title')).toBeInTheDocument();
    expect(screen.getByText('scorePart.base')).toBeInTheDocument();
    expect(screen.getByText('scorePart.irritants')).toBeInTheDocument();
    expect(screen.getAllByTestId('narrative-score-part-row')).toHaveLength(4);
  });

  it('показывает знаку и величину вклада, а итог — равным общему баллу', () => {
    render(<ScoreRationaleSection narrative={narrative} />);
    expect(screen.getByText('+5.0')).toBeInTheDocument();
    expect(screen.getByText('−0.8')).toBeInTheDocument();
    expect(screen.getByTestId('narrative-score-parts-total').textContent).toBe('7/10');
  });

  it('без scoreParts (анализы из истории) разбор не показывается, профиль остаётся', () => {
    mockUseAppStore.mockReturnValue({
      profile: { language: 'ru' },
      currentAnalysis: { overallScore: 7 },
    } as any);
    render(<ScoreRationaleSection narrative={narrative} />);
    expect(screen.queryByTestId('narrative-score-math-title')).toBeNull();
    expect(screen.getByText('Соответствие вашей цели')).toBeInTheDocument();
  });

  it('не показывает даже строки слагаемых, если числовой балл скрыт', () => {
    mockUseAppStore.mockReturnValue({
      profile: { language: 'ru' },
      currentAnalysis: { overallScore: 5, scoreWithheld: true, scoreParts: parts },
    } as any);
    render(<ScoreRationaleSection narrative={narrative} />);
    expect(screen.queryByTestId('narrative-score-math-title')).toBeNull();
    expect(screen.queryByTestId('narrative-score-part-row')).toBeNull();
    expect(screen.queryByTestId('narrative-score-parts-total')).toBeNull();
    expect(screen.getByText('Соответствие вашей цели')).toBeInTheDocument();
  });
});
