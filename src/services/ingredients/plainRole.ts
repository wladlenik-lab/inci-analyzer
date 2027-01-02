/**
 * Назначение компонента, о котором отдельно не писали. В реестре 36 тысяч записей, и
 * его категории неточны (кофеин там «эмолент»), поэтому имя важнее: по нему видно и
 * силикон, и консервант, и экстракт.
 */
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import type { Role } from './types';

const BY_NAME: [RegExp, Role][] = [
  [/^ci \d{5}|\blake\b|iron oxide|^(red|blue|yellow|green|orange|violet) \d/, 'colorant'],
  [/^(titanium dioxide|mica|tin oxide|synthetic fluorphlogopite|bismuth oxychloride)/, 'colorant'],
  [
    /paraben|^phenoxyethanol|benzoate$|sorbate$|sorbic acid|isothiazolinone|hydantoin|chlorphenesin|dehydroacet|urea$.*idinyl|imidazolidinyl|benzalkonium|chlorhexidine|^triclos/,
    'preservative',
  ],
  [
    /^parfum|^fragrance|^aroma$|linalool|limonene|citronell|geran|citral|eugenol|coumarin|cinnam(al|yl)|hexyl cinnamal|ionone|salicylate$.*benzyl|^benzyl (alcohol|salicylate)|farnesol|lilial|butylphenyl methylpropional|cedrene|musk|acetyloctahydro|vanillin|terpin|pinene|linalyl|menthyl acetate/,
    'fragrance',
  ],
  [/(methicone|siloxane|siloxy|silsesquioxane|dimethiconol|trimethylsilyl)/, 'silicone'],
  [/peptide|^sh-|^rh-/, 'peptide'],
  [/ferment|lysate|bifida|lactobacill|saccharomyces|galactomyces/, 'ferment'],
  [
    /^hydrolyzed .*(protein|keratin|collagen|silk|wheat|soy|rice|corn|milk)|amino acids$|^(silk|keratin|collagen|elastin)/,
    'protein',
  ],
  [/^ceramide|sphing|phytosterol|cholesterol/, 'lipid'],
  [
    /polyquaternium|trimonium|dimonium|hydroxypropyltrimonium|quaternium|amidopropyl dimethylamine|behenamidopropyl/,
    'conditioner',
  ],
  [
    /sulfate$|sulfosuccinate|isethionate|taurate|sarcosinate|glutamate$.*(coco|laur)|(coco|laur|caprylo|decyl).*(glucoside|betaine|glutamate|glycinate|alaninate)|amphoacetate|sultaine|cocamide|olefin sulfonate|laureth.*sulfate|sulfoacetate/,
    'surfactant',
  ],
  [
    /^peg-|-peg-|polysorbate|ceteareth|laureth|steareth|ceteth|oleth|trideceth|isoceteth|polyglyceryl|sorbitan|sucrose (stearate|laurate|palmitate)|glyceryl stearate|cetearyl glucoside|lecithin|lactylate|cetyl phosphate|poloxamer/,
    'emulsifier',
  ],
  [
    /carbomer|acrylate|crosspolymer|cellulose|\bgum\b|xanthan|carrageenan|^agar|pectin|hectorite|bentonite|polyacrylamide|starch|dextrin|alginate|gellan|sclerotium/,
    'thickener',
  ],
  [
    /edta|etidronate|phytate|phytic|gluconate$.*sodium|sodium gluconate|glutamate diacetate|iminodisuccinate|citric acid|citrate$|hydroxide$|triethanolamine|aminomethyl propanol|tromethamine|phosphate$|^(hydrochloric|phosphoric) acid|^bht$|^bha$|sulfite$/,
    'stabilizer',
  ],
  [/^(aqua|water|alcohol|alcohol denat|ethanol|isopropyl alcohol)\b|acetone/, 'solvent'],
  [
    /(butylene|propylene|pentylene|hexylene|caprylyl|dipropylene) glycol|propanediol|1,2-hexanediol|ethylhexylglycerin/,
    'solvent',
  ],
  [/^(silica|talc|nylon|kaolin|perlite|boron nitride|alumina|cellulose$|polyethylene)/, 'filler'],
  [/^pvp|vp\/|copolymer|^pullulan|polyurethane|polyvinyl/, 'film'],
  [/ (seed|kernel|fruit|nut|germ|bran|leaf|peel|flower) (oil|butter)$| oil$| butter$/, 'oil'],
  [
    /extract$|extract\b| (leaf|flower|root|fruit|seed|bark|peel) (water|powder|juice)$|juice$|hydrosol/,
    'extract',
  ],
  [
    /(wax|cera)$|paraffin|petrolatum|ozokerite|mineral oil|(stear|palmit|myrist|oleyl|cetyl|cetearyl|behenyl|lauryl|octyldodec|isonon|caprylic|hexadec|dodecane|triglyceride|ester|adipate|sebacate|carbonate|neopentanoate|squal)/,
    'emollient',
  ],
  [
    /glycerin|hyaluron|pca\b|sorbitol|xylit|trehalose|glucose|fructose|sucrose|betaine$|urea|lactate$|mannitol|erythritol|inositol/,
    'humectant',
  ],
];

const BY_CATEGORY: Partial<Record<IngredientDBEntry['category'], Role>> = {
  humectant: 'humectant',
  moisturizer: 'humectant',
  emollient: 'emollient',
  surfactant: 'surfactant',
  emulsifier: 'emulsifier',
  preservative: 'preservative',
  fragrance: 'fragrance',
  uv_filter: 'uv',
  antioxidant: 'antioxidant',
  botanical: 'extract',
  silicone: 'silicone',
  peptide: 'peptide',
  protein: 'protein',
  amino_acid: 'humectant',
};

export function plainRole(name: string, entry?: Pick<IngredientDBEntry, 'category'> | null): Role {
  const key = name.trim().toLowerCase();
  const named = BY_NAME.find(([pattern]) => pattern.test(key));
  if (entry?.category === 'uv_filter') return 'uv';
  return named?.[1] ?? (entry ? BY_CATEGORY[entry.category] : undefined) ?? 'base';
}
