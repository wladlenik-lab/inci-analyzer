/**
 * Советы по уходу из анкеты. Это таблица общеизвестных правил, а не вывод о человеке:
 * что поискать в составе и чего не делать. Ингредиенты, на которые у человека аллергия
 * или которые нельзя при беременности, не советуем.
 */
import type { SkinType, UserProfile } from '../types';
import { findAllergyMatches } from './allergenSafety';

export interface SkinAdvice {
  /** Ключ `advice.*` с заголовком и текстом. */
  id: string;
  /** INCI-имена, которые стоит искать в составе. */
  look: string[];
}

const BY_SKIN: Record<SkinType, string[]> = {
  normal: ['Glycerin', 'Hyaluronic Acid'],
  dry: ['Glycerin', 'Ceramide NP', 'Squalane'],
  oily: ['Niacinamide', 'Salicylic Acid', 'Zinc PCA'],
  combination: ['Niacinamide', 'Hyaluronic Acid'],
  sensitive: ['Panthenol', 'Allantoin', 'Madecassoside'],
};

const GROUPS: Array<{ id: string; concerns: string[]; look: string[] }> = [
  {
    id: 'breakouts',
    concerns: ['acne', 'blackheads', 'pores', 'oiliness'],
    look: ['Salicylic Acid', 'Azelaic Acid', 'Niacinamide'],
  },
  {
    id: 'tone',
    concerns: ['pigmentation', 'postacne', 'dullness'],
    look: ['Ascorbic Acid', 'Azelaic Acid', 'Tranexamic Acid'],
  },
  { id: 'aging', concerns: ['aging'], look: ['Retinol', 'Ascorbic Acid'] },
  {
    id: 'redness',
    concerns: ['redness', 'rosacea', 'couperose'],
    look: ['Azelaic Acid', 'Panthenol', 'Madecassoside'],
  },
  {
    id: 'dryness',
    concerns: ['dryness', 'dehydration'],
    look: ['Hyaluronic Acid', 'Ceramide NP', 'Glycerin'],
  },
  { id: 'eyes', concerns: ['dark_circles', 'puffiness'], look: ['Caffeine'] },
];

/** С этим сначала к врачу: советовать активы на такую кожу нельзя. */
const DOCTOR_FIRST = ['atopic', 'perioral'];

/** Ретиноиды при беременности не рекомендуют, салициловую кислоту и транексам — с врачом. */
const PREGNANCY_SKIP = /retin|salicylic|tranexamic/i;

export function skinAdvice(profile: UserProfile): SkinAdvice[] {
  const concerns = profile.concerns ?? [];
  const reactive = profile.sensitivity === 'high' || profile.skinType === 'sensitive';
  const doctor = concerns.some((id) => DOCTOR_FIRST.includes(id));
  const safe = (names: string[]) => {
    const banned = new Set(
      findAllergyMatches(names, profile.allergies).map(({ ingredient }) => ingredient),
    );
    return names.filter(
      (name) => !banned.has(name) && !(profile.pregnancy && PREGNANCY_SKIP.test(name)),
    );
  };

  const advice: SkinAdvice[] = [];
  if (doctor) advice.push({ id: 'doctor', look: [] });
  if (profile.pregnancy) advice.push({ id: 'pregnancy', look: [] });
  advice.push({
    id: `skin_${profile.skinType}`,
    // При атопии активы не советуем и здесь: выше стоит карточка «сначала к врачу».
    look: doctor ? [] : safe(BY_SKIN[profile.skinType] ?? BY_SKIN.normal),
  });
  if (!doctor)
    for (const { id, concerns: about, look } of GROUPS)
      if (concerns.some((concern) => about.includes(concern)))
        advice.push({ id, look: safe(look) });
  if (reactive) advice.push({ id: 'reactive', look: [] });
  advice.push({ id: 'spf', look: [] }, { id: 'patch', look: [] });
  return advice;
}
