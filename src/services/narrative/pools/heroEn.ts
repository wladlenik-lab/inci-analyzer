/**
 * pools/heroEn.ts — EN mirror of hero.ts (same bands/families/array lengths,
 * except mixed.treat, which carries a third fact-gated variant in both files).
 */
import type { CategoryFamily, NarrativeBand } from '../types';

export const HERO_HEADLINES_EN: Record<NarrativeBand, string[]> = {
  excellent: [
    'Take it',
    'Safe for your routine',
    'Strong formula',
    'Well-earned buy',
    'A working INCI',
  ],
  good: [
    'Good option',
    'Take it, with a nuance',
    'Decent formula',
    'Reliable support',
    'Buy if it fits your goal',
  ],
  mixed: [
    'Questionable formula',
    'Questions about the INCI',
    'A mixed bag',
    'More promises than work',
    'Average — but worse exists',
  ],
  poor: [
    'Better skip it',
    'The INCI lets you down',
    'Not for your goal',
    'Weak formula',
    'Pass on this one',
  ],
};

type FamilyPool = Record<CategoryFamily, string[]>;

export const HERO_PARAGRAPHS_EN: Record<NarrativeBand, FamilyPool> = {
  excellent: {
    cleanse: [
      'The formula honestly does its job: a mild base with no unnecessary irritants. For your goal — {goal} — this is the right first step.',
      'Everything here is purposeful: gentle cleansing without overdrying, {activesLine}. It can safely join your routine.',
    ],
    tone: [
      'The formula honestly covers your goal — {goal}. No strong irritants, so it can sit next to your active steps.',
      'A balanced INCI: {activesLine}, and nothing extra. For daily use — a confident “yes”.',
    ],
    treat: [
      'This is a working tool: {activesLine}, and the base does not get in their way. For the goal “{axis}” — one of the best layouts in this category.',
      'The formula is built around your goal — {goal}. Doses look honest, the INCI is transparent: take it.',
    ],
    protect: [
      'The formula is built around UV filters: protection is its main job. Apply as the last morning step and reapply under active sun.',
      'Sun protection with skin support. Make it the last morning step; filter generation and stability are in the “Sun protection” block.',
    ],
    hair_rinse: [
      'The base is mild and the working components are chosen with purpose — a rarity for regular use in this category.',
      'An honest formula: a cleansing base without overdrying, {activesLine}. Your scalp will say thanks.',
    ],
    hair_leave: [
      'The INCI works toward its purpose without weighing hair down: {activesLine}. Safe to leave in until the next wash.',
      'The formula covers your goal — {goal} — without questionable components. A reliable finishing layer of the routine.',
    ],
  },
  good: {
    cleanse: [
      'The base is good; minor INCI roughness is not critical for a rinse-off step. For the goal “{axis}” — a working option.',
      'A good base with a small caveat. {nuance}',
    ],
    tone: [
      'The INCI works, although some promises rest on modest doses. For support — yes; for transformation — no.',
      'Good support: {activesLine}. It promises no miracle, but honestly covers its role in the routine.',
    ],
    treat: [
      'A decent formula, but not all actives reach working doses. For the goal “{axis}” — good support, nothing more.',
      'The product works, with a nuance. {nuance} If that matches your expectations — take it.',
    ],
    protect: [
      'The protection is honest, but the supporting INCI could be cleaner. For the city — a working option.',
      'The filters cover the main spectrum; the nuance is in the details. You can and should use it.',
    ],
    hair_rinse: [
      'The base is fine, but the care part is weaker than the label promises. Good as an alternating option with a milder one.',
      'A working formula with a caveat. {nuance}',
    ],
    hair_leave: [
      'The INCI supports the declared goal, although not all actives are in working doses. A good support layer.',
      'A decent finishing care: it works along the “{axis}” axis, but without a pronounced transformation. For a basic routine — yes.',
    ],
  },
  mixed: {
    cleanse: [
      'The base is questionable: for daily washing the INCI is too harsh. If your skin reacts — you will feel it.',
      'A contradictory formula: mild components sit next to questionable ones. Not the best choice for sensitive skin.',
    ],
    tone: [
      'More promises than working doses: the INCI rests on marketing. Real work needs a different layout.',
      'A questionable option: with daily contact the INCI may irritate. Check the “What to watch for” block.',
    ],
    treat: [
      // The money sentence is gone on purpose: the app never knows the price, so
      // “for this money you can find honester ones” was an invented fact.
      'The main problem is doses: actives are declared, but their amounts don’t convince.',
      'The formula is built around marketing, not around the goal “{axis}”. It will work weakly.',
      // Third variant for mixed.treat: chosen by facts (see narrative/context.ts),
      // not by a number generator, when neither doses nor marketing explain the score.
      'The actives are fine, the formula is not: the reason sits in the “What to watch for” block.',
    ],
    protect: [
      'There are questions about the filters: spectrum or stability falls short of confident protection. For active sun — no.',
      'Partial protection: the INCI does not cover the full spectrum. For a cloudy city — barely; for summer — no.',
    ],
    hair_rinse: [
      'The base is too harsh for regular use: the scalp may answer with dryness and itch.',
      'A questionable INCI: aggressive surfactants next to marketing “care” components. Only alternating with a mild one.',
    ],
    hair_leave: [
      'Pretty promises, but the working components are in trace doses. The effect will be mostly cosmetic.',
      'The formula rests on texture-formers, not on care. As a finish — yes; as care — weak.',
    ],
  },
  poor: {
    cleanse: [
      'Such a base will overdry even healthy skin. For daily washing — definitely no.',
      'The INCI is assembled from questionable components: there is no mildness here at all. Better search for an alternative.',
    ],
    tone: [
      'The formula may irritate and gives almost no benefit. Skip it: your skin won’t understand it.',
      'A weak INCI with dubious components. Even as support it does not work.',
    ],
    treat: [
      'No actives in working doses, but there are questionable components. This is a label, not care.',
      'The formula does not cover the goal “{axis}” and carries tolerability risks. Better set it aside.',
    ],
    protect: [
      'Such protection does not cover the spectrum: for the sun it is a false sense of safety.',
      'The filters are questionable or unstable. You cannot trust them with your skin on a sunny day.',
    ],
    hair_rinse: [
      'A harsh base and questionable components: the scalp will suffer first. Look for something milder.',
      'The INCI harms more than it cares: overdrying and irritation are more likely than benefit.',
    ],
    hair_leave: [
      'The INCI may weigh hair down and irritate the scalp, with almost no care part. Better set it aside.',
      'Little benefit, some risk: working components are absent.',
    ],
  },
};
