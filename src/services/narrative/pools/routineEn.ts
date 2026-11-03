/**
 * pools/routineEn.ts — EN mirror of routine.ts (same families/lengths).
 */
import type { CategoryFamily } from '../types';

export const ROUTE_STEP_LINES_EN: Record<CategoryFamily, string[]> = {
  cleanse: [
    'Step {step} — first contact with water: apply to damp skin and rinse within 30–60 seconds.',
    'Step {step} — the start of the routine: use on damp skin, then move to the next step.',
  ],
  tone: [
    'Step {step} — right after washing, on damp skin.',
    'Step {step} — after cleansing: apply with hands or a pad, do not rinse.',
  ],
  treat: [
    'Step {step} — after the toner, on dry or slightly damp skin, before the cream.',
    'Step {step} — the active layer: place it after the toner and before the cream.',
  ],
  protect: [
    'Step {step} — the finale of the morning routine, 10–15 minutes before going out.',
    'Step {step} — the last thing you apply in the morning; reapply under active sun.',
  ],
  hair_rinse: [
    'Step {step} — in the shower: work through the scalp/length and rinse thoroughly.',
    'Step {step} — a rinse-off step: don’t overhold, seal with the next care step.',
  ],
  hair_leave: [
    'Step {step} — on towel-dried hair, do not rinse.',
    'Step {step} — the finishing layer: apply to damp or dry hair.',
  ],
};

export const ROUTE_PM_NOTE_EN = [
  'The actives inside work in the evening — place it in your PM routine.',
  'This is an evening step: SPF is mandatory in the morning.',
];

/**
 * Closing-layer pair, mirror of ROUTE_STEP_LINES_SEAL.
 * `cream`/`eye_cream`/`face_oil` share the `treat` family with serums, whose
 * line says “place it before the cream” — self-contradictory for a cream.
 */
export const ROUTE_STEP_LINES_SEAL_EN = [
  'Step {step} — the closing layer: apply after the toner and serum to hold moisture in the skin.',
  'Step {step} — the final care step: it seals the layers beneath; SPF goes on top in the morning.',
];

/**
 * Evening note for hair families (hair_rinse / hair_leave).
 * The skin-oriented “SPF is mandatory in the morning” does not belong on hair.
 * Leave-on and rinse-off are split: a rinse-off mask/scrub/shampoo is washed
 * out right away, and a leave-on must not be told “wash it out in the morning”.
 */
export const ROUTE_PM_NOTE_HAIR_EN = [
  'This is an evening step: apply before bed — the formula works until morning.',
  'In the evening the actives have more time to work.',
];

/** Evening note for rinse-off hair steps. */
export const ROUTE_PM_NOTE_HAIR_RINSE_EN = [
  'Evening is a good time for this rinse-off step.',
  'Rinse in the evening: the scalp and hair rest overnight.',
];

export const COMPATIBLE_CHIPS_EN: Record<string, string> = {
  retinol: 'Retinol',
  vitamin_c: 'Vitamin C',
  acids: 'Acids',
  peptides: 'Peptides',
  niacinamide: 'Niacinamide',
  ceramides: 'Ceramides',
};

export const BAG_NOTES_EN = {
  ok: [
    'No conflicts with your current routine were found.',
    'It combines calmly with your cosmetic bag.',
  ],
  warn: [
    'It overlaps with an active from your routine — separate them by time or by day.',
    'There is a conflict with a product from your bag: don’t use them in the same step.',
  ],
  empty: [
    'Add the product to your bag — and we’ll check compatibility with your routine.',
    'Your bag is empty for now: we’ll check compatibility once products appear.',
  ],
};

export const EMPTY_STATES_EN = {
  actives: [
    'No clear actives were found — the product works through its base, which is acceptable for its step.',
    'No actives: this is a basic formula without working components.',
  ],
};
