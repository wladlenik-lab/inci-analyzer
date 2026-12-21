/**
 * pools/attentionEn.ts — EN mirror of attention.ts.
 */
import type { NarrativeSurface } from '../types';

export interface AttentionCopyEn {
  titles: string[];
  bodies: string[];
  actions: string[];
}

export const ATTENTION_GROUPS_EN: Record<string, AttentionCopyEn> = {
  fragrance: {
    titles: ['Fragrance in the INCI', 'Perfume at a noticeable position'],
    bodies: [
      'Parfum in the upper positions is the most frequent cause of irritation in similar products for reactive skin.',
      'The fragrance sits high: for sensitive skin it is the main candidate for an unwanted reaction.',
    ],
    actions: [
      'Do a patch test on the inner elbow for 2 days',
      'Apply to a small area first and observe for a day',
    ],
  },
  allergen: {
    titles: ['EU-listed fragrance allergens', 'Components the EU requires to be listed separately'],
    bodies: [
      'Fragrance components the EU singles out in a separate INCI line: they are the most frequent cause of contact reactions. Their presence is not a diagnosis — it is a reason to check tolerance.',
      'The declaration threshold is low: usually everything stays neutral, but with a tendency to contact reactions these are the first candidates.',
    ],
    actions: [
      'Before the first use, apply to a small area and wait 2 days',
      'If you have reacted before, look for a formula without these components',
    ],
  },
  irritant: {
    titles: ['Irritant components', 'Potential irritants present'],
    bodies: [
      'Some components may cause burning and redness with regular contact — especially on reactive skin.',
      'Irritants work cumulatively: unnoticeable at first, then sustained reactivity.',
    ],
    actions: [
      'Introduce gradually and watch the skin’s reaction for 3–4 days',
      'At the first burning or itch — pause for a week',
    ],
  },
  drying: {
    titles: ['The base may overdry', 'Drying components in the base'],
    bodies: [
      'The cleansing base strips the lipid layer more than needed: with frequent use the skin will compensate for dryness.',
      'Overdrying here is more likely than benefit: tightness after use is the first sign.',
    ],
    actions: [
      'Alternate with a mild product and seal the care with hydration',
      'If the skin feels tight after use — reduce the frequency',
    ],
  },
  alcohol: {
    titles: ['Alcohols at noticeable positions', 'Volatile alcohols in the INCI'],
    bodies: [
      'Alcohols give instant lightness, but with regular use they dry and weaken the barrier.',
      'An alcohol base accelerates moisture loss — dehydrated and reactive skin won’t suit it.',
    ],
    actions: [
      'Don’t use on damaged skin and compensate with hydration',
      'For dry skin choose a formula without volatile alcohols',
    ],
  },
  comedogenic: {
    titles: ['Comedogenic components', 'There is a risk for pores'],
    bodies: [
      'Part of the lipid base is comedogenic: with a tendency to closed comedones the effect will show in 1–2 weeks.',
      'Comedogenic ingredients at noticeable positions — for problem skin this is a justified risk.',
    ],
    actions: [
      'Watch the breakout zone for the first 2 weeks of use',
      'With an acne tendency — apply locally, not over the whole face',
    ],
  },
  pregnancy: {
    titles: ['A component from the pregnancy stop-list', 'Not for pregnancy and lactation'],
    bodies: [
      'The INCI contains a component restricted in pregnancy. The risk is low, but safe alternatives exist.',
      'The formula does not suit pregnancy — there is a stop-list component.',
    ],
    actions: [
      'Set the product aside until the end of pregnancy',
      'Discuss a replacement with your doctor — safe analogues exist',
    ],
  },
  ph: {
    titles: ['pH is not balanced', 'Acidity outside the physiological zone'],
    bodies: [
      'A pH shift from the physiological range weakens the barrier and microflora with regular use.',
      'The formula’s acidity is not maintained — for the skin this is chronic micro-stress.',
    ],
    actions: [
      'Don’t combine with other acid steps in one application',
      'Watch the reaction: itch and tightness are a signal to stop',
    ],
  },
  endocrine: {
    titles: [
      'A component with a questionable endocrine profile',
      'An endocrine nuance in the INCI',
    ],
    bodies: [
      'One component is discussed in the context of endocrine disruption; the doses here are small, but the residue remains.',
      'A component with a questionable endocrine profile: with daily use the cumulative contact grows.',
    ],
    actions: [
      'With daily use consider a cleaner alternative',
      'Don’t apply to large skin areas together with similar products',
    ],
  },
  fungal: {
    titles: ['Not suitable for fungal acne', 'There is “food” for Malassezia'],
    bodies: [
      'Part of the lipids suits fungal acne: with a tendency to it the product may provoke breakouts.',
      'Fungal-acne trigger components in the INCI — for prone skin this is a flare-up risk.',
    ],
    actions: [
      'With fungal acne choose a formula without these lipids',
      'Watch for small uniform breakouts in the first 2 weeks',
    ],
  },
  /**
   * COSING Annex II prohibition. The wording has to be harder than the rest: a
   * regulator does not “have doubts”, it bans — softening that into “possible
   * nuance” would be a lie. Nothing here diagnoses the skin.
   */
  prohibited: {
    titles: ['Prohibited in EU cosmetics', 'A banned-list component (Annex II)'],
    bodies: [
      'The regulator put this component on the list banned in cosmetics (COSING Annex II). This is not a disputed benefit or a “questionable dose” — it is a reason not to apply the product.',
      'The INCI contains a substance banned in EU cosmetics. Such entries usually turn up in lightening and “medicated” creams sold outside official channels.',
    ],
    actions: [
      'Do not use the product and check where it was bought',
      'Compare the INCI with the official version of this product',
    ],
  },
};

