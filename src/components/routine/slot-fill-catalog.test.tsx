import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as local from '../../services/localAnalysisService';
import { isAdvisable } from '../../services/match/fitFirst';
import { loadProductDb } from '../../services/match/productDb';
import type { PlanSlot } from '../../services/routine';
import { useAppStore } from '../../store';
import { SlotFillModal } from './SlotFillModal';

/** Первая проверка ждёт загрузку базы ингредиентов. */
const LOADING = { timeout: 15000 };
const gap = (type: 'serum' | 'cream' | 'toner', tag: string): PlanSlot => ({
  slotKey: `pm:${type}:${tag}`,
  order: 0,
  missingSlot: { type, wantedActives: [tag] } as PlanSlot['missingSlot'],
  reasons: [],
  tags: [],
});

const openCatalog = (slot: PlanSlot) => {
  render(<SlotFillModal slot={slot} onClose={vi.fn()} />);
  fireEvent.click(screen.getByTestId('slot-tab-catalog'));
};

describe('«Заполнить шаг» из каталога', () => {
  beforeEach(() => {
    const { profile } = useAppStore.getState();
    useAppStore.setState({
      profile: { ...profile, language: 'ru', personalized: true, pregnancy: true, allergies: [] },
    });
  });

  it('беременной не предлагает сыворотки с ретиноидами', async () => {
    openCatalog(gap('serum', 'retinoid'));
    expect(await screen.findByText(/Ничего|нет|Нет/, {}, LOADING)).toBeTruthy();
    expect(screen.queryAllByTestId(/^slot-rec-/)).toEqual([]);
  });

  it('предлагает только то, что подходит', async () => {
    openCatalog(gap('cream', 'ceramide'));
    const rows = await screen.findAllByTestId(/^slot-rec-/, {}, LOADING);
    const { products } = await loadProductDb();
    const { profile } = useAppStore.getState();
    for (const row of rows) {
      const product = products.find(({ i }) => row.dataset.testid === `slot-rec-${i}`)!;
      expect(await isAdvisable(product, profile), product.n).toBe(true);
    }
  });

  it('сбой проверки назван сбоем', async () => {
    const { profile } = useAppStore.getState();
    useAppStore.setState({ profile: { ...profile, allergies: ['Ланолин'] } });
    const broken = vi.spyOn(local, 'analyzeProductLocally').mockRejectedValue(new Error('сеть'));
    openCatalog(gap('cream', 'ceramide'));
    await waitFor(() => expect(screen.getByText(/Не удалось загрузить/)).toBeTruthy(), LOADING);
    broken.mockRestore();
  });
});
