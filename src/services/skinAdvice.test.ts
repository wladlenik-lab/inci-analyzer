import { describe, expect, it } from 'vitest';
import type { UserProfile } from '../types';
import { getTranslator } from '../i18n';
import { PROBLEMS_LIST } from '../screens/profile/data';
import { skinAdvice } from './skinAdvice';

const profile = (over: Partial<UserProfile> = {}): UserProfile =>
  ({
    language: 'ru',
    skinType: 'normal',
    sensitivity: 'low',
    concerns: [],
    allergies: [],
    pregnancy: false,
    ...over,
  }) as UserProfile;
const looks = (p: UserProfile) => skinAdvice(p).flatMap(({ look }) => look);

describe('советы по уходу', () => {
  it('беременной не советуем ретинол, салициловую и транексамовую кислоты', () => {
    const concerns = PROBLEMS_LIST.map(({ id }) => id).filter(
      (id) => id !== 'atopic' && id !== 'perioral',
    );
    expect(looks(profile({ concerns }))).toEqual(
      expect.arrayContaining(['Retinol', 'Salicylic Acid', 'Tranexamic Acid']),
    );
    expect(looks(profile({ concerns, pregnancy: true })).join()).not.toMatch(
      /retin|salicylic|tranexamic/i,
    );
  });

  it('не советуем то, на что аллергия', () => {
    const oily = profile({ skinType: 'oily', concerns: ['acne'] });
    expect(looks(oily)).toContain('Niacinamide');
    expect(looks({ ...oily, allergies: ['ниацинамид'] })).not.toContain('Niacinamide');
  });

  it('при атопии первым делом врач, а не активы', () => {
    const sick = profile({ skinType: 'oily', concerns: ['atopic', 'acne', 'aging'] });
    const advice = skinAdvice(sick);
    expect(advice[0].id).toBe('doctor');
    expect(looks(sick)).toEqual([]);
    expect(advice.map(({ id }) => id)).not.toContain('breakouts');
    expect(advice.map(({ id }) => id)).not.toContain('aging');
  });

  it.each(['ru', 'en'] as const)('у каждого совета есть текст: %s', (lang) => {
    const { t } = getTranslator(lang);
    const every = (['normal', 'dry', 'oily', 'combination', 'sensitive'] as const).flatMap(
      (skinType) =>
        [true, false].flatMap((pregnancy) => [
          ...skinAdvice(profile({ skinType, pregnancy, concerns: PROBLEMS_LIST.map((p) => p.id) })),
          ...skinAdvice(
            profile({
              skinType,
              pregnancy,
              concerns: ['acne', 'pigmentation', 'aging', 'redness', 'dryness', 'puffiness'],
            }),
          ),
        ]),
    );
    for (const { id } of every)
      for (const part of ['title', 'text'])
        expect(t(`advice.${id}.${part}`), id).not.toContain('advice.');
  });
});
