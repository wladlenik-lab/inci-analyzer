/**
 * personalFit.ts — «Подходит мне?»: ответ по профилю человека.
 *
 * Балл состава одинаков для всех, и это правильно: он про формулу. Но раньше тот
 * же балл подписывался «Итог для вас», и человек с аллергией на отдушки видел
 * зелёное «Подходит» на средстве с Parfum. Здесь ответ считается отдельно: условия
 * берутся из профиля, проверяет их тот же движок, что и «Примерить на себя».
 *
 * Ответ — слово, а не процент: для процента у нас нет данных о концентрациях.
 */
import type { AnalysisResult, UserProfile } from '../../types';
import {
  findAllergyDerivatives,
  findAllergyMatches,
  isRecognizedAllergy,
  namedAllergies,
  normalizeAllergenName,
} from '../allergenSafety';
import { isHairProductType } from '../hair/curlAnalysisService';
import { getRuIngredientDisplayName } from '../ruIngredientNames';
import { evaluateContextLenses, type ContextLensId, type ContextLensVerdict } from './contextLens';

type Lang = 'ru' | 'en';
type Translated = Record<Lang, string>;

export type FitStatus = ContextLensVerdict | 'unknown';

export interface FitReason {
  id:
    | ContextLensId
    | 'prohibited'
    | 'category'
    | 'allergy'
    | 'allergy-unclear'
    | 'allergy-derived'
    | 'incomplete'
    | 'retinoid-name'
    | 'normal';
  verdict: ContextLensVerdict;
  title: string;
  text: string;
  /** Имена из состава, на которых держится вывод. */
  flagged: string[];
  helpful: string[];
}

export interface PersonalFit {
  status: FitStatus;
  /** Почему ответа нет: нечего сравнивать или состав не распознан. */
  unknownBecause?: 'profile' | 'composition';
  /** Сначала то, что мешает, потом то, что на пользу. */
  reasons: FitReason[];
}

export type FitProfile = Pick<UserProfile, 'skinType' | 'sensitivity' | 'concerns' | 'pregnancy'> &
  Partial<
    Pick<
      UserProfile,
      | 'allergies'
      | 'personalized'
      | 'hairType'
      | 'curlType'
      | 'scalpType'
      | 'colorTreated'
      | 'hairConcerns'
    >
  >;

const RANK: Record<ContextLensVerdict, number> = { avoid: 0, caution: 1, good: 2 };

