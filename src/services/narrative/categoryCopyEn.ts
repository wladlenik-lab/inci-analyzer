/**
 * categoryCopyEn.ts — EN overlay for categoryConfig (nuance + routineNotes),
 * plus EN dictionaries for axes and user goals used in narrative slots.
 */
export interface CategoryCopyEn {
  nuance: string;
  routineNotes: string[];
}

export const CATEGORY_COPY_EN: Record<string, CategoryCopyEn> = {
  cleanser: {
    nuance:
      'This is rinse-off: actives work for 30–60 seconds, so what matters most is a mild base without overdrying.',
    routineNotes: [
      'Work over damp skin and rinse within 30–60 seconds.',
      'Don’t hold the foam longer than a minute: cleansing should not “work” for hours.',
    ],
  },
  exfoliant: {
    nuance:
      'An acid step demands evening use and SPF the next day — even if your skin “tolerates it fine”.',
    routineNotes: [
      'Use in the evening 2–3 times a week; SPF is mandatory in the morning.',
      'Apply to dry skin, avoiding the eye area.',
    ],
  },
  scalp_scrub: {
    nuance:
      'This is a deep scalp cleanse: once a week is enough; more often risks overdrying the scalp.',
    routineNotes: [
      'Once a week is enough: apply to the damp scalp before washing.',
      'Massage delicately, without pressure — the scrub works by chemistry and a mild abrasive.',
    ],
  },
  toner: {
    nuance:
      'A toner stays on the skin — anything irritating in it will contact your skin for hours.',
    routineNotes: [
      'Apply with hands or a pad right after washing.',
      'Don’t wait for it to dry: the next step goes on slightly damp skin.',
    ],
  },
  pads: {
    nuance:
      'Pads stay on the skin longer than a regular toner, so concentration and mildness matter twice as much.',
    routineNotes: [
      'Wipe the face along massage lines, avoiding the eye area.',
      'One pad — one use; keep the opened jar closed and away from sun.',
    ],
  },
  essence: {
    nuance:
      'An essence is a light leave-on layer: its job is to prep the skin and add background support.',
    routineNotes: [
      'Pat it in with your palms, don’t rub — the essence works better this way.',
      'A thinner layer than a serum: this is preparation, not treatment.',
    ],
  },
  mask: {
    nuance:
      'A mask is intensive contact for 10–20 minutes: working doses matter more than in a toner, but so do irritants.',
    routineNotes: [
      'Hold for 10–20 minutes per the instructions and don’t let the sheet dry on the face.',
      'Don’t rinse the residue — pat it into the skin and seal with a cream.',
    ],
  },
  serum: {
    nuance: 'A serum is the main working layer of the routine: its doses define the result.',
    routineNotes: [
      'Apply 2–4 drops to damp skin and seal with a cream a minute later.',
      'Don’t mix in one step with retinol or acids unless they are in your plan.',
    ],
  },
  retinol: {
    nuance:
      'Retinoids work only in the evening and require a ladder introduction plus mandatory morning SPF.',
    routineNotes: [
      'Introduce with a ladder: 2 evenings a week, then gradually more.',
      'A pea for the whole face, on dry skin; SPF in the morning is mandatory.',
    ],
  },
  spot_treatment: {
    nuance: 'A spot format means high local doses — tolerability matters more than universality.',
    routineNotes: [
      'Apply point-wise on the inflammation, in a thin layer, 1–2 times a day.',
      'Don’t spread it over the whole skin: this is a local formula.',
    ],
  },
  eye_cream: {
    nuance:
      'The eye area is thinner and more reactive: fragrance and strong actives risk more here.',
    routineNotes: [
      'Apply along the orbital bone with the ring finger, not under the lashes.',
      'A rice-grain drop for both eyes is enough.',
    ],
  },
  cream: {
    nuance:
      'A cream seals the routine with occlusion: its base and lipids matter more than rare actives.',
    routineNotes: [
      'Seal your serum with it: the cream is the last leave-on layer before SPF.',
      'Apply to slightly damp skin — the lipids will lay more evenly.',
    ],
  },
  face_oil: {
    nuance: 'An oil is an occlusive finish: the comedogenicity of its base decides everything.',
    routineNotes: [
      'Apply 2–3 drops as the last layer, or mixed with your cream.',
      'On dry skin without a cream underneath, an oil may feel tight — combine them.',
    ],
  },
  spf: {
    nuance:
      'In SPF what matters is the filters and their stability: care actives are secondary here.',
    routineNotes: [
      'Apply 10–15 minutes before going out: two finger-lengths for face and neck.',
      'Reapply every 2 hours under active sun.',
    ],
  },
  hair_spf: {
    nuance:
      'UV protection of hair matters for colored and light hair: filters prevent fading and dryness.',
    routineNotes: [
      'Spray on dry hair before sun, reapply after swimming.',
      'Especially important for colored and light hair.',
    ],
  },
  shampoo: {
    nuance:
      'A shampoo is first of all a surfactant base that you rinse off: care actives in it barely have time to work.',
    routineNotes: [
      'Work it over the scalp, not the length: the length cleanses with the foam on rinse.',
      'Rinse thoroughly: surfactant residue is a frequent cause of itch.',
    ],
  },
  conditioner: {
    nuance:
      'A conditioner works in 1–2 minutes: cationic agents and silicones/oils matter more than “extracts”.',
    routineNotes: [
      'Apply to the length and ends, 3–5 cm away from the roots.',
      'Hold for 1–2 minutes and rinse with cool water.',
    ],
  },
  hair_mask: {
    nuance:
      'A mask holds for 5–10 minutes — the maximum contact for rinse-off: here the INCI unfolds more fully.',
    routineNotes: [
      'Hold for 5–10 minutes; don’t apply to the roots unless the mask is for the scalp.',
      'Under a warm towel the mask works better.',
    ],
  },
  hair_serum: {
    nuance:
      'A leave-in serum stays on the hair until the next wash — the INCI works for a long time.',
    routineNotes: [
      'Apply to towel-dried hair, from mid-length.',
      '1–2 drops are enough: more gives a greasy-hair effect.',
    ],
  },
  hair_oil: {
    nuance: 'An oil is finishing shine and tip protection: the base matters, not actives.',
    routineNotes: [
      'Apply to the tips and length, avoiding the root zone.',
      'A drop is enough: oil is a finish, not a treatment.',
    ],
  },
  leave_in: {
    nuance:
      'A leave-in works all day: lightness of texture and heat protection matter more than marketing extracts.',
    routineNotes: [
      'Distribute over damp hair before drying.',
      'For heat protection apply before the dryer, not after.',
    ],
  },
  styling: {
    nuance: 'Styling is fixation: we look at alcohols, polymers, and how easily it washes out.',
    routineNotes: [
      'On damp hair for shape, on dry hair for finish.',
      'Wash it out the same day: styling should not sleep on your hair.',
    ],
  },
  scalp_care: {
    nuance:
      'The product stays on the scalp for hours: soothing and antimicrobial components decide.',
    routineNotes: [
      'Apply along the partings on a clean scalp, do not rinse.',
      'Works as a 4–6 week course: single applications give little.',
    ],
  },
};