export const UNKNOWN_DATA_COPY_EN = {
  titles: [
    '{count} {countWord} without public data',
    'Not all components are recognized by the base',
  ],
  bodies: [
    // ENG-02 mirror: unknown names are NOT "safe stabilizers" — we simply
    // have no data on them. Say "no data", never "no risk".
    'These names were not found in the COSING database. They may be typos, trade names or rare ingredients — we cannot assess their safety from public data.',
    'Unrecognized names are not “safe stabilizers”: there is simply no data on them. Check the spelling and the source of the ingredient list before trusting the assessment.',
  ],
  action: 'View the list',
};

export const ATTENTION_CLEAN_EN = [
  'The formula is clean: no questionable components were found.',
  'No red flags — a rare find in this category.',
];

/**
 * Surface overrides for attention cards (EN mirror).
 * For hair/scalp the skin wordings are replaced with hair-oriented ones.
 * Empty skin = use the base ATTENTION_GROUPS_EN. comedogenic and fungal are
 * not shown on hair at all (skin concepts — see context.ts).
 */
export const ATTENTION_GROUPS_BY_SURFACE_EN: Record<
  NarrativeSurface,
  Record<string, AttentionCopyEn>
> = {
  skin: {},
  hair: {
    fragrance: {
      titles: ['Fragrance in the INCI', 'Perfume at a noticeable position'],
      bodies: [
        'Parfum in the upper positions is a frequent cause of scalp irritation and allergy with regular contact.',
        'The fragrance sits high: for a sensitive scalp it is the main candidate for a reaction.',
      ],
      actions: [
        'Do a patch test behind the ear or on the inner elbow for 2 days',
        'If the scalp itches — stop using it',
      ],
    },
    irritant: {
      titles: ['Scalp irritants', 'Potential irritants present'],
      bodies: [
        'Some components may cause scalp itch and burning with regular contact.',
        'Irritants work cumulatively: unnoticeable at first, then — scalp itch and flaking.',
      ],
      actions: [
        'Introduce gradually and watch the scalp’s reaction for 3–4 days',
        'At the first burning or itch — take a pause',
      ],
    },
    drying: {
      titles: ['The base may overdry the hair', 'Drying components in the base'],
      bodies: [
        'The cleansing base strips the lipid layer from hair and scalp — with frequent use the length dries and breaks.',
        'Overdrying here is more likely than benefit: dryness and scalp itch are the first sign.',
      ],
      actions: [
        'Alternate with a mild product and seal the care with a conditioner',
        'If the hair dries after washing — reduce the frequency',
      ],
    },
    alcohol: {
      titles: ['Alcohols at noticeable positions', 'Volatile alcohols in the INCI'],
      bodies: [
        'Alcohols give instant lightness, but with regular use they dry the length and scalp.',
        'An alcohol base accelerates moisture loss — dry and color-treated hair won’t suit it.',
      ],
      actions: [
        'Don’t apply to a damaged scalp',
        'For dry hair choose a formula without volatile alcohols',
      ],
    },
    ph: {
      titles: ['pH is not balanced', 'Acidity outside the slightly acidic zone'],
      bodies: [
        'A pH shift lifts the cuticle — hair loses shine, tangles and becomes porous.',
        'The formula’s acidity is not maintained: for the cuticle and scalp this is chronic stress.',
      ],
      actions: [
        'Don’t combine with other acid steps in one application',
        'Watch the reaction: itch and flaking are a signal to stop',
      ],
    },
  },
  scalp: {
    fragrance: {
      titles: ['Fragrance in the INCI', 'Perfume at a noticeable position'],
      bodies: [
        'Parfum in the upper positions is a frequent cause of scalp irritation and allergy.',
        'The fragrance sits high: for a sensitive scalp it is the main candidate for a reaction.',
      ],
      actions: [
        'Do a patch test behind the ear or on the inner elbow for 2 days',
        'If the scalp itches — stop using it',
      ],
    },
    irritant: {
      titles: ['Scalp irritants', 'Potential irritants present'],
      bodies: [
        'Some components may cause scalp itch and burning with regular contact.',
        'Irritants work cumulatively: unnoticeable at first, then — sustained itch and flaking.',
      ],
      actions: [
        'Introduce gradually and watch the scalp’s reaction for 3–4 days',
        'At the first burning or itch — take a pause',
      ],
    },
    drying: {
      titles: ['The base may overdry the scalp', 'Drying components in the base'],
      bodies: [
        'The cleansing base strips the scalp’s lipid layer more than needed — with frequent washing dryness and itch appear.',
        'Overdrying here is more likely than benefit: scalp tightness and flaking are the first sign.',
      ],
      actions: [
        'Alternate with a milder product',
        'If the scalp feels tight after washing — reduce the frequency',
      ],
    },
    alcohol: {
      titles: ['Alcohols at noticeable positions', 'Volatile alcohols in the INCI'],
      bodies: [
        'Alcohols give instant freshness, but with regular use they dry the scalp and weaken its barrier.',
        'An alcohol base accelerates moisture loss — a dry and sensitive scalp won’t suit it.',
      ],
      actions: [
        'Don’t apply to a damaged scalp',
        'For a dry scalp choose a formula without volatile alcohols',
      ],
    },
    ph: {
      titles: ['pH is not balanced', 'Acidity outside the slightly acidic zone'],
      bodies: [
        'A pH shift from the slightly acidic range weakens the scalp’s protective barrier and microflora.',
        'The formula’s acidity is not maintained: for the scalp this is chronic micro-stress.',
      ],
      actions: [
        'Don’t combine with other acid steps in one application',
        'Watch the reaction: itch and flaking are a signal to stop',
      ],
    },
  },
};
