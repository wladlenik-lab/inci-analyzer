import { useState } from 'react';
import { clsx } from 'clsx';
import type { ScalpType, SkinType, UserProfile } from '../../types';
import { normalizeAllergenName } from '../../services/allergenSafety';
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
 * Три вопроса, без которых «Подходит мне?» отвечать нечем. Полная анкета остаётся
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
  const answered = profile.personalized === true;
  const [skin, setSkin] = useState<SkinType | null>(answered ? profile.skinType : null);
  const [scalp, setScalp] = useState<ScalpType | null>(profile.scalpType ?? null);
  const [reactive, setReactive] = useState<boolean | null>(
    answered ? profile.sensitivity === 'high' : null,
  );
  const [coloured, setColoured] = useState<boolean | null>(profile.colorTreated ?? null);
  const [allergies, setAllergies] = useState<string[]>(profile.allergies ?? []);
  const [other, setOther] = useState('');

  const known = (id: string) =>
    allergies.find((name) => normalizeAllergenName(name) === normalizeAllergenName(id));
  const toggle = (id: string) => {
    const existing = known(id);
    setAllergies((prev) =>
      existing ? prev.filter((name) => name !== existing) : [...prev, t(`fit.allergen.${id}`)],
    );
  };

  const ready = hair ? scalp !== null && coloured !== null : skin !== null && reactive !== null;
  const save = () => {
    const typed = other
      .split(/[,;\n]/)
      .map((name) => name.trim())
      .filter((name) => name && !known(name));
    const list = [...allergies, ...typed];
    onSave(
      hair
        ? { scalpType: scalp ?? undefined, colorTreated: coloured === true, allergies: list }
        : {
            skinType: skin ?? 'normal',
            // «Нет» снимает только высокую чувствительность, среднюю не трогаем.
            sensitivity: reactive
              ? 'high'
              : profile.sensitivity === 'high'
                ? 'low'
                : profile.sensitivity,
            allergies: list,
          },
    );
  };

  const labels = t(hair ? 'fit.scalpTypes' : 'fit.skinTypes') as unknown as Record<string, string>;
  const yesNo = hair ? coloured : reactive;
  const setYesNo = hair ? setColoured : setReactive;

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
              onClick={() => (hair ? setScalp(id as ScalpType) : setSkin(id as SkinType))}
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
        <div className="flex gap-2">
          <Choice active={yesNo === true} onClick={() => setYesNo(true)}>
            {t('fit.yes')}
          </Choice>
          <Choice active={yesNo === false} onClick={() => setYesNo(false)}>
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
