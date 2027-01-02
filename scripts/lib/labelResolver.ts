/**
 * Разбор текста этикетки ЦЕЛИКОМ, без потерь.
 *
 * Каталог раньше хранил только имена, которые нашлись в справочнике с первой
 * попытки, а остальное молча выбрасывал. «Parfum/Fragrance.», «Yellow 5 (CI 19140)»
 * или «Xantham Gum» превращали полную этикетку в «состав неполный», хотя в
 * источнике список был целым. Здесь каждый кусок этикетки получает ответ:
 *
 *   • имя (или несколько, если запятую потеряли) из справочника;
 *   • «шум»: код партии, адрес, сноска — это не ингредиент;
 *   • `unresolved`: похоже на ингредиент, но кто это — неизвестно.
 *
 * Угадывания нет: опечатка исправляется, только когда подходит ровно одно имя,
 * которое уже встречается в каталоге, и цифры в нём совпадают.
 */
import { normalizeIngredientName } from '../../src/data/ingestRegistry';
import { splitInci, stripInciHeader } from '../../src/utils/inciParser';

export interface LabelResult {
  names: string[];
  /** Куски, похожие на ингредиент, которые не удалось опознать. */
  unresolved: string[];
  /** Выброшенный шум: нужен отчёту, чтобы выброшенное можно было прочитать. */
  noise: string[];
}