export const AXIS_LABEL_EN: Record<string, string> = {
  hydration: 'Hydration',
  barrier: 'Barrier repair',
  antioxidant: 'Antioxidant defense',
  soothing: 'Soothing',
  brightening: 'Brightening',
  exfoliation: 'Exfoliation',
  anti_aging: 'Anti-aging',
  sebum_control: 'Sebum control',
  sun_protection: 'Sun protection',
  anti_acne: 'Anti-acne',
  cleansing: 'Cleansing',
  conditioning: 'Conditioning',
  smoothing: 'Smoothing',
  strengthening: 'Strengthening',
  dandruff_control: 'Anti-dandruff',
  scalp_soothing: 'Scalp soothing',
  film_forming: 'Protective film',
  volume: 'Volume',
};

export const CONCERN_GOAL_EN: Record<string, string> = {
  anti_aging: 'anti-aging care',
  antiaging: 'anti-aging care',
  acne: 'breakout control',
  sensitive: 'calm skin',
  soothing: 'calm skin',
  barrier: 'barrier repair',
  barrier_repair: 'barrier repair',
  brightening: 'even tone',
  pigmentation: 'even tone',
  postacne: 'even tone',
  even_tone: 'even tone',
  hydration: 'hydration',
  pores: 'clear pores',
  pore_minimizing: 'clear pores',
};

export const BASIC_CARE_CAP_EN = 'Basic care';

/** EN category nouns for the serif title (mirror of i18n categories.*.title). */
export const CATEGORY_NOUN_EN: Record<string, string> = {
  cleanser: 'Cleanser',
  toner: 'Toner',
  pads: 'Face Pads',
  serum: 'Serum',
  cream: 'Cream',
  spf: 'SPF',
  eye_cream: 'Eye Cream',
  mask: 'Mask',
  exfoliant: 'Exfoliant',
  face_oil: 'Face Oil',
  essence: 'Essence',
  retinol: 'Retinol Product',
  spot_treatment: 'Spot Treatment',
  shampoo: 'Shampoo',
  conditioner: 'Conditioner',
  hair_mask: 'Hair Mask',
  hair_serum: 'Hair Serum',
  hair_oil: 'Hair Oil',
  leave_in: 'Leave-In',
  scalp_care: 'Scalp Care',
  hair_spf: 'Hair SPF',
  styling: 'Styling',
  scalp_scrub: 'Scalp Scrub',
};
export const FALLBACK_NOUN_EN = 'Product';
