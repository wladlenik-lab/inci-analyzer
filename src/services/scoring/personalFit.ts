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
import { evaluateAllergySafety, normalizeAllergenName } from '../allergenSafety';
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
    | 'incomplete'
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
  helpful: string[];
  productType: string;
}

/** Одна короткая причина на условие. Полный разбор остаётся в «Анализе состава». */
function lensText(id: ContextLensId, facts: LensFacts, language: Lang): string {
  const { verdict, flagged, helpful, productType } = facts;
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
        return ru ? 'Частых раздражителей в составе нет.' : 'No common irritants found.';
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
      if (verdict === 'avoid')
        return ru
          ? `При беременности не рекомендуют: ${bad}.`
          : `Not recommended during pregnancy: ${bad}.`;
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
}

const has = (list: readonly string[] | undefined, ...ids: string[]): boolean =>
  ids.some((id) => list?.includes(id));

/** Что из профиля относится к этому средству. */
function conditionsOf(profile: FitProfile, hair: boolean): Condition[] {
  const out: Condition[] = [];
  const add = (id: ContextLensId, ru: string, en: string) => out.push({ id, title: { ru, en } });

  if (hair) {
    const { hairConcerns, scalpType, hairType, curlType, colorTreated } = profile;
    if (scalpType === 'sensitive') add('rosacea', 'Чувствительная кожа головы', 'Sensitive scalp');
    if (
      scalpType === 'oily' ||
      scalpType === 'dandruff' ||
      has(hairConcerns, 'oiliness', 'dandruff')
    )
      add('oily_scalp', 'Жирная кожа головы или перхоть', 'Oily scalp or dandruff');
    if (has(hairConcerns, 'dryness', 'breakage', 'split_ends', 'frizz'))
      add('damaged_hair', 'Сухие или повреждённые волосы', 'Dry or damaged hair');
    if (colorTreated) add('color', 'Окрашенные волосы', 'Colour-treated hair');
    if (curlType || hairType === 'curly' || hairType === 'coily')
      add('cgm', 'Кудрявые волосы', 'Curly hair');
  } else {
    const { skinType, sensitivity, concerns } = profile;
    if (has(concerns, 'rosacea', 'couperose')) add('rosacea', 'Розацеа', 'Rosacea');
    else if (
      skinType === 'sensitive' ||
      sensitivity === 'high' ||
      has(concerns, 'sensitive', 'redness', 'atopic')
    )
      add('rosacea', 'Чувствительная кожа', 'Sensitive skin');
    if (skinType === 'dry' || has(concerns, 'dryness')) add('dry', 'Сухая кожа', 'Dry skin');
    if (skinType === 'oily' || has(concerns, 'oiliness')) add('oily', 'Жирная кожа', 'Oily skin');
    else if (skinType === 'combination') add('oily', 'Комбинированная кожа', 'Combination skin');
    if (has(concerns, 'acne', 'blackheads', 'pores'))
      add('acne', 'Высыпания и поры', 'Breakouts and pores');
  }
  if (profile.pregnancy) add('pregnancy', 'Беременность или ГВ', 'Pregnancy or nursing');
  return out;
}

export function evaluatePersonalFit(
  analysis: AnalysisResult,
  profile: FitProfile,
  language: Lang,
  /** false — в списке не вся этикетка, и «аллергена нет» утверждать нельзя. */
  compositionComplete = true,
): PersonalFit {
  const ru = language === 'ru';
  const names = analysis.ingredients.map((ingredient) => ingredient.name);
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

  // По одному: из двух названных аллергенов найтись могут оба.
  const allergies = (profile.allergies ?? []).filter((name) => name.trim().length > 0);
  const matched = new Set<string>();
  const unclear: string[] = [];
  for (const allergy of allergies) {
    const safety = evaluateAllergySafety(names, [allergy], true);
    if (safety.status === 'match') matched.add(safety.match.ingredient);
    else if (safety.status === 'unknown') unclear.push(allergy);
  }
  if (matched.size > 0) {
    const found = [...matched];
    add(
      'allergy',
      'avoid',
      ru
        ? found.length > 1
          ? 'Ваши аллергены'
          : `${fitIngredientName(found[0], 'ru')}: ваш аллерген`
        : found.length > 1
          ? 'Your allergens'
          : `${fitIngredientName(found[0], 'en')}: your allergen`,
      ru
        ? `На этикетке: ${found.map(asPrinted).join(', ')}. Эта аллергия указана в вашем профиле.`
        : `On the label: ${found.map(asPrinted).join(', ')}. Your profile lists this allergy.`,
      found,
    );
  }
  if (unclear.length > 0)
    add(
      'allergy-unclear',
      'caution',
      ru ? 'Аллерген не узнали' : 'Allergen not recognised',
      ru
        ? `«${unclear.join('», «')}» нет в справочнике. Проверьте этикетку сами.`
        : `"${unclear.join('", "')}" is not in our database. Check the label yourself.`,
    );
  if (allergies.length > 0 && matched.size === 0 && !compositionComplete)
    add(
      'incomplete',
      'caution',
      ru ? 'Аллергены: сверьте этикетку' : 'Allergens: check the label',
      ru
        ? 'В каталоге не весь состав. Среди известных ингредиентов ваших аллергенов нет.'
        : 'The catalog lists only part of the formula. None of your allergens are in it.',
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
    for (const item of items) {
      const condition = conditions.find(({ id }) => id === item.id)!;
      // Кудрявый метод — выбор, а не противопоказание.
      const verdict = item.id === 'cgm' && item.verdict === 'avoid' ? 'caution' : item.verdict;
      add(
        item.id,
        verdict,
        condition.title[language],
        lensText(
          item.id,
          {
            verdict,
            flagged: item.flaggedIngredients,
            helpful: item.helpfulIngredients,
            productType: analysis.productType,
          },
          language,
        ),
        verdict === 'good' ? [] : item.flaggedIngredients,
        item.helpfulIngredients,
      );
    }
  }

  reasons.sort((a, b) => RANK[a.verdict] - RANK[b.verdict]);
  const worst = reasons[0]?.verdict;
  if (worst === 'avoid') return { status: 'avoid', reasons };
  if (analysis.scoreWithheld || names.length === 0)
    return { status: 'unknown', unknownBecause: 'composition', reasons: [] };

  const answered =
    conditions.length > 0 || allergies.length > 0 || (!hair && profile.personalized === true);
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
 * Аллергику такую замену показываем с просьбой сверить этикетку.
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
