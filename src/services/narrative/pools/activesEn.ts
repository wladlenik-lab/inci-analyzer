/**
 * pools/activesEn.ts — EN mirror of actives.ts.
 */
import type { ActiveBadge } from '../types';

export const BADGE_LABELS_EN: Record<ActiveBadge, string> = {
  working: 'Working dose',
  likely: 'Likely working',
  trace: 'Trace dose',
  marketing: 'Marketing',
  unrated: 'Dose not rated',
  uv_filter: 'UV filter',
};

export const ACTIVE_COMMENTS_EN: Record<ActiveBadge, { leaveOn: string[]; rinseOff: string[] }> = {
  working: {
    leaveOn: [
      'The dose is working: the effect should be noticeable.',
      'Looks like an honest working dose — the active carries a function, not a label.',
    ],
    rinseOff: [
      'For a rinse-off step the dose is convincing — it has time to work during contact.',
      'A working share even after adjusting for the short contact.',
    ],
  },
  likely: {
    leaveOn: [
      'The effect is possible, but closer to the lower working boundary.',
      'The dose lands in the working range — the effect will be mild.',
    ],
    rinseOff: [
      'Probably a working share, but the short contact lowers confidence.',
      'A plausible range — for a rinse-off product that’s a good sign.',
    ],
  },
  trace: {
    leaveOn: [
      'A marketing share: there is some contribution, but it does not define the result.',
      'A trace dose — the active works for the label, not for the result.',
    ],
    rinseOff: [
      'A trace share in a rinse-off product is a purely decorative role.',
      'In rinse-off such doses don’t have time to work during contact.',
    ],
  },
  unrated: {
    leaveOn: [
      'The share looks substantial, but there is no working threshold for this component — the effect cannot be measured from the formula.',
      'The concentration does not look like a trace, yet there is no confirmed working range: no effect can be promised.',
    ],
    rinseOff: [
      'The share looks substantial, but for a rinse-off step and without a working threshold the effect is not confirmed.',
      'Not a trace amount, but the base gives no working range — the conclusion stays open.',
    ],
  },
  marketing: {
    leaveOn: [
      'Added for the label: the concentration is below any working level.',
      'A classic marketing ingredient at the end of the list.',
    ],
    rinseOff: [
      'In a rinse-off product this component is a label decoration.',
      'The concentration is below working, and the contact is short on top of that.',
    ],
  },
  uv_filter: {
    leaveOn: [
      'A recognized UV filter — the functional basis of sun protection. Its exact share and the product’s actual SPF/UVA rating are not determined from the INCI list; protection is confirmed by testing the finished product.',
      'This is a sunscreen filter, not a label filler. The specific concentration and the final protection level are not disclosed by the composition — they are established by product testing.',
    ],
    rinseOff: [
      'A UV filter in a rinse-off format: it may contribute to protection, but the short contact time and lack of dose data mean the actual protection cannot be estimated from the composition.',
      'A recognized filter, but for a rinse-off product the actual protection is determined by testing, not by the ingredient list.',
    ],
  },
};
