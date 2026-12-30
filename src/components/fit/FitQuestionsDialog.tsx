import { useState } from 'react';
import { clsx } from 'clsx';
import type { ScalpType, SkinType, UserProfile } from '../../types';
import { isSameAllergy, splitAllergies } from '../../services/allergenSafety';
import type { Translate } from './AssessmentTiles';
import { FullScreenDialog } from './FullScreenDialog';

const SKIN: SkinType[] = ['normal', 'dry', 'oily', 'combination', 'sensitive'];
const SCALP: ScalpType[] = ['normal', 'dry', 'oily', 'sensitive', 'dandruff'];
/** Частые аллергены косметики: их имена движок узнаёт точно. */
const COMMON_ALLERGENS = ['parfum', 'linalool', 'limonene', 'lanolin', 'propylene glycol'] as const;

function Choice({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={clsx(
        'min-h-11 rounded-full border px-4 text-[15px] font-medium transition-colors',
        active
          ? 'border-primary bg-primary text-text-on-primary'
          : 'border-border-main bg-surface text-text-primary',
      )}
    >
      {children}
    </button>
  );
}

/**
 * Вопросы, без которых «Подходит мне?» отвечать нечем. Полная анкета остаётся
 * в профиле; здесь только то, что меняет ответ по этому средству.
 */
export function FitQuestionsDialog({
  hair,
  profile,
  onSave,
  onClose,
  t,
}: {
  hair: boolean;
  profile: UserProfile;
  onSave: (patch: Partial<UserProfile>) => void;
  onClose: () => void;
  t: Translate;
}) {
  /**
   * Храним только то, что человек нажал здесь. Пока диалог открыт, из облака может
   * приехать профиль другого телефона, и снимок старых ответов затёр бы его.
   */
  const [tapped, setTapped] = useState<{
    skin?: SkinType;
    scalp?: ScalpType;
    reactive?: boolean;
    coloured?: boolean;
    pregnancy?: boolean;
  }>({});
  const [added, setAdded] = useState<string[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [other, setOther] = useState('');

  const answered = profile.personalized === true;
  const skin = tapped.skin ?? (answered ? profile.skinType : null);
  const scalp = tapped.scalp ?? profile.scalpType ?? null;
  const reactive = tapped.reactive ?? (answered ? profile.sensitivity === 'high' : null);
  const coloured = tapped.coloured ?? profile.colorTreated ?? null;
  const pregnancy = tapped.pregnancy ?? (answered || profile.pregnancy ? profile.pregnancy : null);

  const allergies = [
    ...(profile.allergies ?? []).filter((name) => !removed.includes(name)),
    ...added,
  ];
  const known = (id: string) => allergies.find((name) => isSameAllergy(name, id));
  const toggle = (id: string) => {
    const existing = known(id);
    if (!existing) {
      setAdded((prev) => [...prev, t(`fit.allergen.${id}`)]);
      return;
    }
    setAdded((prev) => prev.filter((name) => name !== existing));
    setRemoved((prev) => [...prev, existing]);
  };

  const ready =
    pregnancy !== null &&
    (hair ? scalp !== null && coloured !== null : skin !== null && reactive !== null);
  const save = () => {
    // Сомнительный повтор оставляем: лишняя запись безвредна, потерянная — нет.
    const typed = splitAllergies(other).filter(
      (name) => !allergies.some((saved) => saved.toLowerCase() === name.toLowerCase()),
    );
    const patch: Partial<UserProfile> = {};
    if (added.length > 0 || removed.length > 0 || typed.length > 0)
      patch.allergies = [...allergies, ...typed];
    if (tapped.pregnancy !== undefined) patch.pregnancy = tapped.pregnancy;
    if (hair) {
      if (tapped.scalp) patch.scalpType = tapped.scalp;
      if (tapped.coloured !== undefined) patch.colorTreated = tapped.coloured;
    } else {
      if (tapped.skin) patch.skinType = tapped.skin;
      // «Нет» снимает только высокую чувствительность, среднюю не трогаем.
      if (tapped.reactive === true) patch.sensitivity = 'high';
      else if (tapped.reactive === false && profile.sensitivity === 'high')
        patch.sensitivity = 'low';
    }
    onSave(patch);
  };

  const labels = t(hair ? 'fit.scalpTypes' : 'fit.skinTypes') as unknown as Record<string, string>;
  const yesNo = hair ? coloured : reactive;
  const setYesNo = (value: boolean) =>
    setTapped((prev) => ({ ...prev, [hair ? 'coloured' : 'reactive']: value }));

  return (
    <FullScreenDialog
      title={t('fit.questionsTitle')}
      backLabel={t('common.back')}
      onClose={onClose}
      testId="fit-questions"
      footer={
        <button
          type="button"
          onClick={save}
          disabled={!ready}
          data-testid="fit-questions-save"
          className="bg-primary text-text-on-primary h-12 w-full rounded-2xl text-[16px] font-semibold disabled:opacity-40"
        >
          {t('fit.questionsSave')}
        </button>
      }
    >
      <fieldset>
        <legend className="text-text-primary pt-2 pb-3 text-[17px] font-bold">
          {t(hair ? 'fit.askScalp' : 'fit.askSkin')}
        </legend>
        <div className="flex flex-wrap gap-2">
          {(hair ? SCALP : SKIN).map((id) => (
            <Choice
              key={id}
              active={hair ? scalp === id : skin === id}
              onClick={() => setTapped((prev) => ({ ...prev, [hair ? 'scalp' : 'skin']: id }))}
            >
              {labels[id]}
            </Choice>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-text-primary pt-7 pb-3 text-[17px] font-bold">
          {t(hair ? 'fit.askColoured' : 'fit.askReactive')}
        </legend>
        <div className="flex gap-2" data-testid="fit-ask-second">
          <Choice active={yesNo === true} onClick={() => setYesNo(true)}>
            {t('fit.yes')}
          </Choice>
          <Choice active={yesNo === false} onClick={() => setYesNo(false)}>
            {t('fit.no')}
          </Choice>
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-text-primary pt-7 pb-3 text-[17px] font-bold">
          {t('fit.askPregnancy')}
        </legend>
        <div className="flex gap-2" data-testid="fit-ask-pregnancy">
          <Choice
            active={pregnancy === true}
            onClick={() => setTapped((prev) => ({ ...prev, pregnancy: true }))}
          >
            {t('fit.yes')}
          </Choice>
          <Choice
            active={pregnancy === false}
            onClick={() => setTapped((prev) => ({ ...prev, pregnancy: false }))}
          >
            {t('fit.no')}
          </Choice>
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-text-primary pt-7 pb-1 text-[17px] font-bold">
          {t('fit.askAllergies')}
        </legend>
        <p className="text-text-secondary pb-3 text-[14px]">{t('fit.askAllergiesHint')}</p>
        <div className="flex flex-wrap gap-2">
          {COMMON_ALLERGENS.map((id) => (
            <Choice key={id} active={known(id) !== undefined} onClick={() => toggle(id)}>
              {t(`fit.allergen.${id}`)}
            </Choice>
          ))}
        </div>
        <label className="text-text-secondary mt-4 block text-[14px]">
          {t('fit.otherAllergens')}
          <input
            type="text"
            value={other}
            onChange={(event) => setOther(event.target.value)}
            className="border-border-main bg-surface text-text-primary focus:border-primary mt-1.5 h-12 w-full rounded-xl border px-3.5 text-[16px] focus:outline-none"
          />
        </label>
      </fieldset>
    </FullScreenDialog>
  );
}
