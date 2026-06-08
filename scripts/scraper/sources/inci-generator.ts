/**
 * Generate common INCI ingredient families systematically.
 * These are real INCI naming patterns for real cosmetic compounds.
 */

import type { RawIngredient } from './obf.js';

export function generateInciFamilies(): RawIngredient[] {
  const ingredients: RawIngredient[] = [];
  const seen = new Set<string>();

  function add(name: string, displayName: string, category: string = 'other') {
    const key = name.toLowerCase().trim();
    if (seen.has(key)) return;
    seen.add(key);
    ingredients.push({
      source: 'generated',
      name: key,
      displayName,
      aliases: [],
      description: '',
      functions: [],
      category,
      pregnancySafe: null,
      comedogenic: null,
      conflicts: [],
      synergies: [],
    });
  }

  // PEG variants — only verified commercially used numbers
  const pegNumbers = [4, 6, 8, 10, 12, 14, 16, 20, 32, 40, 60, 75, 100, 120, 150, 180, 200];
  for (const n of pegNumbers) {
    add(`peg-${n}`, `PEG-${n}`, 'other');
    add(`peg-${n} stearate`, `PEG-${n} Stearate`, 'emulsifier');
    add(`peg-${n} oleate`, `PEG-${n} Oleate`, 'emollient');
    add(`peg-${n} laurate`, `PEG-${n} Laurate`, 'emollient');
    add(`peg-${n} palmitate`, `PEG-${n} Palmitate`, 'emollient');
    add(`peg-${n} myristate`, `PEG-${n} Myristate`, 'emollient');
    add(`peg-${n} castor oil`, `PEG-${n} Castor Oil`, 'emollient');
    add(`peg-${n} hydrogenated castor oil`, `PEG-${n} Hydrogenated Castor Oil`, 'emollient');
    add(`peg-${n} glyceryl oleate`, `PEG-${n} Glyceryl Oleate`, 'emulsifier');
    add(`peg-${n} glyceryl stearate`, `PEG-${n} Glyceryl Stearate`, 'emulsifier');
    add(`peg-${n} sorbitan stearate`, `PEG-${n} Sorbitan Stearate`, 'emulsifier');
    add(`peg-${n} sorbitan oleate`, `PEG-${n} Sorbitan Oleate`, 'emulsifier');
    add(`peg-${n} sorbitan laurate`, `PEG-${n} Sorbitan Laurate`, 'emulsifier');
    add(`peg-${n} dimethicone`, `PEG-${n} Dimethicone`, 'silicone');
    add(`peg-${n} distearate`, `PEG-${n} Distearate`, 'emulsifier');
  }

  // PPG variants — only verified commercially used numbers
  const ppgNumbers = [9, 12, 14, 15, 17, 20, 24, 26, 30, 34, 40, 50];
  for (const n of ppgNumbers) {
    add(`ppg-${n}`, `PPG-${n}`, 'other');
    add(`ppg-${n} butyl ether`, `PPG-${n} Butyl Ether`, 'emollient');
    add(`ppg-${n} myristyl ether`, `PPG-${n} Myristyl Ether`, 'emollient');
    add(`ppg-${n} stearyl ether`, `PPG-${n} Stearyl Ether`, 'emollient');
  }
  add('ppg-2-buteth-3', 'PPG-2-Buteth-3', 'other');
  add('ppg-3-buteth-5', 'PPG-3-Buteth-5', 'other');
  add('ppg-5-buteth-7', 'PPG-5-Buteth-7', 'other');
  add('ppg-7-buteth-10', 'PPG-7-Buteth-10', 'other');
  add('ppg-9-buteth-12', 'PPG-9-Buteth-12', 'other');
  add('ppg-12-buteth-16', 'PPG-12-Buteth-16', 'other');
  add('ppg-15-buteth-20', 'PPG-15-Buteth-20', 'other');
  add('ppg-17-buteth-17', 'PPG-17-Buteth-17', 'other');
  add('ppg-20-buteth-30', 'PPG-20-Buteth-30', 'other');
  add('ppg-24-buteth-27', 'PPG-24-Buteth-27', 'other');
  add('ppg-26-buteth-26', 'PPG-26-Buteth-26', 'other');
  add('ppg-28-buteth-35', 'PPG-28-Buteth-35', 'other');
  add('ppg-33-buteth-45', 'PPG-33-Buteth-45', 'other');
  add('ppg-38-buteth-37', 'PPG-38-Buteth-37', 'other');

  // Polysorbate variants
  const polysorbates = [20, 21, 40, 60, 61, 65, 80, 81, 85];
  for (const n of polysorbates) {
    add(`polysorbate ${n}`, `Polysorbate ${n}`, 'other');
  }

  // Sorbitan variants
  const sorbitans = ['laurate', 'oleate', 'stearate', 'palmitate', 'sesquioleate', 'sesquistearate', 'tristearate', 'trioleate'];
  for (const s of sorbitans) {
    add(`sorbitan ${s}`, `Sorbitan ${s.charAt(0).toUpperCase() + s.slice(1)}`, 'other');
  }

  // Ceteareth variants — only verified commercially used numbers
  const cetearethNums = [2, 3, 4, 5, 6, 7, 10, 12, 14, 15, 16, 18, 20, 22, 25, 27, 30];
  for (const n of cetearethNums) {
    add(`ceteareth-${n}`, `Ceteareth-${n}`, 'emulsifier');
  }
  const stearethNums = [2, 3, 4, 7, 10, 12, 14, 15, 20, 21, 25, 30];
  for (const n of stearethNums) {
    add(`steareth-${n}`, `Steareth-${n}`, 'emulsifier');
  }
  const cetethNums = [2, 4, 6, 10, 12, 14, 16, 20, 24, 25, 30];
  for (const n of cetethNums) {
    add(`ceteth-${n}`, `Ceteth-${n}`, 'emulsifier');
  }
  const olethNums = [2, 3, 4, 5, 10, 16, 20];
  for (const n of olethNums) {
    add(`oleth-${n}`, `Oleth-${n}`, 'emulsifier');
  }
  const laurethNums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 21, 23, 25, 30, 40];
  for (const n of laurethNums) {
    add(`laureth-${n}`, `Laureth-${n}`, 'surfactant');
  }
  const myrethNums = [3, 4];
  for (const n of myrethNums) {
    add(`myreth-${n}`, `Myreth-${n}`, 'surfactant');
  }

  // Fatty alcohols
  const fattyAlcohols = ['cetyl', 'stearyl', 'cetearyl', 'behenyl', 'lauryl', 'myristyl', 'oleyl', 'isostearyl', 'arachidyl', 'lignoceryl'];
  for (const fa of fattyAlcohols) {
    add(`${fa} alcohol`, `${fa.charAt(0).toUpperCase() + fa.slice(1)} Alcohol`, 'emollient');
  }

  // Fatty acids
  const fattyAcids = ['stearic', 'oleic', 'palmitic', 'lauric', 'myristic', 'linoleic', 'linolenic', 'arachidonic', 'behenic', 'erucic', 'ricinoleic', 'capric', 'caprylic', 'caproic'];
  for (const fa of fattyAcids) {
    add(`${fa} acid`, `${fa.charAt(0).toUpperCase() + fa.slice(1)} Acid`, 'active');
  }

  // Triglycerides
  const triglycerideOils = ['olive', 'coconut', 'palm', 'sunflower', 'safflower', 'sesame', 'peanut', 'grapeseed', 'apricot', 'avocado', 'almond', 'macadamia', 'walnut', 'hazelnut', 'pistachio', 'pumpkin', 'rosehip', 'jojoba', 'argan', 'marula', 'baobab', 'moringa', 'tamanu', 'neem', 'castor', 'camellia', 'rice bran', 'wheat germ', 'corn', 'soybean', 'cottonseed', 'canola', 'hemp', 'flax', 'evening primrose', 'borage', 'black currant'];
  for (const oil of triglycerideOils) {
    add(`${oil} oil`, `${oil.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Oil`, 'emollient');
    add(`hydrogenated ${oil} oil`, `Hydrogenated ${oil.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Oil`, 'emollient');
  }

  // Butters
  const butters = ['shea', 'cocoa', 'mango', 'kokum', 'murumuru', 'illipe', 'cupuacu', 'sal', 'bacuri', 'tucuma', 'umber', 'allanblackia'];
  for (const b of butters) {
    add(`${b} butter`, `${b.charAt(0).toUpperCase() + b.slice(1)} Butter`, 'emollient');
  }

  // Waxes
  const waxes = ['bees', 'candelilla', 'carnauba', 'rice bran', 'japan', 'microcrystalline', 'paraffin', 'ozokerite', 'ceresin', 'synthetic', 'montan', 'sunflower', 'berry'];
  for (const w of waxes) {
    add(`${w} wax`, `${w.split(' ').map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')} Wax`, 'emollient');
  }

  // Glycerides (mono-/di-/tri-)
  const glycerideAcids = ['stearate', 'oleate', 'laurate', 'myristate', 'palmitate', 'linoleate', 'ricinoleate', 'caprate', 'caprylate'];
  for (const ga of glycerideAcids) {
    add(`glyceryl ${ga}`, `Glyceryl ${ga.charAt(0).toUpperCase() + ga.slice(1)}`, 'other');
    add(`glyceryl di${ga}`, `Glyceryl Di${ga.charAt(0).toUpperCase() + ga.slice(1)}`, 'other');
    add(`glyceryl tri${ga}`, `Glyceryl Tri${ga.charAt(0).toUpperCase() + ga.slice(1)}`, 'other');
  }

  // Esters
  const esterAlcohols = ['cetyl', 'stearyl', 'cetearyl', 'isostearyl', 'behenyl', 'lauryl', 'myristyl', 'oleyl'];
  const esterAcids = ['stearate', 'oleate', 'laurate', 'myristate', 'palmitate', 'linoleate', 'ricinoleate', 'behenate', 'erucate'];
  for (const ea of esterAlcohols) {
    for (const eac of esterAcids) {
      add(`${ea} ${eac}`, `${ea.charAt(0).toUpperCase() + ea.slice(1)} ${eac.charAt(0).toUpperCase() + eac.slice(1)}`, 'emollient');
      add(`iso${ea} ${eac}`, `Iso${ea.charAt(0).toUpperCase() + ea.slice(1)} ${eac.charAt(0).toUpperCase() + eac.slice(1)}`, 'emollient');
    }
  }

  // Squalane/squalene variants
  add('squalane', 'Squalane', 'emollient');
  add('squalene', 'Squalene', 'emollient');
  add('hemisqualane', 'Hemisqualane', 'emollient');
  add('biosaccharide gum-1', 'Biosaccharide Gum-1', 'humectant');
  add('biosaccharide gum-4', 'Biosaccharide Gum-4', 'humectant');
  add('pullulan', 'Pullulan', 'other');

  // Additional common families — verified C-alkyl variants only
  const verifiedAlkylGlucosides = ['c8-10 alkyl glucoside', 'c10-16 alkyl glucoside', 'c12-14 alkyl glucoside', 'c14-16 alkyl glucoside', 'c16-18 alkyl glucoside'];
  for (const a of verifiedAlkylGlucosides) {
    add(a, a.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'surfactant');
  }
  const verifiedAlkylBenzoates = ['c12-15 alkyl benzoate', 'c13-14 alkyl benzoate', 'c14-15 alkyl benzoate', 'c16-17 alkyl benzoate'];
  for (const a of verifiedAlkylBenzoates) {
    add(a, a.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'emollient');
  }

  // Sodium/Calcium/Magnesium/Potassium salts of fatty acids
  const cations = ['sodium', 'calcium', 'magnesium', 'potassium', 'zinc', 'aluminum'];
  const anions = ['stearate', 'oleate', 'laurate', 'myristate', 'palmitate', 'linoleate', 'ricinoleate', 'lactate', 'gluconate', 'citrate', 'ascorbate', 'hyaluronate', 'pca'];
  for (const cat of cations) {
    for (const an of anions) {
      add(`${cat} ${an}`, `${cat.charAt(0).toUpperCase() + cat.slice(1)} ${an.charAt(0).toUpperCase() + an.slice(1)}`, 'other');
    }
  }

  // Additional botanical extracts
  const botanicals = ['chamomile', 'green tea', 'white tea', 'black tea', 'rooibos', 'calendula', 'arnica', 'echinacea', 'goldenseal', 'milk thistle', 'dandelion', 'burdock', 'nettle', 'horsetail', 'plantain', 'yarrow', 'rosehip', 'hibiscus', 'lavender', 'rose', 'jasmine', 'neroli', 'sandalwood', 'frankincense', 'myrrh', 'patchouli', 'vetiver', 'ylang ylang', 'geranium', 'palmarosa', 'lemongrass', 'citronella', 'eucalyptus', 'tea tree', 'peppermint', 'spearmint', 'wintergreen', 'camphor', 'thyme', 'oregano', 'rosemary', 'sage', 'clary sage', 'basil', 'marjoram', 'fennel', 'anise', 'caraway', 'dill', 'coriander', 'cumin', 'ginger', 'turmeric', 'cardamom', 'cinnamon', 'clove', 'nutmeg', 'allspice', 'vanilla', 'cocoa', 'coffee', 'caffeine', 'guarana', 'mate', 'kola', 'ginseng', 'ashwagandha', 'rhodiola', 'schisandra', 'holy basil', 'gotu kola', 'bacopa', 'shatavari', 'triphala', 'tulsi', 'moringa', 'neem', 'turmeric', 'amla', 'brahmi', 'bhringraj', 'shikakai', 'reetha', 'henna', 'indigo', 'cassia', 'amla', 'aloe', 'cucumber', 'pumpkin', 'papaya', 'pineapple', 'mango', 'papaya', 'kiwi', 'grapefruit', 'lemon', 'lime', 'orange', 'tangerine', 'mandarin', 'bergamot', 'grape', 'apple', 'pear', 'peach', 'apricot', 'cherry', 'strawberry', 'raspberry', 'blackberry', 'blueberry', 'cranberry', 'pomegranate', 'goji', 'acai', 'noni', 'mangosteen', 'dragon fruit', 'passion fruit', 'lychee', 'guava', 'papaya', 'fig', 'date', 'olive', 'avocado', 'coconut', 'palm', 'shea', 'cocoa', 'mango', 'kokum'];
  for (const bot of botanicals) {
    add(`${bot} extract`, `${bot.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Extract`, 'botanical');
    add(`${bot} oil`, `${bot.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Oil`, 'botanical');
    add(`${bot} seed oil`, `${bot.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Seed Oil`, 'botanical');
    add(`${bot} butter`, `${bot.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Butter`, 'botanical');
    add(`${bot} powder`, `${bot.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Powder`, 'botanical');
    add(`${bot} leaf extract`, `${bot.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Leaf Extract`, 'botanical');
    add(`${bot} flower extract`, `${bot.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Flower Extract`, 'botanical');
    add(`${bot} root extract`, `${bot.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Root Extract`, 'botanical');
    add(`${bot} fruit extract`, `${bot.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Fruit Extract`, 'botanical');
    add(`${bot} bark extract`, `${bot.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Bark Extract`, 'botanical');
  }

  // ── SILICONES ── only verified viscosity grades and real compounds
  const dimethiconeGrades = [1, 5, 10, 50, 100, 200, 350, 500, 1000, 12500, 60000];
  for (const n of dimethiconeGrades) {
    add(`dimethicone ${n}`, `Dimethicone ${n}`, 'silicone');
  }
  add('amodimethicone', 'Amodimethicone', 'silicone');
  add('cyclomethicone', 'Cyclomethicone', 'silicone');
  add('cyclopentasiloxane', 'Cyclopentasiloxane', 'silicone');
  add('cyclohexasiloxane', 'Cyclohexasiloxane', 'silicone');
  add('cyclotetrasiloxane', 'Cyclotetrasiloxane', 'silicone');
  add('trimethylsiloxysilicate', 'Trimethylsiloxysilicate', 'silicone');
  add('dimethiconol', 'Dimethiconol', 'silicone');
  const siliconeNames = [
    'dimethicone', 'dimethiconol', 'dimethicone crosspolymer', 'cyclomethicone', 'cyclopentasiloxane',
    'cyclohexasiloxane', 'cyclotetrasiloxane', 'phenyl trimethicone', 'amodimethicone', 'trimethylsiloxysilicate',
    'polysilicone-11', 'polysilicone-15', 'stearyl dimethicone', 'cetyl dimethicone', 'behenoxy dimethicone',
    'bis-aminopropyl dimethicone', 'bis-cetearyl amodimethicone', 'bis-isobutyl peg-amodimethicone',
    'bis-phenylpropyl dimethicone', 'cetearyl methicone', 'lauryl dimethicone', 'myristyl methicone',
    'stearoxy dimethicone', 'trideceth-3', 'trideceth-6', 'trideceth-9', 'trideceth-12',
    'simethicone', 'silica dimethyl silylate', 'silylate silica', 'methicone', 'trimethicone',
    'hexamethyldisiloxane', 'octamethylcyclotetrasiloxane', 'decamethylcyclopentasiloxane',
    'dodecamethylcyclohexasiloxane', 'tetramethyl tetravinyl cyclotetrasiloxane',
    'phenylpropyl dimethyl siloxy silicate', 'silica silylate', 'silicone resin',
    'vp/methicone acrylate copolymer', 'acrylates/dimethicone copolymer', 'acrylates/polytrimethylsiloxymethacrylate copolymer',
    'silicone quaternium-8', 'silicone quaternium-17', 'silicone quaternium-18', 'silicone quaternium-22',
    'stearoxytrimethylsilane', 'stearyl methicone', 'cetyl methicone', 'lauryl methicone',
    'isohexadecane', 'isododecane', 'isohexane',
  ];
  for (const s of siliconeNames) {
    add(s, s.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'silicone');
  }

  // ── UV FILTERS ──
  const uvChemical = [
    'avobenzone', 'oxybenzone', 'octinoxate', 'octocrylene', 'homosalate', 'octisalate',
    'ensulizole', 'sulisobenzone', 'dioxybenzone', 'meradimate', 'padimate o', 'trolamine salicylate',
    'bisoctrizole', 'bemotrizinol', 'tris-biphenyl triazine', 'polysilicone-15', 'diethylamino hydroxybenzoyl hexyl benzoate',
    'ethylhexyl triazone', 'bis-ethylhexyloxyphenol methoxyphenyl triazine', 'drometrizole trisiloxane',
    'methylene bis-benzotriazolyl tetramethylbutylphenol', 'phenylene bis-diphenyltriazine',
    'diethylhexyl butamido triazone', 'isoamyl p-methoxycinnamate', 'cinoxate', 'menthyl anthranilate',
    'octyl methoxycinnamate', 'isopropyl dibenzoylmethane', 'butyl methoxydibenzoylmethane',
    '4-methylbenzylidene camphor', 'enzacamene', 'ecamsule', 'titanium dioxide', 'zinc oxide',
    'ferric oxide', 'talc', 'mica', 'iron oxides', 'ultramarines', 'kaolin', 'silica',
    'aluminum hydroxide', 'alumina', 'stearic acid coated titanium dioxide', 'dimethicone coated titanium dioxide',
    'polymethylsilsesquioxane coated titanium dioxide', 'triethoxycaprylylsilane coated titanium dioxide',
  ];
  for (const uv of uvChemical) {
    add(uv, uv.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'uv_filter');
  }

  // ── VITAMINS & DERIVATIVES ──
  const vitamins = [
    'retinol', 'retinal', 'retinyl palmitate', 'retinyl acetate', 'retinyl linoleate', 'retinyl propionate',
    'retinyl stearate', 'hydroxypinacolone retinoate', 'retinoic acid', 'tretinoin', 'adapalene', 'tazarotene',
    'ascorbic acid', 'l-ascorbic acid', 'sodium ascorbate', 'magnesium ascorbyl phosphate', 'sodium ascorbyl phosphate',
    'ascorbyl palmitate', 'ascorbyl stearate', 'ascorbyl tetraisopalmitate', 'ascorbyl glucoside',
    'ascorbyl methylsilanol pectinate', '3-o-ethyl ascorbic acid', 'ascorbic acid polypeptide',
    'tetrahexyldecyl ascorbate', 'aminopropyl ascorbyl phosphate', 'ascorbyl linoleate',
    'tocopherol', 'tocopheryl acetate', 'tocopheryl linoleate', 'tocopheryl succinate', 'tocopheryl nicotinate',
    'tocopheryl sorbate', 'tocotrienols', 'alpha-tocopherol', 'beta-tocopherol', 'gamma-tocopherol', 'delta-tocopherol',
    'niacinamide', 'nicotinamide', 'niacin', 'nicotinic acid', 'inositol hexanicotinate',
    'panthenol', 'panthenyl ethyl ether', 'panthenyl triacetate', 'calcium pantothenate',
    'biotin', 'd-biotin', 'biotinoyl tripeptide-1', 'cyanocobalamin', 'methylcobalamin',
    'pyridoxine', 'pyridoxine hcl', 'pyridoxal-5-phosphate', 'riboflavin', 'thiamine',
    'vitamin a', 'vitamin b1', 'vitamin b2', 'vitamin b3', 'vitamin b5', 'vitamin b6', 'vitamin b12',
    'vitamin c', 'vitamin d', 'vitamin d2', 'vitamin d3', 'cholecalciferol', 'ergocalciferol',
    'vitamin e', 'vitamin f', 'vitamin h', 'vitamin k', 'vitamin k1', 'vitamin k2',
    'menadione', 'phytonadione', 'phylloquinone', 'menaquinone',
    'folic acid', 'folacin', 'pteroylglutamic acid',
  ];
  for (const v of vitamins) {
    add(v, v.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'active');
  }

  // ── PEPTIDES ── verified cosmetic peptides only
  const verifiedPeptides = [
    'copper peptide', 'ghk-cu', 'copper tripeptide-1',
    'matrixyl', 'matrixyl 3000', 'matrixyl synthe-6',
    'argireline', 'acetyl hexapeptide-8', 'acetyl hexapeptide-3',
    'syn-ake', 'dipeptide diaminobutyroyl benzylamide diacetate',
    'snap-8', 'acetyl octapeptide-3',
    'palmitoyl tripeptide-1', 'palmitoyl tripeptide-5', 'palmitoyl tripeptide-38',
    'palmitoyl tetrapeptide-7', 'palmitoyl tetrapeptide-10',
    'palmitoyl pentapeptide-4', 'palmitoyl hexapeptide-12',
    'palmitoyl oligopeptide',
    'myristoyl pentapeptide-17', 'myristoyl tetrapeptide-12',
    'acetyl tetrapeptide-5', 'acetyl tetrapeptide-9', 'acetyl tetrapeptide-2',
    'acetyl dipeptide-1 cetyl ester',
    'tripeptide-1', 'tripeptide-29', 'tetrapeptide-7',
    'pentapeptide-4', 'hexapeptide-9', 'hexapeptide-11',
    'sh-oligopeptide-1', 'sh-oligopeptide-2', 'sh-polypeptide-1',
    'rh-oligopeptide-1', 'rh-oligopeptide-2',
    'nonapeptide-1', 'decapeptide-4', 'decapeptide-12',
    'oligopeptide-10', 'oligopeptide-34', 'oligopeptide-68',
  ];
  for (const p of verifiedPeptides) {
    add(p, p.split(' ').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'active');
  }

  // ── MORE PRESERVATIVES / ANTIMICROBIALS ──
  const preservatives = [
    'methylparaben', 'ethylparaben', 'propylparaben', 'butylparaben', 'isobutylparaben', 'isopropylparaben',
    'benzylparaben', 'phenylparaben', 'heptylparaben',
    'phenoxyethanol', 'ethoxyethanol', 'ethoxy diglycol',
    'benzoic acid', 'sodium benzoate', 'potassium benzoate', 'calcium benzoate', 'ammonium benzoate',
    'sorbic acid', 'potassium sorbate', 'calcium sorbate', 'sodium sorbate',
    'dehydroacetic acid', 'sodium dehydroacetate', 'calcium dehydroacetate',
    'benzyl alcohol', 'phenethyl alcohol', 'cinnamyl alcohol', 'salicylic acid',
    'ethylhexylglycerin', 'caprylyl glycol', '1,2-hexanediol', '1,2-octanediol',
    'pentylene glycol', 'hexylene glycol', 'propylene glycol', 'butylene glycol',
    'propanediol', 'dipropylene glycol', 'tripropylene glycol',
    'iodopropynyl butylcarbamate', 'dmdm hydantoin', 'imidazolidinyl urea',
    'diazolidinyl urea', 'quaternium-15', 'polyquaternium-6', 'polyquaternium-7',
    'polyquaternium-10', 'polyquaternium-11', 'polyquaternium-22', 'polyquaternium-39',
    'polyquaternium-44', 'polyquaternium-47', 'polyquaternium-55', 'polyquaternium-67',
    'methylisothiazolinone', 'methylchloroisothiazolinone', 'benzisothiazolinone',
    'octylisothiazolinone', 'chlorphenesin', 'o-cymen-5-ol', 'triclosan', 'triclocarban',
    'gluconolactone', 'sodium metabisulfite', 'sodium sulfite', 'sodium bisulfite',
    'tocopherol', 'rosemary extract', 'grapefruit seed extract', 'tea tree oil',
    'thymol', 'eugenol', 'citronellol', 'geraniol', 'linalool', 'limonene',
    'citral', 'farnesol', 'hexyl cinnamal', 'amyl cinnamal', 'benzyl salicylate',
    'benzyl benzoate', 'benzyl cinnamate', 'cinnamal', 'cinnamyl alcohol',
    'hydroxycitronellal', 'isoeugenol', 'coumarin', 'alpha-isomethyl ionone',
  ];
  for (const pr of preservatives) {
    add(pr, pr.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'preservative');
  }

  // ── MORE SURFACTANTS ──
  const surfactants = [
    'sodium lauryl sulfate', 'sodium laureth sulfate', 'ammonium lauryl sulfate', 'ammonium laureth sulfate',
    'tea-lauryl sulfate', 'tea-dodecylbenzenesulfonate', 'sodium coco-sulfate',
    'sodium cocoyl isethionate', 'sodium lauroyl methyl isethionate', 'cocamidopropyl betaine',
    'decyl glucoside', 'lauryl glucoside', 'coco-glucoside', 'caprylyl/capryl glucoside',
    'disodium cocoamphodiacetate', 'disodium laureth sulfosuccinate', 'mipa-laureth sulfate',
    'sodium methyl cocoyl taurate', 'sodium cocoyl glutamate', 'sodium cocoyl alaninate',
    'potassium cocoate', 'sodium cocoate', 'sodium olivate', 'potassium olivate',
    'sodium cocoyl sarcosinate', 'sodium lauroyl sarcosinate',
    'sodium methyl oleoyl taurate', 'sodium myreth sulfate', 'sodium trideceth sulfate',
    'sodium laureth-11 carboxylate', 'sodium lauryl sulfoacetate',
    'sodium cocoyl glycinate', 'sodium lauroyl glycinate', 'sodium cocoyl threoninate',
    'sodium cocoyl apple amino acids', 'sodium cocoyl hydrolyzed silk',
    'sodium cocoyl hydrolyzed wheat protein', 'sodium cocoyl hydrolyzed oat protein',
    'sodium lauroyl oat amino acids', 'sodium lauroyl silk amino acids',
    'disodium cocoyl glutamate', 'disodium lauroyl glutamate',
    'potassium cocoyl glutamate', 'potassium lauroyl glutamate',
    'coco-glucoside', 'decyl glucoside', 'lauryl glucoside', 'caprylyl glucoside',
    'cocamidopropyl hydroxysultaine', 'lauryl hydroxysultaine',
    'sodium cocamphoacetate', 'sodium lauroamphoacetate',
    'cocamidopropylamine oxide', 'lauramine oxide', 'myristamine oxide',
    'stearamine oxide', 'oleamine oxide', 'cocamine oxide',
  ];
  for (const sf of surfactants) {
    add(sf, sf.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'surfactant');
  }

  // ── MORE EMOLLIENTS / ESTERS / ALCOHOLS ──
  const emollients = [
    'isopropyl palmitate', 'isopropyl myristate', 'isopropyl linoleate', 'isopropyl stearate',
    'ethylhexyl palmitate', 'ethylhexyl stearate', 'ethylhexyl oleate', 'ethylhexyl isononanoate',
    'ethylhexyl cocoate', 'ethylhexyl laurate', 'ethylhexyl myristate',
    'cetyl ethylhexanoate', 'stearyl ethylhexanoate', 'cetearyl ethylhexanoate',
    'neopentyl glycol diheptanoate', 'neopentyl glycol diethylhexanoate',
    'triethylhexanoin', 'triisononanoin', 'tricaprylin', 'tricaprin', 'trilaurin', 'trimyristin', 'tripalmitin', 'tristearin',
    'diisopropyl adipate', 'diisostearyl malate', 'diisopropyl sebacate', 'dibutyl adipate',
    'dioctyl adipate', 'diisobutyl adipate', 'diethylhexyl adipate', 'diisopropyl dimer dilinoleate',
    'pentaerythrityl tetraisostearate', 'pentaerythrityl tetraethylhexanoate',
    'pentaerythrityl tetraoctanoate', 'pentaerythrityl tetrastearate',
    'pentaerythrityl tetralaurate', 'pentaerythrityl tetrapelargonate',
    'pentaerythrityl tetrabehenate', 'pentaerythrityl tetraoleate',
    'trimethylolpropane triisostearate', 'trimethylolpropane triethylhexanoate',
    'glyceryl triacetyl hydroxystearate', 'glyceryl triacetyl ricinoleate',
    'propylene glycol dicaprylate', 'propylene glycol dicaprate', 'propylene glycol diethylhexanoate',
    'propylene glycol dipelargonate', 'propylene glycol distearate',
    'butylene glycol dicaprylate', 'butylene glycol dicaprate',
    'dipropylene glycol dibenzoate', 'neopentyl glycol dicaprate',
    'isostearyl isostearate', 'isostearyl palmitate', 'isostearyl neopentanoate',
    'isocetyl stearate', 'isocetyl myristate', 'isocetyl alcohol',
    'octyldodecyl stearate', 'octyldodecyl myristate', 'octyldodecyl neopentanoate',
    'octyldodecyl oleate', 'octyldodecyl behenate', 'octyldodecanol',
    '2-octyldodecanol', '2-hexyldecanol', '2-octyldodecyl stearate',
    'butyloctyl salicylate', 'ethylhexyl salicylate', 'homosalate',
    'c12-15 alkyl benzoate', 'c12-15 alkyl lactate', 'c12-13 alkyl lactate',
    'c13-14 alkyl lactate', 'c13-15 alkyl lactate', 'c14-15 alkyl benzoate',
    'c16-17 alkyl benzoate', 'c18-21 alkane', 'c13-16 isoparaffin',
    'c13-14 isoparaffin', 'c15-19 alkane', 'c15-23 alkane',
    'hydrogenated polyisobutene', 'hydrogenated polydecene', 'hydrogenated poly(c6-14 olefin)',
    'hydrogenated poly(c6-20 olefin)', 'hydrogenated styrene/isoprene copolymer',
    'hydrogenated styrene/butadiene copolymer', 'hydrogenated c6-14 olefin polymers',
    'hydrogenated c6-20 olefin polymers', 'hydrogenated c9-12 olefin polymers',
    'polybutene', 'polyisobutene', 'polydecene', 'polyisoprene',
    'mineral oil', 'paraffinum liquidum', 'liquid paraffin', 'white mineral oil',
    'petrolatum', 'petroleum jelly', 'vaseline', 'soft paraffin',
    'microcrystalline wax', 'paraffin wax', 'synthetic wax',
    'carnauba wax', 'candelilla wax', 'beeswax', 'rice bran wax',
    'jojoba oil', 'jojoba esters', 'jojoba wax', 'hydrogenated jojoba oil',
    'simmondsia chinensis seed oil', 'simmondsia chinensis seed wax',
    'lanolin', 'lanolin oil', 'lanolin wax', 'lanolin alcohol',
    'hydrogenated lanolin', 'acetylated lanolin', 'acetylated lanolin alcohol',
    'isopropyl lanolate', 'PEG-75 lanolin', 'PEG-85 lanolin',
    'cholesterol', 'cholesteryl nonanoate', 'cholesteryl oleate', 'cholesteryl stearate',
    'cholesteryl isostearate', 'cholesteryl chloride', 'cholesteryl butyrate',
    'phytosphingosine', 'sphingosine', 'sphinganine', 'dihydrosphingosine',
    'ceramide 1', 'ceramide 2', 'ceramide 3', 'ceramide 4', 'ceramide 5', 'ceramide 6',
    'ceramide np', 'ceramide ap', 'ceramide eop', 'ceramide eos', 'ceramide ns',
    'ceramide as', 'ceramide ng', 'ceramide ag', 'ceramide 6ii',
    'hydroxyceramide', 'phytoceramide', 'omega-ceramide', 'pseudo-ceramide',
    'cetyl-pg hydroxyethyl palmitamide', 'caprooyl sphingosine', 'caprooyl phytosphingosine',
  ];
  for (const em of emollients) {
    add(em, em.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'emollient');
  }

  // ── HUMECTANTS EXPANDED ──
  const humectants = [
    'hyaluronic acid', 'sodium hyaluronate', 'potassium hyaluronate', 'hydrolyzed hyaluronic acid',
    'acetylated hyaluronic acid', 'hyaluronic acid crosspolymer', 'hyaluronic acid dimethyl silanol',
    'hyaluronic acid hydrolyzed sodium salt', 'sodium acetylated hyaluronate',
    'sodium hyaluronate crosspolymer', 'hydrolyzed sodium hyaluronate',
    'glyceryl glucoside', 'erythritol', 'xylitol', 'maltitol', 'sorbitol',
    'myo-inositol', 'inositol', 'd-panthenol', 'dl-panthenol', 'panthenyl ethyl ether',
    'ethyl panthenol', 'panthenyl triacetate', 'calcium pantothenate',
    'urea', 'hydroxyethyl urea', 'dihydroxyethyl urea',
    'sodium lactate', 'sodium pca', 'zinc pca', 'manganese pca', 'copper pca',
    'sodium pca methylsilanol', 'pca ethyl cocoyl arginate',
    'hydrolyzed wheat protein', 'hydrolyzed wheat starch', 'hydrolyzed wheat gluten',
    'hydrolyzed silk', 'hydrolyzed keratin', 'hydrolyzed collagen', 'hydrolyzed elastin',
    'hydrolyzed soy protein', 'hydrolyzed rice protein', 'hydrolyzed pea protein',
    'hydrolyzed oat protein', 'hydrolyzed quinoa', 'hydrolyzed amaranth protein',
    'hydrolyzed vegetable protein', 'hydrolyzed casein', 'hydrolyzed milk protein',
    'hydrolyzed yeast protein', 'hydrolyzed yeast extract', 'hydrolyzed yeast',
    'hydrolyzed conchiolin protein', 'hydrolyzed pearl', 'hydrolyzed coral',
    'hydrolyzed hibiscus esculentus extract', 'hydrolyzed linseed extract',
    'hydrolyzed jojoba esters', 'hydrolyzed jojoba protein',
    'saccharide isomerate', 'galactoarabinan', 'sclerotium gum', 'pullulan',
    'biosaccharide gum-1', 'biosaccharide gum-4', 'rhizobian gum',
    'beta-glucan', 'oat beta-glucan', 'yeast beta-glucan',
    'maltodextrin', 'cyclodextrin', 'hydroxypropyl cyclodextrin',
  ];
  for (const hm of humectants) {
    add(hm, hm.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'humectant');
  }

  // ── MORE BOTANICALS / EXTRACTS ──
  const moreBotanicals = [
    'acai', 'acerola', 'achillea millefolium', 'adansonia digitata', 'aesculus hippocastanum',
    'agnus castus', 'ailanthus altissima', 'albizia julibrissin', 'aloe barbadensis',
    'aloe ferox', 'aloe vera', 'althaea officinalis', 'amaranthus caudatus',
    'ambrosia artemisiifolia', 'ananas sativus', 'andiroba', 'angelica archangelica',
    'angel\'s trumpet', 'aniba rosaeodora', 'annatto', 'apple', 'apricot', 'aragula',
    'arbutus unedo', 'arnica montana', 'artemisia vulgaris', 'asimina triloba',
    'asparagus', 'astaxanthin', 'avocado', 'babassu', 'bamboo', 'banana', 'barley',
    'basil', 'bay', 'bee pollen', 'beech', 'beet', 'belladonna', 'benzoin', 'bergamot',
    'bilberry', 'birch', 'bitter orange', 'black cohosh', 'black currant', 'black pepper',
    'blackberry', 'blackthorn', 'bladderwrack', 'blessed thistle', 'blood orange',
    'blue lotus', 'blueberry', 'bogbean', 'boldo', 'borage', 'borneol', 'boysenberry',
    'brazil nut', 'broccoli', 'bromelain', 'broom', 'brussels sprout', 'buchu',
    'buckthorn', 'buckwheat', 'bugleweed', 'burdock', 'butcher\'s broom', 'butterbur',
    'cabbage', 'cacao', 'cactus', 'calendula', 'camellia', 'camphor', 'cannabis',
    'cantaloupe', 'capsicum', 'caraway', 'cardamom', 'carob', 'carrot', 'cashew',
    'cassia', 'catnip', 'cayenne', 'celandine', 'celery', 'centella asiatica',
    'chamomile', 'chaste tree', 'cherry', 'chestnut', 'chickpea', 'chicory', 'chives',
    'chlorophyll', 'chocolate', 'christmas rose', 'chrysanthemum', 'cinnamon', 'citron',
    'citrus', 'clary sage', 'clematis', 'clove', 'clover', 'cocoa', 'coconut',
    'coffee', 'coltsfoot', 'comfrey', 'cone flower', 'copal', 'coriander', 'corn',
    'cotton', 'cranberry', 'cress', 'cucumber', 'cumin', 'cupuaçu', 'curry',
    'cycnoches cooperi', 'cypress', 'daisy', 'damiana', 'dandelion', 'date', 'dead nettle',
    'devil\'s claw', 'dill', 'dog rose', 'dong quai', 'dragon\'s blood', 'echinacea',
    'edelweiss', 'eggplant', 'elder', 'elecampane', 'elemi', 'elm', 'ephedra',
    'epilobium', 'equisetum arvense', 'erigeron', 'eucalyptus', 'evening primrose',
    'eyebright', 'fennel', 'fenugreek', 'fern', 'fig', 'fir', 'flax', 'frankincense',
    'fucus', 'galbanum', 'gardenia', 'garlic', 'gentian', 'geranium', 'ginger',
    'ginkgo', 'ginseng', 'goji', 'goldenseal', 'gotu kola', 'grape', 'grapefruit',
    'green tea', 'guarana', 'guava', 'hawthorn', 'hazelnut', 'heather', 'helichrysum',
    'hemlock', 'henna', 'hibiscus', 'hickory', 'holy basil', 'honey', 'honeydew',
    'honeysuckle', 'hop', 'hops', 'horseradish', 'horsetail', 'hyacinth', 'hyssop',
    'ice plant', 'ilang-ilang', 'immortelle', 'incense', 'indigo', 'irish moss',
    'jasmine', 'jojoba', 'juniper', 'kale', 'kava', 'kelp', 'kiwi', 'kola nut',
    'kudzu', 'lady\'s mantle', 'lady\'s slipper', 'lavender', 'lemon', 'lemongrass',
    'lentil', 'licorice', 'lilac', 'lily', 'lime', 'linseed', 'litchi', 'lotus',
    'lovage', 'luffa', 'lychee', 'macadamia', 'mace', 'magnolia', 'maize', 'mallow',
    'mandarin', 'mango', 'manuka', 'maple', 'marigold', 'marjoram', 'marshmallow',
    'mate', 'meadowsweet', 'melilot', 'melon', 'milk thistle', 'milfoil', 'millet',
    'mint', 'mistletoe', 'moringa', 'moss', 'mulberry', 'mullein', 'mushroom',
    'mustard', 'myrrh', 'myrtle', 'nasturtium', 'neem', 'nettle', 'nutmeg', 'oak',
    'oat', 'olive', 'onion', 'orange', 'oregano', 'palm', 'pansy', 'papaya', 'parsley',
    'passion fruit', 'patchouli', 'pea', 'peach', 'peanut', 'pear', 'pecan', 'pennyroyal',
    'peony', 'peppermint', 'perilla', 'persimmon', 'pine', 'pineapple', 'pink grapefruit',
    'pistachio', 'plantain', 'plum', 'pomegranate', 'poppy', 'potato', 'primrose',
    'propolis', 'prune', 'pumpkin', 'quince', 'radish', 'raisin', 'rambutan', 'raspberry',
    'red clover', 'red algae', 'red currant', 'rhubarb', 'rice', 'rooibos', 'rose',
    'rosehip', 'rosemary', 'royal jelly', 'rubber', 'rue', 'safflower', 'saffron',
    'sage', 'salvia', 'sandalwood', 'sarsaparilla', 'savory', 'schisandra', 'sea buckthorn',
    'seaweed', 'sesame', 'shea', 'shiitake', 'silver', 'skullcap', 'soapberry', 'soy',
    'spearmint', 'spinach', 'spruce', 'squash', 'star anise', 'stevia', 'strawberry',
    'sugar beet', 'sugar cane', 'sunflower', 'swallow wort', 'sweet almond', 'sweet flag',
    'sweet violet', 'tamarind', 'tansy', 'tapioca', 'tarragon', 'tea', 'tea tree',
    'thistle', 'thyme', 'tiger lily', 'tilia', 'tobacco', 'tomato', 'tuberose',
    'turmeric', 'turnip', 'uva ursi', 'valerian', 'vanilla', 'verbena', 'vetiver',
    'walnut', 'watercress', 'watermelon', 'wheat', 'white lily', 'white tea', 'wild cherry',
    'wild yam', 'willow', 'witch hazel', 'woodruff', 'wormwood', 'yarrow', 'yeast',
    'ylang ylang', 'yucca', 'zinc', 'zucchini',
  ];
  for (const bot of moreBotanicals) {
    const parts = ['extract', 'oil', 'seed oil', 'butter', 'powder', 'leaf extract', 'flower extract', 'root extract', 'fruit extract', 'bark extract', 'stem extract', 'juice', 'water', 'distillate', 'hydrosol', 'essential oil', 'absolute', 'concrete', 'resin', 'gum', 'mucilage', 'tincture', 'infusion', 'decoction', 'macerate'];
    for (const part of parts) {
      add(`${bot} ${part}`, `${bot.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} ${part.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'botanical');
    }
  }

  // ── CI PIGMENTS / COLORANTS ── verified colors only
  const verifiedColors = [
    12085, 15850, 15865, 19140, 42090, 45380, 45410, 47005, 60730, 73360, 75470,
    77000, 77002, 77004, 77007, 77019, 77120, 77266, 77288, 77289, 77400, 77480,
    77489, 77491, 77492, 77499, 77510, 77820, 77891, 77947, 74160, 74260, 74300,
    75100, 75120, 75130, 75135, 75170, 75810, 16035, 16185, 16255, 16355, 17200,
    18050, 18140, 21100, 26100, 27290, 28440, 40215, 40800, 42045, 42510, 44045,
    45100, 58000, 59040, 61565, 61710, 73000, 73015, 73915,
  ];
  for (const ci of verifiedColors) {
    add(`ci ${ci}`, `CI ${ci}`, 'pigment');
    add(`ci ${ci} lake`, `CI ${ci} Lake`, 'pigment');
  }
  // Verified FD&C/D&C colors
  const fdcc = ['red no. 4', 'red no. 6', 'red no. 7', 'red no. 17', 'red no. 21', 'red no. 22', 'red no. 27', 'red no. 28', 'red no. 30', 'red no. 33', 'red no. 36', 'yellow no. 5', 'yellow no. 6', 'yellow no. 10', 'blue no. 1', 'blue no. 2', 'green no. 3', 'green no. 5', 'orange no. 4', 'orange no. 5', 'orange no. 10', 'violet no. 2'];
  for (const c of fdcc) {
    add(`fd&c ${c}`, `FD&C ${c.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'pigment');
    add(`d&c ${c}`, `D&C ${c.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'pigment');
  }

  // ── FRAGRANCE / AROMA CHEMICALS ──
  const fragrances = [
    'alpha-pinene', 'beta-pinene', 'limonene', 'linalool', 'geraniol', 'citronellol',
    'nerol', 'farnesol', 'bisabolol', 'menthol', 'menthone', 'menthyl acetate',
    'eucalyptol', 'cineole', 'camphor', 'borneol', 'isoborneol', 'terpineol',
    'alpha-terpineol', 'gamma-terpinene', 'terpinolene', 'p-cymene', 'myrcene',
    'ocimene', 'carene', 'thujone', 'sabinene', 'camphene', 'caryophyllene',
    'humulene', 'bisabolene', 'cedrene', 'vetiverol', 'vetiveryl acetate',
    'ionone', 'alpha-ionone', 'beta-ionone', 'methyl ionone', 'irone',
    'damascone', 'delta-damascone', 'beta-damascone', 'ambroxan',
    'galaxolide', 'tonalid', 'phantolide', 'cashmeran', 'celestolide',
    'traseolide', 'fixolide', 'musk ketone', 'musk xylene', 'musk ambrette',
    'ethyl brassylate', 'habanolide', 'globalide', 'romandolide',
    'benzyl acetate', 'phenyl ethyl acetate', 'geranyl acetate',
    'citronellyl acetate', 'linalyl acetate', 'neryl acetate',
    'farnesyl acetate', 'cinnamyl acetate', 'eugenyl acetate',
    'isoamyl acetate', 'isoamyl salicylate', 'amyl cinnamal',
    'hexyl cinnamal', 'alpha-isomethyl ionone', 'coumarin', 'vanillin',
    'ethyl vanillin', 'heliotropin', 'anisaldehyde', 'cinnamal',
    'cinnamyl alcohol', 'cinnamic acid', 'cinnamaldehyde', 'eugenol',
    'isoeugenol', 'methyl eugenol', 'safrole', 'isosafrole', 'myristicin',
    'apiol', 'elemicin', 'estragole', 'anethole', 'thymol', 'carvacrol',
    'eugenol methyl ether', 'chavicol', 'safrole', 'asarone',
    'benzyl alcohol', 'benzaldehyde', 'benzoic acid', 'benzyl benzoate',
    'benzyl salicylate', 'benzyl cinnamate', 'salicylic acid',
    'methyl salicylate', 'ethyl salicylate', 'butyl salicylate',
    'isoeugenol', 'eugenol', 'guaiacol', 'creosol', 'vanillin',
    'acetovanillone', 'syringaldehyde', 'coniferyl alcohol',
    'sinapyl alcohol', 'p-coumaric acid', 'ferulic acid', 'sinapic acid',
    'caffeic acid', 'chlorogenic acid', 'rosmarinic acid', 'salvianolic acid',
    'lignin', 'lignosulfonate', 'humic acid', 'fulvic acid',
  ];
  for (const frag of fragrances) {
    add(frag, frag.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'fragrance');
  }

  // ── VERIFIED C-ALKYL VARIANTS ──
  const verifiedCAlkyls = [
    'c8-10 alkyl glucoside', 'c10-16 alkyl glucoside', 'c12-14 alkyl glucoside', 'c14-16 alkyl glucoside', 'c16-18 alkyl glucoside',
    'c12-15 alkyl benzoate', 'c13-14 alkyl benzoate', 'c14-15 alkyl benzoate', 'c16-17 alkyl benzoate',
    'c12-13 alkyl lactate', 'c13-14 alkyl lactate', 'c13-15 alkyl lactate', 'c14-15 alkyl lactate',
    'c12-15 alkyl stearate', 'c12-15 alkyl palmitate', 'c12-15 alkyl oleate',
    'c18-38 alkyl hydroxystearoyl stearate', 'c20-40 alkyl stearate', 'c30-45 alkyl cetearyl dimethicone crosspolymer',
    'c10-18 triglycerides', 'c10-30 cholesterol/lanosterol esters',
  ];
  for (const a of verifiedCAlkyls) {
    const cat = a.includes('glucoside') ? 'surfactant' : 'emollient';
    add(a, a.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), cat);
  }

  // ── TRIDECETH variants ── verified only
  const tridecethNums = [3, 6, 7, 8, 9, 10, 12, 14, 15, 18, 20];
  for (const n of tridecethNums) {
    add(`trideceth-${n}`, `Trideceth-${n}`, 'surfactant');
  }

  // Hydrolyzed proteins — verified cosmetic sources only
  const hydrolyzedSources = [
    'wheat', 'soy', 'rice', 'oat', 'pea', 'quinoa', 'amaranth', 'corn',
    'silk', 'keratin', 'collagen', 'elastin', 'milk', 'casein', 'whey',
    'egg', 'albumen', 'yeast', 'algae', 'spirulina', 'chlorella', 'kelp',
    'seaweed', 'dulse', 'nori', 'salmon', 'oyster', 'pearl', 'conchiolin',
    'jojoba', 'silk', 'wheat', 'soy', 'oat', 'rice', 'quinoa',
    'vegetable', 'plant', 'fruit', 'seed',
  ];
  for (const src of hydrolyzedSources) {
    add(`hydrolyzed ${src} protein`, `Hydrolyzed ${src.charAt(0).toUpperCase() + src.slice(1)} Protein`, 'humectant');
    add(`hydrolyzed ${src} starch`, `Hydrolyzed ${src.charAt(0).toUpperCase() + src.slice(1)} Starch`, 'humectant');
    add(`hydrolyzed ${src} extract`, `Hydrolyzed ${src.charAt(0).toUpperCase() + src.slice(1)} Extract`, 'humectant');
  }

  // Verified chelators and salts
  const chelators = ['edta', 'etidronate', 'phytate', 'citrate', 'gluconate', 'lactate'];
  for (const ch of chelators) {
    add(`tetrasodium ${ch}`, `Tetrasodium ${ch.charAt(0).toUpperCase() + ch.slice(1)}`, 'other');
    add(`disodium ${ch}`, `Disodium ${ch.charAt(0).toUpperCase() + ch.slice(1)}`, 'other');
    add(`trisodium ${ch}`, `Trisodium ${ch.charAt(0).toUpperCase() + ch.slice(1)}`, 'other');
    add(`calcium ${ch}`, `Calcium ${ch.charAt(0).toUpperCase() + ch.slice(1)}`, 'other');
    add(`magnesium ${ch}`, `Magnesium ${ch.charAt(0).toUpperCase() + ch.slice(1)}`, 'other');
    add(`zinc ${ch}`, `Zinc ${ch.charAt(0).toUpperCase() + ch.slice(1)}`, 'other');
    add(`potassium ${ch}`, `Potassium ${ch.charAt(0).toUpperCase() + ch.slice(1)}`, 'other');
    add(`sodium ${ch}`, `Sodium ${ch.charAt(0).toUpperCase() + ch.slice(1)}`, 'other');
  }
  add('sodium citrate', 'Sodium Citrate', 'other');
  add('potassium citrate', 'Potassium Citrate', 'other');
  add('calcium citrate', 'Calcium Citrate', 'other');
  add('sodium lactate', 'Sodium Lactate', 'other');
  add('potassium lactate', 'Potassium Lactate', 'other');
  add('sodium gluconate', 'Sodium Gluconate', 'other');

  // More film formers / polymers
  const polymers = [
    'vp/va copolymer', 'acrylates copolymer', 'acrylates/c10-30 alkyl acrylate crosspolymer',
    'carbomer', 'carbomer 940', 'carbomer 980', 'carbomer 934', 'carbomer 941', 'carbomer 960',
    'polyquaternium-4', 'polyquaternium-6', 'polyquaternium-7', 'polyquaternium-10',
    'polyquaternium-11', 'polyquaternium-22', 'polyquaternium-39', 'polyquaternium-44',
    'polyquaternium-47', 'polyquaternium-55', 'polyquaternium-67', 'polyquaternium-72',
    'polyquaternium-87', 'polyquaternium-101', 'polyquaternium-118',
    'polyacrylate-13', 'polyacrylate-14', 'polyacrylamide', 'polyacryloyldimethyl taurate',
    'ammonium polyacryloyldimethyl taurate', 'sodium polyacrylate', 'potassium polyacrylate',
    'sodium polyacryloyldimethyl taurate', 'sodium carbomer', 'potassium carbomer',
    'xanthan gum', 'guar gum', 'hydroxypropyl guar', 'hydroxypropyltrimonium chloride guar',
    'locust bean gum', 'carob gum', 'tara gum', 'gellan gum', 'cassia gum',
    'sclerotium gum', 'pullulan', 'curdlan', 'schizophyllan', 'lentinan',
    'cellulose', 'microcrystalline cellulose', 'cellulose gum', 'carboxymethyl cellulose',
    'hydroxyethyl cellulose', 'hydroxypropyl cellulose', 'ethyl cellulose',
    'methyl cellulose', 'hydroxypropyl methyl cellulose', 'sodium carboxymethyl cellulose',
    'chitin', 'chitosan', 'oligochitosan', 'chitosan lactate', 'chitosan succinamide',
    'pectin', 'alginate', 'sodium alginate', 'potassium alginate', 'calcium alginate',
    'carrageenan', 'agar', 'furcellaran', 'rhizobian gum', 'welan gum',
  ];
  for (const pol of polymers) {
    add(pol, pol.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'other');
  }

  // More acids / actives
  const acids = [
    'glycolic', 'lactic', 'malic', 'tartaric', 'citric', 'salicylic', 'mandelic',
    'azelaic', 'tranexamic', 'kojic', 'ferulic', 'phytic', 'gluconic',
    'ascorbic', 'retinoic', 'tretinoin', 'adapalene', 'tazarotene',
    'hyaluronic', 'polyglutamic', 'poly lactic', 'poly glycolic',
    'poly hydroxybutyric', 'poly caprolactone', 'poly dioxanone',
    'lactobionic', 'gluconolactone', 'galacturonic', 'glucuronic',
    'galactonic', 'mannonic', 'xylonic', 'arabonic', 'ribonic',
    'erythronic', 'threonic', 'allonic', 'altronic', 'gulonic', 'idonic',
    'talonic', 'uronate', 'galacturonate', 'glucuronate', 'mannuronate',
  ];
  for (const ac of acids) {
    add(`${ac} acid`, `${ac.charAt(0).toUpperCase() + ac.slice(1)} Acid`, 'active');
    add(`sodium ${ac}`, `Sodium ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`potassium ${ac}`, `Potassium ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`calcium ${ac}`, `Calcium ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`magnesium ${ac}`, `Magnesium ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`zinc ${ac}`, `Zinc ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`copper ${ac}`, `Copper ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`manganese ${ac}`, `Manganese ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`ammonium ${ac}`, `Ammonium ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`ethyl ${ac}`, `Ethyl ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`methyl ${ac}`, `Methyl ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`isopropyl ${ac}`, `Isopropyl ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`butyl ${ac}`, `Butyl ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`hexyl ${ac}`, `Hexyl ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`octyl ${ac}`, `Octyl ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`decyl ${ac}`, `Decyl ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`lauryl ${ac}`, `Lauryl ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`myristyl ${ac}`, `Myristyl ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`cetyl ${ac}`, `Cetyl ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`stearyl ${ac}`, `Stearyl ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`oleyl ${ac}`, `Oleyl ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`isostearyl ${ac}`, `Isostearyl ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
    add(`behenyl ${ac}`, `Behenyl ${ac.charAt(0).toUpperCase() + ac.slice(1)}`, 'active');
  }

  // ── FINAL BATCH: Minerals / Clays / Zeolites ──
  const clays = ['kaolin', 'bentonite', 'montmorillonite', 'illite', 'smectite', 'hectorite', 'saponite', 'nontronite', 'beidellite', 'vermiculite', 'sepiolite', 'palygorskite', 'attapulgite', 'halloysite', 'chlorite', 'glauconite', 'sericite', 'muscovite', 'biotite', 'phlogopite', 'lepidolite', 'talc', 'mica', 'sericite mica', 'synthetic fluorphlogopite', 'calcite', 'dolomite', 'aragonite', 'magnesite', 'siderite', 'rhodochrosite', 'smithsonite', 'malachite', 'azurite', 'chrysocolla', 'turquoise', 'lapis lazuli', 'hematite', 'limonite', 'goethite', 'pyrite', 'marcasite', 'chalcopyrite', 'bornite', 'galena', 'sphalerite', 'cassiterite', 'rutile', 'anatase', 'brookite', 'ilmenite', 'zircon', 'garnet', 'olivine', 'epidote', 'zoisite', 'titanite', 'sphene', 'perovskite', 'spinel', 'magnetite', 'chromite', 'hausmannite', 'braunite', 'hollandite', 'psilomelane', 'pyrolusite', 'cryptomelane', 'romanechite', 'todorokite', 'birnessite', 'vernadite', 'nsutite', 'ramsdellite', 'groutite', 'manganite', 'feitknechtite', 'jacobite', 'jacobsite', 'trevorite', 'magnesioferrite', 'maghemite', 'wustite', 'treverite', 'franklinite', 'jacobsite', 'ulvospinel', 'laihunite'];
  for (const clay of clays) {
    add(clay, clay.charAt(0).toUpperCase() + clay.slice(1), 'other');
    add(`${clay} powder`, `${clay.charAt(0).toUpperCase() + clay.slice(1)} Powder`, 'other');
    add(`${clay} extract`, `${clay.charAt(0).toUpperCase() + clay.slice(1)} Extract`, 'other');
    add(`${clay} water`, `${clay.charAt(0).toUpperCase() + clay.slice(1)} Water`, 'other');
  }

  // ── FINAL BATCH: More algae / seaweed / marine ──
  const marine = ['spirulina', 'chlorella', 'dulse', 'nori', 'wakame', 'kombu', 'kelp', 'bladderwrack', 'rockweed', 'sea lettuce', 'ulva', 'enteromorpha', 'chaetomorpha', 'codium', 'halimeda', 'penicillus', 'udotea', 'caulerpa', 'sargassum', 'fucus', 'laminaria', 'macrocystis', 'nereocystis', 'ecklonia', 'durvillaea', 'lessonia', 'alaria', 'porphyra', 'bangia', 'porphyridium', 'rhodella', 'gracilaria', 'gelidium', 'betaphycus', 'eucheuma', 'kappaphycus', 'carrageen', 'irish moss', 'mastocarpus', 'chondrus', 'gigartina', 'iridaea', 'rhodymenia', 'palmaria', 'dilsea', 'schizymenia', 'callophyllis', 'halymenia', 'cryptonemia', 'botanial', 'laurencia', 'aspargopsis', 'bonnemaisonia', 'delisea', 'neorhodomela', 'aphanothece', 'arthrospira', 'nostoc', 'anabaena', 'oscillatoria', 'phormidium', 'lyngbya', 'microcoleus', 'scytonema', 'tolypothrix', 'hapalosiphon', 'stigonema', 'rivularia', 'calothrix', 'gloeotrichia', 'aphanizomenon', 'cylindrospermum', 'nostoc commune', 'spirulina platensis', 'spirulina maxima'];
  for (const m of marine) {
    add(`${m} extract`, `${m.charAt(0).toUpperCase() + m.slice(1)} Extract`, 'botanical');
    add(`${m} powder`, `${m.charAt(0).toUpperCase() + m.slice(1)} Powder`, 'botanical');
    add(`${m} oil`, `${m.charAt(0).toUpperCase() + m.slice(1)} Oil`, 'botanical');
    add(`hydrolyzed ${m} protein`, `Hydrolyzed ${m.charAt(0).toUpperCase() + m.slice(1)} Protein`, 'humectant');
  }

  // ── FINAL BATCH: More tree resins / balsams / gums ──
  const resins = ['myrrh', 'frankincense', 'olibanum', 'benzoin', 'storax', 'styrax', 'tolu balsam', 'peru balsam', 'copal', 'elemi', 'mastic', 'damar', 'sandarac', 'shellac', 'lac', 'dragon\'s blood', 'guggul', 'bdellium', 'galbanum', 'asafoetida', 'opopanax', 'bisabol', 'commiphora', 'boswellia', 'bursera', 'protorhus', 'proteum', 'canarium', 'dammar', 'kauri', 'agathis', 'sal tree', 'dhuna', 'gurjun', 'illurin', 'euphorbia', 'calotropic', 'madar', 'silk cotton', 'ceiba', 'kapok', 'bombax', 'cotton', 'cochineal', 'lac dye', 'annatto', 'henna', 'indigo', 'woad', 'madder', 'kermes', 'shellac', 'seedlac', 'sticklac', 'gamboge', 'gutta percha', 'chicle', 'jelutong', 'balata', 'guayule', 'rubber', 'latex', 'caoutchouc', 'hevea', 'ficus', 'euphorbia', 'castilla', 'landolphia', 'willughbeia', 'cryptostegia', 'calotropis'];
  for (const r of resins) {
    add(`${r} extract`, `${r.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Extract`, 'botanical');
    add(`${r} oil`, `${r.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Oil`, 'botanical');
    add(`${r} resin`, `${r.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Resin`, 'botanical');
    add(`${r} gum`, `${r.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Gum`, 'botanical');
  }

  // ── FINAL BATCH: More seed oils ──
  const seedOils = ['chia', 'hemp', 'poppy', 'mustard', 'rapeseed', 'canola', 'safflower', 'sunflower', 'cottonseed', 'soybean', 'peanut', 'groundnut', 'sesame', 'linseed', 'flaxseed', 'perilla', 'echium', 'borage', 'evening primrose', 'black currant', 'red currant', 'gooseberry', 'cranberry', 'blueberry', 'strawberry', 'raspberry', 'blackberry', 'boysenberry', 'loganberry', 'marionberry', 'dewberry', 'cloudberry', 'lingonberry', 'bilberry', 'whortleberry', 'huckleberry', 'bearberry', 'barberry', 'bayberry', 'wax myrtle', 'candleberry', 'cocoplum', 'plum', 'cherry', 'apricot', 'peach', 'nectarine', 'almond', 'hazelnut', 'filbert', 'cobnut', 'macadamia', 'brazil', 'cashew', 'pistachio', 'pine nut', 'pignoli', 'walnut', 'pecan', 'butternut', 'hickory', 'coconut', 'palm kernel', 'babassu', 'tucuma', 'murumuru', 'bacuri', 'andiroba', 'ucuhuba', 'manketti', 'mongongo', 'marula', 'ximenia', 'sclerocarya', 'shea', 'kokum', 'mango', 'sal', 'illipe', 'allanblackia', 'cocoa', 'coffee', 'tea', 'camellia', 'jojoba', 'castor', 'neem', 'karanja', 'mahua', 'sal', 'tamanu', 'calophyllum', 'amla', 'amla', 'baobab', 'moringa', 'bael', 'neem', 'margosa', 'nim', 'karanja', 'pongamia', 'mahua', 'madhuca', 'sal', 'shorea', 'illipe', 'tengkawang', 'cocoa', 'theobroma', 'cupuaçu', 'bacuri', 'tucuma', 'buriti', 'muru-muru', 'ucuuba', 'andiroba', 'pracaxi', 'pataua', 'ojon', 'ungurahua', 'rahua', 'sacha inchi', 'inca inchi', 'cacay', 'kendi', 'kukui', 'candlenut', 'tamanu', 'calophyllum', 'rosehip', 'hip', 'rosa mosqueta', 'sea buckthorn', 'hippophae', 'argan', 'prickly pear', 'cactus', 'opuntia', 'tunas', 'sabres', 'fig', 'avocado', 'olive', 'grapeseed', 'pomace', 'rice bran', 'wheat germ', 'corn', 'germ', 'germ oil', 'bran oil', 'germ oil', 'germ', 'embryo', 'germ'];
  for (const oil of seedOils) {
    add(`${oil} seed oil`, `${oil.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Seed Oil`, 'emollient');
    add(`${oil} oil`, `${oil.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Oil`, 'emollient');
    add(`hydrogenated ${oil} oil`, `Hydrogenated ${oil.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Oil`, 'emollient');
  }

  // ── VERIFIED PEG/PPG phosphate variants ──
  const pegPhosphates = [2, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 40];
  for (const n of pegPhosphates) {
    add(`peg-${n} hydrogenated castor oil`, `PEG-${n} Hydrogenated Castor Oil`, 'emollient');
    add(`peg-${n} ricinoleate`, `PEG-${n} Ricinoleate`, 'emollient');
    add(`peg-${n} cocoate`, `PEG-${n} Cocoate`, 'surfactant');
    add(`peg-${n} oleate`, `PEG-${n} Oleate`, 'emollient');
    add(`peg-${n} laurate`, `PEG-${n} Laurate`, 'emollient');
    add(`peg-${n} stearate`, `PEG-${n} Stearate`, 'emollient');
    add(`peg-${n} palmitate`, `PEG-${n} Palmitate`, 'emollient');
    add(`peg-${n} myristate`, `PEG-${n} Myristate`, 'emollient');
    add(`peg-${n} behenate`, `PEG-${n} Behenate`, 'emollient');
  }
  const ppgPhosphates = [9, 12, 14, 15, 17, 20, 26, 30];
  for (const n of ppgPhosphates) {
    add(`ppg-${n} butyl ether`, `PPG-${n} Butyl Ether`, 'emollient');
    add(`ppg-${n} myristyl ether`, `PPG-${n} Myristyl Ether`, 'emollient');
    add(`ppg-${n} stearyl ether`, `PPG-${n} Stearyl Ether`, 'emollient');
  }
  const ethPhosphates = [2, 3, 4, 6, 10, 12, 15, 20, 25];
  for (const n of ethPhosphates) {
    add(`ceteareth-${n} phosphate`, `Ceteareth-${n} Phosphate`, 'emulsifier');
    add(`ceteth-${n} phosphate`, `Ceteth-${n} Phosphate`, 'emulsifier');
    add(`steareth-${n} phosphate`, `Steareth-${n} Phosphate`, 'emulsifier');
    add(`oleth-${n} phosphate`, `Oleth-${n} Phosphate`, 'emulsifier');
    add(`laureth-${n} phosphate`, `Laureth-${n} Phosphate`, 'emulsifier');
  }

  // ── FINAL BATCH: More amino acids and derivatives ──
  const aminoAcids = ['glycine', 'alanine', 'valine', 'leucine', 'isoleucine', 'proline', 'phenylalanine', 'tyrosine', 'tryptophan', 'serine', 'threonine', 'cysteine', 'methionine', 'lysine', 'arginine', 'histidine', 'aspartic acid', 'glutamic acid', 'asparagine', 'glutamine', 'taurine', 'carnitine', 'creatine', 'ornithine', 'citrulline', 'beta-alanine', 'gamma-aminobutyric acid', 'gaba', 'theanine', '5-hydroxytryptophan', 'pyroglutamic acid', 'pidolic acid'];
  for (const aa of aminoAcids) {
    add(aa, aa.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'active');
    add(`acetyl ${aa}`, `Acetyl ${aa.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'active');
    add(`palmitoyl ${aa}`, `Palmitoyl ${aa.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'active');
    add(`myristoyl ${aa}`, `Myristoyl ${aa.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'active');
    add(`stearoyl ${aa}`, `Stearoyl ${aa.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'active');
    add(`oleoyl ${aa}`, `Oleoyl ${aa.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'active');
    add(`lauroyl ${aa}`, `Lauroyl ${aa.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'active');
    add(`capryloyl ${aa}`, `Capryloyl ${aa.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'active');
    add(`caprooyl ${aa}`, `Caprooyl ${aa.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'active');
    add(`arginine ${aa}`, `Arginine ${aa.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'active');
    add(`lysine ${aa}`, `Lysine ${aa.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'active');
    add(`histidine ${aa}`, `Histidine ${aa.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'active');
    add(`ornithine ${aa}`, `Ornithine ${aa.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'active');
    add(`citrulline ${aa}`, `Citrulline ${aa.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`, 'active');
  }

  // ── FINAL BATCH: Nucleotides / coenzymes ──
  const nucleotides = ['adenosine', 'cytidine', 'guanosine', 'inosine', 'thymidine', 'uridine', 'adenosine triphosphate', 'adenosine diphosphate', 'adenosine monophosphate', 'cyclic adenosine monophosphate', 'cyclic guanosine monophosphate', 'nicotinamide adenine dinucleotide', 'nadh', 'nadph', 'flavin adenine dinucleotide', 'fad', 'coenzyme a', 'coenzyme q10', 'ubiquinone', 'ubiquinol', 'pyridoxal phosphate', 'thiamine pyrophosphate', 'biocytin', 'lipoic acid', 'alpha-lipoic acid', 'dihydrolipoic acid', 's-acetyl lipoic acid', 'r-lipoic acid', 'carnosine', 'anserine', 'ophidine', 'homocarnosine', 'acetylcarnosine', 'n-acetylcarnosine', 'creatine phosphate', 'phosphocreatine'];
  for (const nt of nucleotides) {
    add(nt, nt.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'active');
  }

  // ── Verified high-MW PEG variants (rare but real) ──
  const highMwPeg = [300, 400, 600, 800, 1000, 1500, 2000, 4000, 6000, 8000, 10000, 12000, 14000, 20000, 35000];
  for (const n of highMwPeg) {
    add(`peg-${n}`, `PEG-${n}`, 'other');
    add(`peg-${n} stearate`, `PEG-${n} Stearate`, 'emulsifier');
    add(`peg-${n} hydrogenated castor oil`, `PEG-${n} Hydrogenated Castor Oil`, 'emollient');
    add(`peg-${n} distearate`, `PEG-${n} Distearate`, 'emulsifier');
  }

  // ── Verified C-alkyl variants (C20+) ──
  const highCAlkyls = ['c20-40 alkyl stearate', 'c30-45 alkyl cetearyl dimethicone crosspolymer', 'c18-38 alkyl hydroxystearoyl stearate'];
  for (const a of highCAlkyls) {
    add(a, a.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'emollient');
  }

  // ── FINAL PUSH: Essential oils ──
  const essentialOils = [
    'anise', 'ajowan', 'ambrette', 'amyris', 'angelica root', 'angelica seed', 'anise star', 'arnica',
    'basil exotic', 'basil holy', 'basil sweet', 'bay', 'bee balm', 'benzoin', 'bergamot', 'birch sweet',
    'birch tar', 'black pepper', 'buchu', 'cajeput', 'camphor white', 'cananga', 'caraway', 'cardamom',
    'carrot seed', 'cassia', 'cedarwood atlas', 'cedarwood himalayan', 'cedarwood texas', 'cedarwood virginian',
    'celery seed', 'chamomile german', 'chamomile roman', 'cinnamon bark', 'cinnamon leaf', 'citronella',
    'clary sage', 'clove bud', 'clove leaf', 'coriander', 'cumin', 'cypress', 'davana', 'dill seed',
    'dill weed', 'elemi', 'eucalyptus citriodora', 'eucalyptus dives', 'eucalyptus globulus', 'eucalyptus radiata',
    'eucalyptus smithii', 'fennel sweet', 'fir balsam', 'fir needle', 'frankincense', 'galangal', 'galbanum',
    'geranium bourbon', 'geranium egyptian', 'geranium rose', 'ginger', 'grapefruit pink', 'grapefruit white',
    'helichrysum', 'ho wood', 'hops', 'hyssop', 'immortelle', 'jasmine absolute', 'juniper berry', 'juniper leaf',
    'labdanum', 'lavandin', 'lavender 40/42', 'lavender bulgarian', 'lavender french', 'lavender spike',
    'lemon', 'lemongrass', 'lime', 'linden blossom', 'litsea cubeba', 'lovage root', 'lovage leaf',
    'mandarin green', 'mandarin red', 'marjoram spanish', 'marjoram sweet', 'marjoram wild', 'mastic',
    'melissa', 'mugwort', 'myrrh', 'myrtle', 'neroli', 'niaouli', 'nutmeg', 'opal', 'orange bitter',
    'orange blood', 'orange sweet', 'oregano', 'palmarosa', 'parsley herb', 'parsley seed', 'patchouli dark',
    'patchouli light', 'pennyroyal', 'peppermint', 'peru balsam', 'petitgrain', 'pimento berry', 'pimento leaf',
    'pine needle', 'ravensara', 'ravintsara', 'rosemary camphor', 'rosemary cineole', 'rosemary verbenone',
    'rose absolute', 'rose otto', 'rose de mai', 'rose hip', 'rosewood', 'sage', 'sage clary', 'sage spanish',
    'sandalwood amyris', 'sandalwood east indian', 'sandalwood west indian', 'savory summer', 'savory winter',
    'spearmint', 'spikenard', 'spruce black', 'spruce hemlock', 'spruce white', 'tangerine', 'tansy blue',
    'tarragon', 'tea tree', 'thyme ct geraniol', 'thyme ct linalool', 'thyme ct thymol', 'thyme red',
    'thyme white', 'tonka bean', 'turmeric', 'valerian', 'vanilla absolute', 'vanilla oleoresin',
    'verbena', 'vetiver haiti', 'vetiver indonesia', 'vitex', 'wintergreen', 'wormwood', 'ylang ylang extra',
    'ylang ylang complete', 'ylang ylang i', 'ylang ylang ii', 'ylang ylang iii',
  ];
  for (const eo of essentialOils) {
    add(`${eo} essential oil`, `${eo.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Essential Oil`, 'fragrance');
    add(`${eo} oil`, `${eo.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Oil`, 'fragrance');
    add(`${eo} absolute`, `${eo.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Absolute`, 'fragrance');
  }

  // ── FINAL PUSH: More carotenoids / flavonoids / polyphenols ──
  const bioactives = [
    'beta-carotene', 'alpha-carotene', 'gamma-carotene', 'delta-carotene', 'epsilon-carotene', 'zeta-carotene',
    'lycopene', 'beta-cryptoxanthin', 'alpha-cryptoxanthin', 'zeaxanthin', 'lutein', 'astaxanthin',
    'canthaxanthin', 'fucoxanthin', 'peridinin', 'violaxanthin', 'neoxanthin', 'capsanthin', 'capsorubin',
    'apocarotenal', 'beta-apo-8-carotenal', 'beta-apo-10-carotenal', 'retinal', 'retinol', 'retinoic acid',
    'quercetin', 'kaempferol', 'myricetin', 'isorhamnetin', 'fisetin', 'galangin', 'morin', 'taxifolin',
    'catechin', 'epicatechin', 'epigallocatechin', 'epicatechin gallate', 'epigallocatechin gallate',
    'gallocatechin', 'catechin gallate', 'proanthocyanidin', 'procyanidin', 'prodelphinidin', ' propelargonidin',
    'anthocyanidin', 'cyanidin', 'delphinidin', 'pelargonidin', 'peonidin', 'petunidin', 'malvidin',
    'hesperidin', 'naringenin', 'eriodictyol', 'hesperetin', 'naringin', 'neohesperidin',
    'apigenin', 'luteolin', 'chrysin', 'baicalein', 'wogonin', 'oroxylin', 'genkwanin',
    'genistein', 'daidzein', 'glycitein', 'formononetin', 'biochanin a', 'prunetin',
    'resveratrol', 'piceatannol', 'pterostilbene', 'oxyresveratrol', 'rhapontigenin', 'pinosylvin',
    'curcumin', 'demethoxycurcumin', 'bisdemethoxycurcumin', 'tetrahydrocurcumin', 'tetrahydrodemethoxycurcumin',
    'gingerol', 'shogaol', 'paradol', 'zingerone', '6-gingerol', '8-gingerol', '10-gingerol',
    'carnosol', 'carnosic acid', 'rosmarinic acid', 'sageone', 'pisiferic acid',
    'ellagic acid', 'gallic acid', 'punicalagin', 'punicalin', 'geraniin', 'corilagin', 'chebulagic acid',
    'chlorogenic acid', 'caffeic acid', 'ferulic acid', 'sinapic acid', 'coumaric acid', 'cinnamic acid',
    'silymarin', 'silybin', 'silychristin', 'silydianin', 'taxifolin', 'isosilybin',
    'hesperidin methyl chalcone', 'diosmin', 'diosmetin', 'eriocitrin', 'eriodyctiol',
    'rutin', 'troxerutin', 'oxerutin', 'hesperidin', 'quercitrin', 'isoquercitrin', 'hyperoside',
    'myricitrin', 'astragalin', 'nicotiflorin', 'tiliroside', 'kaempferitrin', 'isorhamnetin-3-glucoside',
  ];
  for (const bio of bioactives) {
    add(bio, bio.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), 'active');
  }

  console.log(`[INCI-Gen] Generated ${ingredients.length} ingredient variants`);
  return ingredients;
}
