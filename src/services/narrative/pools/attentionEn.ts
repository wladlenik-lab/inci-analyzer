/**
 * pools/attentionEn.ts — EN mirror of attention.ts.
 */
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
    titles: ['A component with a questionable endocrine profile', 'An endocrine nuance in the INCI'],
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
};

export const UNKNOWN_DATA_COPY_EN = {
  titles: ['{count} components without public data', 'Not all components are recognized by the base'],
  bodies: [
    'These are texture and stabilizing substances — there is no public research on them, rather than a “hidden danger”. They barely affect the result.',
    'Unrecognized components are usually auxiliary base (emulsifiers, stabilizers). There is no risk in them, but we cannot evaluate them either.',
  ],
  action: 'View the list',
};

export const ATTENTION_CLEAN_EN = [
  'The formula is clean: no questionable components were found.',
  'No red flags — a rare find in this category.',
];
