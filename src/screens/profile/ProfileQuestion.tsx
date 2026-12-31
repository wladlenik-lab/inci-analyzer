import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { UserProfile } from '../../types';
import {
  isRecognizedAllergy,
  isSameAllergy,
  namedAllergies,
  splitAllergies,
} from '../../services/allergenSafety';
import { FullScreenDialog } from '../../components/fit/FullScreenDialog';
import { PrimaryButton } from '../../components/ui';
import { AnswerCard } from '../../components/ui/AnswerCard';
import {
  answerLabel,
  answersFor,
  currentAnswer,
  isMultiple,
  profileUpdate,
  type QuestionId,
  type Translate,
} from './questions';

const COMMON_ALLERGIES = ['Отдушка', 'Линалоол', 'Лимонен', 'Ланолин', 'Орехи', 'Парабены'];
const COMMON_ALLERGIES_EN = ['Fragrance', 'Linalool', 'Limonene', 'Lanolin', 'Nuts', 'Parabens'];

/** Один вопрос анкеты на весь экран. Пока не нажали «Сохранить», профиль прежний. */
export function ProfileQuestion({
  id,
  profile,
  onSave,
  onClose,
  t,
}: {
  id: QuestionId;
  profile: UserProfile;
  onSave: (updates: Partial<UserProfile>) => void;
  onClose: () => void;
  t: Translate;
}) {
  const live = currentAnswer(id, profile);
  /**
   * Правка, а не снимок списка: пока вопрос открыт, из облака может прийти профиль, и
   * сохранённый снимок стёр бы аллергии, записанные на другом телефоне.
   */
  const [edit, setEdit] = useState<{ added: string[]; removed: string[]; one?: string }>({
    added: [],
    removed: [],
  });
  const answer = isMultiple(id)
    ? [
        ...live.filter((value) => !edit.removed.includes(value)),
        ...edit.added.filter((value) => !live.includes(value)),
      ]
    : edit.one === undefined
      ? live
      : [edit.one];
  const [draft, setDraft] = useState('');
  const multiple = isMultiple(id);
  // Выбранное раньше, чего в списке уже нет, можно хотя бы снять.
  const [options] = useState(() => [...new Set([...answersFor(id, profile), ...answer])]);

  const add = (values: string[]) =>
    setEdit((prev) => ({
      ...prev,
      added: [...prev.added, ...values.filter((value) => !prev.added.includes(value))],
      removed: prev.removed.filter((value) => !values.includes(value)),
    }));
  const remove = (value: string) =>
    setEdit((prev) => ({
      ...prev,
      added: prev.added.filter((item) => item !== value),
      removed: [...prev.removed, value],
    }));
  const toggle = (value: string) => {
    if (!multiple) return setEdit((prev) => ({ ...prev, one: value }));
    if (answer.includes(value)) remove(value);
    else add([value]);
  };

  /** Набранное и не добавленное тоже считается: человек уже написал, на что у него аллергия. */
  const withDraft = (list: string[]): string[] =>
    namedAllergies(splitAllergies(draft)).reduce(
      (all, name) => (all.some((known) => isSameAllergy(known, name)) ? all : [...all, name]),
      list,
    );
  const addDraft = () => {
    add(withDraft(answer).filter((name) => !answer.includes(name)));
    setDraft('');
  };

  const save = () => {
    onSave(profileUpdate(id, id === 'allergies' ? withDraft(answer) : answer, profile));
    onClose();
  };

  return (
    <FullScreenDialog
      title={t(`profile.ask.${id}.name`)}
      backLabel={t('common.back')}
      onClose={onClose}
      testId="profile-question"
      footer={
        <PrimaryButton
          data-testid="profile-question-save"
          onClick={save}
          disabled={!multiple && answer.length === 0}
        >
          {t('profile.save')}
        </PrimaryButton>
      }
    >
      <h3 className="text-text-primary mt-3 font-serif text-[26px] leading-tight font-bold">
        {t(`profile.ask.${id}.title`)}
      </h3>
      <p className="text-text-secondary mt-1.5 mb-5 text-[15px] leading-snug">
        {t(`profile.ask.${id}.why`)}
      </p>

      {id === 'allergies' ? (
        <div data-testid="profile-allergies">
          {answer.length > 0 && (
            <ul className="mb-5 space-y-2">
              {answer.map((name) => (
                <li
                  key={name}
                  className="bg-surface border-border-main flex items-center gap-2 rounded-2xl border py-1 pr-1 pl-4"
                >
                  <span className="min-w-0 flex-1 py-2">
                    <span className="text-text-primary block text-[16px] font-semibold break-words">
                      {name}
                    </span>
                    {!isRecognizedAllergy(name) && (
                      <span className="text-status-warning block text-[13px] leading-snug">
                        {t('profile.allergyUnclear')}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    aria-label={`${t('common.delete')}: ${name}`}
                    onClick={() => remove(name)}
                    className="text-text-tertiary flex h-11 w-11 shrink-0 items-center justify-center"
                  >
                    <X size={18} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              addDraft();
            }}
          >
            <input
              type="text"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={t('profile.allergiesPlaceholder')}
              aria-label={t('profile.allergiesAdd')}
              className="bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary min-h-13 min-w-0 flex-1 rounded-2xl border px-4 outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              className="bg-primary-soft text-primary min-h-13 shrink-0 rounded-2xl px-4 text-[15px] font-semibold disabled:opacity-45"
            >
              {t('common.add')}
            </button>
          </form>
          <p className="text-text-secondary mt-6 mb-2 text-[14px]">
            {t('profile.allergiesCommon')}
          </p>
          <div className="flex flex-wrap gap-2">
            {(profile.language === 'en' ? COMMON_ALLERGIES_EN : COMMON_ALLERGIES)
              .filter((name) => !answer.some((known) => isSameAllergy(known, name)))
              .map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => add([name])}
                  className="bg-surface border-border-main text-text-primary flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[15px]"
                >
                  <Plus size={15} aria-hidden className="text-primary" />
                  {name}
                </button>
              ))}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {options.map((value) => {
            const hint = t(`profile.ask.${id}.hints.${value}`);
            return (
              <AnswerCard
                key={value}
                title={answerLabel(id, value, t)}
                hint={hint.startsWith('profile.ask.') ? undefined : hint}
                multiple={multiple}
                selected={answer.includes(value)}
                testId={`profile-answer-${value}`}
                onClick={() => toggle(value)}
              />
            );
          })}
        </div>
      )}
    </FullScreenDialog>
  );
}
