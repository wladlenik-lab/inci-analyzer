import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { UserProfile } from '../../types';
import { getTranslator } from '../../i18n';
import { ProfileQuestion } from './ProfileQuestion';
import { answersFor, currentAnswer, profileUpdate, type QuestionId } from './questions';

const base = {
  language: 'ru',
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
} as unknown as UserProfile;

function open(id: QuestionId, over: Partial<UserProfile> = {}) {
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(
    <ProfileQuestion
      id={id}
      profile={{ ...base, ...over }}
      onSave={onSave}
      onClose={onClose}
      t={getTranslator('ru').t}
    />,
  );
  const save = () => fireEvent.click(screen.getByTestId('profile-question-save'));
  const type = (text: string) =>
    fireEvent.change(screen.getByLabelText('Добавить аллергию'), { target: { value: text } });
  return { onSave, onClose, save, type };
}

describe('вопрос анкеты', () => {
  it('значение по умолчанию не выдаётся за ответ человека', () => {
    const { save, onSave } = open('skinType');
    expect(screen.getByTestId('profile-question-save')).toBeDisabled();
    fireEvent.click(screen.getByTestId('profile-answer-oily'));
    save();
    expect(onSave).toHaveBeenCalledWith({ skinType: 'oily' });
  });

  it('без «Сохранить» профиль не меняется', () => {
    const { onSave, onClose } = open('concerns');
    fireEvent.click(screen.getByTestId('profile-answer-acne'));
    fireEvent.click(screen.getByRole('button', { name: 'Назад' }));
    expect(onClose).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('несколько ответов ставятся и снимаются, старые не теряются', () => {
    const { save, onSave } = open('concerns', { concerns: ['acne', 'hair_loss'] });
    fireEvent.click(screen.getByTestId('profile-answer-acne'));
    fireEvent.click(screen.getByTestId('profile-answer-pores'));
    save();
    expect(onSave).toHaveBeenCalledWith({ concerns: ['hair_loss', 'pores'] });
  });

  it('аллергия, которую набрали и не нажали «Добавить», сохраняется', () => {
    const { save, onSave, type } = open('allergies', { allergies: ['Ланолин'] });
    type('  орехи, мёд ');
    save();
    expect(onSave).toHaveBeenCalledWith({ allergies: ['Ланолин', 'орехи', 'мёд'] });
  });

  it('одна и та же аллергия не записывается дважды', () => {
    const { save, onSave, type } = open('allergies', { allergies: ['Отдушка'] });
    type('fragrance');
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }));
    save();
    expect(onSave).toHaveBeenCalledWith({ allergies: ['Отдушка'] });
  });

  it('аллергию можно убрать, а непонятную запись видно сразу', () => {
    const { save, onSave } = open('allergies', { allergies: ['Ланолин', 'хлорка'] });
    expect(screen.getAllByText(/Не всё понятно в записи/)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Удалить: Ланолин' }));
    save();
    expect(onSave).toHaveBeenCalledWith({ allergies: ['хлорка'] });
  });

  it('аллергии, пришедшие из облака при открытом вопросе, не затираются', () => {
    const onSave = vi.fn();
    const view = (allergies: string[]) => (
      <ProfileQuestion
        id="allergies"
        profile={{ ...base, allergies }}
        onSave={onSave}
        onClose={vi.fn()}
        t={getTranslator('ru').t}
      />
    );
    const { rerender } = render(view(['Лимонен']));
    fireEvent.click(screen.getByRole('button', { name: 'Удалить: Лимонен' }));
    fireEvent.click(screen.getByRole('button', { name: 'Орехи' }));
    rerender(view(['Лимонен', 'Ланолин', 'Парабены']));
    expect(screen.getByText('Ланолин')).toBeTruthy();
    fireEvent.click(screen.getByTestId('profile-question-save'));
    expect(onSave).toHaveBeenCalledWith({ allergies: ['Ланолин', 'Парабены', 'Орехи'] });
  });

  it('«Авто» стирает завиток, а смена типа волос убирает чужой', () => {
    const curly = { ...base, hairType: 'curly', curlType: '3b' } as UserProfile;
    expect(answersFor('curlType', curly)).toEqual(['auto', '3a', '3b', '3c']);
    expect(profileUpdate('curlType', ['3a'], curly)).toEqual({ curlType: '3a' });
    expect(profileUpdate('curlType', ['auto'], curly)).toEqual({ curlType: undefined });
    expect(profileUpdate('hairType', ['wavy'], curly)).toEqual({
      hairType: 'wavy',
      curlType: undefined,
    });
    expect(profileUpdate('hairType', ['curly'], curly)).toEqual({ hairType: 'curly' });
  });

  it('профиль без новых полей не роняет вопросы', () => {
    const bare = { language: 'ru' } as UserProfile;
    const ids: QuestionId[] = ['skinType', 'concerns', 'allergies', 'hairConcerns', 'colorTreated'];
    expect(ids.map((id) => currentAnswer(id, bare))).toEqual([[], [], [], [], []]);
    expect(currentAnswer('pregnancy', bare)).toEqual(['no']);
  });
});