/** Написания, которых нет в CosIng, но на этикетках они значат ровно одно. */
export const LABEL_ALIASES: Record<string, string> = {
  acqua: 'aqua',
  agua: 'aqua',
  'água': 'aqua',
  eau: 'aqua',
  'аqua': 'aqua',
  wasser: 'aqua',
  'sea water': 'maris aqua',
  'eau de mer': 'maris aqua',
  perfume: 'parfum',
  perfum: 'parfum',
  fragance: 'parfum',
  'natural fragrance': 'parfum',
  'natural fragrance oils': 'parfum',
  'naturally derived fragrance': 'parfum',
  'masking fragrance': 'parfum',
  'allergen free fragrance': 'parfum',
  'fragrance oil': 'parfum',
  duft: 'parfum',
  flavor: 'aroma',
  flavour: 'aroma',
  glycerine: 'glycerin',
  'glycérine': 'glycerin',
  glicerina: 'glycerin',
  glycerol: 'glycerin',
  'vegetable glycerin': 'glycerin',
  octisalate: 'ethylhexyl salicylate',
  octinoxate: 'ethylhexyl methoxycinnamate',
  avobenzone: 'butyl methoxydibenzoylmethane',
  oxybenzone: 'benzophenone-3',
  ensulizole: 'phenylbenzimidazole sulfonic acid',
  bemotrizinol: 'bis-ethylhexyloxyphenol methoxyphenyl triazine',
  'bis-ethylhexyl-oxyphenol methoxyphenyl triazine':
    'bis-ethylhexyloxyphenol methoxyphenyl triazine',
  'butylated hydroxytoluene': 'bht',
  'glyceryl monostearate': 'glyceryl stearate',
  'd-limonene': 'limonene',
  'd-panthenol': 'panthenol',
  'dl panthenol': 'panthenol',
  'dl-panthenol': 'panthenol',
  dexpanthenol: 'panthenol',
  'pro-vitamin b5': 'panthenol',
  'pyridoxine hydrochloride': 'pyridoxine hcl',
  'lysine hydrochloride': 'lysine hcl',
  'arginine hydrochloride': 'arginine hcl',
  'sodium edta': 'disodium edta',
  'disodium ethylenediaminetetraacetate': 'disodium edta',
  'sodium laureth sulphate': 'sodium laureth sulfate',
  'sodium lauryl ether sulfate': 'sodium laureth sulfate',
  'tocopherol acetate': 'tocopheryl acetate',
  'd-alpha tocopheryl acetate': 'tocopheryl acetate',
  tocopherols: 'tocopherol',
  'mixed tocopherols': 'tocopherol',
  'vitamin e': 'tocopherol',
  'vitamin c': 'ascorbic acid',
  cetostearylalcohol: 'cetearyl alcohol',
  'cetostearyl alcohol': 'cetearyl alcohol',
  'ceto stearyl alcohol': 'cetearyl alcohol',
  hexadecanol: 'cetyl alcohol',
  'octyl palmitate': 'ethylhexyl palmitate',
  'pyrithione zinc': 'zinc pyrithione',
  'caprylic/capric triglycerides': 'caprylic/capric triglyceride',
  'alcohol denatured': 'alcohol denat.',
  'ethyl alcohol': 'alcohol',
  ethanol: 'alcohol',
  'gomme xanthane': 'xanthan gum',
  'acide citrique': 'citric acid',
  'citric acid anhydrous': 'citric acid',
  'citric acid monohydrate': 'citric acid',
  'l-proline': 'proline',
  'l-arginine': 'arginine',
  '1,2-propanediol': 'propylene glycol',
  '1,3-propanediol': 'propanediol',
  '1,3-butylene glycol': 'butylene glycol',
  'isopropyl titanium triisostearate/triethoxysilylethyl polydimethylsiloxyethyl dimethicone crosspolymer':
    'isopropyl titanium triisostearate',
  'iron oxides': 'ci 77491',
  'iron oxide': 'ci 77491',
  'ci 77019': 'mica',
  leuconostoc: 'leuconostoc/radish root ferment filtrate',
  'red 4': 'ci 14700',
  'red 33': 'ci 17200',
  'red 40': 'ci 16035',
  'yellow 5': 'ci 19140',
  'yellow 6': 'ci 15985',
  'yellow 10': 'ci 47005',
  'blue 1': 'ci 42090',
  'green 3': 'ci 42053',
  'green 5': 'ci 61570',
  'green 6': 'ci 61565',
  'orange 4': 'ci 15510',
  'violet 2': 'ci 60725',
  'ext. violet 2': 'ci 60730',
  'ext violet 2': 'ci 60730',
  'chromium oxide greens': 'ci 77288',
  'chromium hydroxide green': 'ci 77289',
  'soybean oil': 'glycine soja oil',
  'glycine soya oil': 'glycine soja oil',
  'sunflower oil': 'helianthus annuus seed oil',
  'sunflower seed oil': 'helianthus annuus seed oil',
  'helianthus annuus oil': 'helianthus annuus seed oil',
  'coconut oil': 'cocos nucifera oil',
  'castor oil': 'ricinus communis seed oil',
  'ricinus communis oil': 'ricinus communis seed oil',
  'argan oil': 'argania spinosa kernel oil',
  'argania spinosa oil': 'argania spinosa kernel oil',
  'argania spinosa seed oil': 'argania spinosa kernel oil',
  'jojoba oil': 'simmondsia chinensis seed oil',
  'jojoba seed oil': 'simmondsia chinensis seed oil',
  'simmondsia chinensis oil': 'simmondsia chinensis seed oil',
  'avocado oil': 'persea gratissima oil',
  'sweet almond oil': 'prunus amygdalus dulcis oil',
  'prunus dulcis oil': 'prunus amygdalus dulcis oil',
  'prunus amygdalus oil': 'prunus amygdalus dulcis oil',
  'olive oil': 'olea europaea fruit oil',
  'olea europaea oil': 'olea europaea fruit oil',
  'peppermint oil': 'mentha piperita oil',
  'mentha piperita leaf oil': 'mentha piperita oil',
  'rosemary oil': 'rosmarinus officinalis leaf oil',
  'rosmarinus officinalis oil': 'rosmarinus officinalis leaf oil',
  'rosemary water': 'rosmarinus officinalis leaf water',
  'lavender oil': 'lavandula angustifolia oil',
  'lavandula oil': 'lavandula angustifolia oil',
  'evening primrose oil': 'oenothera biennis oil',
  'vitis vinifera oil': 'vitis vinifera seed oil',
  'macadamia ternifolia oil': 'macadamia ternifolia seed oil',
  'macadamia oil': 'macadamia ternifolia seed oil',
  'carthamus tinctorius oil': 'carthamus tinctorius seed oil',
  'cedrus atlantica oil': 'cedrus atlantica bark oil',
  'shea butter': 'butyrospermum parkii butter',
  'butyrospermum parkii': 'butyrospermum parkii butter',
  'butyrospermum parkii fruit': 'butyrospermum parkii butter',
  'cocoa butter': 'theobroma cacao seed butter',
  'candelilla wax': 'candelilla cera',
  'beeswax': 'cera alba',
  honey: 'mel',
  miel: 'mel',
  'manuka honey': 'mel',
  'corn starch': 'zea mays starch',
  'hydrolysed soy protein': 'hydrolyzed soy protein',
  'hydrolysed keratin': 'hydrolyzed keratin',
  'hydrolysed wheat protein': 'hydrolyzed wheat protein',
  'hydrolyzed silk protein': 'hydrolyzed silk',
  'hydrolyzed keratin protein': 'hydrolyzed keratin',
  'hyaluronate': 'sodium hyaluronate',
  'licorice extract': 'glycyrrhiza glabra root extract',
  'ginseng extract': 'panax ginseng root extract',
  'aloe vera extract': 'aloe barbadensis leaf extract',
  'aloe barbadensis': 'aloe barbadensis leaf juice',
  'aloe vera': 'aloe barbadensis leaf juice',
  'aloe barbadensis juice powder': 'aloe barbadensis leaf juice powder',
  'aloe barbadensis leaf': 'aloe barbadensis leaf juice',
  'hamamelis virginiana': 'hamamelis virginiana leaf extract',
  'hamamelis virginiana distillate': 'hamamelis virginiana water',
  'matricaria flower extract': 'chamomilla recutita flower extract',
  'chamomilla recutita': 'chamomilla recutita flower extract',
  'avena sativa': 'avena sativa kernel extract',
  'rosmarinus officinalis': 'rosmarinus officinalis leaf extract',
  'kojic acid dipalmitate': 'kojic dipalmitate',
  'guar hydroxypropyl trimonium chloride': 'guar hydroxypropyltrimonium chloride',
  'ammonium polyacryldimethyltauramide': 'ammonium polyacryloyldimethyl taurate',
  '3-0-ethyl ascorbic acid': '3-o-ethyl ascorbic acid',
  '12-hexanediol': '1,2-hexanediol',
  '1-2-hexanediol': '1,2-hexanediol',
  '1.2 hexanediol': '1,2-hexanediol',
  '1,2 hexanediol': '1,2-hexanediol',
  'camosine': 'carnosine',
  'd-glucanolactone': 'gluconolactone',
  'glucono-delta-lactone': 'gluconolactone',
  'isoniacinamide': 'isoniacinamide',
  'liquid paraffin': 'paraffinum liquidum',
  'butylated hydroxyanisole': 'bha',
  'cholecalciferol': 'cholecalciferol',
  '0-cymen-5-ol': 'o-cymen-5-ol',
  'o-cymen-5-01': 'o-cymen-5-ol',
  'palmitoyl oligopeptide': 'palmitoyl oligopeptide',
  'rosehip oil': 'rosa canina fruit oil',
  'tea tree oil': 'melaleuca alternifolia leaf oil',
  'shea butter extract': 'butyrospermum parkii butter extract',
  'kaolinite': 'kaolin',
  'ppg9': 'ppg-9',
  'purified water usp': 'water',
  'lavandula angustifolia': 'lavandula angustifolia flower extract',
  'lavender': 'lavandula angustifolia flower extract',
  'lemon balm': 'melissa officinalis leaf extract',
  'helianthus annuus': 'helianthus annuus seed oil',
  'glycine soja': 'glycine soja oil',
  'cocos nucifera': 'cocos nucifera oil',
  'ricinus communis': 'ricinus communis seed oil',
  'simmondsia chinensis': 'simmondsia chinensis seed oil',
  'argania spinosa': 'argania spinosa kernel oil',
  'olea europaea': 'olea europaea fruit oil',
  'carthamus tinctorius': 'carthamus tinctorius seed oil',
  'triticum vulgare': 'triticum vulgare germ oil',
  'leptospermum scoparium': 'leptospermum scoparium leaf oil',
  'kunzea ericoides': 'kunzea ericoides leaf oil',
  'euphorbia cerifera': 'candelilla cera',
  'centaurea': 'centaurea cyanus flower extract',
  'cymbopogon martini': 'cymbopogon martini oil',
  'gardenia tahitensis flower': 'gardenia tahitensis flower extract',
  'hydroxypropyltrimonium chloride': 'guar hydroxypropyltrimonium chloride',
  'tetra-di-t-butyl hydroxyhydrocinnamate': 'pentaerythrityl tetra-di-t-butyl hydroxyhydrocinnamate',
  'acetyloctahydronaphthalenes': 'tetramethyl acetyloctahydronaphthalenes',
  'vitamin b3': 'niacinamide',
  'vitamin b5': 'panthenol',
  'vitamin a': 'retinol',
  'vitamin d3': 'cholecalciferol',
  'glycerine b.p': 'glycerin',
  'yeast extract': 'faex extract',
  'plant-based fragrance': 'parfum',
  'terpinene': 'gamma-terpinene',
  'acrylate crosspolymer': 'acrylates crosspolymer',
  'bismuth oxychloride': 'ci 77163',
  'edelweiss callus culture extract': 'leontopodium alpinum callus culture extract',
  'pigment red 101': 'ci 77491',
  'pigment white 21': 'ci 77120',
  'goji oil': 'lycium barbarum seed oil',
  'aqua water': 'aqua',
  'hydrolyzed com protein': 'hydrolyzed corn protein',
  'glyceryl stereate': 'glyceryl stearate',
  'silicon dioxide': 'silica',
  'dioxyde de silicium': 'silica',
  'acide benzoïque': 'benzoic acid',
  'hydroxyde de sodium': 'sodium hydroxide',
  'acide lévulinique': 'levulinic acid',
  'lévulinate de sodium': 'sodium levulinate',
  'benzoate de sodium': 'sodium benzoate',
  'chlorure de sodium': 'sodium chloride',
  'acide lactique': 'lactic acid',
  'gomme de xanthane': 'xanthan gum',
  "gomme d'acacia du sénégal": 'acacia senegal gum',
  'bétaïne de cocamidopropyle': 'cocamidopropyl betaine',
  'esters de cétyle': 'cetyl esters',
  'allantoïne': 'allantoin',
  'alkyl benzoate': 'c12-15 alkyl benzoate',
  'octyl salicylate': 'ethylhexyl salicylate',
  'octylmethoxycinnamate': 'ethylhexyl methoxycinnamate',
  'octyl methoxycinnamate': 'ethylhexyl methoxycinnamate',
  'octyl methyl cinnamate': 'ethylhexyl methoxycinnamate',
  'methoxycinnamate': 'ethylhexyl methoxycinnamate',
  'trolamine': 'triethanolamine',
  'dl-alpha-tocopheryl acetate': 'tocopheryl acetate',
  'vitamin e acetate': 'tocopheryl acetate',
  'vitamin-e acetate': 'tocopheryl acetate',
  'octanohydroxamic acid': 'caprylhydroxamic acid',
  'denatured alcohol': 'alcohol denat.',
  'sd alcohol': 'alcohol denat.',
  'white beeswax': 'cera alba',
  'cera carnauba': 'copernicia cerifera cera',
  'carnauba wax': 'copernicia cerifera cera',
  'paraffin wax': 'paraffin',
  'paraffin liquidium': 'paraffinum liquidum',
  'corn oil': 'zea mays oil',
  'corn germ oil': 'zea mays germ oil',
  'olive oil unsaponifiables': 'olea europaea oil unsaponifiables',
  'geranium oil': 'pelargonium graveolens flower oil',
  'patchouli oil': 'pogostemon cablin leaf oil',
  'lemon oil': 'citrus limon peel oil',
  'eucalyptus oil': 'eucalyptus globulus leaf oil',
  'bergamot oil': 'citrus aurantium bergamia fruit oil',
  'mandarin oil': 'citrus nobilis peel oil',
  'ylang ylang oil': 'cananga odorata flower oil',
  'cedarwood oil': 'cedrus atlantica bark oil',
  'spearmint oil': 'mentha viridis leaf oil',
  'pine oil': 'pinus sylvestris leaf oil',
  'safflower oil': 'carthamus tinctorius seed oil',
  'tea seed oil': 'camellia oleifera seed oil',
  'chamomile oil': 'chamomilla recutita flower oil',
  'macadamia seed oil': 'macadamia ternifolia seed oil',
  'meadowfoam seed oil': 'limnanthes alba seed oil',
  'rapeseed seed oil': 'brassica campestris seed oil',
  'peppermint leaf extract': 'mentha piperita leaf extract',
  'eggplant fruit extract': 'solanum melongena fruit extract',
  'turmeric root extract': 'curcuma longa root extract',
  'ginger root extract': 'zingiber officinale root extract',
  'lemon fruit extract': 'citrus limon fruit extract',
  'lemon extract': 'citrus limon fruit extract',
  'strawberry fruit extract': 'fragaria ananassa fruit extract',
  'sweet almond fruit extract': 'prunus amygdalus dulcis fruit extract',
  'papaya extract': 'carica papaya fruit extract',
  'nettle leaf extract': 'urtica dioica leaf extract',
  'calendula extract': 'calendula officinalis flower extract',
  'calendula water': 'calendula officinalis flower water',
  'chamomile extract': 'chamomilla recutita flower extract',
  'matricaria chamomilla flower extract': 'chamomilla recutita flower extract',
  'seaweed extract': 'algae extract',
  'guarana extract': 'paullinia cupana seed extract',
  'coffee extract': 'coffea arabica seed extract',
  'cocoa extract': 'theobroma cacao extract',
  'hibiscus extract': 'hibiscus sabdariffa flower extract',
  'geranium extract': 'geranium maculatum extract',
  'yoghurt extract': 'yogurt extract',
  'cactus extract': 'opuntia ficus-indica stem extract',
  'yuzu extract': 'citrus junos fruit extract',
  'scutellaria root extract': 'scutellaria baicalensis root extract',
  'onion seed water': 'allium cepa bulb water',
  'lotus flower extract': 'nelumbo nucifera flower extract',
  'acerola cherry extract': 'malpighia punicifolia fruit extract',
  'eucalyptus extract': 'eucalyptus globulus leaf extract',
  'peach leaf extract': 'prunus persica leaf extract',
  'mallow leaf extract': 'malva sylvestris leaf extract',
  'rice starch': 'oryza sativa starch',
  'tapioca': 'tapioca starch',
  'oatmeal powder': 'avena sativa kernel flour',
  'vanilla': 'vanilla planifolia fruit extract',
  'guar gum': 'cyamopsis tetragonoloba gum',
  'soy lecithin': 'lecithin',
  'cellulose microcristallina': 'microcrystalline cellulose',
  'bamboo charcoal': 'charcoal powder',
  'butylhydroxytoluene': 'bht',
  'butylated hydroxy toluene': 'bht',
  'butylated hydroxy anisole': 'bha',
  'trimethylglycine': 'betaine',
  'edta disodium': 'disodium edta',
  'edta-2na': 'disodium edta',
  'na-pca': 'sodium pca',
  'zinc sulfate heptahydrate': 'zinc sulfate',
  'distilled water': 'aqua',
  'aqua deionized': 'aqua',
  'dm water': 'aqua',
  'natural spring water': 'aqua',
  'tetradecanol': 'myristyl alcohol',
  'octadecanol': 'stearyl alcohol',
  'dimethicone copolyol': 'peg-12 dimethicone',
  'cocoamphodiacetate': 'disodium cocoamphodiacetate',
  'sodium olefin sulfonate': 'sodium c14-16 olefin sulfonate',
  'alpha olefine sulphonate': 'sodium c14-16 olefin sulfonate',
  'sodium c14-16 alpha olefin sulfonate': 'sodium c14-16 olefin sulfonate',
  'sodium c12-13 alketh sulfate': 'sodium c12-13 pareth sulfate',
  'sodium cocoamphodiacetate': 'disodium cocoamphodiacetate',
  'sodium cocamphodiacetate': 'disodium cocoamphodiacetate',
  'decyl polyglucose': 'decyl glucoside',
  'lauryl polyglucose': 'lauryl glucoside',
  'hydroxypropyl guar chloride': 'guar hydroxypropyltrimonium chloride',
  'cloruro de guar hidroxipropilo hidroxipropiltrimonio': 'hydroxypropyl guar hydroxypropyltrimonium chloride',
  'policuaternio-10': 'polyquaternium-10',
  'keratina hidrolizada': 'hydrolyzed keratin',
  'fragancia': 'parfum',
  'peg-40 aceite de castor hidrogenado': 'peg-40 hydrogenated castor oil',
  'gliserin': 'glycerin',
  'concentrated glycerin': 'glycerin',
  'sorbitol solution': 'sorbitol',
  'brilliant blue fcf': 'ci 42090',
  'iron oxide red 3017': 'ci 77491',
  'hexyl cinnamic aldehyde': 'hexyl cinnamal',
  'terephthalylidene dicamphor acid': 'terephthalylidene dicamphor sulfonic acid',
  'benzimidazole sulfonic acid': 'phenylbenzimidazole sulfonic acid',
  'methoxycrylene': 'ethylhexyl methoxycrylene',
  'polycrylene': 'polyester-8',
  'ethyl ascorbyl ether': '3-o-ethyl ascorbic acid',
  'ethyl ascorbic acid': '3-o-ethyl ascorbic acid',
  '3-0 ethyl ascorbic acid': '3-o-ethyl ascorbic acid',
  'ascorbyl tetrahexyldecanoate': 'tetrahexyldecyl ascorbate',
  'tetraethylhexanoylascorbate': 'ascorbyl tetraisopalmitate',
  'calcium ascorbate dihydrate': 'calcium ascorbate',
  'ceramide iii': 'ceramide np',
  'hyaluronic acid crosspolymer': 'sodium hyaluronate crosspolymer',
  '4-hydroxyacetophenone': 'hydroxyacetophenone',
  'n-hydroxysucinimide': 'hydroxysuccinimide',
  'butane-isobutane-propane': 'butane',
  'glyceryl mono stearate': 'glyceryl stearate',
  'cetyl stearyl alcohol': 'cetearyl alcohol',
  'sunflower-oil mono-/di': 'helianthus annuus seed oil glycerides',
  'polyoxyl 40 stearate': 'peg-40 stearate',
  'neohesperidin dihydrochalone': 'neohesperidin dihydrochalcone',
  'sodium steroyl glutamate': 'sodium stearoyl glutamate',
  'quaternum-15': 'quaternium-15',
  'sacharin': 'saccharin',
  'uriage thermal spring water': 'aqua',
  'eau thermal avène': 'avene thermal spring water',



  'natriumcetearylsulfat': 'sodium cetearyl sulfate',
  'jojobaöl': 'simmondsia chinensis seed oil',
  'propanelol': 'propanediol',
  'methypropanediol': 'methylpropanediol',
  'methyl propylene glycol': 'methylpropanediol',
  'potassium hydroxide solution': 'potassium hydroxide',
  'k-hydroxide': 'potassium hydroxide',
  'hydrolyzed vegetable keratin': 'hydrolyzed vegetable protein',
  'hydrolyzed hyaluronic': 'hydrolyzed hyaluronic acid',
  'emblica officinalis oil': 'phyllanthus emblica fruit oil',
  'resorcinol and phenylenediamines': 'resorcinol',
  '1.10-decanedioi': 'sebacic acid',
  'dicaprycyl carbonate': 'dicaprylyl carbonate',
  'stearamidopropyl dimethilamine': 'stearamidopropyl dimethylamine',
  'tale': 'talc',
  'slica': 'silica',
  'silia': 'silica',
  'llite': 'illite',
  'lilite': 'illite',
  'sodium jojobate': 'simmondsia chinensis seed oil',
  'potassium jojoba': 'simmondsia chinensis seed oil',
  'lievito extract': 'faex extract',
  'brassica campestris oil': 'brassica campestris seed oil',
  'opuntia ficus extract': 'opuntia ficus-indica fruit extract',
  'carota sativa seed oil': 'daucus carota sativa seed oil',
  'lavandula officinalis flower water': 'lavandula angustifolia flower water',
  'famesol': 'farnesol',
  'petrolatum usp': 'petrolatum',
  'white petrolatum': 'petrolatum',
  'vaseline': 'petrolatum',
  'zinc pyrithione usp': 'zinc pyrithione',
  'para phenylenediamine': 'p-phenylenediamine',
  'hair colorant: para phenylenediamine': 'p-phenylenediamine',
  'toluene-2,5-diam': 'toluene-2,5-diamine',
  'vinyl pyrrolidone': 'pvp',
  'dimbazole': 'climbazole',
  'chloropensin': 'chlorphenesin',
  'cocamide mpa': 'cocamide mipa',
  'sodium ben2date': 'sodium benzoate',
  'hydrolyzed hyaluronate': 'hydrolyzed sodium hyaluronate',
  'gucose': 'glucose',
  'arfum': 'parfum',
  'yaluronic acid': 'hyaluronic acid',
  'betain': 'betaine',
  'omithine': 'ornithine',
  'bees wax': 'cera alba',
  'shea oil': 'butyrospermum parkii oil',
  'vitis vinifera extract': 'vitis vinifera fruit extract',
  'n-bis -p-phenylenediamine sulfate': 'n,n-bis(2-hydroxyethyl)-p-phenylenediamine sulfate',
};

