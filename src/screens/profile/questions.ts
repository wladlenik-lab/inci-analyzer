/** Вопросы анкеты: что спросить, какие ответы возможны и что записать в профиль. */
import type { CurlType, HairConcern, HairType, UserProfile } from '../../types';
import { concernLabel } from '../../i18n';
import { PROBLEMS_LIST } from './data';

export type Translate = (key: string, params?: Record<string, unknown>) => string;

export type QuestionId =
  | 'skinType'
  | 'sensitivity'
  | 'concerns'
  | 'allergies'
  | 'pregnancy'
  | 'hairType'
  | 'curlType'
  | 'hairThickness'
  | 'scalpType'
  | 'colorTreated'
  | 'hairConcerns';

const HAIR_CONCERNS: HairConcern[] = [
  'growth',
  'breakage',
  'split_ends',
  'dryness',
  'oiliness',
  'dandruff',
  'frizz',
  'volume',
  'color_protection',
  'heat_protection',
];

const CURLS: Partial<Record<HairType, CurlType[]>> = {
  wavy: ['2a', '2b', '2c'],
  curly: ['3a', '3b', '3c'],
  coily: ['4a', '4b', '4c'],
};
export const curlsFor = (type?: HairType): CurlType[] => (type && CURLS[type]) || [];

/** «Авто»: завиток берётся из типа волос, в профиле поля нет. */
export const AUTO = 'auto';

/** Ответы на вопрос. Аллергии вводятся текстом, у них вариантов нет. */
export function answersFor(id: QuestionId, profile: UserProfile): string[] {
  switch (id) {
    case 'skinType':
      return ['normal', 'dry', 'oily', 'combination', 'sensitive'];
    case 'sensitivity':
      return ['low', 'medium', 'high'];
    case 'concerns':
      return PROBLEMS_LIST.filter(({ category }) => category === 'face').map((p) => p.id);
    case 'pregnancy':
    case 'colorTreated':
      return ['yes', 'no'];
    case 'hairType':
      return ['straight', 'wavy', 'curly', 'coily'];
    case 'curlType':
      return [AUTO, ...curlsFor(profile.hairType)];
    case 'hairThickness':
      return ['fine', 'medium', 'thick'];
    case 'scalpType':
      return ['normal', 'dry', 'oily', 'sensitive', 'dandruff'];
    case 'hairConcerns':
      return HAIR_CONCERNS;
    case 'allergies':
      return [];
  }
}

export const isMultiple = (id: QuestionId): boolean =>
  id === 'concerns' || id === 'hairConcerns' || id === 'allergies';

/** Что выбрано сейчас. Пустой список — человек ещё не отвечал. */
export function currentAnswer(id: QuestionId, profile: UserProfile): string[] {
  switch (id) {
    case 'concerns':
      return profile.concerns ?? [];
    case 'allergies':
      return profile.allergies ?? [];
    case 'hairConcerns':
      return profile.hairConcerns ?? [];
    case 'skinType':
    case 'sensitivity':
      // Без осознанного ответа в профиле лежат значения по умолчанию.
      return profile.personalized && profile[id] ? [profile[id]] : [];
    case 'pregnancy':
      return [profile.pregnancy ? 'yes' : 'no'];
    case 'colorTreated':
      return profile.colorTreated === undefined ? [] : [profile.colorTreated ? 'yes' : 'no'];
    case 'curlType':
      return [profile.curlType ?? AUTO];
    default:
      return profile[id] ? [profile[id]] : [];
  }
}

export function profileUpdate(
  id: QuestionId,
  answer: string[],
  profile: UserProfile,
): Partial<UserProfile> {
  const [one] = answer;
  switch (id) {
    case 'concerns':
      // Проблемы волос, выбранные раньше в общем списке, не теряем.
      return { concerns: answer };
    case 'allergies':
      return { allergies: answer };
    case 'hairConcerns':
      return { hairConcerns: answer as HairConcern[] };
    case 'pregnancy':
      return { pregnancy: one === 'yes' };
    case 'colorTreated':
      return { colorTreated: one === 'yes' };
    case 'curlType':
      return { curlType: one === AUTO ? undefined : (one as CurlType) };
    case 'hairType': {
      const hairType = one as HairType;
      const keepsCurl = profile.curlType && curlsFor(hairType).includes(profile.curlType);
      return { hairType, ...(keepsCurl ? {} : { curlType: undefined }) };
    }
    case 'sensitivity':
      return { sensitivity: one as UserProfile['sensitivity'], personalized: true };
    default:
      return { [id]: one };
  }
}

export function answerLabel(id: QuestionId, value: string, t: Translate): string {
  switch (id) {
    case 'skinType':
      return t(`profile.skinTypes.${value}`);
    case 'sensitivity':
      return t(`profile.sensitivities.${value}`);
    case 'concerns':
      return concernLabel(t, value);
    case 'pregnancy':
    case 'colorTreated':
      return t(value === 'yes' ? 'fit.yes' : 'fit.no');
    case 'hairType':
      return t(`profile.hairTypes.${value}`);
    case 'hairThickness':
      return t(`profile.hairThicknessOptions.${value}`);
    case 'scalpType':
      return t(`profile.scalpTypeOptions.${value}`);
    case 'hairConcerns':
      return t(`profile.hairConcernsList.${value}`);
    case 'curlType':
      return value === AUTO ? t('profile.auto') : value.toUpperCase();
    case 'allergies':
      return value;
  }
}
