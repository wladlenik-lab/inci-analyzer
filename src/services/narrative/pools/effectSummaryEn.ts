/**
 * pools/effectSummaryEn.ts — EN mirror of effectSummary.ts.
 * Same matrix (4 bands × 4 characters × 3 variants), same order and intent.
 */
import type { EffectSummaryPool } from './effectSummary';

export const EFFECT_SUMMARY_EN: EffectSummaryPool = {
  excellent: {
    working: [
      'With {contributors} in honest working doses, the effect will be pronounced: noticeable “{axis}” for your {surfaceNom}, first changes depend on regular use and individual response.',
      'The formula works the “{axis}” axis at full strength: {activesLine}. This is result, not background — the strength of the effect depends on regular use and individual response.',
      'A composition like this is placed in a routine for the result: working doses give your {surfaceNom} a cumulative effect along “{axis}”, full reveal depends on consistent care.',
    ],
    partial: [
      'The working part of the formula gives your {surfaceNom} a tangible effect along “{axis}”; the rest is a calm, harmless background.',
      '{activesLine} — the working part carries the result, while the marketing part neither hurts the label nor your {surfaceNom}.',
      'Expect the effect of the working part only — “{axis}” at a supportive level; trace ingredients do not take part.',
    ],
    marketing: [
      'The formula is safe and pleasant to use, but the effect stays background-level, at comfort: no working doses are declared, so expect softness and a groomed feel, nothing more.',
      'This is background care: the base gives comfort, while the “actives” in trace doses do not shape the result — the effect is minimal.',
      'Fine to use, but without expectations: the effect is minimal, anything noticeable at this step will be done by another product, and this one is a comfortable base.',
    ],
    basic: [
      'There are no actives here, and for its step that is right: the base does its job gently, without irritants.',
      'The product honestly covers its role in the routine: no transformation promises, just reliable comfort for your {surfaceNom}.',
      'This composition is a good routine background: it does not promise miracles and should not — its job is to support the comfort of your {surfaceNom} and not get in the way.',
    ],
  },
  good: {
    working: [
      'With {contributors} in working doses, expect a noticeable supportive effect along “{axis}” — no dramatic changes, but tangible.',
      'The formula carries result, not just a label: {activesLine}. The effect is noticeable within supportive care.',
      'This is the working layer of the routine: regular use gives a stable effect along “{axis}”, first shifts depend on regular use.',
    ],
    partial: [
      'One direction in the formula really works and gives a mild effect; the rest is a pleasant background.',
      '{activesLine}, and that is enough for support; the trace part of the list does not claim to do anything.',
      'This is good support, not transformation: the working part gives a mild but real effect along “{axis}”; the marketing part is just lines on the label.',
    ],
    marketing: [
      'The base gives comfort and a groomed feel, but the actives are dosed low — the effect will be mild, background-level, without noticeable change.',
      'Pleasant to use, yet the active doses are minimal — expect comfort, not transformation.',
      'In the routine this is a comfort step, not a result step: minimal active doses mean a minimal contribution, and that is fine for a background step.',
    ],
    basic: [
      'No actives — and none are needed for this step: the base reliably does its job, giving comfort without extra promises.',
      'A calm background step of the routine: the formula does not promise transformation and honestly keeps the comfort of your {surfaceNom}.',
      'The product works as a base: for its step that is enough — stable comfort without drama.',
    ],
  },
  mixed: {
    working: [
      'The actives are in working doses and will deliver, but the formula drags down on tolerance: the nuances are in the attention block.',
      'A result along “{axis}” is possible, yet questionable base components can interfere: an effect with a tolerance caveat.',
      'The working part will do its job, but comfort is in question: mind the warnings and introduce the product carefully.',
    ],
    partial: [
      'The working part gives a mild effect, the marketing part gives nothing: the label promises more than the formula can.',
      '{activesLine} — the result rests on the working part; the rest is added for the label and does not join the work.',
      // “Half of the promises are marketing” used to fire for any `partial`
      // formula, which is an arithmetic claim the copy is not entitled to make.
      'Expect a moderate effect along “{axis}” and no more: part of the formula is on the label for looks, not for work.',
    ],
    marketing: [
      'From this formula — basic hydration and a comfortable feel, and that is the ceiling: the actives are in marketing doses, so the effect will be minimal.',
      'The formula is built around marketing: background comfort without pronounced change; working doses are not declared here.',
      'In the routine this is background, not result: because of the low active doses the input into “{axis}” is minimal — you may only feel the base comfort.',
    ],
    basic: [
      'The base does the job of its step, but with caveats: dryness or tightness is possible, and that is felt from the first uses.',
      'No actives, and the base is questionable: the product handles its task, but the comfort of your {surfaceNom} is in question.',
      'The base works, but without softness: the step performs its function, yet comfort is in question — see the attention block.',
    ],
  },
  poor: {
    working: [
      'Working actives are present, but the questionable base crosses out the benefit: the irritation risk is higher than the expected effect.',
      'An effect along “{axis}” is possible, yet the price is tolerance: dryness and irritation next to any result.',
      'Even working actives do not save it: the formula carries risks that outweigh the benefit — better pick an alternative.',
    ],
    partial: [
      'The weak effect of the working part dissolves in the dryness and irritation from the base: more minuses than pluses.',
      'The single working active cannot carry this: the marketing part does nothing, and the questionable base harms.',
      'There is no reason to put this in a routine: the promises are minimal, the risks are tangible.',
    ],
    marketing: [
      'For your {surfaceNom} this is an empty contact with questionable components: the active doses are minimal, there is nothing to work here.',
      'Neither effect nor comfort: working doses are absent, the effect is minimal, and the base can dry and irritate.',
      'This is a label, not care: the actives are background for the label, while the questionable components deliver real risk.',
    ],
    basic: [
      'The base is aggressive: instead of care — dryness and tightness, especially with daily use.',
      'The formula will dry and irritate rather than care: the base here is aggressive, a step backwards for your {surfaceNom}.',
      'Neither actives nor a soft base: the product has nothing to work with except irritation — better set it aside.',
    ],
  },
};
