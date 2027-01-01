/**
 * Проверка статей о средствах: назван ли в тексте компонент, которого нет в составе.
 * Слова ищутся по русским основам, состав — по INCI. Упоминание ради сравнения
 * помечается в исходнике знаком «~» перед словом («мягче, чем ~ретинол»).
 */
interface Term {
  /** Как пишут в статье. */
  re: RegExp;
  /** Как записан в составе. */
  inci: readonly string[];
  /** Если точного имени мало: семейство. */
  family?: RegExp;
}

const term = (words: string, inci: string[], family?: RegExp): Term => ({
  re: new RegExp(`(?<![\\p{L}~])(?:${words})`, 'iu'),
  inci,
  family,
});

export const GLOSSARY: Record<string, Term> = {
  niacinamide: term('ниацинамид|niacinamide|витамин\\p{L}* b3', ['niacinamide']),
  retinol: term('ретинол', ['retinol'], /retin(ol|yl)/),
  retinal: term('ретинал[ьея]?\\p{L}*', ['retinal', 'retinaldehyde'], /^retinal/),
  bakuchiol: term('бакучиол', ['bakuchiol']),
  hyaluronic: term('гиалурон', ['hyaluronic acid', 'sodium hyaluronate'], /hyaluron/),
  ceramide: term('церамид', ['ceramide np', 'ceramide ap', 'ceramide eop'], /^ceramide|ceramide /),
  cholesterol: term('холестерин', ['cholesterol'], /cholester|phytosterol/),
  salicylic: term(
    'салицил|bha',
    ['salicylic acid', 'betaine salicylate', 'capryloyl salicylic acid'],
    /salicylic acid|betaine salicylate|salix/,
  ),
  azelaic: term('азелаин', ['azelaic acid'], /azela/),
  glycolic: term('гликолев', ['glycolic acid'], /glycol(ic|ate)/),
  lactic: term('молочн\\p{L}* кислот', ['lactic acid'], /lact(ic acid|ate)/),
  mandelic: term('миндальн\\p{L}* кислот', ['mandelic acid']),
  pha: term(
    'pha\\b|глюконолактон',
    ['gluconolactone', 'lactobionic acid'],
    /gluconolactone|lactobionic|maltobionic/,
  ),
  kojic: term('койев', ['kojic acid'], /koji/),
  tranexamic: term('транексам', ['tranexamic acid'], /tranexam/),
  arbutin: term('арбутин', ['alpha-arbutin', 'arbutin'], /arbutin/),
  vitaminC: term(
    'витамин\\p{L}* c(?!\\p{L})|витамин\\p{L}* с(?!\\p{L})|аскорбин',
    ['ascorbic acid', 'ascorbyl glucoside', '3-o-ethyl ascorbic acid'],
    /ascorb/,
  ),
  ferulic: term('ферулов', ['ferulic acid'], /ferul/),
  glutathione: term('глутатион', ['glutathione'], /glutathione/),
  panthenol: term('пантенол|провитамин\\p{L}* b5', ['panthenol'], /panthen|pantothen/),
  allantoin: term('аллантоин', ['allantoin'], /allantoin/),
  centella: term(
    'центелл|мадекассосид|азиатикосид|\\bcica\\b|(?<!\\p{L})цик[аиу](?!\\p{L})',
    ['centella asiatica extract', 'madecassoside'],
    /centella|madecass|asiati/,
  ),
  heartleaf: term('хауттюйни|хоуттюйни|гуттуйни', ['houttuynia cordata extract'], /houttuynia/),
  mugwort: term('полын', ['artemisia princeps leaf extract'], /artemisia/),
  greenTea: term(
    'зелен\\p{L}* ча',
    ['camellia sinensis leaf extract'],
    /camellia sinensis|catechin/,
  ),
  propolis: term('прополис', ['propolis extract'], /propolis/),
  honey: term(
    '(?<!\\p{L})м[её]д(?:а|ом|у|ов\\p{L}*)?(?!\\p{L})',
    ['honey extract', 'honey'],
    /honey|^mel\b/,
  ),
  snail: term('улит\\p{L}*|муцин', ['snail secretion filtrate'], /snail/),
  ginseng: term('женьшен', ['panax ginseng root extract'], /ginseng/),
  rice: term(
    '(?<!\\p{L})рис(?:а|ом|у|ов(?:ый|ая|ое|ые|ой|ого|ому|ым|ых|ую))?(?!\\p{L})',
    ['oryza sativa extract'],
    /oryza|rice/,
  ),
  peptide: term('пептид', ['palmitoyl tripeptide-1', 'copper tripeptide-1'], /peptide/),
  pdrn: term('pdrn|пднк|полинуклеотид', ['sodium dna'], /dna|polynucleotide/),
  collagen: term('коллаген(?!аз)', ['hydrolyzed collagen', 'soluble collagen'], /collagen/),
  keratin: term('кератин(?!оцит|оли)', ['hydrolyzed keratin'], /keratin/),
  squalane: term('сквалан', ['squalane'], /squal/),
  urea: term('мочевин', ['urea', 'hydroxyethyl urea'], /urea/),
  ectoin: term('эктоин', ['ectoin']),
  adenosine: term('аденозин', ['adenosine']),
  caffeine: term('кофеин', ['caffeine'], /caffeine/),
  zincOxide: term('оксид\\p{L}* цинка', ['zinc oxide']),
  zinc: term('(?<!оксид\\p{L}* )(?<!окись )цинк', ['zinc pca'], /zinc/),
  titanium: term('диоксид\\p{L}* титана', ['titanium dioxide'], /titanium dioxide|ci 77891/),
  sulfur: term('(?<!\\p{L})сер[аыуойе](?!\\p{L})', ['sulfur'], /sul(f|ph)ur/),
  betaGlucan: term('бета-глюкан', ['beta-glucan'], /glucan/),
  oat: term('(?<!\\p{L})ов[её]с|овсян', ['avena sativa kernel extract'], /avena|oat/),
  sheaButter: term(
    'масл\\p{L}* ши(?!\\p{L})|ши-масл',
    ['butyrospermum parkii butter'],
    /shea|butyrospermum/,
  ),
  jojoba: term('жожоба', ['simmondsia chinensis seed oil'], /jojoba|simmondsia/),
  argan: term('арган', ['argania spinosa kernel oil'], /argan/),
  coconutOil: term('кокосов\\p{L}* масл', ['cocos nucifera oil'], /cocos nucifera|coconut/),
  teaTree: term('чайн\\p{L}* дерев', ['melaleuca alternifolia leaf oil'], /melaleuca|tea tree/),
  aloe: term('ало[эе]', ['aloe barbadensis leaf juice'], /aloe/),
  charcoal: term('(?<!\\p{L})уг(?:оль|ля|лем)(?!\\p{L})', ['charcoal powder'], /charcoal|carbon/),
  clay: term(
    'глин[аыуойе]|каолин|бентонит',
    ['kaolin', 'bentonite'],
    /kaolin|bentonite|clay|montmorillonite|illite/,
  ),
  silicone: term('силикон', ['dimethicone'], /methicone|siloxane|silsesquioxane/),
  petrolatum: term('вазелин', ['petrolatum'], /petrolatum/),
  mineralOil: term('минеральн\\p{L}* масл', ['paraffinum liquidum'], /paraffinum|mineral oil/),
  lanolin: term('ланолин', ['lanolin'], /lanolin/),
  glycerin: term('глицерин', ['glycerin'], /glycer/),
  fragrance: term('отдушк|парфюмирован|ароматизатор', ['parfum'], /parfum|fragrance|aroma/),
  alcohol: term(
    'спирт\\p{L}* денат|денатурированн\\p{L}* спирт|этанол',
    ['alcohol denat.'],
    /alcohol denat|^alcohol$|ethanol/,
  ),
  menthol: term('ментол|мят[аыуойе]', ['menthol'], /menth/),
  bondBuilder: term('бис-аминопропил', ['bis-aminopropyl diglycol dimaleate'], /dimaleate/),
  biotin: term('биотин', ['biotin']),
  tinosorb: term(
    'тиносорб',
    ['bis-ethylhexyloxyphenol methoxyphenyl triazine'],
    /bis-ethylhexyloxyphenol|bemotrizinol|methylene bis-benzotriazolyl|bisoctrizole/,
  ),
  avobenzone: term(
    'авобензон',
    ['butyl methoxydibenzoylmethane'],
    /butyl methoxydibenzoylmethane|avobenzone/,
  ),
  octocrylene: term('октокрилен', ['octocrylene'], /octocrylene/),
  bifida: term('бифид', ['bifida ferment lysate'], /bifida/),
  galactomyces: term('галактомисет', ['galactomyces ferment filtrate'], /galactomyces/),
};

