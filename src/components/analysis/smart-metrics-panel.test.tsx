import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SmartMetricsPanel } from './SmartMetricsPanel';

const mockUseAppStore = vi.hoisted(() => {
  const store = vi.fn();
  (store as any).getState = vi.fn();
  return store;
});

vi.mock('../../store', () => ({
  useAppStore: mockUseAppStore,
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    tt: (key: string) => key,
  }),
}));

const MotionDiv = ({ children, ...props }: any) => <div {...props}>{children}</div>;
vi.mock('motion/react', () => ({
  motion: new Proxy({} as any, { get: () => MotionDiv }),
}));

describe('SmartMetricsPanel', () => {
  beforeEach(() => {
    const state = {
      profile: { language: 'ru' },
      currentAnalysis: {
        scoreBreakdown: [
          {
            id: 'overall',
            title: 'Общая оценка',
            score: 7,
            summary: 'Итоговая оценка',
            impact: 'positive',
          },
          {
            id: 'actives_concentration',
            title: 'Концентрация активов',
            score: 8,
            summary: 'Есть сильные признаки рабочей концентрации по ключевым активам',
            impact: 'positive',
            weight: 0.35,
          },
          {
            id: 'stability',
            title: 'Стабильность формулы',
            score: 6,
            summary: 'Стабильность выглядит приемлемой, но без явного запаса',
            impact: 'mixed',
            weight: 0.25,
          },
        ],
      },
    };

    mockUseAppStore.mockReturnValue(state as any);
    (mockUseAppStore as any).getState.mockReturnValue(state);
  });

  it('renders real analyzer dimensions instead of derived action metrics', () => {
    render(<SmartMetricsPanel />);

    expect(screen.getByText('Концентрация активов')).toBeTruthy();
    expect(screen.getByText('Стабильность формулы')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
    expect(
      screen.getByText('Есть сильные признаки рабочей концентрации по ключевым активам'),
    ).toBeTruthy();
  });
});
