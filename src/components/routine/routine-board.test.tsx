import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RoutineBoard, PlanSlotList, PlanMessages } from './RoutineBoard';
import type { PlanSlot, PlanMessage } from '../../services/routine';

vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const itemSlot: PlanSlot = {
  slotKey: 'am:cleanser',
  order: 0,
  item: {
    id: '1',
    name: 'My Cleanser',
    productType: 'cleanser',
    ingredients: [],
    addedAt: '2024-01-01',
    timeOfDay: 'am',
  },
  reasons: [{ key: 'cosmeticBag.mentor.reasonChosen', params: { product: 'My Cleanser', goals: 'hydration' } }],
  tags: ['cleanser'],
};

const missingSlot: PlanSlot = {
  slotKey: 'am:spf',
  order: 1,
  missingSlot: { type: 'spf', wantedActives: ['spf'] },
  reasons: [{ key: 'cosmeticBag.mentor.reasonMissing', params: { type: 'spf', actives: 'spf' } }],
  tags: ['spf'],
};

const onAddProduct = vi.fn();

describe('RoutineBoard (engine renderer)', () => {
  beforeEach(() => {
    onAddProduct.mockClear();
  });

  it('renders own product with reason', () => {
    render(<RoutineBoard phase="am" slots={[itemSlot]} lang="ru" onAddProduct={onAddProduct} />);
    expect(screen.getByText('My Cleanser')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.mentor.reasonChosen')).toBeTruthy();
    expect(screen.getByTestId('plan-slot-item')).toBeTruthy();
  });

  it('renders missingSlot as "what to buy" recommendation', () => {
    render(<RoutineBoard phase="am" slots={[missingSlot]} lang="ru" onAddProduct={onAddProduct} />);
    const missing = screen.getByTestId('plan-slot-missing');
    expect(missing).toBeTruthy();
    expect(screen.getByText('cosmeticBag.mentor.reasonMissing')).toBeTruthy();
  });

  it('shows empty hint when phase has no slots', () => {
    render(<RoutineBoard phase="pm" slots={[]} lang="ru" onAddProduct={onAddProduct} />);
    expect(screen.getByTestId('plan-slots-empty')).toBeTruthy();
  });

  it('calls onAddProduct when add button clicked', () => {
    render(<RoutineBoard phase="am" slots={[itemSlot]} lang="ru" onAddProduct={onAddProduct} />);
    const addBtn = screen.getAllByRole('button').find((b) => b.textContent?.includes('cosmeticBag.boardAddProduct'));
    expect(addBtn).toBeTruthy();
    fireEvent.click(addBtn!);
    expect(onAddProduct).toHaveBeenCalled();
  });
});

describe('PlanSlotList', () => {
  it('renders mixed slots in order', () => {
    render(<PlanSlotList slots={[itemSlot, missingSlot]} lang="ru" />);
    expect(screen.getAllByTestId('plan-slot-item')).toHaveLength(1);
    expect(screen.getAllByTestId('plan-slot-missing')).toHaveLength(1);
  });

  it('supports custom empty text key', () => {
    render(<PlanSlotList slots={[]} lang="ru" emptyTextKey="cosmeticBag.cards.previewEmptyBag" />);
    expect(screen.getByText('cosmeticBag.cards.previewEmptyBag')).toBeTruthy();
  });

  it('hides edit/remove/reorder buttons when no actions prop is passed', () => {
    render(<PlanSlotList slots={[itemSlot]} lang="ru" />);
    expect(screen.queryByTestId('plan-slot-edit')).toBeNull();
    expect(screen.queryByTestId('plan-slot-remove')).toBeNull();
    expect(screen.queryByTestId('plan-slot-move-up')).toBeNull();
    expect(screen.queryByTestId('plan-slot-move-down')).toBeNull();
  });

  it('renders edit/remove/reorder buttons when actions are provided', () => {
    const actions = { onEdit: vi.fn(), onRemove: vi.fn(), onReorder: vi.fn() };
    // Two item-slots so reorder buttons are enabled in the middle.
    const secondSlot: PlanSlot = { ...itemSlot, slotKey: 'am:toner', item: { ...itemSlot.item!, id: '2', name: 'My Toner' } };
    render(<PlanSlotList slots={[itemSlot, secondSlot]} lang="ru" actions={actions} />);
    expect(screen.getAllByTestId('plan-slot-edit')).toHaveLength(2);
    expect(screen.getAllByTestId('plan-slot-remove')).toHaveLength(2);
    expect(screen.getAllByTestId('plan-slot-move-up')).toHaveLength(2);
    expect(screen.getAllByTestId('plan-slot-move-down')).toHaveLength(2);
  });

  it('clicking edit fires onEdit with the slot item', () => {
    const onEdit = vi.fn();
    render(<PlanSlotList slots={[itemSlot]} lang="ru" actions={{ onEdit }} />);
    fireEvent.click(screen.getByTestId('plan-slot-edit'));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledWith(itemSlot.item);
  });

  it('clicking remove fires onRemove with the slot item', () => {
    const onRemove = vi.fn();
    render(<PlanSlotList slots={[itemSlot]} lang="ru" actions={{ onRemove }} />);
    fireEvent.click(screen.getByTestId('plan-slot-remove'));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith(itemSlot.item);
  });

  it('reorder buttons are disabled at boundaries (first item cannot move up, last item cannot move down)', () => {
    const onReorder = vi.fn();
    const secondSlot: PlanSlot = { ...itemSlot, slotKey: 'am:toner', item: { ...itemSlot.item!, id: '2' } };
    render(<PlanSlotList slots={[itemSlot, secondSlot]} lang="ru" actions={{ onReorder }} />);
    const ups = screen.getAllByTestId('plan-slot-move-up');
    const downs = screen.getAllByTestId('plan-slot-move-down');
    // First item: up disabled; last item: down disabled
    expect(ups[0].hasAttribute('disabled')).toBe(true);
    expect(downs[1].hasAttribute('disabled')).toBe(true);
    // Middle boundaries are enabled
    expect(downs[0].hasAttribute('disabled')).toBe(false);
    expect(ups[1].hasAttribute('disabled')).toBe(false);
  });

  it('clicking move-down fires onReorder with direction=down', () => {
    const onReorder = vi.fn();
    const secondSlot: PlanSlot = { ...itemSlot, slotKey: 'am:toner', item: { ...itemSlot.item!, id: '2' } };
    render(<PlanSlotList slots={[itemSlot, secondSlot]} lang="ru" actions={{ onReorder }} />);
    fireEvent.click(screen.getAllByTestId('plan-slot-move-down')[0]);
    expect(onReorder).toHaveBeenCalledWith(itemSlot.item, 'down');
  });

  it('does not render reorder buttons on missingSlot (only owned items can be moved)', () => {
    const onReorder = vi.fn();
    render(<PlanSlotList slots={[missingSlot]} lang="ru" actions={{ onReorder }} />);
    expect(screen.queryByTestId('plan-slot-move-up')).toBeNull();
    expect(screen.queryByTestId('plan-slot-move-down')).toBeNull();
    expect(screen.queryByTestId('plan-slot-edit')).toBeNull();
    expect(screen.queryByTestId('plan-slot-remove')).toBeNull();
  });
});

describe('PlanMessages', () => {
  const warnings: PlanMessage[] = [
    { key: 'cosmeticBag.mentor.spfMissingCritical', params: { uv: 5 }, severity: 'critical' },
    { key: 'cosmeticBag.mentor.vitcMorningTip', severity: 'info' },
  ];

  it('renders all messages', () => {
    render(<PlanMessages messages={warnings} lang="ru" />);
    expect(screen.getByText('cosmeticBag.mentor.spfMissingCritical')).toBeTruthy();
    expect(screen.getByText('cosmeticBag.mentor.vitcMorningTip')).toBeTruthy();
  });

  it('renders nothing without messages', () => {
    const { container } = render(<PlanMessages messages={[]} lang="ru" />);
    expect(container.firstChild).toBeNull();
  });

  it('renders optional title', () => {
    render(<PlanMessages messages={warnings} lang="ru" titleKey="cosmeticBag.cards.warningsTitle" />);
    expect(screen.getByText('cosmeticBag.cards.warningsTitle')).toBeTruthy();
  });
});
