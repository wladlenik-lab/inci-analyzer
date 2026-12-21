/**
 * pools/promisesEn.ts — EN mirror of promises.ts (same axes/surfaces/evidence
 * levels and array lengths).
 */
import type { NarrativeSurface, PromiseEvidence } from '../types';

export interface EvidenceCopyEn {
  titles: string[];
  body: string;
}

export type SurfaceCopyEn = Record<PromiseEvidence, EvidenceCopyEn>;

const skin = (
  cT: [string, string],
  cB: string,
  lT: [string, string],
  lB: string,
  wT: [string, string],
  wB: string,
): SurfaceCopyEn => ({
  confirmed: { titles: cT, body: cB },
  likely: { titles: lT, body: lB },
  weak: { titles: wT, body: wB },
});

export const PROMISES_EN: Record<string, Partial<Record<NarrativeSurface, SurfaceCopyEn>>> = {
  hydration: {
    skin: skin(
      ['Skin will feel softer and less tight', 'Stable hydration through the day'],
      '{contributors} hold water in the upper skin layer — comfort is felt from the first uses.',
      ['Softness and comfort without tightness', 'Basic support of hydration'],
      '{contributors} give moderate water retention — the effect is cumulative and depends on regular use.',
      ['Background hydration, nothing more', 'Moisture only while the product is on the skin'],
      '{contributors} are present below the level at which they were studied for hydration.',
    ),
    hair: skin(
      [
        'Less dryness and breakage along the length',
        'Hair feels softer and more manageable right after use',
      ],
      '{contributors} retain moisture inside the hair — the length tangles and breaks less.',
      ['Light support of length hydration', 'Softness of hair with regular use'],
      '{contributors} work on hair moisture, but the result depends on how rich the base is and how often you wash.',
      ['Hydration is mostly decorative', 'Moisture on hair lasts until the next wash'],
      '{contributors} are in a trace share: noticeable length hydration is not to be expected.',
    ),
    scalp: skin(
      ['The scalp feels comfortable, without tightness', 'Less dry itch after washing'],
      '{contributors} support moisture in the scalp — the tight feeling goes away.',
      ['Scalp comfort with regular use', 'Mild support of scalp hydration'],
      '{contributors} give moderate scalp comfort, the effect is cumulative.',
      ['Scalp hydration is background-level', 'This won’t remove scalp dryness'],
      '{contributors} are in a trace share — too little for a dry scalp.',
    ),
  },
  barrier: {
    skin: skin(
      ['The barrier recovers, reactivity fades', 'Less redness and flaking'],
      '{contributors} support the lipid barrier — the effect is cumulative and depends on regular use.',
      ['Barrier support with regular use', 'Skin becomes more resilient to external stress'],
      '{contributors} work on the barrier, but doses are moderate — the effect depends on regular use.',
      ['Barrier support is weak', 'This won’t restore the barrier'],
      '{contributors} are below the working threshold: there is some input, but it does not define the result.',
    ),
    hair: skin(
      ['Smoother cuticle, stronger length', 'Less split ends'],
      '{contributors} smooth the cuticle and reduce breakage — the effect is cumulative; the pace depends on regular use.',
      ['Support of hair structure', 'Ends split less with regular care'],
      '{contributors} give moderate cuticle support, the effect is cumulative.',
      ['Repair is mostly visual', 'Hair won’t get stronger from this'],
      '{contributors} are in a trace share: the effect is limited to cosmetics.',
    ),
    scalp: skin(
      ['The scalp barrier recovers', 'Less scalp dryness and flaking'],
      '{contributors} support the scalp’s lipid barrier — tightness and flaking fade.',
      ['Scalp barrier support', 'A calmer scalp with regular use'],
      '{contributors} give moderate scalp-barrier support, the effect is cumulative.',
      ['Scalp barrier support is weak', 'This won’t fix scalp dryness'],
      '{contributors} are in a trace share — too little for the scalp barrier.',
    ),
  },
  antioxidant: {
    skin: skin(
      ['Skin is protected from urban stress', 'Dullness fades, the tone looks fresher'],
      '{contributors} neutralize free radicals — this is everyday protection.',
      ['Background protection from oxidative stress', 'The formula stays stable for longer'],
      '{contributors} give moderate antioxidant support; much depends on formula stability.',
      ['Antioxidant support is symbolic', 'Protection exists only on the label'],
      '{contributors} are in a trace share — they carry no real antioxidant load.',
    ),
    hair: skin(
      ['Hair color stays vivid longer', 'Less oxidative stress for the length'],
      '{contributors} protect hair from fading and oxidation — especially important for colored hair.',
      ['Support of color and shine', 'Light protection of the length from urban stress'],
      '{contributors} give moderate protection; the effect is noticeable on colored hair.',
      ['Color protection is mostly decorative', 'There is shine, but little protection'],
      '{contributors} are in a trace share — no UV-antioxidant effect to expect.',
    ),
    scalp: skin(
      [
        'Scalp protection from oxidative stress',
        'The scalp suffers less from the urban environment',
      ],
      '{contributors} neutralize free radicals on the scalp — background protection every day.',
      ['Moderate antioxidant support for the scalp', 'Protection of the scalp from urban stress'],
      '{contributors} give moderate antioxidant support to the scalp.',
      ['Scalp antioxidant support is symbolic', 'Scalp protection only on the label'],
      '{contributors} are in a trace share — they carry no real scalp protection.',
    ),
  },
  soothing: {
    skin: skin(
      ['Less reactivity and redness', 'Skin reacts calmer to care and weather'],
      '{contributors} reduce reactivity — the effect is cumulative and depends on regular use.',
      ['Comfort for sensitive skin', 'Redness fades softer and faster'],
      '{contributors} work on soothing, but doses are moderate — the effect will be mild.',
      ['The soothing effect is background-level', 'This won’t reduce reactivity'],
      '{contributors} are below the level at which they were studied for skin soothing.',
    ),
    scalp: skin(
      ['Less itch and scalp irritation', 'The scalp stays calm even after styling'],
      '{contributors} reduce scalp reactivity — itch fades gradually with regular use.',
      ['Comfort for a sensitive scalp', 'Post-wash irritation fades softer'],
      '{contributors} give moderate scalp soothing with regular use.',
      ['Scalp soothing is weak', 'This won’t remove the itch'],
      '{contributors} are in a trace share — too little for a reactive scalp.',
    ),
  },
  brightening: {
    skin: skin(
      ['Noticeable lightening of pigment', 'The tone is more even, post-acne fades faster'],
      '{contributors} work on tone and pigment — first changes depend on regular use.',
      ['The tone looks fresher and more even', 'Post-acne lightens a bit faster'],
      '{contributors} give moderate lightening; stubborn pigment needs a higher threshold.',
      ['Lightening is minimal', 'There is glow, but the pigment stays'],
      '{contributors} are present below the level at which they were studied for tone.',
    ),
  },
  exfoliation: {
    skin: skin(
      ['Smoother texture, cleaner pores', 'Fewer closed comedones and dullness'],
      '{contributors} renew the stratum corneum — texture evens out gradually with regular use.',
      ['Mild renewal without aggression', 'Dullness fades, the tone looks fresher'],
      '{contributors} give mild exfoliation; a pronounced effect needs a higher concentration.',
      ['Renewal is barely felt', 'Exfoliation is symbolic'],
      '{contributors} are at a dose that does not provide noticeable renewal.',
    ),
    scalp: skin(
      ['The scalp is cleaner, less buildup', 'Less itch from sebum accumulation'],
      '{contributors} gently dissolve scalp buildup — the clean feeling lasts longer.',
      ['Light scalp renewal', 'Buildup fades softer'],
      '{contributors} give moderate scalp exfoliation with regular use.',
      ['Scalp renewal is weak', 'This won’t remove buildup'],
      '{contributors} are in a trace share — no scalp exfoliation to expect.',
    ),
  },
  anti_aging: {
    skin: skin(
      ['Wrinkles look softer, density is higher', 'Skin looks firm and rested'],
      '{contributors} stimulate renewal — a stable result depends on regular use.',
      ['Support of firmness and tone', 'Fine lines look softer'],
      '{contributors} work on anti-age, but doses are moderate — expect a mild cumulative effect.',
      ['The anti-age effect is background-level', 'This won’t bring firmness back'],
      '{contributors} are below the level at which they were studied for wrinkles.',
    ),
  },
  sebum_control: {
    skin: skin(
      ['Less shine by midday', 'Pores look cleaner, skin is more matte'],
      '{contributors} regulate sebum — the effect depends on regular use.',
      ['Shine is controlled softer', 'Skin gets less oily by the evening'],
      '{contributors} give moderate sebum control; a pronounced effect needs working doses.',
      ['Matting is cosmetic', 'Sebum stays as it was'],
      '{contributors} are in a trace share — no real oil control.',
    ),
    scalp: skin(
      ['Roots stay fresh longer', 'Less oiliness at the scalp'],
      '{contributors} regulate scalp sebum — washing is needed less often.',
      ['Root freshness for half a day longer', 'Oiliness fades softer'],
      '{contributors} give moderate scalp oil control.',
      ['Oil control is weak', 'This won’t add freshness'],
      '{contributors} are in a trace share — no scalp sebum control to expect.',
    ),
  },
  sun_protection: {
    skin: skin(
      ['UV filters are listed in the INCI', 'The formula contains UV filters'],
      '{contributors} appear in the ingredient list. The finished product’s tested SPF, UVA-PF and photostability require product testing.',
      ['SPF level cannot be read from INCI', 'Filters are listed, but protection is unverified'],
      '{contributors} appear in the INCI, but the ingredient list does not confirm measured SPF or UVA protection.',
      ['Protection cannot be confirmed from INCI', 'SPF performance is unknown'],
      'A filter list alone does not confirm protection from the finished product. Check its SPF and UVA labeling.',
    ),
    hair: skin(
      ['UV ingredients are listed in the INCI', 'The formula contains UV ingredients'],
      '{contributors} appear in the ingredient list. Protection from the finished product depends on manufacturer testing and labeling.',
      [
        'Hair protection cannot be read from INCI',
        'UV ingredients are listed, but protection is unverified',
      ],
      '{contributors} appear in the INCI, but it does not show measured performance of the finished product.',
      ['UV protection cannot be confirmed', 'UV performance is unknown'],
      'The ingredient list alone cannot confirm the finished product’s level of UV protection.',
    ),
  },
  anti_acne: {
    skin: skin(
      ['Fewer inflammations and new breakouts', 'Skin is cleaner, healing is faster'],
      '{contributors} work on inflammation — first results depend on regular use.',
      ['Breakouts appear less often', 'Inflammations calm down faster'],
      '{contributors} give a moderate anti-inflammatory effect; serious acne needs working doses.',
      ['The anti-inflammatory effect is background-level', 'Breakouts stay as they were'],
      '{contributors} are below the level at which they were studied against acne.',
    ),
  },
  cleansing: {
    scalp: skin(
      // Mirror of the RU fix: "to a squeak" contradicted the app's own tip
      // (don't wash to a squeak) and promised comfort that a harsh surfactant
      // score is penalised for.
      ['Sebum and styling rinse out completely', 'The scalp feels fresh'],
      '{contributors} are the cleansing base that lifts sebum and buildup.',
      ['Cleanliness without harshness', 'Rinses easily, hair does not tangle'],
      '{contributors} give moderate cleansing — acceptable for daily washing.',
      ['Cleansing is weak or too harsh', 'The cleansing balance is not maintained'],
      'The cleansing base is not balanced: it either under-cleanses or overdries.',
    ),
    skin: skin(
      ['Clean skin without the tight feeling', 'Mild cleansing without a squeak'],
      '{contributors} lift sebum and city dust without touching the lipid layer.',
      ['Mild daily cleansing', 'Skin is cleansed and comfortable after washing'],
      '{contributors} give moderately mild cleansing — acceptable for daily use.',
      ['Cleansing may overdry', 'Tightness is possible after washing'],
      'The cleansing base may strip the lipid layer more than sensitive skin needs.',
    ),
  },
  conditioning: {
    hair: skin(
      ['Hair is silky and easy to comb', 'Less frizz and static'],
      '{contributors} close the cuticle and remove charge — combing without trauma.',
      ['Combing is noticeably easier', 'Frizz goes down after drying'],
      '{contributors} give moderate conditioning; very dry hair may not be enough.',
      ['Conditioning is weak', 'This won’t make combing easier'],
      '{contributors} are in a trace share — no conditioning effect to expect.',
    ),
  },
  smoothing: {
    hair: skin(
      ['Smoothness and shine without weighing down', 'Ends lie flat, don’t stick out'],
      '{contributors} smooth the hair surface — shine and smoothness from the first use.',
      ['Hair feels smoother to the touch', 'Fewer sticking ends'],
      '{contributors} give moderate smoothing; the effect lasts until washing.',
      ['Smoothing is cosmetic', 'Smoothness is only visual'],
      '{contributors} are in a trace share — this won’t give smoothness.',
    ),
  },
  strengthening: {
    hair: skin(
      ['Hair is stronger, less breakage', 'Brittleness fades gradually'],
      '{contributors} strengthen the hair structure — fewer hairs stay on the comb.',
      ['Support of length strength', 'Breakage while combing is rarer'],
      '{contributors} give moderate strengthening with regular use.',
      ['Strengthening is weak', 'Hair won’t get stronger'],
      '{contributors} are in a trace share — no strengthening to expect.',
    ),
  },
  dandruff_control: {
    scalp: skin(
      ['Noticeably less dandruff with regular care', 'The scalp is clean, without flaking'],
      '{contributors} reduce the Malassezia population and flaking — a confirmed effect.',
      ['Flaking fades softer', 'Less dandruff with regular use'],
      '{contributors} give moderate dandruff control; pronounced forms need working doses.',
      ['Dandruff control is background-level', 'Dandruff stays as it was'],
      '{contributors} are below the level at which they were studied against dandruff.',
    ),
  },
  scalp_soothing: {
    scalp: skin(
      ['Itch and discomfort fade', 'The scalp is calm and comfortable'],
      '{contributors} reduce scalp irritation — comfort comes gradually with regular use.',
      ['Less itch after washing', 'The scalp reacts calmer'],
      '{contributors} give moderate scalp soothing.',
      ['Soothing is weak', 'This won’t remove the itch'],
      '{contributors} are in a trace share — no scalp soothing to expect.',
    ),
  },
  film_forming: {
    hair: skin(
      ['A protective veil along the length', 'Less friction and split ends'],
      '{contributors} form a light film — the length is protected from friction and weather.',
      ['Light protection of the length', 'Ends under the film split less'],
      '{contributors} give a moderate film protection; the effect is cosmetic but useful.',
      ['The film is weak', 'This won’t protect the length'],
      '{contributors} are in a trace share — there will be no protective film.',
    ),
  },
  volume: {
    hair: skin(
      ['Root volume without dryness', 'The style holds longer'],
      '{contributors} lift the root zone and hold the style.',
      ['Light volume for a day', 'The style is more manageable'],
      '{contributors} give moderate volume; fine hair may not be enough.',
      ['Volume is symbolic', 'This won’t touch the root zone'],
      '{contributors} are in a trace share — this won’t give volume.',
    ),
  },
  hold: {
    hair: skin(
      ['The style holds all day', 'Shape stays without crunch or stickiness'],
      '{contributors} form a holding film — the style stays while hair remains movable.',
      ['Moderate hold', 'The shape holds, but not all day'],
      '{contributors} give a medium hold; it may be not enough for a long-lasting style.',
      ['Hold is weak', 'The shape falls quickly'],
      '{contributors} are in a trace share — no noticeable hold to expect.',
    ),
  },
};

