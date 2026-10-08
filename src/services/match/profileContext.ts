/**
 * profileContext.ts — профиль приложения в срез, нужный «Мэтчу».
 *
 * Раньше этот литерал жил внутри MatchScreen. Экран результата теперь тоже
 * просит подборку, и второй копией тот же список гарантированно разъедется:
 * добавят в профиль новое поле — его учтут на одном экране и забудут на другом.
 */
import type { UserProfile } from '../../types';
import type { MatchProfileContext } from './types';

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
