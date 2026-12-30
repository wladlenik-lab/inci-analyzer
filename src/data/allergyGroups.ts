/**
 * Что человек пишет в профиле → что стоит на этикетке.
 *
 * В аллергиях указывают группы и бытовые названия: «парабены», «масло ши», «орехи».
 * На упаковке стоит Methylparaben, Butyrospermum Parkii Butter, Prunus Amygdalus.
 * Пока их не связывали, приложение отвечало «Да» на средства с аллергеном.
 *
 * Обе стороны сравниваются в виде «строчные буквы, цифры и пробелы, е вместо ё».
 */
import { isAromatic, isAromaticOil } from './aromaticNames';

export interface AllergyGroup {
  said: RegExp;
  /** Широкая группа: уступает точному названию рядом («эфирное масло лаванды»). */
  broad?: boolean;
  printed: { test: (name: string) => boolean };
}

/** Слово начинается так. У `\b` в JavaScript кириллица словом не считается. */
const starts = (source: string): RegExp => new RegExp(`(?:^| )(?:${source})`);
/** Целое слово. */
const words = (source: string): RegExp => new RegExp(`(?:^| )(?:${source})(?= |$)`);
/** Вся строка: «спирт» — это спирт, а «бензиловый спирт» — уже другое вещество. */
const only = (source: string): RegExp => new RegExp(`^(?:${source})$`);