export const GENERIC_PROMISE_EN: SurfaceCopyEn = skin(
  [
    'A noticeable working effect along its action profile',
    'The formula works in the declared direction',
  ],
  '{contributors} are in working shares — the effect is backed by the base.',
  ['A moderate effect with regular use', 'Support in the declared direction'],
  '{contributors} give a moderate effect; the pronouncedness depends on the real dose.',
  ['The effect is rather background-level', 'The signal is weak, without a pronounced result'],
  '{contributors} are present in a trace share — the input is minimal.',
);

export const NEGATIVE_PROMISES_EN: Record<string, { titles: string[]; bodies: string[] }> = {
  irritant: {
    titles: ['May irritate reactive skin', 'Risk of redness and burning'],
    bodies: [
      'Irritants in the INCI may cause burning and redness with regular contact — especially on sensitive skin.',
      'Irritant components work cumulatively: unnoticeable at first, then — reactivity.',
    ],
  },
  drying: {
    titles: ['May overdry with regular use', 'Risk of dryness and tightness'],
    bodies: [
      'A drying base washes away the lipid layer — with frequent use the skin will react compensatorily.',
      'Overdrying here is more likely than hydration: the scalp and the length will feel it first.',
    ],
  },
  fragrance: {
    titles: ['Fragrance high in the INCI', 'Perfume is a frequent cause of irritation'],
    bodies: [
      'Parfum in the upper positions is the most frequent cause of irritation in similar products for reactive skin.',
      'The fragrance is at a noticeable position: for sensitive skin it is the main candidate for a reaction.',
    ],
  },
  alcohol: {
    titles: ['Alcohol may dry and irritate', 'Risk of dehydration from alcohols'],
    bodies: [
      'Volatile alcohols give instant lightness, but with regular use they dry and weaken the barrier.',
      'An alcohol base accelerates moisture evaporation — dehydrated skin won’t suit it.',
    ],
  },
  comedogenic: {
    titles: ['May clog pores of acne-prone skin', 'Comedogenic risk for oily skin'],
    bodies: [
      'Part of the lipid base is comedogenic: with a tendency to closed comedones this may show in 1–2 weeks.',
      'Comedogenic components at noticeable positions — for problem skin this is a justified risk.',
    ],
  },
  pregnancy: {
    titles: ['There is a component unwanted in pregnancy', 'During pregnancy — better replace it'],
    bodies: [
      'The INCI has a component from the pregnancy stop-list. The risk is low, but alternatives are simpler and safer.',
      'The formula does not suit pregnancy and lactation — there is a restricted component.',
    ],
  },
  ph: {
    titles: ['pH may disturb the acid mantle', 'Acidity is not balanced'],
    bodies: [
      'A pH shift from the physiological range weakens the barrier and microflora with regular use.',
      'The formula’s acidity is not maintained: for the skin this is chronic micro-stress.',
    ],
  },
};

