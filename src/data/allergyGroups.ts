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
  printed: { test: (name: string) => boolean };
  /** Сделано из этого сырья, но самого аллергена почти не несёт: предупредить, не запрещать. */
  derived?: RegExp;
  /** Название кислоты. Остальные группы слово «кислота» отменяет: молочная — это не молоко. */
  acid?: true;
  /** Имя встречается внутри чужих: alcohol в cetyl alcohol, urea в diazolidinyl urea. */
  wholeName?: true;
  /** Уступает названному растению: «эфирное масло лаванды» — это лаванда. */
  yieldsToPlant?: true;
}

/** Слово начинается так. У `\b` в JavaScript кириллица словом не считается. */
const starts = (source: string): RegExp => new RegExp(`(?:^| )(?:${source})`);
/** Целое слово. */
const words = (source: string): RegExp => new RegExp(`(?:^| )(?:${source})(?= |$)`);
/** Вся строка: «спирт» — это спирт, а «бензиловый спирт» — уже другое вещество. */
const only = (source: string): RegExp => new RegExp(`^(?:${source})$`);

export const ALLERGY_GROUPS: readonly AllergyGroup[] = [
  { yieldsToPlant: true, said: starts('эфирн|essential oil'), printed: { test: isAromaticOil } },
  {
    said: starts('отдуш|парфюм|аромат|запах|fragranc|parfum|perfum|aroma|scent'),
    printed: { test: isAromatic },
  },

  // Консерванты и ПАВ
  { said: starts('парабен|paraben'), printed: /paraben/ },
  { said: words('sls|слс'), printed: /\bsodium (?:lauryl|coco) sulfate/ },
  { said: words('sles|слэс|слес'), printed: /\blaureth sulfate/ },
  {
    said: starts('сульфаты?$|sulfates?$|sulphates?$|лаурилсульф|лауретсульф'),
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
  {
    said: starts('силикон|silicone'),
    printed: /methicon|polysilicone|siloxane|siloxy|silsesquioxane/,
  },
  {
    wholeName: true,
    said: only(
      'спирт|спирты|алкоголь|этанол|этиловый спирт|alcohols?|ethanol|alcohol denat|sd alcohol',
    ),
    printed:
      /^(?:alcohol|ethanol|ethyl alcohol|isopropyl alcohol|denatured alcohol)$|\balcohol denat|\bsd alcohol/,
  },
  { wholeName: true, said: only('мочевина|urea'), printed: /^(?:hydroxyethyl )?urea$/ },
  { said: starts('пропиленгликол|propylene glycol'), printed: /(?:^| )propylene glycol/ },
  {
    said: starts('ланолин|шерст|lanolin|wool'),
    printed: /lanolin|lanolate|\blana\b|\badeps lanae\b|\bwool\b/,
  },
  { said: starts('канифол|colophon|rosin'), printed: /colophon|\brosin\b|\babiet/ },
  { said: starts('перуанск|balsam of peru|peru balsam'), printed: /myroxylon|\bperu\b/ },

  // Активы
  {
    acid: true,
    said: starts(
      'ретино|ретинал|изотретино|третино|адапален|тазарот|isotretino|tretino|adapalene|витамин a(?: |$)|retino|retinal|витамин а(?: |$)|vitamin a(?: |$)',
    ),
    printed: /\bretin|tretinoin|adapalene|\bretinoate/,
  },
  {
    said: starts('витамин е(?: |$)|витамин e(?: |$)|токофер|vitamin e(?: |$)|tocopher'),
    printed: /tocopher|tocotrien/,
  },
  {
    acid: true,
    said: starts('витамин с(?: |$)|витамин c(?: |$)|аскорб|vitamin c(?: |$)|ascorb'),
    printed: /ascorb/,
  },
  {
    acid: true,
    said: starts('салицил|аспирин|salicyl|aspirin'),
    printed: /salicyl|\bsalix\b|\bwillow\b/,
  },

  // Пчёлы, животные
  { said: starts('прополис|propolis'), printed: /propolis/ },
  { said: words('мед|меда|медом|медовый|honey'), printed: /\bmel\b|honey/ },
  {
    said: only('воск|пчелиный воск|воск пчелиный|beeswax|cera alba'),
    printed: /\bcera alba\b|beeswax/,
  },
  {
    said: starts('пчел|bee(?: |$)'),
    printed: /\bmel\b|honey|propolis|\bcera alba\b|beeswax|royal jelly/,
  },
  {
    said: starts('молок|молоч|лактоз|казеин|milk|lactos|casein|dairy'),
    printed: /\bmilk\b|lactose|casein|\bwhey\b|\blac\b|yogurt/,
  },
  { said: starts('яйц|яичн|egg'), printed: /\bovum\b|\begg\b|albumen/ },
  { said: starts('улит|муцин|snail|mucin'), printed: /snail/ },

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
    printed: /\bcocos\b|coconut/,
    derived: /\bcoco\b|\bcocoate\b|\bcocoyl\b|\bcocam|\bcocoamph/,
  },
  { said: words('какао|cocoa|cacao'), printed: /\btheobroma\b|\bcocoa\b|\bcacao\b/ },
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
  { said: starts('алоэ вера|алоэ барбаденсис|алоэ|aloe vera|aloe'), printed: /\baloe\b/ },
  { said: starts('чайн\\S* дерев|tea tree|melaleuca'), printed: /\bmelaleuca\b|tea tree/ },
  {
    said: words(
      '(?:зелен|черн|бел)\\S* ча[йя]|чай|чая|чаю|green tea|black tea|white tea|camellia|camellia sinensis',
    ),
    printed: /\bcamellia\b/,
  },
  {
    said: words('роза|розы|розовое масло|rose|rosa|шиповник|rosehip'),
    printed: /\brosa\b|\brose\b|rosehip/,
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

  { said: starts('гамамелис|witch hazel|hamamelis'), printed: /hamamelis|\bwitch hazel\b/ },
  {
    said: starts('солодк|лакриц|licorice|liquorice|glycyrrhiza'),
    printed: /glycyrrhi|licorice|liquorice/,
  },
  { said: starts('полын|artemisia|wormwood|mugwort'), printed: /\bartemisia\b|mugwort|wormwood/ },
  { said: starts('куркум|turmeric|curcuma'), printed: /curcum|turmeric/ },
  {
    said: starts('хна(?: |$)|хны(?: |$)|хну(?: |$)|henna|lawsonia'),
    printed: /\blawsonia\b|\bhenna\b/,
  },
  { said: starts('клубник|земляник|strawberr|fragaria'), printed: /\bfragaria\b|strawberr/ },
  { said: starts('малин|raspberr'), printed: /\brubus idaeus\b|raspberr/ },
  { said: starts('авокадо|avocado'), printed: /\bpersea\b|avocado/ },
  { said: starts('кориц|cinnamon|cinnamomum'), printed: /cinnam/ },
  { said: starts('имбир|ginger'), printed: /\bzingiber\b|\bginger\b/ },
  { said: starts('ванил|vanilla'), printed: /vanill/ },
  { said: starts('виноград|grape(?: |$)|grapes'), printed: /\bvitis\b|\bgrape\b/ },
  { said: starts('яблок|яблоч|apple(?: |$)|apples'), printed: /\bmalus\b|\bapple\b/ },
  { said: starts('банан|banana'), printed: /\bmusa\b|banana/ },
  { said: starts('ананас|pineapple'), printed: /\bananas\b|pineapple/ },
  { said: starts('папай|papaya'), printed: /\bcarica\b|papaya|papain/ },
  { said: starts('манго(?: |$)|mango'), printed: /\bmangifera\b|\bmango\b/ },
  { said: starts('персик|peach'), printed: /\bprunus persica\b|\bpeach\b/ },
  { said: starts('абрикос|apricot'), printed: /\bprunus armeniaca\b|apricot/ },
  {
    said: starts('вишн|черешн|cherry'),
    printed: /\bprunus (?:avium|cerasus|serrulata|yedoensis|speciosa)\b|\bcherry\b/,
  },
  { said: starts('томат|помидор|tomato'), printed: /\bsolanum lycopersicum\b|\blycopene\b|tomato/ },
  { said: starts('морков|carrot'), printed: /\bdaucus\b|carrot/ },
  { said: starts('огур|cucumber'), printed: /\bcucumis\b|cucumber/ },
  { said: starts('кукуруз|corn(?: |$)|maize'), printed: /\bzea mays\b|\bcorn\b/ },
  { said: starts('гранат|pomegranate'), printed: /\bpunica\b|pomegranate/ },
  { said: starts('киви(?: |$)|kiwi'), printed: /\bactinidia\b|\bkiwi\b/ },
  { said: starts('берез|birch'), printed: /\bbetula\b|\bbirch\b/ },
  { said: starts('крапив|nettle'), printed: /\burtica\b|nettle/ },
  { said: starts('шалфе|sage(?: |$)'), printed: /\bsalvia (?!hispanica)|\bsage\b/ },
  { said: starts('эхинаце|echinacea'), printed: /echinacea/ },
  { said: starts('тысячелист|yarrow|achillea'), printed: /\bachillea\b|yarrow/ },
  { said: starts('облепих|sea buckthorn'), printed: /\bhippophae\b|buckthorn/ },
  { said: starts('иланг|ylang'), printed: /\bcananga\b|ylang/ },
  { said: starts('кедр|cedar'), printed: /\bcedrus\b|\bcedar/ },
  { said: starts('сосн|pine(?: |$)'), printed: /\bpinus\b|\bpine\b/ },
  { said: starts('жасмин|jasmin'), printed: /jasmin/ },
  { said: starts('герань|герани|пеларгон|geranium|pelargonium'), printed: /geranium|pelargonium/ },
  { said: starts('бергамот|bergamot'), printed: /bergam/ },
  { said: starts('рыб|fish(?: |$)'), printed: /\bfish\b|\bpiscum\b|\bcaviar\b|\bsalmon\b/ },
  {
    said: starts('ракообраз|моллюск|креветк|морепродукт|shellfish|seafood'),
    printed: /chitosan|\bchitin\b|\bfish\b|\boyster\b|\bmussel\b|\bcaviar\b|\bpiscum\b|\bshell\b/,
  },
  {
    said: starts('сложноцветн|астров|ambrosia|амбрози|asteraceae|compositae|ragweed'),
    printed:
      /chamomil|\banthemis\b|\bmatricaria\b|calendula|arnica|\bartemisia\b|echinacea|\bachillea\b|\bhelianthus\b|\binula\b|\bcentaurea\b|\bambrosia\b/,
  },

  // Семейства веществ
  {
    said: starts(
      'пдрн|pdrn|днк|dna(?: |$)|полидезоксирибонуклеотид|polydeoxyribonucleotide|salmon dna|лососев',
    ),
    printed: /\bdna\b|\bpdrn\b|polydeoxyribonucleotide/,
  },
  { said: starts('медь(?: |$)|меди(?: |$)|медн|copper'), printed: /\bcopper\b/ },
  { acid: true, said: starts('гиалурон|hyaluron'), printed: /hyaluron/ },
  { said: starts('эдта(?: |$)|трилон|edta(?: |$)'), printed: /\bh?edta\b/ },
  { said: starts('цинк|zinc(?: |$)'), printed: /\bzinc\b|\bci 77947/ },
  { said: starts('диоксид\\S* титана|титан|titanium'), printed: /titanium|\bci 77891/ },
  { said: starts('пептид|peptide'), printed: /peptide/ },
  { said: starts('церамид|керамид|ceramide'), printed: /ceramide/ },
  {
    said: starts(
      'минеральн\\S* масл|mineral oil|парафин|paraffin|вазелин|petrolatum|vaseline|petroleum',
    ),
    printed: /\bmineral oil\b|paraffin|petrolatum|\bparaffinum\b/,
  },
  { said: starts('карнауб\\S* воск|карнауб|carnauba'), printed: /copernicia|carnauba/ },
  {
    said: starts('канделил\\S* воск|канделил|candelilla'),
    printed: /euphorbia cerifera|candelilla/,
  },
  { said: starts('коллаген|collagen'), printed: /collagen/ },
  { said: starts('кератин|keratin'), printed: /keratin/ },
  { said: starts('хлоргексидин|chlorhexidine'), printed: /chlorhexidine/ },
  { said: starts('феноксиэтанол|phenoxyethanol'), printed: /phenoxyethanol/ },
  { said: starts('бензоат|benzoate(?: |$)'), printed: /benzoate|\bbenzoic acid\b/ },
  { said: starts('сорбат|sorbate(?: |$)'), printed: /sorbate|\bsorbic acid\b/ },

  // Красители и УФ-фильтры
  { said: starts('оксид\\S* желез|iron oxide'), printed: /iron oxide|\bci 7749[129]/ },
  { said: starts('оксибензон|oxybenzone'), printed: /benzophenone 3|oxybenzone/ },
  { said: starts('авобензон|avobenzone'), printed: /butyl methoxydibenzoylmethane|avobenzone/ },
];