/** Отрицание или сравнение перед словом: это не утверждение о составе. */
const NOT_A_CLAIM =
  /(?:^|[^\p{L}])(?:без|нет|ни|не|вместо|кроме|отсутству\p{L}*|обош\p{L}*)(?:\s+[^.!?;:\n]{0,28})?$/iu;

export interface Claim {
  word: string;
  context: string;
}

export function findClaims(text: string, ci: ReadonlySet<string>): Claim[] {
  const claims: Claim[] = [];
  const names = [...ci];
  for (const { re, inci, family } of Object.values(GLOSSARY)) {
    if (inci.some((name) => ci.has(name)) || (family && names.some((name) => family.test(name))))
      continue;
    for (const match of text.matchAll(new RegExp(re.source, 'giu'))) {
      const before = text.slice(Math.max(0, match.index - 40), match.index);
      const after = text.slice(match.index + match[0].length, match.index + match[0].length + 40);
      // «Ретинола здесь нет» — отрицание стоит после слова.
      if (NOT_A_CLAIM.test(before) || /^\p{L}*[^.!?]{0,24}(?<!\p{L})нет(?!\p{L})/iu.test(after))
        continue;
      claims.push({
        word: match[0],
        context: text.slice(Math.max(0, match.index - 25), match.index + 30).replace(/\n/g, ' '),
      });
      break;
    }
  }
  return claims;
}