/** Слова, которые сами по себе ингредиентом не бывают: хвосты разорванных имён. */
const FRAGMENT_WORDS = new Set(
  (
    'acid acids acetate acrylate acrylates alcohol alkyl butter butyl caprylyl cera chloride copolymer coco ' +
    'glucosides methosulfate isethionate phosphate hydroxyethyl carboxylic tetramethyl hydrolyzed hydrogenated caprylate ' +
    'cetyl crosspolymer dicaprylate disodium distearate ether ethylhexyl ester esters extract flower fruit gel ' +
    'glucoside glycerides glycol gum hydroxide juice kernel leaf lauryl liquidum methyl milk oil oleate palmitate ' +
    'polyglyceryl polymer potassium powder propyl protein root salt sea seed sodium stearate stearyl starch sugar ' +
    'sulfate tetrasodium triglyceride water wax hydroxypropyl hexanoate laurate'
  ).split(' '),
);

/** «Chamomilla Recutita, Flower Extract»: часть растения осталась без самого растения. */
const PLANT_PART =
  /^(?:natural |organic )?(?:leaf|flower|fruit|seed|root|bark|peel|kernel|sprout|stem)(?:\s?\/\s?\w+)? (?:extract|oil|water|juice|powder|butter)$/i;

const NOISE =
  /(?:\bf\.?\s?i\.?\s?l\b|\bcode\b|\bwww\b|https?:|\.com\b|\.fr\b|\bmade in\b|fabriqu|distribu|manufactur|\bavoid\b|\bevit|\bkeep out\b|mode d.?emploi|\bappl(?:y|iqu|ic)|produced|organic|agricultur|biologi|natur(?:al|el|ally|elle)\b.*(?:origin|oil|huile|ess)|origin|essential oils?|huiles? essentiel|questions|comments|haltbar|charge\b|certifi|please|brand|ingredient list|ingredients?\b|ingr[eé]dients?|trademark|\blot\b|\bexp\b|\bpH\b|tested|test[eé]|dermatolog|unreadable|\bs\.?r\.?l\b|gmbh|\bltd\b|\binc\b|paris\b|france|italia|italy|germany|\bn[°o]\s?\d|\bbi \d+|sans paraben|without|\bfree\b|\btotal\b|\d{1,2}[/.]20\d{2}|\d{6,}|fair ?trade|[a-z]\d{5,}|used?\b|color added|couleur)/i;