export const ALLERGY_GROUPS: readonly AllergyGroup[] = [
  { broad: true, said: starts('эфирн|essential oil'), printed: { test: isAromaticOil } },
  {
    broad: true,
    said: starts('отдуш|парфюм|аромат|запах|fragranc|parfum|perfum|aroma|scent'),
    printed: { test: isAromatic },
  },

  // Консерванты и ПАВ
  { said: starts('парабен|paraben'), printed: /paraben/ },
  { said: words('sls|слс'), printed: /\bsodium (?:lauryl|coco) sulfate/ },
  { said: words('sles|слэс|слес'), printed: /\blaureth sulfate/ },
  {
    said: starts('сульфат|sulfates|sulphates|лаурилсульф|лауретсульф'),
    printed: /\b(?:lauryl|laureth|myreth|pareth|cetearyl|coco|cetyl|alkyl) sulfate/,
  },
  {
    said: starts('изотиазолин|метилизотиазол|катон|isothiazolin|methylisothiaz|kathon'),
    printed: /isothiazolinone/,
  },
  { said: words('mit|mci|mci mi'), printed: /isothiazolinone/ },
  {
    said: starts('формальдегид|formaldehyde|formalin'),
    printed:
      /formaldehyde|formalin|dmdm hydantoin|imidazolidinyl urea|diazolidinyl urea|quaternium 15|bronopol|2 bromo 2 nitropropane|hydroxymethylglycinate/,
  },
  {
    said: starts('ppd(?: |$)|парафенилендиамин|фенилендиамин|p phenylenediamine|phenylenediamine'),
    printed: /phenylenediamine/,
  },

  // Основа
  { said: starts('силикон|silicone'), printed: /methicone|siloxane|siloxy|silsesquioxane/ },
  {
    said: only(
      'спирт|спирты|алкоголь|этанол|этиловый спирт|alcohols?|ethanol|alcohol denat|sd alcohol',
    ),
    printed:
      /^(?:alcohol|ethanol|ethyl alcohol|isopropyl alcohol|denatured alcohol)$|\balcohol denat|\bsd alcohol/,
  },
  { said: only('мочевина|urea'), printed: /^(?:hydroxyethyl )?urea$/ },
  { said: starts('пропиленгликол|propylene glycol'), printed: /(?:^| )propylene glycol/ },
  {
    said: starts('ланолин|шерст|lanolin|wool'),
    printed: /lanolin|lanolate|\blana\b|\badeps lanae\b|\bwool\b/,
  },
  { said: starts('канифол|colophon|rosin'), printed: /colophon|\brosin\b|\babiet/ },
  { said: starts('перуанск|balsam of peru|peru balsam'), printed: /myroxylon|\bperu\b/ },

  // Активы
  {
    said: starts('ретино|ретинал|retino|retinal|витамин а(?: |$)|vitamin a(?: |$)'),
    printed: /\bretin|tretinoin|adapalene|\bretinoate/,
  },
  {
    said: starts('витамин е(?: |$)|витамин e(?: |$)|токофер|vitamin e(?: |$)|tocopher'),
    printed: /tocopher|tocotrien/,
  },
  {
    said: starts('витамин с(?: |$)|витамин c(?: |$)|аскорб|vitamin c(?: |$)|ascorb'),
    printed: /ascorb/,
  },
  { said: starts('салицил|аспирин|salicyl|aspirin'), printed: /salicyl|\bsalix\b|\bwillow\b/ },

  // Пчёлы, животные
  { said: starts('прополис|propolis'), printed: /propolis/ },
  { said: words('мед|меда|медом|медовый|honey'), printed: /\bmel\b|honey/ },
  { said: starts('воск|beeswax'), printed: /\bcera alba\b|beeswax/ },
  {
    said: starts('пчел|bee(?: |$)'),
    printed: /\bmel\b|honey|propolis|\bcera alba\b|beeswax|royal jelly/,
  },
  {
    said: starts('молок|молоч|лактоз|казеин|milk|lactos|casein|dairy'),
    printed: /\bmilk\b|lactose|casein|\bwhey\b|\blac\b|yogurt/,
  },
  { said: starts('яйц|яичн|egg'), printed: /\bovum\b|\begg\b|albumen/ },
  { said: starts('улит|snail'), printed: /snail/ },

  // Орехи, семена, злаки
  {
    said: starts('орех|nut(?: |$)|nuts(?: |$)|tree nut'),
    printed:
      /\bprunus (?:amygdalus|dulcis)\b|almond|\bcorylus\b|hazelnut|\bjuglans\b|walnut|macadamia|\bcarya\b|pecan|\bpistacia vera\b|pistachio|\banacardium\b|cashew|\bbertholletia\b|brazil nut|\bargania\b|\barachis\b|peanut/,
  },
  { said: starts('миндал|almond'), printed: /\bprunus (?:amygdalus|dulcis)\b|almond/ },
  { said: starts('арахис|peanut'), printed: /\barachis\b|peanut/ },
  { said: starts('фундук|hazelnut'), printed: /\bcorylus\b|hazelnut/ },
  { said: starts('макадам|macadamia'), printed: /macadamia/ },
  { said: words('ши|карите|shea|karite'), printed: /butyrospermum|vitellaria|\bshea\b/ },
  {
    said: starts('кокос|coconut'),
    printed: /\bcocos\b|coconut|\bcoco\b|\bcocoate\b|\bcocoyl\b|\bcocamid|\bcocoamph/,
  },
  { said: starts('какао|cocoa|cacao'), printed: /\btheobroma\b|\bcocoa\b|\bcacao\b/ },
  { said: starts('арган|argan'), printed: /\bargan/ },
  { said: starts('жожоба|jojoba'), printed: /\bsimmondsia\b|jojoba/ },
  { said: starts('оливк|olive'), printed: /\bolea europaea\b|\bolive|\bolivoyl/ },
  { said: starts('касторов|клещевин|castor|ricin'), printed: /\bricin|\bcastor\b/ },
  { said: starts('подсолнеч|sunflower'), printed: /\bhelianthus\b|sunflower/ },
  { said: starts('кунжут|сезам|sesam'), printed: /\bsesam/ },
  {
    said: starts('соя(?: |$)|сои(?: |$)|сою(?: |$)|соев|soy'),
    printed: /\bglycine (?:soja|max)\b|\bsoy/,
  },
  {
    said: starts('пшениц|глютен|клейковин|wheat|gluten'),
    printed: /\btriticum\b|\bwheat\b|gluten|\bhordeum\b|\bbarley\b|\bsecale\b/,
  },
  { said: starts('овес|овса|овсян|oat(?: |$)|oats'), printed: /\bavena\b|\boat\b/ },
  { said: starts('рис(?: |$)|риса(?: |$)|рисов|rice'), printed: /\boryza\b|\brice\b/ },

  // Растения
  { said: starts('ромашк|chamomil|camomil'), printed: /chamomil|\banthemis\b|\bmatricaria\b/ },
  { said: starts('лаванд|lavand|lavend'), printed: /\blavandula\b|lavender/ },
  { said: starts('календул|ноготк|calendula|marigold'), printed: /calendula/ },
  { said: starts('арник|arnica'), printed: /arnica/ },
  { said: starts('алоэ|aloe'), printed: /\baloe\b/ },
  { said: starts('чайн\\S* дерев|tea tree|melaleuca'), printed: /\bmelaleuca\b|tea tree/ },
  {
    said: words('чай|чая|чаю|green tea|black tea|white tea|camellia|camellia sinensis'),
    printed: /\bcamellia\b/,
  },
  {
    said: words('роза|розы|розовое масло|rose|rosa|шиповник|rosehip'),
    printed: /\brosa\b|\brose\b/,
  },
  { said: starts('цитрус|citrus'), printed: /\bcitrus\b/ },
  {
    said: words('лимон|лимона|лимонное масло|lemon'),
    printed: /\bcitrus (?:limon|medica)|\blemon\b/,
  },
  {
    said: starts('апельсин|orange(?: |$)'),
    printed: /\bcitrus (?:aurantium|sinensis)\b|\borange\b/,
  },
  {
    said: starts('мят|mint(?: |$)|peppermint|ментол|menthol'),
    printed: /\bmentha\b|menthol|peppermint|\bmenthyl/,
  },
  { said: starts('розмарин|rosemary'), printed: /\brosmarinus\b|rosemary/ },
  { said: starts('эвкалипт|eucalypt'), printed: /eucalypt/ },
  {
    said: starts('центелл|цика(?: |$)|centella|cica(?: |$)'),
    printed: /centella|asiatic|madecass/,
  },
  { said: starts('женьшен|ginseng'), printed: /\bpanax\b|ginseng/ },
  {
    said: starts('водоросл|algae|seaweed'),
    printed: /\balga|laminaria|\bfucus\b|chondrus|corallina|chlorella|spirulina|\bulva\b/,
  },

  // Красители и УФ-фильтры
  { said: starts('оксид\\S* желез|iron oxide'), printed: /iron oxide|\bci 7749[129]/ },
  { said: starts('оксибензон|oxybenzone'), printed: /benzophenone 3|oxybenzone/ },
  { said: starts('авобензон|avobenzone'), printed: /butyl methoxydibenzoylmethane|avobenzone/ },
];