/** Имя для человека: по-русски, если оно есть в словаре, иначе как на этикетке. */
export function fitIngredientName(name: string, language: Lang): string {
  if (normalizeAllergenName(name) === 'parfum') return language === 'ru' ? 'Отдушка' : 'Fragrance';
  const lower = name.toLowerCase();
  const translated = language === 'ru' ? getRuIngredientDisplayName(lower) : null;
  return translated ?? lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** Как напечатано на упаковке: по этому слову аллерген ищут глазами. */
const asPrinted = (name: string): string =>
  name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();

function listNames(names: string[], language: Lang, max = 3): string {
  const unique = [...new Set(names.map((name) => fitIngredientName(name, language)))];
  const shown = unique
    .slice(0, max)
    .map((name) => (language === 'ru' ? name.charAt(0).toLowerCase() + name.slice(1) : name))
    .join(', ');
  const rest = unique.length - max;
  if (rest <= 0) return shown;
  return language === 'ru' ? `${shown} и ещё ${rest}` : `${shown} and ${rest} more`;
}

/** «Может»/«Могут»: перечисление из одного имени и из нескольких. */
const verb = (names: string[], one: string, many: string): string =>
  new Set(names.map((name) => normalizeAllergenName(name))).size > 1 ? many : one;

const NEEDS_CREAM_ON_TOP = new Set(['serum', 'toner', 'essence', 'exfoliant', 'retinol']);

interface LensFacts {
  verdict: ContextLensVerdict;
  flagged: string[];
  /** Только беременность: что нельзя, в отличие от «с осторожностью». */
  unsafe: string[];
  helpful: string[];
  productType: string;
  /** Известен ли весь список: «раздражителей нет» можно сказать только тогда. */
  complete: boolean;
}

/** Одна короткая причина на условие. Полный разбор остаётся в «Анализе состава». */
function lensText(id: ContextLensId, facts: LensFacts, language: Lang): string {
  const { verdict, flagged, unsafe, helpful, productType, complete } = facts;
  const ru = language === 'ru';
  const bad = listNames(flagged, language);
  const good = listNames(helpful, language);
  const may = verb(flagged, 'Может', 'Могут');

  switch (id) {
    case 'dry': {
      if (verdict === 'good')
        return good
          ? ru
            ? `Увлажнение и защита: ${good}.`
            : `Hydration and protection: ${good}.`
          : ru
            ? 'Подсушивающих веществ в составе нет.'
            : 'No drying ingredients found.';
      const cream = NEEDS_CREAM_ON_TOP.has(productType);
      if (!bad && isHairProductType(productType))
        return ru
          ? 'Увлажняющих и смягчающих компонентов почти нет.'
          : 'Very few moisturising or softening ingredients.';
      if (!bad)
        return ru
          ? 'Сама по себе влагу не удержит, сверху нужен крем.'
          : 'Will not hold moisture on its own, layer a cream on top.';
      return ru
        ? `${may} подсушить: ${bad}.${cream ? ' Сверху нужен крем.' : ''}`
        : `May be drying: ${bad}.${cream ? ' Layer a cream on top.' : ''}`;
    }
    case 'oily':
      if (verdict === 'good')
        return ru ? 'Тяжёлых масел и восков в основе нет.' : 'No heavy oils or waxes in the base.';
      return bad
        ? ru
          ? `${may} ощущаться тяжело: ${bad}.`
          : `May feel heavy: ${bad}.`
        : ru
          ? 'Плотная текстура, днём может быть тяжеловата.'
          : 'Rich texture, may feel heavy during the day.';
    case 'acne':
      if (verdict === 'good')
        return ru
          ? 'Масел и восков, которые забивают поры, в основе нет.'
          : 'No pore-clogging oils or waxes in the base.';
      return bad
        ? ru
          ? `${may} забить поры: ${bad}.`
          : `May clog pores: ${bad}.`
        : ru
          ? 'Есть риск, что формула забьёт поры.'
          : 'The formula may clog pores.';
    case 'rosacea':
      if (verdict === 'good')
        return complete
          ? ru
            ? 'Частых раздражителей в составе нет.'
            : 'No common irritants found.'
          : ru
            ? 'Среди известных ингредиентов частых раздражителей нет.'
            : 'No common irritants among the known ingredients.';
      if (verdict === 'avoid')
        return ru
          ? `${may} вызвать жжение и покраснение: ${bad}.`
          : `May cause stinging and redness: ${bad}.`;
      return ru
        ? `${may} раздражать: ${bad}. Сначала попробуйте на небольшом участке.`
        : `May irritate: ${bad}. Patch-test first.`;
    case 'pregnancy':
      if (verdict === 'good')
        return ru ? 'Нежелательных веществ не нашли.' : 'No ingredients of concern found.';
      if (verdict === 'avoid') {
        const never = listNames(unsafe, language);
        const careful = listNames(
          flagged.filter((name) => !unsafe.includes(name)),
          language,
        );
        if (ru)
          return `При беременности не рекомендуют: ${never || bad}.${never && careful ? ` С осторожностью: ${careful}.` : ''}`;
        return `Not recommended during pregnancy: ${never || bad}.${never && careful ? ` With caution: ${careful}.` : ''}`;
      }
      return bad
        ? ru
          ? `С осторожностью: ${bad}. Обсудите с врачом.`
          : `Use with caution: ${bad}. Ask your doctor.`
        : ru
          ? 'Данных о части ингредиентов нет. Обсудите с врачом.'
          : 'Some ingredients have no data. Ask your doctor.';
    case 'cgm':
      if (verdict === 'good')
        return ru
          ? 'Сульфатов и силиконов, которых избегают в кудрявом методе, нет.'
          : 'No sulfates or silicones the curly method avoids.';
      return ru ? `В кудрявом методе избегают: ${bad}.` : `The curly method avoids: ${bad}.`;
    case 'color':
      if (verdict === 'good')
        return ru
          ? 'Жёстких сульфатов, которые вымывают цвет, нет.'
          : 'No harsh sulfates that strip color.';
      return ru ? `${may} быстрее вымыть цвет: ${bad}.` : `May fade color faster: ${bad}.`;
    case 'oily_scalp':
      if (verdict === 'good')
        return ru
          ? 'Тяжёлых масел и силиконов в начале состава нет.'
          : 'No heavy oils or silicones near the top.';
      return ru ? `${may} утяжелить корни: ${bad}.` : `May weigh down roots: ${bad}.`;
    case 'damaged_hair':
      if (verdict === 'good')
        return good
          ? ru
            ? `Смягчение и восстановление: ${good}.`
            : `Softening and repair: ${good}.`
          : ru
            ? 'Жёстких сульфатов и сушащего спирта нет.'
            : 'No harsh sulfates or drying alcohol.';
      return bad
        ? ru
          ? `${may} пересушить: ${bad}.`
          : `May be drying: ${bad}.`
        : ru
          ? 'Восстанавливающих компонентов почти нет.'
          : 'Very few repairing ingredients.';
  }
}

interface Condition {
  id: ContextLensId;
  title: Translated;
  /** Строже этого условие не отвечает. */
  worst?: 'caution';
}

const has = (list: readonly string[] | undefined, ...ids: string[]): boolean =>
  ids.some((id) => list?.includes(id));

/** Что из профиля относится к этому средству. */
function conditionsOf(profile: FitProfile, hair: boolean): Condition[] {
  const out: Condition[] = [];
  const add = (id: ContextLensId, ru: string, en: string, worst?: 'caution') =>
    out.push({ id, title: { ru, en }, worst });

  if (hair) {
    const { hairConcerns, scalpType, hairType, curlType, colorTreated } = profile;
    if (scalpType === 'sensitive') add('rosacea', 'Чувствительная кожа головы', 'Sensitive scalp');
    if (scalpType === 'dry') add('dry', 'Сухая кожа головы', 'Dry scalp');
    if (
      scalpType === 'oily' ||
      scalpType === 'dandruff' ||
      has(hairConcerns, 'oiliness', 'dandruff')
    )
      add('oily_scalp', 'Жирная кожа головы или перхоть', 'Oily scalp or dandruff');
    if (has(hairConcerns, 'dryness', 'breakage', 'split_ends', 'frizz'))
      add('damaged_hair', 'Сухие или повреждённые волосы', 'Dry or damaged hair');
    if (colorTreated) add('color', 'Окрашенные волосы', 'Colour-treated hair');
    // Кудрявый метод — выбор, а не противопоказание.
    if (curlType || hairType === 'curly' || hairType === 'coily')
      add('cgm', 'Кудрявые волосы', 'Curly hair', 'caution');
  } else {
    const { skinType, sensitivity, concerns } = profile;
    if (has(concerns, 'rosacea', 'couperose')) add('rosacea', 'Розацеа', 'Rosacea');
    else if (
      skinType === 'sensitive' ||
      sensitivity === 'high' ||
      has(concerns, 'sensitive', 'redness', 'atopic', 'perioral', 'barrier', 'barrier_repair')
    )
      add('rosacea', 'Чувствительная кожа', 'Sensitive skin');
    // Средняя чувствительность: предупредить надо, запрещать — нет.
    else if (sensitivity === 'medium')
      add('rosacea', 'Чувствительность кожи: средняя', 'Medium skin sensitivity', 'caution');
    if (skinType === 'dry' || has(concerns, 'dryness')) add('dry', 'Сухая кожа', 'Dry skin');
    if (skinType === 'oily' || has(concerns, 'oiliness')) add('oily', 'Жирная кожа', 'Oily skin');
    else if (skinType === 'combination') add('oily', 'Комбинированная кожа', 'Combination skin');
    if (has(concerns, 'acne', 'blackheads', 'pores'))
      add('acne', 'Высыпания и поры', 'Breakouts and pores');
  }
  if (profile.pregnancy) add('pregnancy', 'Беременность или ГВ', 'Pregnancy or nursing');
  return out;
}

/** «Retinol Alternative», «Bio-Retinol», «без ретинола»: слово есть, ретиноида нет. */
const RETINOID_CLAIM =
  /(?:retin\w*|ретино\S*)[\s-]*(?:free|alternative|like)|(?:^|[^a-zа-яё])(?:non|no|phyto|plant|bio|без|био|фито)[\s-]*(?:retin\w*|ретино\S*)/gi;
const RETINOID_NAME =
  /retin(?:ol|al|oid|oate)|tretinoin|adapalene|\bretin-?a\b|\bvitamin a\b|ретино[лид]|ретинал|витамин\S* а(?![а-яё])/i;

/** «The Retinol 0.3 Cream», у которого в списке каталога ретинола нет. */
const namesRetinoid = (title: string): boolean =>
  RETINOID_NAME.test(title.replace(RETINOID_CLAIM, ' '));

export function evaluatePersonalFit(
  analysis: AnalysisResult,
  profile: FitProfile,
  language: Lang,
  /** false — в каталоге не вся этикетка, и «нет в составе» утверждать нельзя. */
  listedFully = true,
): PersonalFit {
  const ru = language === 'ru';
  const names = analysis.ingredients.map((ingredient) => ingredient.name);
  const unread = analysis.ingredients
    .filter((ingredient) => ingredient.rating === 'unknown')
    .map((ingredient) => ingredient.name);
  const complete = listedFully && unread.length === 0;
  const hair = isHairProductType(analysis.productType);
  const reasons: FitReason[] = [];
  const add = (
    id: FitReason['id'],
    verdict: ContextLensVerdict,
    title: string,
    text: string,
    flagged: string[] = [],
    helpful: string[] = [],
  ) => reasons.push({ id, verdict, title, text, flagged, helpful });

  const prohibited = analysis.prohibited ?? [];
  if (prohibited.length > 0)
    add(
      'prohibited',
      'avoid',
      ru ? 'Запрещённый компонент' : 'Prohibited ingredient',
      ru
        ? `В косметике ЕС запрещено: ${listNames(prohibited, language)}.`
        : `Banned in EU cosmetics: ${listNames(prohibited, language)}.`,
      prohibited,
    );

  const allergies = namedAllergies(profile.allergies);
  const matches = findAllergyMatches(names, allergies);
  const found = [...new Set(matches.map((match) => match.ingredient))];
  if (found.length > 0) {
    const said = [...new Set(matches.map((match) => match.allergy.trim()))];
    const one = said[0].charAt(0).toUpperCase() + said[0].slice(1);
    const shown = found.slice(0, 4).map(asPrinted).join(', ');
    const rest = found.length - 4;
    add(
      'allergy',
      'avoid',
      said.length > 1
        ? ru
          ? 'Ваши аллергены'
          : 'Your allergens'
        : ru
          ? `${one}: ваш аллерген`
          : `${one}: your allergen`,
      ru
        ? `На этикетке: ${shown}${rest > 0 ? ` и ещё ${rest}` : ''}. Эта аллергия указана в вашем профиле.`
        : `On the label: ${shown}${rest > 0 ? ` and ${rest} more` : ''}. Your profile lists this allergy.`,
      found,
    );
  }
  const unclear = allergies.filter((allergy) => !isRecognizedAllergy(allergy));
  if (unclear.length > 0)
    add(
      'allergy-unclear',
      'caution',
      ru ? 'Аллерген не узнали' : 'Allergen not recognised',
      ru
        ? `Не знаем, как «${unclear.join('», «')}» пишется на этикетке. Проверьте её сами.`
        : `We do not know how "${unclear.join('", "')}" appears on labels. Check it yourself.`,
    );

  const derived = findAllergyDerivatives(names, allergies);
  if (derived.length > 0)
    add(
      'allergy-derived',
      'caution',
      ru ? 'Сырьё вашего аллергена' : 'Made from your allergen',
      ru
        ? `${listNames(derived, 'ru').replace(/^./, (letter) => letter.toUpperCase())}: делают из того же сырья. Реагируют на них редко, но начните с небольшого участка.`
        : `${listNames(derived, 'en')}: made from the same source. Reactions are rare, but patch-test first.`,
      derived,
    );

  const mismatch = analysis.categoryFit?.status === 'mismatch';
  if (mismatch)
    add(
      'category',
      'caution',
      ru ? 'Формула не для этого' : 'Formula does not match',
      ru
        ? 'Состав не похож на средство выбранного типа.'
        : 'The formula does not look like the selected product type.',
    );

  const conditions = conditionsOf(profile, hair);
  if (conditions.length > 0) {
    // Запреты и несовпадение типа уже названы выше отдельными причинами.
    const clean: AnalysisResult = { ...analysis, prohibited: [], categoryFit: undefined };
    const { items } = evaluateContextLenses(
      clean,
      conditions.map((condition) => condition.id),
      language,
    );
    const noData = profile.pregnancy && analysis.pregnancySafety === 'unknown';
    for (const item of items) {
      const condition = conditions.find(({ id }) => id === item.id)!;
      let verdict = item.verdict;
      if (verdict === 'avoid' && condition.worst) verdict = condition.worst;
      if (item.id === 'pregnancy' && noData && verdict === 'good') verdict = 'caution';
      add(
        item.id,
        verdict,
        condition.title[language],
        lensText(
          item.id,
          {
            verdict,
            flagged: item.flaggedIngredients,
            unsafe: item.unsafeIngredients ?? [],
            helpful: item.helpfulIngredients,
            productType: analysis.productType,
            complete,
          },
          language,
        ),
        verdict === 'good' ? [] : item.flaggedIngredients,
        item.helpfulIngredients,
      );
    }
  }

  const title = analysis.productName ?? '';
  if (profile.pregnancy && namesRetinoid(title) && !names.some((name) => /retin/i.test(name)))
    add(
      'retinoid-name',
      'avoid',
      ru ? 'Ретинол в названии' : 'Retinol in the name',
      ru
        ? 'В списке каталога его нет, но в названии он указан. При беременности ретинол не рекомендуют.'
        : 'It is missing from our list but stated in the name. Retinol is not recommended during pregnancy.',
    );

  // Там, где цена ошибки — реакция или вред ребёнку, «да» по неполному списку не говорим.
  if (!complete && (allergies.length > 0 || profile.pregnancy))
    add(
      'incomplete',
      'caution',
      ru ? 'Состав неполный' : 'Incomplete ingredient list',
      unread.length > 0
        ? ru
          ? `Не распознали: ${unread.slice(0, 3).join(', ')}${unread.length > 3 ? ` и ещё ${unread.length - 3}` : ''}. Сверьте с этикеткой.`
          : `Not recognised: ${unread.slice(0, 3).join(', ')}${unread.length > 3 ? ` and ${unread.length - 3} more` : ''}. Check the label.`
        : ru
          ? 'В каталоге не вся этикетка. Прочитайте её, прежде чем пользоваться.'
          : 'The catalog lists only part of the label. Read it before use.',
    );

  reasons.sort((a, b) => RANK[a.verdict] - RANK[b.verdict]);
  const worst = reasons[0]?.verdict;
  if (worst === 'avoid') return { status: 'avoid', reasons };
  if (analysis.scoreWithheld || names.length === 0)
    return { status: 'unknown', unknownBecause: 'composition', reasons: [] };

  const answered =
    conditions.length > 0 ||
    allergies.length > 0 ||
    (hair
      ? profile.scalpType !== undefined && profile.colorTreated !== undefined
      : profile.personalized === true);
  if (!answered) return { status: 'unknown', unknownBecause: 'profile', reasons: [] };
  if (reasons.length === 0)
    add(
      'normal',
      'good',
      ru ? 'Помех не нашли' : 'Nothing stands out',
      ru
        ? 'По вашему профилю ограничений в составе нет.'
        : 'Nothing in the formula conflicts with your profile.',
    );
  return { status: reasons[0].verdict, reasons };
}

/**
 * Годится ли на замену: помех нет, либо единственная — состав в каталоге неполный.
 * Такую замену показываем с просьбой сверить этикетку.
 */
export const isSafeSwap = (fit: PersonalFit): boolean =>
  fit.status !== 'unknown' &&
  fit.reasons.every((reason) => reason.verdict === 'good' || reason.id === 'incomplete');

export type IngredientMark = 'allergen' | 'caution';

/** Пометки у ингредиентов состава: «ваш аллерген» и «осторожно». */
export function ingredientMarks(fit: PersonalFit): Map<string, IngredientMark> {
  const marks = new Map<string, IngredientMark>();
  for (const reason of fit.reasons)
    for (const name of reason.flagged) {
      const key = name.toLowerCase();
      if (reason.id === 'allergy') marks.set(key, 'allergen');
      else if (!marks.has(key)) marks.set(key, 'caution');
    }
  return marks;
}