/** Похоже на химию или растение: такое слово выбрасывать нельзя. */
const CHEMICAL_LOOK =
  /(?:ate|ide|ine|[aeiouy]l|eth|oil|acid|oxid|gluc|cone|gum|wax|butter|protein|ium|ceram|vitamin|extra[ic]t|water|powder|starch|glyc|sulf|poly|\bpe?g\b|\bci\b)(?![a-z])|(?:hydro|methyl|ethyl|propyl|butyl|stear|phen|benz|sodium|citr)/i;

/** Отдушка названа, а не отрицается: «fragrance (IFRA certified)», но не «fragrance free». */
const SCENTED = /(?:^|[^a-z])(?:parfum|fragrance|perfume)(?![a-zé])(?![- ]?free)/i;
const UNSCENTED =
  /(?:fragrance|parfum|perfume)[- ]?free|(?:sans|without|avoid|no|non|ohne|free of|senza|sin|(?:component|constituent|composant)s? (?:of|de|du)(?: natural)?)\s+(?:added\s+)?(?:parfum|fragrance|perfume)/i;

/** «FD&C Yellow No. 5», «D&C Red 33», «Ext. D&C Violet No.2 Lake». */
const US_COLOUR =
  /^(?:(?:fd|f\.?d|d|ext\.?\s*d?)\s*&?\s*c\.?\s*|ext\.?\s*)?(red|yellow|blue|green|orange|violet)\s*(?:no\.?|#|n°)?\s*(\d{1,2})(?:\s*(?:al\s*)?lake)?$/;

/** «Yellow 5 (CI 19140)», «CI19140/Yellow 5», «Cl 77891», «c177492» → «ci 19140». */
function colourIndex(token: string): string[] {
  const text = token.toLowerCase();
  const us = squeeze(text).match(US_COLOUR);
  const named = us && LABEL_ALIASES[`${/^ext/.test(text) ? 'ext. ' : ''}${us[1]} ${us[2]}`];
  if (named) return [named];
  const codes = [
    ...text.matchAll(/\bc[il1|]\s*[.:#-]?\s*((?:1[0-9]|2[0-9]|4[0-9]|5[0-9]|6[0-9]|7[0-9])[\s-]?\d{3})(?!\d)/g),
  ].map((m) => `ci ${m[1].replace(/\D/g, '')}`);
  return [...new Set(codes)];
}

function tidy(raw: string): string {
  return raw
    .replace(/&(?:quot|#39|apos);?/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/[_•]+/g, (m) => (m.includes('•') ? ',' : ' '))
    .replace(/[\u2070-\u209f\u00b9\u00b2\u00b3°†‡®™+]+/g, ' ')
    .replace(/[\\⁄∕]/g, '/')
    .replace(/[‐‑‒–—−]/g, '-')
    // «Potassium Sorbate [C3794A», «(F.I.L. C52798/3)»: код партии сразу после имени.
    .replace(/\[\s*[a-z]?\d{3,}[^\],;]*\]?/gi, ' ')
    .replace(/\(?\s*(?:code\s*)?f\s?\.?\s?i\s?\.?\s?l\b[^,;)]*\)?/gi, ' ')
    // «Squalane.Sodium Lauroyl Sarcosinate»: точка вместо запятой.
    .replace(/([a-z]{4,})\.(?=[A-Z][a-z]{3,})/g, '$1, ')
    .replace(/\r\n?/g, '\n');
}

function squeeze(s: string): string {
  return s
    .replace(/\s+/g, ' ')
    .replace(/^[\s.:;,/*'"(){}[\]-]+|[\s.:;,/*'"({[\]}-]+$/g, '')
    .trim();
}

export class LabelResolver {
  private readonly frequent: string[];
  private readonly buckets = new Map<string, string[]>();
  private readonly fuzzyCache = new Map<string, string | null>();
  /** «carica papaya» → имена этого растения, частые в каталоге впереди. */
  private readonly plants = new Map<string, string[]>();

  constructor(
    private readonly index: Map<string, string>,
    /** Имена, которые уже есть в каталоге: только среди них ищется опечатка. */
    knownInCatalog: Iterable<string>,
    /** Прочитанные глазами опечатки: «как на фото» → имена (data/label-fixes.json). */
    private readonly fixes: Record<string, string[]> = {},
  ) {
    this.frequent = [...new Set(knownInCatalog)].filter((n) => n.length >= 6);
    const order = new Map(this.frequent.map((name, i) => [name, i]));
    for (const name of new Set(index.values())) {
      if (name.startsWith('(')) continue;
      const words = name.replace(/\([^)]*\)\s*/g, '').split(' ');
      if (words.length < 3) continue;
      const key = `${words[0]} ${words[1]}`;
      this.plants.set(key, [...(this.plants.get(key) ?? []), name]);
    }
    for (const list of this.plants.values()) {
      list.sort((a, b) => (order.get(a) ?? 1e6) - (order.get(b) ?? 1e6) || a.length - b.length);
    }
    for (const name of this.frequent) {
      const key = this.digits(name);
      const bucket = this.buckets.get(key) ?? [];
      bucket.push(name);
      this.buckets.set(key, bucket);
    }
  }

  private digits(s: string): string {
    return (s.match(/\d+/g) ?? []).join(',');
  }

  /** Точное имя: справочник, затем известные написания, затем безопасные перестановки. */
  exact(raw: string): string | null {
    const direct = (s: string): string | null => {
      const alias = LABEL_ALIASES[s];
      if (alias) return this.index.get(alias) ?? alias;
      const name = this.index.get(s) ?? this.index.get(s.replace(/-/g, ' ')) ?? null;
      // «Leaf extract» без растения совпадает с «(сорок растений) leaf extract» из CosIng.
      return name?.startsWith('(') && !raw.trim().startsWith('(') ? null : name;
    };
    const token = squeeze(raw.toLowerCase());
    if (token.length < 3) return null;
    const normal = normalizeIngredientName(token);
    const tries = [token, normal];
    const plain = normal
      .replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    tries.push(
      plain,
      // «phenylbenzimi - dazole», «coco - glucoside»: перенос строки внутри имени.
      plain.replace(/\s*-\s*/g, '-'),
      plain.replace(/\s*-\s*/g, ''),
      plain.replace(/\s+/g, '-'),
      plain.replace(/\./g, ','),
      plain.replace(/\bhydrolysed\b/g, 'hydrolyzed'),
      plain.replace(/sulph/g, 'sulf'),
      plain.replace(/aluminium/g, 'aluminum'),
      plain.replace(/\bhci\b/g, 'hcl'),
      plain.replace(/hydroxyde\b/g, 'hydroxide'),
      plain.normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
      plain.replace(/^(?:organic|natural|pure|certified|raw|active:?|bio)\s+/, ''),
      plain.replace(/^(?:dl?|l|e|d-alpha)[- ]/, ''),
      plain.replace(/\b(?:hydrochloride|hci)\b/, 'hcl'),
      plain.replace(/ paraben$/, 'paraben'),
      plain.replace(/s$/, ''),
    );
    for (const t of tries) {
      const hit = direct(t);
      if (hit) return hit;
    }
    return null;
  }

  /**
   * «Carica Papaya Extract»: до уточнения части растения INCI писали так. Берём
   * самое частое имя того же растения в той же форме (экстракт, масло, вода).
   */
  plant(raw: string): string | null {
    const words = normalizeIngredientName(squeeze(raw.toLowerCase())).split(' ');
    const form = words[words.length - 1].replace(/s$/, '');
    if (words.length < 2 || words.length > 6) return null;
    if (!/^(?:extract|oil|water|butter|powder|juice|protein|starch|wax|milk|gum)$/.test(form)) {
      return null;
    }
    const list = this.plants.get(`${words[0]} ${words[1]}`);
    return list?.find((name) => name.split(' ').pop() === form) ?? null;
  }

  /** Опечатка: ровно одно имя каталога на расстоянии одной-двух букв. */
  fuzzy(raw: string): string | null {
    const token = squeeze(raw.toLowerCase());
    if (token.length < 7 || token.split(' ').length > 6) return null;
    if (this.fuzzyCache.has(token)) return this.fuzzyCache.get(token)!;
    const limit = token.length >= 22 ? 3 : token.length >= 12 ? 2 : 1;
    let best: string | null = null;
    let bestDistance = limit + 1;
    let tie = false;
    for (const name of this.buckets.get(this.digits(token)) ?? []) {
      if (Math.abs(name.length - token.length) > limit) continue;
      const d = distance(token, name, Math.min(bestDistance, limit));
      if (d < bestDistance) {
        best = name;
        bestDistance = d;
        tie = false;
      } else if (d === bestDistance && best !== null && name !== best) tie = true;
    }
    const answer = best !== null && !tie && safeTypo(token, best) ? best : null;
    this.fuzzyCache.set(token, answer);
    return answer;
  }

  /** «phenoxyethanol ethylhexylglycerin»: запятую потеряли, обе половины известны. */
  private glued(raw: string, typos = false): string[] | null {
    const words = squeeze(raw.toLowerCase())
      .replace(/\((?:and|et|und|y|&)\)/g, ' ')
      .replace(/\s(?:and\/or|and|or|et|und|y|&)\s/g, ' ')
      .replace(/\s\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ')
      .split(' ')
      .filter(Boolean);
    if (words.length < 2 || words.length > 40) return null;
    const best: Array<string[] | null> = Array(words.length + 1).fill(null);
    best[0] = [];
    for (let end = 1; end <= words.length; end++) {
      for (let start = Math.max(0, end - 9); start < end; start++) {
        const before = best[start];
        if (!before) continue;
        const piece = words.slice(start, end).join(' ');
        if (FRAGMENT_WORDS.has(piece) && !(piece === 'water' && start === 0)) continue;
        const name = this.exact(piece) ?? (typos ? (this.fuzzy(piece) ?? this.plant(piece)) : null);
        if (!name) continue;
        const now = best[end];
        if (!now || before.length + 1 < now.length) best[end] = [...before, name];
      }
    }
    return best[words.length];
  }

  /** Один кусок этикетки → имена, шум или честное «не знаю». */
  token(raw: string, depth = 0): { names: string[]; noise?: boolean } | null {
    const text = squeeze(raw);
    if (!text || /^[\d\s.,%-]+$/.test(text)) return { names: [], noise: true };

    // «Fragrance free», «sans parfum»: отдушки как раз нет.
    if (UNSCENTED.test(text) && text.length < 40) return { names: [], noise: true };

    const fixed = this.fixes[text.toLowerCase()];
    if (fixed) return { names: fixed.map((n) => this.index.get(n) ?? n), noise: fixed.length === 0 };

    const whole = this.exact(text);
    if (whole) return { names: [whole] };

    // Обрывок имени («chloride», «glucoside»): основное слово уже записано соседом.
    if (FRAGMENT_WORDS.has(text.toLowerCase()) || PLANT_PART.test(text) || text.length < 4) {
      return /^qua$/i.test(text) ? { names: ['aqua'] } : { names: [], noise: true };
    }
    if (/^[a-z]?\d{1,4}[a-z]?\)?$/i.test(text)) return { names: [], noise: true };

    // Номер, которого нет в реестре, это опечатка: «CI 47605» вместо «CI 47005».
    const colours = colourIndex(text).flatMap((code) => this.index.get(LABEL_ALIASES[code] ?? code) ?? []);
    if (colours.length > 0) {
      const rest = text
        .replace(/\(?\bc[il1|]\s*[.:#-]?\s*\d{2}[\s-]?\d{3}\)?/gi, '')
        .replace(/[()]/g, ' ');
      const known = this.exact(rest);
      const colourNames = colours.map((c) => this.index.get(c) ?? c);
      // «Titanium Dioxide (CI 77891)» — одно вещество, а не два.
      return { names: known && !colourNames.includes(known) ? [known] : colourNames };
    }

    if (depth < 3) {
      // «Ingrédients: aqua», «Shampooing : Aqua», «Active: Avobenzone».
      if (text.includes(':')) {
        const tail = this.token(text.slice(text.lastIndexOf(':') + 1), depth + 1);
        if (tail && tail.names.length > 0) return tail;
      }
      // «Parfum. Code FIL C180572/1», «Titanium Dioxide. Zinc Oxide».
      const sentences = text.split(/\s*\.\s+|\.\s*\.|\.$/).filter((s) => squeeze(s).length > 1);
      if (sentences.length > 1) {
        const parts = sentences.map((s) => this.token(s, depth + 1));
        if (parts.every(Boolean)) {
          const names = parts.flatMap((p) => p!.names);
          return { names, noise: names.length === 0 };
        }
        const first = parts[0];
        if (first && first.names.length > 0 && sentences.slice(1).join(' ').length > 40) return first;
      }
      // «Aqua/Water/Eau», «Cera Alba/Beeswax»: половины называют одно и то же,
      // поэтому из нескольких имён остаётся первое — но не для перечислений.
      if (text.includes('/')) {
        const halves = text.split('/').map(squeeze).filter(Boolean);
        const named = halves.map((h) => this.exact(h) ?? this.fuzzy(h));
        const found = [...new Set(named.filter((n): n is string => n !== null))];
        if (found.length > 0) {
          const list = halves.length >= 4 && found.length >= 3;
          return { names: list ? found : [found[0]] };
        }
      }
    }

    const glued = this.glued(text);
    if (glued) return { names: glued };

    const bare = normalizeIngredientName(text);
    const typo =
      this.fuzzy(text) ??
      this.fuzzy(bare) ??
      this.fuzzy(bare.replace(/\s*-\s*/g, '')) ??
      this.plant(text);
    if (typo) return { names: [typo] };
    // «Simmondsia Chinensis (Jojoba Oil)», «Castor (Ricinus Communis) Seed Oil».
    const inside = text.match(/^([^()]+)\(([^()]{4,60})\)?\s*([^()]*)$/);
    if (inside) {
      const name =
        this.exact(inside[2]) ??
        this.exact(`${inside[2]} ${inside[3]}`) ??
        this.plant(`${inside[1]} ${inside[2].split(' ').pop()}`) ??
        this.exact(inside[1]) ??
        this.fuzzy(inside[1]);
      if (name) return { names: [name] };
    }
    // «Herbal Complex B19 (Urtica Urens Leaf Extract, Hedera Helix Leaf Extract)»:
    // состав смеси в скобках и есть ингредиенты.
    const blend = text.match(/^([^()]*)\((.*,.*)$/s);
    if (blend && depth < 3) {
      const parts = splitInci(blend[2].replace(/\)+\s*$/, '')).map((t) => this.token(t, depth + 1));
      const names = parts.flatMap((p) => p?.names ?? []);
      if (names.length >= 2 && parts.every(Boolean)) {
        const title = this.exact(blend[1]);
        return { names: title ? [title, ...names] : names };
      }
    }
    for (const separator of [/\s-\s/, /\s&\s/, /\s*\.\s*/, /\s\/\s/]) {
      const halves = text.split(separator).filter((h) => h.trim().length > 2);
      if (halves.length < 2 || depth >= 3) continue;
      const parts = halves.map((h) => this.exact(h) ?? this.fuzzy(h));
      if (parts.every(Boolean)) return { names: parts as string[] };
    }
    const typos = this.glued(text, true);
    if (typos) return { names: typos };
    // «P glycerin», «Garnier pentaerythrityl …»: к имени прилипло одно чужое слово.
    const around = text.split(' ');
    for (const rest of [around.slice(1), around.slice(0, -1)]) {
      const kept = rest.join(' ');
      const lost = text.length - kept.length;
      if (rest.length === 0 || lost > Math.max(3, kept.length * 0.35)) continue;
      if (FRAGMENT_WORDS.has(kept.toLowerCase())) continue;
      const name = this.exact(kept);
      if (name && (lost <= 3 || rest.length >= 2)) return { names: [name] };
    }

    // «linalool natural component of essential oils», «parfum ingrédient issu de…»
    const words = text.toLowerCase().split(' ');
    if (NOISE.test(text)) {
      for (let n = Math.min(8, words.length - 1); n > 0; n--) {
        const head = words.slice(0, n).join(' ');
        if (FRAGMENT_WORDS.has(head)) continue;
        const name = this.exact(head);
        if (name) return { names: [name] };
      }
    }
    if (NOISE.test(text) || words.length > 9 || text.length > 120) {
      const saved = this.salvage(text, depth);
      if (saved) return { names: saved };
      return this.hidesNames(text) ? null : { names: [], noise: true };
    }
    return null;
  }

  /** «Phthalate-free fragrance», «organic geranium oil»: вещество внутри рекламной приписки. */
  private salvage(text: string, depth: number): string[] | null {
    const list = text.split(/\s*\((?:and|et|und)\)\s*|\s&\s/i).filter((part) => part.trim().length > 2);
    if (list.length > 1 && depth < 3) {
      const parts = list.map((part) => this.token(part, depth + 1));
      const names = parts.flatMap((part) => part?.names ?? []);
      if (names.length > 0 && parts.every(Boolean)) return names;
    }
    const plain = text
      .replace(/[*^]+/g, ' ')
      .replace(/\([^()]*(?:ifra|\d{3})[^()]*\)?/gi, ' ')
      .replace(/[\d/.#-]{5,}/g, ' ')
      .replace(
        /\b(?:certified|organic|natural|plant[- ](?:derived|based)|(?:phthalate|paraben|allergen|photos)[- ]free|refined|pure|vegan|cold press(?:ed)?)\b/gi,
        ' ',
      )
      .replace(/\bessential oil\b/i, 'oil');
    const clean = squeeze(plain.replace(/\s-\s*$/, ''));
    const name = clean.length > 3 && (this.exact(clean) ?? this.plant(clean));
    if (name) return [name];
    const glued = clean.length > 3 ? this.glued(clean) : null;
    if (glued && glued.length > 0) return glued;
    return SCENTED.test(text) && !UNSCENTED.test(text) ? ['parfum'] : null;
  }

  /** В куске текста узнаются вещества, но прочесть его целиком не вышло: это не шум. */
  private hidesNames(text: string): boolean {
    if (/\b(?:sans|free|without|no|non|ohne|senza|sin)\b|\b0\s?%/i.test(text)) return false;
    // Короткое «organic wild plum oil»: имени не знаем, но это точно не приписка.
    if (text.length <= 45 && /\b(?:oil|extract|butter|wax|acid)\W*$/i.test(text)) return true;
    const words = squeeze(text.toLowerCase()).split(/[\s,;]+/);
    let found = 0;
    for (let start = 0; start < words.length; start++) {
      for (let size = Math.min(5, words.length - start); size > 0; size--) {
        const piece = words.slice(start, start + size).join(' ');
        if (piece.length < 7 || FRAGMENT_WORDS.has(piece) || !this.exact(piece)) continue;
        found++;
        start += size - 1;
        break;
      }
    }
    return found >= (text.length <= 70 ? 1 : 3);
  }

  resolve(label: string): LabelResult {
    const out: LabelResult = { names: [], unresolved: [], noise: [] };
    const seen = new Set<string>();
    const push = (name: string) => {
      if (seen.has(name)) return;
      seen.add(name);
      out.names.push(name);
    };
    const tokens = splitInci(stripInciHeader(tidy(label)));
    const pending: Array<{ text: string; at: number }> = [];
    let first = tokens.length;
    let last = -1;
    for (let i = 0; i < tokens.length; i++) {
      const raw = tokens[i];
      if (squeeze(raw).length < 2) continue;
      const hit = this.token(raw);
      if (hit) {
        hit.names.forEach(push);
        if (hit.noise) out.noise.push(raw);
        if (hit.names.length > 0) {
          first = Math.min(first, i);
          last = i;
        }
        continue;
      }
      // Имя разорвано запятой или точкой: «Hydroxypropyl, Guar…» — склеиваем с соседом.
      const next = tokens[i + 1];
      if (next) {
        const joined = this.exact(`${raw} ${next}`) ?? this.exact(`${squeeze(raw)}${squeeze(next)}`);
        if (joined) {
          push(joined);
          first = Math.min(first, i);
          last = i + 1;
          i++;
          continue;
        }
      }
      pending.push({ text: squeeze(raw), at: i });
    }
    // Адрес и реклама стоят до первого ингредиента или после последнего. Внутри
    // списка незнакомое слово остаётся незнакомым: это может быть ингредиент.
    for (const { text, at } of pending) {
      const outside = at < first || at > last;
      if (outside && !CHEMICAL_LOOK.test(text)) out.noise.push(text);
      else out.unresolved.push(text);
    }
    return out;
  }
}

/** Цифры и «смысловые» приставки менять нельзя: это уже другое вещество. */
function safeTypo(typed: string, name: string): boolean {
  if (typed[0] !== name[0] && distance(typed.slice(1), name.slice(1), 1) > 0) return false;
  const PAIRS: Array<[RegExp, RegExp]> = [
    [/methyl/, /ethyl/],
    [/stear/, /ster/],
    [/retinol/, /retinal/],
    [/laur/, /lact/],
    [/sulfate/, /sulfite/],
    [/capryl/, /capr(?!yl)/],
    [/propyl/, /butyl/],
  ];
  return !PAIRS.some(
    ([a, b]) =>
      (a.test(typed) !== a.test(name) && b.test(typed) !== b.test(name)) ||
      (/^(?:m)?ethyl/.test(typed) && typed.startsWith('m') !== name.startsWith('m')),
  );
}

/** Расстояние Левенштейна с ранним выходом; соседняя перестановка стоит одну правку. */
export function distance(a: string, b: string, max: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d = Math.min(d, before[j - 2] + 1);
      }
      row.push(d);
      if (d < low) low = d;
    }
    if (low > max) return max + 1;
    before = prev;
    prev = row;
  }
  return prev[b.length];
}
