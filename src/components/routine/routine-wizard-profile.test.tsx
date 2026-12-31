import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getTranslator } from '../../i18n';
import { useAppStore } from '../../store';
import { GOAL_INFO } from '../../data/goalSynergy';
import type { CosmeticGoal, UserProfile } from '../../types';
import { RoutineWizard } from './RoutineWizard';

const { t } = getTranslator('ru');
const NAMES = /ретин|салицил|\bBHA\b/i;

const open = (change: Partial<UserProfile>, goals: string[]) => {
  const { profile } = useAppStore.getState();
  useAppStore.setState({ profile: { ...profile, language: 'ru', ...change } });
  render(<RoutineWizard onClose={vi.fn()} />);
  for (const goal of goals) fireEvent.click(screen.getByTestId(`routine-wizard-goal-${goal}`));
};
const text = () => screen.getByTestId('routine-wizard-dialog').textContent!;

describe('мастер не советует словами то, что человеку нельзя', () => {
  beforeEach(() => {
    const { profile } = useAppStore.getState();
    useAppStore.setState({ profile: { ...profile, pregnancy: false, allergies: [] } });
  });

  it.each([[['antiaging']], [['antiaging', 'pore_minimizing']], [['acne', 'pore_minimizing']]])(
    'беременность, цели %s',
    (goals) => {
      open({ pregnancy: true }, goals);
      expect(text()).toContain(t('cosmeticBag.wizardPregnancyWarning'));
      for (const goal of goals)
        expect(text()).not.toContain(t(GOAL_INFO[goal as CosmeticGoal].descriptionKey));
      // Готовые схемы с ретинолом не предлагаем, схема для беременных на месте.
      expect(screen.queryByTestId('routine-wizard-combo-antiage-start')).toBeNull();
      expect(screen.getByTestId('routine-wizard-combo-pregnancy')).toBeTruthy();
      fireEvent.click(screen.getByTestId('routine-wizard-next'));
      // Предупреждение называет ретинол, чтобы его избегали: оно и должно остаться.
      const warning = t('cosmeticBag.wizardPregnancyWarning');
      const guide = screen.getByTestId('routine-wizard-guide').textContent!;
      expect(guide).toContain(warning);
      expect(guide.replace(warning, '')).not.toMatch(NAMES);
      expect(text()).toContain(t('cosmeticBag.cards.goalAdjusted'));
    },
  );

  it('аллергия на витамин С', () => {
    open({ allergies: ['витамин с'] }, ['brightening']);
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    expect(screen.getByTestId('routine-wizard-guide').textContent).not.toMatch(/витамин\s*[CС]/i);
  });

  it.each([
    ['ниацинамид', 'pregnancy', /ниацинамид/i],
    ['центелла', 'first-care', /центелл/i],
  ])('готовая схема не советует аллерген: %s, схема %s', (allergy, combo, name) => {
    const { profile } = useAppStore.getState();
    useAppStore.setState({ profile: { ...profile, language: 'ru', allergies: [allergy] } });
    render(<RoutineWizard onClose={vi.fn()} />);
    const card = screen.queryByTestId(`routine-wizard-combo-${combo}`);
    if (card) {
      expect(card.textContent).not.toMatch(name);
      fireEvent.click(card);
      fireEvent.click(screen.getByTestId('routine-wizard-next'));
      expect(screen.getByTestId('routine-wizard-guide').textContent).not.toMatch(name);
    }
    expect(text()).not.toMatch(name);
  });

  it('остальные видят экскурс целиком', () => {
    open({}, ['antiaging']);
    expect(text()).toMatch(NAMES);
    fireEvent.click(screen.getByTestId('routine-wizard-next'));
    expect(screen.getByTestId('routine-wizard-guide').textContent).toMatch(NAMES);
    expect(text()).not.toContain(t('cosmeticBag.cards.goalAdjusted'));
  });
});