/**
 * Surface overrides for negative promises (EN mirror).
 * For hair/scalp the skin wordings are replaced with hair-oriented ones.
 * Empty skin = use the base pool.
 */
export const NEGATIVE_PROMISES_BY_SURFACE_EN: Record<
  NarrativeSurface,
  Record<string, { titles: string[]; bodies: string[] }>
> = {
  skin: {},
  hair: {
    drying: {
      titles: ['The base may overdry the hair', 'Drying components in the base'],
      bodies: [
        'A cleansing or alcohol base strips the lipid layer from hair and scalp — with frequent use the length becomes dry and brittle.',
        'Overdrying here is more likely than benefit: dryness and scalp itch appear first.',
      ],
    },
    irritant: {
      titles: ['May irritate the scalp', 'There are potential scalp irritants'],
      bodies: [
        'Irritant components may cause scalp itch and burning on contact — especially on a sensitive scalp.',
        'Irritants work cumulatively: unnoticeable at first, then — scalp itch and flaking.',
      ],
    },
    alcohol: {
      titles: ['Alcohols may dry the hair', 'Volatile alcohols in the INCI'],
      bodies: [
        'Volatile alcohols give instant lightness, but with regular use they dry the length and scalp.',
        'An alcohol base accelerates moisture loss — dry and color-treated hair won’t suit it.',
      ],
    },
    ph: {
      titles: ['pH may harm the cuticle', 'Acidity is not balanced'],
      bodies: [
        'A pH shift from the slightly acidic range lifts the cuticle — hair loses shine and tangles.',
        'The formula’s acidity is not maintained: for the cuticle and scalp this is chronic stress.',
      ],
    },
  },
  scalp: {
    drying: {
      titles: ['The base may overdry the scalp', 'Drying components in the base'],
      bodies: [
        'The cleansing base strips the scalp’s lipid layer more than needed — with frequent washing dryness and itch appear.',
        'Overdrying here is more likely than benefit: scalp tightness and flaking are the first sign.',
      ],
    },
    irritant: {
      titles: ['May irritate the scalp', 'There are potential scalp irritants'],
      bodies: [
        'Irritant components may cause scalp itch and burning on contact — especially on a sensitive scalp.',
        'Irritants work cumulatively: unnoticeable at first, then — sustained itch and flaking.',
      ],
    },
    alcohol: {
      titles: ['Alcohols may dry the scalp', 'Volatile alcohols in the INCI'],
      bodies: [
        'Volatile alcohols give instant freshness, but with regular use they dry the scalp and weaken its barrier.',
        'An alcohol base accelerates moisture loss — a dry and sensitive scalp won’t suit it.',
      ],
    },
    ph: {
      titles: ['pH may harm the scalp', 'Acidity is not balanced'],
      bodies: [
        'A pH shift from the slightly acidic range weakens the scalp’s protective barrier and microflora.',
        'The formula’s acidity is not maintained: for the scalp this is chronic micro-stress.',
      ],
    },
  },
};
