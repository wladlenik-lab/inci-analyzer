/**
 * profileContext.ts — профиль приложения в срез, нужный «Мэтчу».
 *
 * Раньше этот литерал жил внутри MatchScreen. Экран результата теперь тоже
 * просит подборку, и второй копией тот же список гарантированно разъедется:
 * добавят в профиль новое поле — его учтут на одном экране и забудут на другом.
 */
import type { UserProfile } from '../../types';
import type { MatchProfileContext } from './types';
import type { MatchGoalId } from './faceTypes';
import type { MatchCategoryId } from './productsCompile';

const FACE_CONCERN_GOALS: Record<string, MatchGoalId> = {
  acne: 'breakouts',
  pore_care: 'blackheads',
  pores: 'blackheads',
  blackheads: 'blackheads',
  hydration: 'dryness',
  dryness: 'dryness',
  sensitive: 'redness',
  redness: 'redness',
  rosacea: 'redness',
  couperose: 'redness',
  barrier: 'redness',
  barrier_repair: 'redness',
  atopic: 'redness',
  brightening: 'marks',
  dullness: 'marks',
  postacne: 'marks',
  post_acne: 'marks',
  pigmentation: 'marks',
  even_tone: 'marks',
  anti_aging: 'lines',
  antiaging: 'lines',
  aging: 'lines',
  oiliness: 'shine',
};

const HAIR_CONCERN_GOALS: Record<string, MatchGoalId> = {
  growth: 'hair-loss',
  dandruff: 'hair-dandruff',
  frizz: 'hair-frizz',
  volume: 'hair-volume',
  breakage: 'hair-damage',
  split_ends: 'hair-damage',
  dryness: 'hair-dry',
  color_protection: 'hair-color',
  heat_protection: 'hair-heat',
};

/** One saved, category-compatible goal; the user can replace it before searching. */
export function profileGoalForCategory(
  profile: Pick<
    UserProfile,
    'concerns' | 'skinType' | 'sensitivity' | 'hairConcerns' | 'scalpType'
  >,
  category: MatchCategoryId | null,
): MatchGoalId[] {
  if (!category) return [];
  if (category === 'hair') {
    const goal = (profile.hairConcerns ?? [])
      .map((concern) => HAIR_CONCERN_GOALS[concern])
      .find(Boolean);
    if (goal) return [goal];
    return profile.scalpType === 'dandruff' ? ['hair-dandruff'] : [];
  }

  const goal = (profile.concerns ?? []).map((concern) => FACE_CONCERN_GOALS[concern]).find(Boolean);
  if (goal) return [goal];
  if (profile.sensitivity === 'high') return ['redness'];
  if (profile.skinType === 'dry') return ['dryness'];
  if (profile.skinType === 'oily') return ['shine'];
  return [];
}

export function toMatchProfileContext(profile: UserProfile): MatchProfileContext {
  return {
    pregnancy: profile.pregnancy,
    sensitivity: profile.sensitivity,
    strictMode: profile.strictMode,
    allergies: profile.allergies,
    concerns: profile.concerns,
    hairConcerns: profile.hairConcerns,
    colorTreated: profile.colorTreated,
  };
}
