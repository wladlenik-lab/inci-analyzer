import { describe, expect, it } from 'vitest';
import { profileGoalForCategory } from './profileContext';
import type { UserProfile } from '../../types';

const profile: Pick<
  UserProfile,
  'concerns' | 'skinType' | 'sensitivity' | 'hairConcerns' | 'scalpType'
> = {
  concerns: [],
  skinType: 'normal',
  sensitivity: 'low',
  hairConcerns: [],
};

describe('profileGoalForCategory', () => {
  it('prefills a single face goal from saved concerns', () => {
    expect(profileGoalForCategory({ ...profile, concerns: ['acne'] }, 'serum')).toEqual([
      'breakouts',
    ]);
    expect(profileGoalForCategory({ ...profile, concerns: ['pigmentation'] }, 'cream')).toEqual([
      'marks',
    ]);
  });

  it('uses skin context only when no explicit concern is available', () => {
    expect(profileGoalForCategory({ ...profile, skinType: 'dry' }, 'cream')).toEqual(['dryness']);
    expect(
      profileGoalForCategory({ ...profile, concerns: ['acne'], skinType: 'dry' }, 'serum'),
    ).toEqual(['breakouts']);
  });

  it('never leaks face goals into hair and maps saved hair concerns', () => {
    expect(
      profileGoalForCategory(
        { ...profile, concerns: ['acne'], hairConcerns: ['color_protection'] },
        'hair',
      ),
    ).toEqual(['hair-color']);
  });

  it('returns an empty optional goal for missing category or context', () => {
    expect(profileGoalForCategory(profile, null)).toEqual([]);
    expect(profileGoalForCategory(profile, 'serum')).toEqual([]);
  });
});
