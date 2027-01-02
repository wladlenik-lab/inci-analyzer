/**
 * Deterministic Human Product Thesis Engine.
 *
 * Translates an `AnalysisResult` into plain-language, 2-second takeaways for an
 * everyday user with zero cosmetic-chemistry background:
 *  - `tldr`  — 1 natural sentence describing what they are holding and what it does
 *  - `pros`  — 1–4 concrete benefits with familiar humanized ingredient names
 *  - `cons`  — 0–3 real user-facing problems (never REACH eco essays, never parser telemetry)
 *  - `usage` — practical timing label + concise skin/hair fit summary
 */

import type { AnalysisResult, DoseWarning, Ingredient, UserProfile } from '../../types';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { normalizeCategory, normalizeIngredientName } from '../../data/ingestRegistry';
import { isAuxiliaryIngredient } from '../auxiliaryIngredients';
import { detectHighDoseWarnings } from '../highDoseService';
import { resolveIngredientsByNamesSync } from '../ingredientDbService';
import { getCategoryConfig } from '../narrative/categoryConfig';
import type { NarrativeSurface } from '../narrative/types';
import { detectSensitiveSkinIrritantConflict } from '../profileContextAnalysis';
import { isPregnancyUnsafeIngredient } from '../retinoids';
import { getRuIngredientDisplayName } from '../ruIngredientNames';
import { isKnownUvFilter } from '../uvAnalysis';
import { hiddenFiltersText } from './hiddenFilters';
import {
  detectCleansingSystem,
  detectEmollientOrBarrierSystem,
  detectExfoliantSystem,
  detectHairConditioningSystem,
  detectHydratingOrSoothingOrActives,
  detectLipidOilSystem,
  detectRetinoidSystem,
  detectSpotActives,
  detectStylingSystem,
  detectUvSystem,
} from './functionalGroups';

// ═══════════════════════════════════════════════════════════════
//  PUBLIC TYPES
// ═══════════════════════════════════════════════════════════════

export interface ThesisItem {
  id: string;
  kind: 'pro' | 'con';
  severity?: 'warning' | 'danger';
  title: string;
  detail: string;
}

export interface ProductUsageHint {
  timing: 'am' | 'pm' | 'both' | 'wash_off';
  timingLabel: string;
  skinFitLabel: string | null;
}

export interface ProductThesesModel {
  tldr: string;
  pros: ThesisItem[];
  cons: ThesisItem[];
  usage: ProductUsageHint;
}

// ═══════════════════════════════════════════════════════════════
//  CURATED RU / EN HUMAN-FRIENDLY INGREDIENT DICTIONARY
// ═══════════════════════════════════════════════════════════════

interface HumanIngredientRule {
  pattern: RegExp;
  ru: string;
  /** Optional Russian instrumental form for natural "с <ингредиентом>" phrasing in TL;DR. */
  ruIns?: string;
  en: string;
  /** Group key used to deduplicate related variants (e.g. 4 ceramides → 1 entry). */
  group: string;
}

const HUMAN_INGREDIENT_RULES: readonly HumanIngredientRule[] = [
  // ── Humectants & Hydrators ──
  {
    pattern: /\bglycerin\b|\bglycerine\b/i,
    ru: 'глицерин',
    ruIns: 'глицерином',
    en: 'glycerin',
    group: 'glycerin',
  },
  {
    pattern: /\b(?:sodium\s+)?(?:acetylated\s+|hydrolyzed\s+)?hyaluron(?:ate|ic acid)\b/i,
    ru: 'гиалуроновая кислота',
    ruIns: 'гиалуроновой кислотой',
    en: 'hyaluronic acid',
    group: 'hyaluronic_acid',
  },
  {
    pattern: /\bpanthenol\b|\bd-panthenol\b|\bpanthenyl\b/i,
    ru: 'пантенол',
    ruIns: 'пантенолом',
    en: 'panthenol',
    group: 'panthenol',
  },
  {
    pattern: /\btrehalose\b/i,
    ru: 'трегалоза',
    ruIns: 'трегалозой',
    en: 'trehalose',
    group: 'trehalose',
  },
  {
    pattern: /\bbeta-?glucan\b/i,
    ru: 'бета-глюкан',
    ruIns: 'бета-глюканом',
    en: 'beta-glucan',
    group: 'beta_glucan',
  },
  { pattern: /^betaine$/i, ru: 'бетаин', ruIns: 'бетаином', en: 'betaine', group: 'betaine' },
  {
    pattern: /\b(?:hydroxyethyl\s+)?urea\b/i,
    ru: 'мочевина',
    ruIns: 'мочевиной',
    en: 'urea',
    group: 'urea',
  },
  {
    pattern: /\bsodium pca\b/i,
    ru: 'натрий PCA',
    ruIns: 'натрием PCA',
    en: 'sodium PCA',
    group: 'sodium_pca',
  },
  {
    pattern: /\bpolyglutamic acid\b/i,
    ru: 'полиглутаминовая кислота',
    ruIns: 'полиглутаминовой кислотой',
    en: 'polyglutamic acid',
    group: 'polyglutamic_acid',
  },
  { pattern: /\bectoin\b/i, ru: 'эктоин', ruIns: 'эктоином', en: 'ectoin', group: 'ectoin' },
  {
    pattern: /\bsorbitol\b/i,
    ru: 'сорбитол',
    ruIns: 'сорбитолом',
    en: 'sorbitol',
    group: 'sorbitol',
  },
  {
    pattern: /\bxylitol\b|\bxylitylglucoside\b/i,
    ru: 'ксилит',
    ruIns: 'ксилитом',
    en: 'xylitol',
    group: 'xylitol',
  },
  {
    pattern: /\berythritol\b/i,
    ru: 'эритритол',
    ruIns: 'эритритолом',
    en: 'erythritol',
    group: 'erythritol',
  },
  {
    pattern: /\binositol\b/i,
    ru: 'инозитол',
    ruIns: 'инозитолом',
    en: 'inositol',
    group: 'inositol',
  },
  {
    pattern: /\bsnail secretion filtrate\b|\bsnail mucin\b/i,
    ru: 'муцин улитки',
    ruIns: 'муцином улитки',
    en: 'snail mucin',
    group: 'snail_mucin',
  },
  { pattern: /\bhoney\b|^mel$/i, ru: 'мёд', ruIns: 'мёдом', en: 'honey', group: 'honey' },
  {
    pattern: /\b(?:arginine|glycine|serine|proline|alanine|glutamic acid|lysine)\b/i,
    ru: 'аминокислоты',
    ruIns: 'аминокислотами',
    en: 'amino acids',
    group: 'amino_acids',
  },

  // ── Barrier Lipids & Emollients ──
  {
    pattern: /\bceramide\b/i,
    ru: 'церамиды',
    ruIns: 'церамидами',
    en: 'ceramides',
    group: 'ceramides',
  },
  {
    pattern: /\bcholesterol\b/i,
    ru: 'холестерин',
    ruIns: 'холестерином',
    en: 'cholesterol',
    group: 'cholesterol',
  },
  {
    pattern: /\bphytosphingosine\b|\bsphingolipids\b/i,
    ru: 'фитосфингозин',
    ruIns: 'фитосфингозином',
    en: 'phytosphingosine',
    group: 'phytosphingosine',
  },
  {
    pattern: /\b(?:hydrogenated\s+)?lecithin\b/i,
    ru: 'лецитин',
    ruIns: 'лецитином',
    en: 'lecithin',
    group: 'lecithin',
  },
  {
    pattern: /\bphytosterols?\b/i,
    ru: 'фитостеролы',
    ruIns: 'фитостеролами',
    en: 'phytosterols',
    group: 'phytosterols',
  },
  {
    pattern: /\b(?:hemi)?squal(?:a|e)ne\b/i,
    ru: 'сквалан',
    ruIns: 'скваланом',
    en: 'squalane',
    group: 'squalane',
  },
  {
    pattern: /\bbutyrospermum parkii\b|\bshea butter\b/i,
    ru: 'масло ши',
    ruIns: 'маслом ши',
    en: 'shea butter',
    group: 'shea_butter',
  },
  {
    pattern: /\bsimmondsia chinensis\b|\bjojoba\b/i,
    ru: 'масло жожоба',
    ruIns: 'маслом жожоба',
    en: 'jojoba oil',
    group: 'jojoba_oil',
  },
  {
    pattern: /\bargania spinosa\b|\bargan oil\b/i,
    ru: 'аргановое масло',
    ruIns: 'аргановым маслом',
    en: 'argan oil',
    group: 'argan_oil',
  },
  {
    pattern: /\brosa canina\b|\brosehip\b/i,
    ru: 'масло шиповника',
    ruIns: 'маслом шиповника',
    en: 'rosehip oil',
    group: 'rosehip_oil',
  },
  {
    pattern: /\bcocos nucifera oil\b|\bcoconut oil\b/i,
    ru: 'кокосовое масло',
    ruIns: 'кокосовым маслом',
    en: 'coconut oil',
    group: 'coconut_oil',
  },
  {
    pattern: /\bolea europaea\b.*\boil\b|\bolive oil\b/i,
    ru: 'оливковое масло',
    ruIns: 'оливковым маслом',
    en: 'olive oil',
    group: 'olive_oil',
  },
  {
    pattern: /\bhelianthus annuus\b.*\boil\b|\bsunflower oil\b/i,
    ru: 'масло подсолнечника',
    ruIns: 'маслом подсолнечника',
    en: 'sunflower oil',
    group: 'sunflower_oil',
  },
  {
    pattern: /\bpersea gratissima\b.*\boil\b|\bavocado oil\b/i,
    ru: 'масло авокадо',
    ruIns: 'маслом авокадо',
    en: 'avocado oil',
    group: 'avocado_oil',
  },
  {
    pattern: /\bmacadamia\b.*\boil\b/i,
    ru: 'масло макадамии',
    ruIns: 'маслом макадамии',
    en: 'macadamia oil',
    group: 'macadamia_oil',
  },
  {
    pattern: /\bprunus amygdalus\b.*\boil\b|\bsweet almond oil\b/i,
    ru: 'миндальное масло',
    ruIns: 'миндальным маслом',
    en: 'sweet almond oil',
    group: 'almond_oil',
  },
  {
    pattern: /\bvitis vinifera\b.*\boil\b|\bgrape ?seed oil\b/i,
    ru: 'масло виноградной косточки',
    ruIns: 'маслом виноградной косточки',
    en: 'grapeseed oil',
    group: 'grapeseed_oil',
  },
  {
    pattern: /\bcamellia (?:japonica|oleifera)\b.*\boil\b/i,
    ru: 'масло камелии',
    ruIns: 'маслом камелии',
    en: 'camellia oil',
    group: 'camellia_oil',
  },
  {
    pattern: /\bricinus communis\b|\bcastor oil\b/i,
    ru: 'касторовое масло',
    ruIns: 'касторовым маслом',
    en: 'castor oil',
    group: 'castor_oil',
  },
  {
    pattern: /\btheobroma cacao\b.*\bbutter\b|\bcocoa butter\b/i,
    ru: 'масло какао',
    ruIns: 'маслом какао',
    en: 'cocoa butter',
    group: 'cocoa_butter',
  },
  {
    pattern: /\bmangifera indica\b.*\bbutter\b|\bmango butter\b/i,
    ru: 'масло манго',
    ruIns: 'маслом манго',
    en: 'mango butter',
    group: 'mango_butter',
  },
  {
    pattern: /\bcaprylic\/capric triglyceride\b/i,
    ru: 'триглицериды',
    ruIns: 'триглицеридами',
    en: 'caprylic triglycerides',
    group: 'triglycerides',
  },
  {
    pattern: /\b(?:cetearyl|cetyl|stearyl|behenyl) alcohol\b/i,
    ru: 'жирные спирты',
    ruIns: 'жирными спиртами',
    en: 'fatty alcohols',
    group: 'fatty_alcohols',
  },
  {
    pattern: /\bpetrolatum\b/i,
    ru: 'вазелин',
    ruIns: 'вазелином',
    en: 'petrolatum',
    group: 'petrolatum',
  },
  {
    pattern: /\bamodimethicone\b/i,
    ru: 'амодиметикон',
    ruIns: 'амодиметиконом',
    en: 'amodimethicone',
    group: 'amodimethicone',
  },
  {
    pattern: /\bdimethicon(?:e|ol)\b/i,
    ru: 'диметикон',
    ruIns: 'диметиконом',
    en: 'dimethicone',
    group: 'dimethicone',
  },

  // ── Soothing & Calming ──
  {
    pattern: /\bcentella asiatica\b/i,
    ru: 'центелла',
    ruIns: 'центеллой',
    en: 'centella',
    group: 'centella',
  },
  {
    pattern: /\bmadecassoside\b/i,
    ru: 'мадекассосид',
    ruIns: 'мадекассосидом',
    en: 'madecassoside',
    group: 'madecassoside',
  },
  {
    pattern: /\basiaticoside\b/i,
    ru: 'азиатикозид',
    ruIns: 'азиатикозидом',
    en: 'asiaticoside',
    group: 'asiaticoside',
  },
  {
    pattern: /\b(?:asiatic|madecassic) acid\b/i,
    ru: 'тритерпены центеллы',
    ruIns: 'тритерпенами центеллы',
    en: 'centella triterpenes',
    group: 'centella_acids',
  },
  {
    pattern: /\ballantoin\b/i,
    ru: 'аллантоин',
    ruIns: 'аллантоином',
    en: 'allantoin',
    group: 'allantoin',
  },
  {
    pattern: /\bbisabolol\b/i,
    ru: 'бисаболол',
    ruIns: 'бисабололом',
    en: 'bisabolol',
    group: 'bisabolol',
  },
  { pattern: /\baloe\b/i, ru: 'алоэ вера', ruIns: 'алоэ вера', en: 'aloe vera', group: 'aloe' },
  {
    pattern: /\bavena sativa\b|\bcolloidal oatmeal\b/i,
    ru: 'экстракт овса',
    ruIns: 'экстрактом овса',
    en: 'colloidal oat',
    group: 'oat',
  },
  {
    pattern: /\bchamomilla\b|\bchamomile\b/i,
    ru: 'ромашка',
    ruIns: 'ромашкой',
    en: 'chamomile',
    group: 'chamomile',
  },
  {
    pattern: /\bcalendula\b/i,
    ru: 'календула',
    ruIns: 'календулой',
    en: 'calendula',
    group: 'calendula',
  },
  {
    pattern: /\bdipotassium glycyrrhizate\b|\bglycyrrhiz/i,
    ru: 'экстракт солодки',
    ruIns: 'экстрактом солодки',
    en: 'licorice root',
    group: 'licorice',
  },
  {
    pattern: /\bcamellia sinensis\b|\bgreen tea\b/i,
    ru: 'зелёный чай',
    ruIns: 'зелёным чаем',
    en: 'green tea',
    group: 'green_tea',
  },
  {
    pattern: /\bartemisia\b|\bmugwort\b/i,
    ru: 'полынь',
    ruIns: 'полынью',
    en: 'mugwort',
    group: 'mugwort',
  },
  {
    pattern: /\bhouttuynia cordata\b/i,
    ru: 'хауттюйния',
    ruIns: 'хауттюйнией',
    en: 'heartleaf',
    group: 'heartleaf',
  },
  {
    pattern: /\bpropolis\b/i,
    ru: 'прополис',
    ruIns: 'прополисом',
    en: 'propolis',
    group: 'propolis',
  },
  {
    pattern: /\bhamamelis\b|\bwitch hazel\b/i,
    ru: 'гамамелис',
    ruIns: 'гамамелисом',
    en: 'witch hazel',
    group: 'witch_hazel',
  },
  {
    pattern: /\bcucumis sativus\b/i,
    ru: 'экстракт огурца',
    ruIns: 'экстрактом огурца',
    en: 'cucumber extract',
    group: 'cucumber',
  },

  // ── Probiotics / Ferments / Prebiotics ──
  {
    pattern: /\bbifida\b/i,
    ru: 'бифидобактерии',
    ruIns: 'бифидобактериями',
    en: 'bifida ferment',
    group: 'bifida',
  },
  {
    pattern: /\blactobacillus\b/i,
    ru: 'лактобактерии',
    ruIns: 'лактобактериями',
    en: 'lactobacillus ferment',
    group: 'lactobacillus',
  },
  {
    pattern: /\blactococcus\b/i,
    ru: 'лизат лактококков',
    ruIns: 'лизатом лактококков',
    en: 'lactococcus ferment',
    group: 'lactococcus',
  },
  {
    pattern: /\bgalactomyces\b/i,
    ru: 'галактомисис',
    ruIns: 'галактомисисом',
    en: 'galactomyces ferment',
    group: 'galactomyces',
  },
  {
    pattern: /\bsaccharomyces\b/i,
    ru: 'ферменты сахаромицетов',
    ruIns: 'ферментами сахаромицетов',
    en: 'saccharomyces ferment',
    group: 'saccharomyces',
  },
  {
    pattern: /\bleuconostoc\b/i,
    ru: 'фермент лейконостока',
    ruIns: 'ферментом лейконостока',
    en: 'leuconostoc ferment',
    group: 'leuconostoc',
  },
  {
    pattern: /\bstreptococcus thermophilus\b/i,
    ru: 'термофильный фермент',
    ruIns: 'термофильным ферментом',
    en: 'streptococcus ferment',
    group: 'streptococcus',
  },
  {
    pattern: /\bvitreoscilla ferment\b/i,
    ru: 'фермент витреосциллы',
    ruIns: 'ферментом витреосциллы',
    en: 'vitreoscilla ferment',
    group: 'vitreoscilla',
  },
  {
    pattern: /\b(?:pseudo)?alteromonas ferment\b/i,
    ru: 'морские ферменты',
    ruIns: 'морскими ферментами',
    en: 'marine ferments',
    group: 'marine_ferment',
  },
  {
    pattern: /\b(?:inulin|alpha-glucan oligosaccharide|fructooligosaccharides)\b/i,
    ru: 'пребиотики',
    ruIns: 'пребиотиками',
    en: 'prebiotics',
    group: 'prebiotics',
  },
  {
    pattern: /\brhamnose\b/i,
    ru: 'рамноза',
    ruIns: 'рамнозой',
    en: 'rhamnose',
    group: 'rhamnose',
  },
  {
    pattern: /\bferment (?:lysate|filtrate|extract)\b/i,
    ru: 'пробиотические ферменты',
    ruIns: 'пробиотическими ферментами',
    en: 'probiotic ferments',
    group: 'generic_ferment',
  },

  // ── Brightening & Antioxidants ──
  {
    pattern: /\bniacinamide\b/i,
    ru: 'ниацинамид',
    ruIns: 'ниацинамидом',
    en: 'niacinamide',
    group: 'niacinamide',
  },
  {
    pattern:
      /\b(?:3-o-ethyl\s+)?ascorbic acid\b|\bsodium ascorbyl phosphate\b|\bmagnesium ascorbyl phosphate\b|\bascorbyl glucoside\b|\bascorbyl tetraisopalmitate\b|\btetrahexyldecyl ascorbate\b|\bvitamin c\b/i,
    ru: 'витамин C',
    ruIns: 'витамином C',
    en: 'vitamin C',
    group: 'vitamin_c',
  },
  {
    pattern: /\btocopher(?:ol|yl acetate)\b|\bvitamin e\b/i,
    ru: 'витамин E',
    ruIns: 'витамином E',
    en: 'vitamin E',
    group: 'vitamin_e',
  },
  {
    pattern: /\btranexamic acid\b/i,
    ru: 'транексамовая кислота',
    ruIns: 'транексамовой кислотой',
    en: 'tranexamic acid',
    group: 'tranexamic_acid',
  },
  {
    pattern: /\bazelaic acid\b|\bpotassium azeloyl diglycinate\b/i,
    ru: 'азелаиновая кислота',
    ruIns: 'азелаиновой кислотой',
    en: 'azelaic acid',
    group: 'azelaic_acid',
  },
  {
    pattern: /\b(?:alpha-?)?arbutin\b/i,
    ru: 'арбутин',
    ruIns: 'арбутином',
    en: 'arbutin',
    group: 'arbutin',
  },
  {
    pattern: /\bkojic acid\b/i,
    ru: 'койевая кислота',
    ruIns: 'койевой кислотой',
    en: 'kojic acid',
    group: 'kojic_acid',
  },
  {
    pattern: /\bferulic acid\b/i,
    ru: 'феруловая кислота',
    ruIns: 'феруловой кислотой',
    en: 'ferulic acid',
    group: 'ferulic_acid',
  },
  {
    pattern: /\bresveratrol\b/i,
    ru: 'ресвератрол',
    ruIns: 'ресвератролом',
    en: 'resveratrol',
    group: 'resveratrol',
  },
  {
    pattern: /\bubiquinone\b|\bcoenzyme q10\b/i,
    ru: 'коэнзим Q10',
    ruIns: 'коэнзимом Q10',
    en: 'coenzyme Q10',
    group: 'coq10',
  },
  {
    pattern: /\bglutathione\b/i,
    ru: 'глутатион',
    ruIns: 'глутатионом',
    en: 'glutathione',
    group: 'glutathione',
  },
  {
    pattern: /\bastaxanthin\b/i,
    ru: 'астаксантин',
    ruIns: 'астаксантином',
    en: 'astaxanthin',
    group: 'astaxanthin',
  },
  {
    pattern: /\bisobutylamido thiazolyl resorcinol\b|\bthiamidol\b/i,
    ru: 'тиамидол',
    ruIns: 'тиамидолом',
    en: 'thiamidol',
    group: 'thiamidol',
  },
  {
    pattern: /\b(?:4-butyl|hexyl|phenylethyl)\s*resorcinol\b/i,
    ru: 'производные резорцинола',
    ruIns: 'производными резорцинола',
    en: 'resorcinol derivatives',
    group: 'resorcinol',
  },
  {
    pattern: /\bacetyl glucosamine\b/i,
    ru: 'ацетилглюкозамин',
    ruIns: 'ацетилглюкозамином',
    en: 'acetyl glucosamine',
    group: 'acetyl_glucosamine',
  },

  // ── Retinoids & Anti-Aging ──
  {
    pattern: /\bhydroxypinacolone retinoate\b|\bgranactive retinoid\b/i,
    ru: 'HPR-ретиноид',
    ruIns: 'HPR-ретиноидом',
    en: 'HPR retinoid',
    group: 'hpr',
  },
  {
    pattern: /\bretinal(?:dehyde)?\b/i,
    ru: 'ретиналь',
    ruIns: 'ретиналем',
    en: 'retinal',
    group: 'retinal',
  },
  {
    pattern: /\bretinyl\s+(?:palmitate|acetate|propionate|linoleate)\b/i,
    ru: 'эфир ретинола',
    ruIns: 'эфиром ретинола',
    en: 'retinyl ester',
    group: 'retinyl_ester',
  },
  {
    pattern: /\bretinyl retinoate\b/i,
    ru: 'ретинил ретиноат',
    ruIns: 'ретинил ретиноатом',
    en: 'retinyl retinoate',
    group: 'retinyl_retinoate',
  },
  { pattern: /\bretinol\b/i, ru: 'ретинол', ruIns: 'ретинолом', en: 'retinol', group: 'retinol' },
  {
    pattern: /\badapalene\b/i,
    ru: 'адапален',
    ruIns: 'адапаленом',
    en: 'adapalene',
    group: 'adapalene',
  },
  {
    pattern: /\btretinoin\b/i,
    ru: 'третиноин',
    ruIns: 'третиноином',
    en: 'tretinoin',
    group: 'tretinoin',
  },
  {
    pattern: /\bbakuchiol\b/i,
    ru: 'бакучиол',
    ruIns: 'бакучиолом',
    en: 'bakuchiol',
    group: 'bakuchiol',
  },
  {
    pattern: /\badenosine\b/i,
    ru: 'аденозин',
    ruIns: 'аденозином',
    en: 'adenosine',
    group: 'adenosine',
  },
  {
    pattern: /\bcopper tripeptide-1\b|\bcopper peptide\b/i,
    ru: 'медные пептиды',
    ruIns: 'медными пептидами',
    en: 'copper peptides',
    group: 'copper_peptides',
  },
  {
    pattern: /\bsh-oligopeptide-78\b|\bbis-aminopropyl diglycol dimaleate\b/i,
    ru: 'бонд-билдер',
    ruIns: 'бонд-билдером',
    en: 'bond builder',
    group: 'bond_builder',
  },
  { pattern: /peptide/i, ru: 'пептиды', ruIns: 'пептидами', en: 'peptides', group: 'peptides' },
  { pattern: /\bpdrn\b|\bsodium dna\b/i, ru: 'PDRN', ruIns: 'PDRN', en: 'PDRN', group: 'pdrn' },

  // ── Exfoliants & Anti-Acne ──
  {
    pattern: /\bcapryloyl salicylic acid\b/i,
    ru: 'каприлоил салициловая кислота (LHA)',
    ruIns: 'каприлоил салициловой кислотой',
    en: 'capryloyl salicylic acid (LHA)',
    group: 'capryloyl_salicylic_acid',
  },
  {
    pattern: /\bsalicylic acid\b|\bbetaine salicylate\b/i,
    ru: 'салициловая кислота',
    ruIns: 'салициловой кислотой',
    en: 'salicylic acid',
    group: 'salicylic_acid',
  },
  {
    pattern: /\bglycolic acid\b/i,
    ru: 'гликолевая кислота',
    ruIns: 'гликолевой кислотой',
    en: 'glycolic acid',
    group: 'glycolic_acid',
  },
  {
    pattern: /\blactic acid\b/i,
    ru: 'молочная кислота',
    ruIns: 'молочной кислотой',
    en: 'lactic acid',
    group: 'lactic_acid',
  },
  {
    pattern: /\bmandelic acid\b/i,
    ru: 'миндальная кислота',
    ruIns: 'миндальной кислотой',
    en: 'mandelic acid',
    group: 'mandelic_acid',
  },
  {
    pattern: /\bgluconolactone\b/i,
    ru: 'глюконолактон (PHA)',
    ruIns: 'глюконолактоном (PHA)',
    en: 'gluconolactone (PHA)',
    group: 'gluconolactone',
  },
  {
    pattern: /\blactobionic acid\b|\bmaltobionic acid\b/i,
    ru: 'PHA-кислоты',
    ruIns: 'PHA-кислотами',
    en: 'PHA acids',
    group: 'pha_acids',
  },
  { pattern: /\bpapain\b/i, ru: 'папаин', ruIns: 'папаином', en: 'papain', group: 'papain' },
  {
    pattern: /\bbromelain\b/i,
    ru: 'бромелаин',
    ruIns: 'бромелаином',
    en: 'bromelain',
    group: 'bromelain',
  },
  {
    pattern: /\bbenzoyl peroxide\b/i,
    ru: 'бензоилпероксид',
    ruIns: 'бензоилпероксидом',
    en: 'benzoyl peroxide',
    group: 'benzoyl_peroxide',
  },
  { pattern: /\bsulfur\b/i, ru: 'сера', ruIns: 'серой', en: 'sulfur', group: 'sulfur' },
  {
    pattern: /\bzinc (?:pca|gluconate|sulfate)\b/i,
    ru: 'цинк',
    ruIns: 'цинком',
    en: 'zinc',
    group: 'zinc',
  },
  {
    pattern: /\bsuccinic acid\b/i,
    ru: 'янтарная кислота',
    ruIns: 'янтарной кислотой',
    en: 'succinic acid',
    group: 'succinic_acid',
  },
  {
    pattern: /\bkaolin\b|\bbentonite\b|\bmoroccan lava clay\b|\bghassoul\b/i,
    ru: 'глина',
    ruIns: 'глиной',
    en: 'clay',
    group: 'clay',
  },
  {
    pattern: /\bcharcoal\b/i,
    ru: 'активированный уголь',
    ruIns: 'активированным углём',
    en: 'charcoal',
    group: 'charcoal',
  },

  // ── UV Filters ──
  {
    pattern: /\bbis-ethylhexyloxyphenol methoxyphenyl triazine\b|\btinosorb s\b/i,
    ru: 'Тиносорб S',
    en: 'Tinosorb S',
    group: 'tinosorb_s',
  },
  {
    pattern: /\bmethylene bis-benzotriazolyl tetramethylbutylphenol\b|\btinosorb m\b/i,
    ru: 'Тиносорб M',
    en: 'Tinosorb M',
    group: 'tinosorb_m',
  },
  {
    pattern: /\bethylhexyl triazone\b|\buvinul t\s*150\b/i,
    ru: 'Ювинул T 150',
    en: 'Uvinul T 150',
    group: 'uvinul_t150',
  },
  {
    pattern: /\bdiethylamino hydroxybenzoyl hexyl benzoate\b|\buvinul a plus\b/i,
    ru: 'Ювинул A Plus',
    en: 'Uvinul A Plus',
    group: 'uvinul_a_plus',
  },
  {
    pattern: /\bdiethylhexyl butamido triazone\b|\buvasorb heb\b/i,
    ru: 'Искотризинол',
    en: 'Uvasorb HEB',
    group: 'uvasorb_heb',
  },
  {
    pattern: /\bmethoxypropylamino cyclohexenylidene ethoxyethylcyanoacetate\b|\bmexoryl 400\b/i,
    ru: 'Мексорил 400',
    en: 'Mexoryl 400',
    group: 'mexoryl_400',
  },
  {
    pattern: /\bterephthalylidene dicamphor sulfonic acid\b|\bmexoryl sx\b/i,
    ru: 'Мексорил SX',
    en: 'Mexoryl SX',
    group: 'mexoryl_sx',
  },
  {
    pattern: /\bdrometrizole trisiloxane\b|\bmexoryl xl\b/i,
    ru: 'Мексорил XL',
    en: 'Mexoryl XL',
    group: 'mexoryl_xl',
  },
  {
    pattern: /\bphenylene bis-diphenyltriazine\b|\btriasorb\b/i,
    ru: 'Триасорб',
    en: 'TriAsorB',
    group: 'triasorb',
  },
  {
    pattern: /\btris-biphenyl triazine\b|\btinosorb a2b\b/i,
    ru: 'Тиносорб A2B',
    en: 'Tinosorb A2B',
    group: 'tinosorb_a2b',
  },
  {
    pattern: /\bzinc oxide\b/i,
    ru: 'оксид цинка',
    ruIns: 'оксидом цинка',
    en: 'zinc oxide',
    group: 'zinc_oxide',
  },
  {
    pattern: /\btitanium dioxide\b/i,
    ru: 'диоксид титана',
    ruIns: 'диоксидом титана',
    en: 'titanium dioxide',
    group: 'titanium_dioxide',
  },
  {
    pattern: /\bbutyl methoxydibenzoylmethane\b|\bavobenzone\b/i,
    ru: 'авобензон',
    en: 'avobenzone',
    group: 'avobenzone',
  },
  { pattern: /\boctocrylene\b/i, ru: 'октокрилен', en: 'octocrylene', group: 'octocrylene' },
  {
    pattern: /\bethylhexyl salicylate\b|\boctisalate\b/i,
    ru: 'октисалат',
    en: 'octisalate',
    group: 'octisalate',
  },
  { pattern: /\bhomosalate\b/i, ru: 'гомосалат', en: 'homosalate', group: 'homosalate' },
  {
    pattern: /\bethylhexyl methoxycinnamate\b|\boctinoxate\b/i,
    ru: 'октиноксат',
    en: 'octinoxate',
    group: 'octinoxate',
  },

  // ── Surfactants (Mild & Harsh) ──
  {
    pattern: /\bsodium (?:cocoyl|lauroyl methyl|cocoyl methyl) isethionate\b/i,
    ru: 'кокоил изетионат',
    en: 'cocoyl isethionate',
    group: 'cocoyl_isethionate',
  },
  {
    pattern: /\bcocamidopropyl betaine\b|\bcoco-?betaine\b/i,
    ru: 'кокамидопропил бетаин',
    en: 'cocamidopropyl betaine',
    group: 'cocamidopropyl_betaine',
  },
  {
    pattern: /\b(?:coco|decyl|lauryl|caprylyl\/capryl|capryl\/caprylyl)[- ]glucoside\b/i,
    ru: 'мягкие глюкозиды',
    en: 'mild glucosides',
    group: 'mild_glucosides',
  },
  {
    pattern: /\b(?:sodium|disodium|potassium|tea)[- ](?:cocoyl|lauroyl) glutamate\b/i,
    ru: 'аминокислотные ПАВ',
    en: 'amino-acid surfactants',
    group: 'glutamate_surfactants',
  },
  {
    pattern: /\b(?:sodium|potassium) cocoyl glycinate\b/i,
    ru: 'глицинатные ПАВ',
    en: 'glycinate surfactants',
    group: 'glycinate_surfactants',
  },
  {
    pattern: /\bsodium methyl (?:cocoyl|oleoyl) taurate\b/i,
    ru: 'тауратные ПАВ',
    en: 'taurate surfactants',
    group: 'taurate_surfactants',
  },
  {
    pattern: /\bsodium (?:lauroyl|cocoyl|myristoyl) sarcosinate\b/i,
    ru: 'саркозинатные ПАВ',
    en: 'sarcosinate surfactants',
    group: 'sarcosinate_surfactants',
  },
  {
    pattern: /\b(?:disodium|sodium) (?:coco|lauro)ampho(?:di)?acetate\b/i,
    ru: 'амфоацетатные ПАВ',
    en: 'amphoacetate surfactants',
    group: 'amphoacetate',
  },
  { pattern: /\bpoloxamer\s*\d*\b/i, ru: 'полоксамер', en: 'poloxamer', group: 'poloxamer' },
  {
    pattern:
      /\bpeg-\d+\s+(?:caprylic\/capric glycerides|glyceryl (?:cocoate|(?:tri)?isostearate))\b/i,
    ru: 'мягкие мицеллярные эмульгаторы',
    en: 'mild micellar emulsifiers',
    group: 'micellar_emulsifiers',
  },
  { pattern: /\bsodium lauryl sulfate\b|^sls$/i, ru: 'SLS', en: 'SLS', group: 'sls' },
  { pattern: /\bsodium laureth sulfate\b|^sles$/i, ru: 'SLES', en: 'SLES', group: 'sles' },
  {
    pattern: /\bammonium laur(?:yl|eth) sulfate\b|^als$/i,
    ru: 'ALS',
    en: 'ALS',
    group: 'als',
  },
  {
    pattern: /\bsodium c14-1[68] olefin sulfonate\b/i,
    ru: 'олефинсульфонат',
    en: 'olefin sulfonate',
    group: 'olefin_sulfonate',
  },
  {
    pattern: /\bsodium coco[- ]sulfate\b/i,
    ru: 'кокосульфат натрия',
    en: 'sodium coco-sulfate',
    group: 'coco_sulfate',
  },
  {
    pattern:
      /\b(?:sodium|potassium) (?:cocoate|palmate|palm kernelate|olivate|laurate|myristate|stearate|palmitate)\b|\(saponified\)/i,
    ru: 'омыленные кислоты (мыло)',
    en: 'saponified soap base',
    group: 'alkaline_soap',
  },

  // ── Hair & Scalp Actives ──
  {
    pattern: /\b(?:hydrolyzed\s+)?keratin\b/i,
    ru: 'кератин',
    ruIns: 'кератином',
    en: 'keratin',
    group: 'keratin',
  },
  {
    pattern: /\b(?:hydrolyzed\s+)?silk\b|\bsilk amino acids\b/i,
    ru: 'протеины шёлка',
    ruIns: 'протеинами шёлка',
    en: 'silk proteins',
    group: 'silk_proteins',
  },
  {
    pattern:
      /\bhydrolyzed\b.*\b(?:protein|wheat|oat|rice|soy|quinoa|collagen|elastin|corn)\b|\bwheat amino acids\b/i,
    ru: 'гидролизованные протеины',
    ruIns: 'гидролизованными протеинами',
    en: 'hydrolyzed proteins',
    group: 'hydrolyzed_proteins',
  },
  {
    pattern: /\bbehentrimonium\b/i,
    ru: 'бегентримониум',
    ruIns: 'бегентримониумом',
    en: 'behentrimonium',
    group: 'behentrimonium',
  },
  {
    pattern: /\bcetrimonium\b/i,
    ru: 'цетримониум',
    ruIns: 'цетримониумом',
    en: 'cetrimonium',
    group: 'cetrimonium',
  },
  {
    pattern: /\b(?:stear|brassic|behen)amidopropyl dimethylamine\b/i,
    ru: 'кондиционирующие амины',
    ruIns: 'кондиционирующими аминами',
    en: 'conditioning amines',
    group: 'cond_amines',
  },
  {
    pattern: /\bpolyquaternium-\d+\b|\bguar hydroxypropyltrimonium\b/i,
    ru: 'поликватерниумы',
    ruIns: 'поликватерниумами',
    en: 'polyquaterniums',
    group: 'polyquaterniums',
  },
  {
    pattern: /\bpiroctone olamine\b/i,
    ru: 'пироктон оламин',
    ruIns: 'пироктон оламином',
    en: 'piroctone olamine',
    group: 'piroctone_olamine',
  },
  {
    pattern: /\bketoconazole\b/i,
    ru: 'кетоконазол',
    ruIns: 'кетоконазолом',
    en: 'ketoconazole',
    group: 'ketoconazole',
  },
  {
    pattern: /\bzinc pyrithione\b/i,
    ru: 'пиритион цинка',
    ruIns: 'пиритионом цинка',
    en: 'zinc pyrithione',
    group: 'zinc_pyrithione',
  },
  {
    pattern: /\bselenium sulfide\b/i,
    ru: 'сульфид селена',
    ruIns: 'сульфидом селена',
    en: 'selenium sulfide',
    group: 'selenium_sulfide',
  },
  {
    pattern: /\bclimbazole\b/i,
    ru: 'климбазол',
    ruIns: 'климбазолом',
    en: 'climbazole',
    group: 'climbazole',
  },
  { pattern: /\bcaffeine\b/i, ru: 'кофеин', ruIns: 'кофеином', en: 'caffeine', group: 'caffeine' },
  { pattern: /\bbiotin\b/i, ru: 'биотин', ruIns: 'биотином', en: 'biotin', group: 'biotin' },
  {
    pattern: /\bdiaminopyrimidine oxide\b|\baminexil\b/i,
    ru: 'аминексил',
    ruIns: 'аминексилом',
    en: 'aminexil',
    group: 'aminexil',
  },
  {
    pattern: /\bpvp\b|\bvp\/va copolymer\b|\bacrylates copolymer\b/i,
    ru: 'фиксирующие полимеры',
    ruIns: 'фиксирующими полимерами',
    en: 'hold polymers',
    group: 'hold_polymers',
  },

  // ── Irritants, Solvents, Allergens, Banned ──
  {
    pattern: /\balcohol denat\.?\b|\bdenatured alcohol\b|\bsd alcohol\b|\bethanol\b|^alcohol$/i,
    ru: 'денатурированный спирт',
    en: 'denatured alcohol',
    group: 'alcohol_denat',
  },
  {
    pattern: /\bisopropyl alcohol\b/i,
    ru: 'изопропиловый спирт',
    en: 'isopropyl alcohol',
    group: 'isopropyl_alcohol',
  },
  {
    pattern: /\bparfum\b|\bfragrance\b|\bperfume\b|^aroma$/i,
    ru: 'отдушка',
    en: 'fragrance',
    group: 'fragrance',
  },
  { pattern: /\blimonene\b/i, ru: 'лимонен', en: 'limonene', group: 'limonene' },
  { pattern: /\blinalool\b/i, ru: 'линалоол', en: 'linalool', group: 'linalool' },
  { pattern: /\bcitronellol\b/i, ru: 'цитронеллол', en: 'citronellol', group: 'citronellol' },
  { pattern: /\bgeraniol\b/i, ru: 'гераниол', en: 'geraniol', group: 'geraniol' },
  { pattern: /\bcitral\b/i, ru: 'цитраль', en: 'citral', group: 'citral' },
  { pattern: /\beugenol\b/i, ru: 'эвгенол', en: 'eugenol', group: 'eugenol' },
  { pattern: /\bcoumarin\b/i, ru: 'кумарин', en: 'coumarin', group: 'coumarin' },
  {
    pattern: /\bhexyl cinnamal\b/i,
    ru: 'гексилциннамал',
    en: 'hexyl cinnamal',
    group: 'hexyl_cinnamal',
  },
  {
    pattern: /\bbenzyl salicylate\b/i,
    ru: 'бензилсалицилат',
    en: 'benzyl salicylate',
    group: 'benzyl_salicylate',
  },
  {
    pattern: /\balpha-isomethyl ionone\b/i,
    ru: 'альфа-изометилионон',
    en: 'alpha-isomethyl ionone',
    group: 'alpha_isomethyl_ionone',
  },
  {
    pattern: /\bbutylphenyl methylpropional\b|\blilial\b/i,
    ru: 'Лилиаль',
    en: 'Lilial',
    group: 'lilial',
  },
  {
    pattern: /\bhydroxyisohexyl 3-cyclohexene carboxaldehyde\b|\blyral\b/i,
    ru: 'Лираль',
    en: 'Lyral',
    group: 'lyral',
  },
  {
    pattern: /\blavandula\b.*\boil\b|\blavender oil\b/i,
    ru: 'эфирное масло лаванды',
    en: 'lavender oil',
    group: 'lavender_oil',
  },
  {
    pattern: /\bmentha piperita\b.*\boil\b|\bpeppermint oil\b|\bmenthol\b/i,
    ru: 'ментол и масло мяты',
    en: 'menthol / peppermint oil',
    group: 'menthol',
  },
  {
    pattern:
      /\bcitrus\s+(?:limon|aurantium|paradisi|sinensis|bergamia|nobilis|grandis)\b.*\boil\b/i,
    ru: 'цитрусовые эфирные масла',
    en: 'citrus essential oils',
    group: 'citrus_eo',
  },
  {
    pattern: /\beucalyptus\b.*\boil\b/i,
    ru: 'эфирное масло эвкалипта',
    en: 'eucalyptus oil',
    group: 'eucalyptus_eo',
  },
  {
    pattern: /\bmelaleuca alternifolia\b|\btea tree\b/i,
    ru: 'масло чайного дерева',
    en: 'tea tree oil',
    group: 'tea_tree_oil',
  },
  {
    pattern: /\brosmarinus officinalis\b.*\boil\b|\brosemary oil\b/i,
    ru: 'эфирное масло розмарина',
    en: 'rosemary oil',
    group: 'rosemary_eo',
  },
  {
    pattern: /\bpelargonium\b.*\boil\b|\bcananga odorata\b.*\boil\b|\bcymbopogon\b.*\boil\b/i,
    ru: 'эфирные масла',
    en: 'essential oils',
    group: 'other_eo',
  },
  {
    pattern: /\bisopropyl myristate\b/i,
    ru: 'изопропилмиристат',
    en: 'isopropyl myristate',
    group: 'isopropyl_myristate',
  },
  {
    pattern: /\bisopropyl palmitate\b/i,
    ru: 'изопропилпальмитат',
    en: 'isopropyl palmitate',
    group: 'isopropyl_palmitate',
  },
  { pattern: /\bhydroquinone\b/i, ru: 'гидрохинон', en: 'hydroquinone', group: 'hydroquinone' },
  {
    pattern: /\bcyclotetrasiloxane\b/i,
    ru: 'циклотетрасилоксан (D4)',
    en: 'cyclotetrasiloxane (D4)',
    group: 'd4',
  },
  { pattern: /\bformaldehyde\b/i, ru: 'формальдегид', en: 'formaldehyde', group: 'formaldehyde' },
];

function stripConcentrationClutter(name: string): string {
  return name
    .replace(/\([^)]*(?:%|ppm|mg\/g)[^)]*\)/gi, '')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:%|ppm)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchHumanRule(rawName: string): HumanIngredientRule | undefined {
  const cleaned = stripConcentrationClutter(rawName);
  const norm = normalizeIngredientName(cleaned);
  for (const rule of HUMAN_INGREDIENT_RULES) {
    if (rule.pattern.test(cleaned) || (norm && rule.pattern.test(norm))) {
      return rule;
    }
  }
  return undefined;
}

function humanizeSingle(
  rawName: string,
  language: 'ru' | 'en',
  ruCase: 'nom' | 'ins' = 'nom',
): { label: string; group: string; curated: boolean } {
  const rule = matchHumanRule(rawName);
  if (rule) {
    return {
      label: language === 'ru' ? (ruCase === 'ins' ? (rule.ruIns ?? rule.ru) : rule.ru) : rule.en,
      group: rule.group,
      curated: true,
    };
  }
  const cleaned = stripConcentrationClutter(rawName);
  const norm = normalizeIngredientName(cleaned);
  if (language === 'ru') {
    const ruFallback = getRuIngredientDisplayName(cleaned) ?? getRuIngredientDisplayName(norm);
    if (ruFallback) {
      const lowered = /^[A-ZА-Я]{2,}/.test(ruFallback)
        ? ruFallback
        : ruFallback.charAt(0).toLowerCase() + ruFallback.slice(1);
      return { label: lowered, group: norm || cleaned.toLowerCase(), curated: true };
    }
  }
  return {
    label: cleaned || rawName.trim(),
    group: norm || rawName.trim().toLowerCase(),
    curated: false,
  };
}

function collectHumanizedLabels(
  names: readonly string[],
  language: 'ru' | 'en',
  maxCount = 3,
  ruCase: 'nom' | 'ins' = 'nom',
): string[] {
  const curatedOut: string[] = [];
  const fallbackOut: string[] = [];
  const seenGroups = new Set<string>();
  const seenLabels = new Set<string>();

  for (const raw of names) {
    if (!raw?.trim()) continue;
    const item = humanizeSingle(raw, language, ruCase);
    const labelKey = item.label.toLowerCase();
    if (!item.label || seenGroups.has(item.group) || seenLabels.has(labelKey)) continue;
    seenGroups.add(item.group);
    seenLabels.add(labelKey);
    if (item.curated) curatedOut.push(item.label);
    else fallbackOut.push(item.label);
  }

  return [...curatedOut, ...fallbackOut].slice(0, maxCount);
}

/** Formats " с <инструм.>" / " со <инструм.>" in RU or " with <list>" in EN. */
function withIngredientClause(
  names: readonly string[],
  language: 'ru' | 'en',
  maxCount = 2,
): string {
  const items = collectHumanizedLabels(names, language, maxCount, 'ins');
  if (items.length === 0) return '';
  const joined = joinHumanList(items, language);
  if (language === 'en') return ` with ${joined}`;
  const prep = /^[сзшж][бвгджзклмнпрстфхцчшщ]/i.test(items[0]) ? 'со' : 'с';
  return ` ${prep} ${joined}`;
}

function joinHumanList(items: readonly string[], language: 'ru' | 'en'): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) {
    return language === 'ru' ? `${items[0]} и ${items[1]}` : `${items[0]} and ${items[1]}`;
  }
  const head = items.slice(0, -1).join(', ');
  const tail = items[items.length - 1];
  return language === 'ru' ? `${head} и ${tail}` : `${head}, and ${tail}`;
}

function formatIngredients(
  names: readonly string[],
  language: 'ru' | 'en',
  maxCount = 3,
): { text: string; count: number; items: string[] } {
  const items = collectHumanizedLabels(names, language, maxCount);
  return { text: joinHumanList(items, language), count: items.length, items };
}

function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function lowercaseFirst(text: string): string {
  if (!text) return text;
  if (/^(?:SPF|UV|UVA|UVB|BHA|AHA|PHA|SLS|SLES|ALS|HPR|PDRN|EU)\b/.test(text)) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * Strips repeated leading title prefixes from `categoryFit.explanationRu`/`explanationEn`
 * so `title` and `detail` never repeat the same phrase back-to-back.
 */
function stripLeadingTitlePrefix(title: string, explanation: string): string {
  const cleanTitle = title.trim();
  const cleanExp = explanation.trim();
  if (!cleanTitle || !cleanExp) return cleanExp;

  const candidates = [cleanTitle];
  const dashSplit = cleanTitle.split(/\s+[—–-]\s+/);
  if (dashSplit.length > 1 && dashSplit[0].trim().length >= 6) {
    candidates.push(dashSplit[0].trim());
  }

  const lowerExp = cleanExp.toLowerCase();
  for (const prefix of candidates) {
    const lowerPrefix = prefix.toLowerCase();
    if (!lowerExp.startsWith(lowerPrefix)) continue;
    const afterPrefix = cleanExp.slice(prefix.length);
    // Only strip when followed by a clause separator (dash, colon, period),
    // never mid-sentence (e.g. "no UV filters" followed by " were found").
    if (!/^\s*(?:[—–\-:.;]+|\s*$)/.test(afterPrefix)) continue;
    const rest = afterPrefix.replace(/^[\s—–\-:.;]+/, '').trim();
    if (rest.length > 0) {
      return capitalizeFirst(rest);
    }
  }
  return cleanExp;
}

// ═══════════════════════════════════════════════════════════════
//  EXTRA SIGNAL DETECTORS
// ═══════════════════════════════════════════════════════════════

const PROBIOTIC_PATTERNS: readonly RegExp[] = [
  /\bbifida\b/i,
  /\blactobacillus\b/i,
  /\blactococcus\b/i,
  /\bgalactomyces\b/i,
  /\bsaccharomyces\b/i,
  /\bleuconostoc\b/i,
  /\bstreptococcus thermophilus\b/i,
  /\bvitreoscilla ferment\b/i,
  /\b(?:pseudo)?alteromonas ferment\b/i,
  /\bbacillus ferment\b/i,
  /\bferment lysate\b/i,
  /\bferment filtrate\b/i,
  /\bferment extract\b/i,
];

const PREBIOTIC_PATTERNS: readonly RegExp[] = [
  /\binulin\b/i,
  /\balpha-glucan oligosaccharide\b/i,
  /\bfructooligosaccharides\b/i,
  /\bxylitol\b/i,
  /\brhamnose\b/i,
];

const HERO_HUMECTANT_PATTERNS: readonly RegExp[] = [
  /\bglycerin\b|\bglycerine\b/i,
  /\bhyaluron(?:ate|ic acid)\b/i,
  /\bpanthenol\b/i,
  /\btrehalose\b/i,
  /\bbeta-?glucan\b/i,
  /^betaine$/i,
  /\b(?:hydroxyethyl\s+)?urea\b/i,
  /\bectoin\b/i,
  /\bsodium pca\b/i,
  /\bpolyglutamic acid\b/i,
  /\bsorbitol\b/i,
  /\bxylitol\b|\bxylitylglucoside\b/i,
  /\berythritol\b/i,
  /\bsnail secretion filtrate\b|\bsnail mucin\b/i,
  /\bhoney\b|^mel$/i,
  /\b(?:arginine|glycine|serine|proline)\b/i,
];

const SOOTHING_PATTERNS: readonly RegExp[] = [
  /\bcentella asiatica\b/i,
  /\bmadecassoside\b/i,
  /\basiaticoside\b/i,
  /\b(?:asiatic|madecassic) acid\b/i,
  /\ballantoin\b/i,
  /\bbisabolol\b/i,
  /\bpanthenol\b/i,
  /\baloe\b/i,
  /\bavena sativa\b|\bcolloidal oatmeal\b/i,
  /\bchamomilla\b|\bchamomile\b/i,
  /\bcalendula\b/i,
  /\bdipotassium glycyrrhizate\b|\bglycyrrhiz/i,
  /\bcamellia sinensis\b/i,
  /\bartemisia\b|\bmugwort\b/i,
  /\bhouttuynia cordata\b/i,
  /\bectoin\b/i,
  /\bbeta-?glucan\b/i,
  /\bpropolis\b/i,
];

const BRIGHTENING_PATTERNS: readonly RegExp[] = [
  /\bniacinamide\b/i,
  /\b(?:3-o-ethyl\s+)?ascorbic acid\b|\bsodium ascorbyl phosphate\b|\bmagnesium ascorbyl phosphate\b|\bascorbyl glucoside\b|\bascorbyl tetraisopalmitate\b|\btetrahexyldecyl ascorbate\b|\bvitamin c\b/i,
  /\btranexamic acid\b/i,
  /\bazelaic acid\b|\bpotassium azeloyl diglycinate\b/i,
  /\b(?:alpha-?)?arbutin\b/i,
  /\bkojic acid\b/i,
  /\bisobutylamido thiazolyl resorcinol\b|\bthiamidol\b/i,
  /\b(?:4-butyl|hexyl|phenylethyl)\s*resorcinol\b/i,
  /\bacetyl glucosamine\b/i,
];

const ANTIOXIDANT_PATTERNS: readonly RegExp[] = [
  /\b(?:3-o-ethyl\s+)?ascorbic acid\b|\bsodium ascorbyl phosphate\b|\bascorbyl glucoside\b|\btetrahexyldecyl ascorbate\b|\bvitamin c\b/i,
  /\btocopher(?:ol|yl acetate)\b|\bvitamin e\b/i,
  /\bferulic acid\b/i,
  /\bresveratrol\b/i,
  /\bubiquinone\b|\bcoenzyme q10\b/i,
  /\bglutathione\b/i,
  /\bastaxanthin\b/i,
  /\bcamellia sinensis\b|\bgreen tea\b/i,
  /\bectoin\b/i,
];

const PEPTIDE_FIRMNESS_PATTERNS: readonly RegExp[] = [
  /peptide/i,
  /\badenosine\b/i,
  /\bpdrn\b|\bsodium dna\b/i,
];

const SCALP_ANTIDANDRUFF_PATTERNS: readonly RegExp[] = [
  /\bpiroctone olamine\b/i,
  /\bketoconazole\b/i,
  /\bzinc pyrithione\b/i,
  /\bselenium sulfide\b/i,
  /\bclimbazole\b/i,
];

const SCALP_GROWTH_PATTERNS: readonly RegExp[] = [
  /\bcaffeine\b/i,
  /\bdiaminopyrimidine oxide\b|\baminexil\b/i,
  /\bbiotin\b/i,
  /\bniacinamide\b/i,
];

const DRYING_ALCOHOL_PATTERNS: readonly RegExp[] = [
  /\balcohol denat\.?\b/i,
  /\bdenatured alcohol\b/i,
  /\bsd alcohol\s*\d*[a-z]?\b/i,
  /\bethanol\b/i,
  /\bisopropyl alcohol\b/i,
  /^alcohol$/i,
];

const FATTY_OR_BENZYL_ALCOHOL_EXCLUSION =
  /\b(?:cetearyl|cetyl|stearyl|behenyl|myristyl|arachidyl|lauryl|oleyl|batyl|benzyl|phenethyl|cinnamyl|anisyl)\s+alcohol\b/i;

const FRAGRANCE_PATTERNS: readonly RegExp[] = [
  /\bparfum\b/i,
  /\bfragrance\b/i,
  /\bperfume\b/i,
  /^aroma$/i,
];

const ESSENTIAL_OIL_PATTERNS: readonly RegExp[] = [
  /\blavandula\b.*\boil\b/i,
  /\blavender oil\b/i,
  /\bmentha piperita\b.*\boil\b/i,
  /\bpeppermint oil\b/i,
  /\bmenthol\b/i,
  /\bcamphor\b/i,
  /\beucalyptus\b.*\boil\b/i,
  /\bcitrus\s+(?:limon|aurantium|paradisi|sinensis|bergamia|nobilis|grandis)\b.*\boil\b/i,
  /\brosmarinus officinalis\b.*\boil\b/i,
  /\brosemary oil\b/i,
  /\bpelargonium\b.*\boil\b/i,
  /\bcananga odorata\b.*\boil\b/i,
  /\bcymbopogon\b.*\boil\b/i,
  /\bmelaleuca alternifolia\b.*\boil\b/i,
  /\btea tree oil\b/i,
  /\bessential oil\b/i,
];

const EU_ALLERGEN_PATTERNS: readonly RegExp[] = [
  /\blimonene\b/i,
  /\blinalool\b/i,
  /\bcitronellol\b/i,
  /\bgeraniol\b/i,
  /\bcitral\b/i,
  /\beugenol\b/i,
  /\bcoumarin\b/i,
  /\bhexyl cinnamal\b/i,
  /\bbenzyl salicylate\b/i,
  /\balpha-isomethyl ionone\b/i,
  /\bcinnamal\b/i,
  /\bfarnesol\b/i,
];

const TREATMENT_CATEGORIES = new Set([
  'serum',
  'retinol',
  'exfoliant',
  'spot_treatment',
  'ampoule',
]);
const WATER_OR_SKIP = new Set(['aqua', 'water', 'eau']);

function matchIngredients(
  ingredients: readonly Ingredient[],
  patterns: readonly RegExp[],
): string[] {
  const matched: string[] = [];
  for (const ing of ingredients) {
    const cleaned = stripConcentrationClutter(ing.name);
    const norm = normalizeIngredientName(cleaned);
    if (patterns.some((re) => re.test(cleaned) || (norm && re.test(norm)))) {
      matched.push(ing.name);
    }
  }
  return matched;
}

function detectDryingAlcohols(
  ingredients: readonly Ingredient[],
): Array<{ name: string; index: number }> {
  const found: Array<{ name: string; index: number }> = [];
  ingredients.forEach((ing, index) => {
    const cleaned = stripConcentrationClutter(ing.name);
    if (FATTY_OR_BENZYL_ALCOHOL_EXCLUSION.test(cleaned)) return;
    const norm = normalizeIngredientName(cleaned);
    if (DRYING_ALCOHOL_PATTERNS.some((re) => re.test(cleaned) || (norm && re.test(norm)))) {
      found.push({ name: ing.name, index });
    }
  });
  return found;
}

function detectFragranceAndAllergens(
  analysis: AnalysisResult,
  ingredients: readonly Ingredient[],
): string[] {
  const found: string[] = [];
  for (const ing of ingredients) {
    const cleaned = stripConcentrationClutter(ing.name);
    const norm = normalizeIngredientName(cleaned);
    if (
      FRAGRANCE_PATTERNS.some((re) => re.test(cleaned) || (norm && re.test(norm))) ||
      ESSENTIAL_OIL_PATTERNS.some((re) => re.test(cleaned) || (norm && re.test(norm))) ||
      EU_ALLERGEN_PATTERNS.some((re) => re.test(cleaned) || (norm && re.test(norm)))
    ) {
      found.push(ing.name);
    }
  }
  for (const allergen of analysis.allergens ?? []) {
    if (allergen?.trim()) found.push(allergen);
  }
  return found;
}

function resolveProhibitedHealthNames(analysis: AnalysisResult): string[] {
  const ecoKeys = new Set(
    (analysis.ecoRestricted ?? []).map((item) => normalizeIngredientName(item.name)),
  );
  const regionalKeys = new Set(
    (analysis.regionalBanned ?? []).map((item) => normalizeIngredientName(item.name)),
  );

  const out: string[] = [];
  const seen = new Set<string>();
  const add = (name: string) => {
    const key = normalizeIngredientName(name);
    if (!key || seen.has(key) || ecoKeys.has(key) || regionalKeys.has(key)) return;
    seen.add(key);
    out.push(name);
  };

  for (const name of analysis.prohibited ?? []) {
    add(name);
  }
  for (const ing of analysis.ingredients ?? []) {
    if (
      ing.prohibited === true &&
      ing.regulatoryTier !== 'eco_restricted' &&
      ing.regulatoryTier !== 'regional_eu_ban'
    ) {
      add(ing.name);
    }
  }
  return out;
}

function resolvePregnancyUnsafeNames(
  analysis: AnalysisResult,
  dbMap: Map<string, IngredientDBEntry>,
): string[] {
  // Never fire on explicit 'safe' status (e.g. caution-only Cyclomethicone formulas).
  if (analysis.pregnancySafety === 'safe') return [];

  if (analysis.pregnancySafety === 'unsafe') {
    const explicit = (analysis.pregnancyUnsafeIngredients ?? []).filter(Boolean);
    if (explicit.length > 0) return explicit;
    return (analysis.ingredients ?? [])
      .filter((ing) =>
        isPregnancyUnsafeIngredient(ing.name, dbMap.get(normalizeIngredientName(ing.name))),
      )
      .map((ing) => ing.name);
  }

  // When pregnancySafety wasn't pre-populated on a lightweight fixture, still catch
  // unambiguous pregnancy-unsafe classes (retinoids, hydroquinone, D4) while strictly
  // ignoring caution-tier ingredients like Cyclomethicone or UV filters.
  if (analysis.pregnancySafety === undefined) {
    return (analysis.ingredients ?? [])
      .filter((ing) =>
        isPregnancyUnsafeIngredient(ing.name, dbMap.get(normalizeIngredientName(ing.name))),
      )
      .map((ing) => ing.name);
  }

  return [];
}

function resolveComedogenicNames(
  analysis: AnalysisResult,
  ingredients: readonly Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): { isHighRisk: boolean; names: string[] } {
  const highRiskFlag =
    analysis.comedogenicRisk === 'high' ||
    analysis.comedogenicRisk === 'very_high' ||
    analysis.comedogenicAnalysis?.riskLevel === 'high' ||
    analysis.comedogenicAnalysis?.riskLevel === 'very_high';

  const top6Keys = new Set(ingredients.slice(0, 6).map((i) => normalizeIngredientName(i.name)));
  const highTop6: string[] = [];
  const allFlagged: string[] = [];

  for (const item of analysis.comedogenicAnalysis?.flaggedIngredients ?? []) {
    if (item.rating >= 4) {
      allFlagged.push(item.name);
      if (top6Keys.has(normalizeIngredientName(item.name))) {
        highTop6.push(item.name);
      }
    }
  }
  for (const item of analysis.comedogenic ?? []) {
    if (item.rating >= 4) {
      allFlagged.push(item.name);
      if (top6Keys.has(normalizeIngredientName(item.name))) {
        highTop6.push(item.name);
      }
    }
  }
  ingredients.slice(0, 6).forEach((ing) => {
    const entry = dbMap.get(normalizeIngredientName(ing.name));
    if (entry?.comedogenic != null && entry.comedogenic >= 4) {
      highTop6.push(ing.name);
      allFlagged.push(ing.name);
    }
  });

  const isHighRisk = highRiskFlag || highTop6.length > 0;
  return {
    isHighRisk,
    names: highTop6.length > 0 ? highTop6 : allFlagged,
  };
}

function resolveTraceOnlyActives(
  analysis: AnalysisResult,
  dbMap: Map<string, IngredientDBEntry>,
  isSkin: boolean,
): string[] {
  const allSignals = analysis.concentrationAnalysis?.activeSignals ?? [];
  const auxOpts = { hairContext: !isSkin };
  const signals = allSignals.filter(
    (s) =>
      !isAuxiliaryIngredient(dbMap.get(normalizeIngredientName(s.name)), auxOpts) &&
      !isKnownUvFilter(s.name),
  );
  const workingSignals = signals.filter(
    (s) => s.verdict === 'above_effective_threshold' || s.verdict === 'possible_working_range',
  );
  if (workingSignals.length > 0) return [];

  const traceNames: string[] = [];
  for (const s of signals) {
    if (s.verdict === 'below_likely_threshold' || s.role === 'trace') {
      traceNames.push(s.name);
    }
  }
  for (const m of analysis.marketingIngredients ?? []) {
    const norm = normalizeIngredientName(m);
    if (!norm || WATER_OR_SKIP.has(norm)) continue;
    traceNames.push(m);
  }
  return traceNames;
}

// ═══════════════════════════════════════════════════════════════
//  USAGE HINT BUILDER
// ═══════════════════════════════════════════════════════════════

function buildSkinFitLabel(
  analysis: AnalysisResult,
  surface: NarrativeSurface,
  language: 'ru' | 'en',
  blocked: boolean,
): string | null {
  if (blocked) return null;
  const en = language === 'en';

  if (surface === 'skin') {
    const fit = analysis.skinTypeFit;
    if (!fit) return null;

    const entries: Array<{
      key: 'oily' | 'dry' | 'sensitive' | 'acne';
      rating: 'excellent' | 'good' | 'neutral' | 'poor' | 'avoid';
      ru: string;
      en: string;
    }> = [
      { key: 'oily', rating: fit.oily.rating, ru: 'жирной', en: 'oily' },
      { key: 'dry', rating: fit.dry.rating, ru: 'сухой', en: 'dry' },
      { key: 'sensitive', rating: fit.sensitive.rating, ru: 'чувствительной', en: 'sensitive' },
      { key: 'acne', rating: fit.acne.rating, ru: 'проблемной', en: 'acne-prone' },
    ];

    const good = entries.filter((e) => e.rating === 'excellent' || e.rating === 'good');
    const poor = entries.filter((e) => e.rating === 'poor' || e.rating === 'avoid');

    if (good.length === 4) {
      return en
        ? 'Suitable for all skin types, including sensitive'
        : 'Подойдёт для всех типов кожи, включая чувствительную';
    }
    if (good.length >= 1) {
      const goodText = joinHumanList(
        good.map((e) => (en ? e.en : e.ru)),
        language,
      );
      if (poor.length === 1 && good.length >= 2) {
        const avoidLabel = en ? poor[0].en : poor[0].ru;
        return en
          ? `Best for ${goodText} skin (caution if ${avoidLabel})`
          : `Для ${goodText} кожи (осторожнее при ${avoidLabel} коже)`;
      }
      return en ? `Best for ${goodText} skin` : `Лучше для ${goodText} кожи`;
    }
    if (poor.length > 0) {
      const poorText = joinHumanList(
        poor.map((e) => (en ? e.en : e.ru)),
        language,
      );
      return en ? `Use caution on ${poorText} skin` : `С осторожностью для ${poorText} кожи`;
    }
    return en ? 'General everyday fit for most skin types' : 'Подойдёт большинству типов кожи';
  }

  // Hair / Scalp surface — strictly hair terminology, zero skin/face words
  const hFit = analysis.hairTypeFit;
  if (!hFit) return null;

  const baseEntries: Array<{ key: string; value: number; ru: string; en: string }> = [
    { key: 'straight', value: hFit.straight, ru: 'прямых', en: 'straight' },
    { key: 'wavy', value: hFit.wavy, ru: 'волнистых', en: 'wavy' },
    { key: 'curly', value: hFit.curly, ru: 'кудрявых', en: 'curly' },
    { key: 'coily', value: hFit.coily, ru: 'спиральных', en: 'coily' },
  ];
  if (typeof hFit.damaged === 'number') {
    baseEntries.push({
      key: 'damaged',
      value: hFit.damaged,
      ru: 'повреждённых',
      en: 'damaged',
    });
  }

  const core4Good = baseEntries.slice(0, 4).every((e) => e.value > 0);
  if (core4Good) {
    return en ? 'Suitable for all hair types' : 'Подойдёт для всех типов волос';
  }

  const good = baseEntries.filter((e) => e.value > 0);
  const poor = baseEntries.filter((e) => e.value < 0);

  if (good.length > 0) {
    const goodText = joinHumanList(
      good.slice(0, 3).map((e) => (en ? e.en : e.ru)),
      language,
    );
    return en ? `Best for ${goodText} hair` : `Лучше для ${goodText} волос`;
  }
  if (poor.length > 0) {
    const poorText = joinHumanList(
      poor.slice(0, 3).map((e) => (en ? e.en : e.ru)),
      language,
    );
    return en
      ? `May feel heavy or drying on ${poorText} hair`
      : `Может не подойти для ${poorText} волос`;
  }
  return en ? 'General fit for most hair types' : 'Универсальный вариант для волос';
}

function buildUsageHint(params: {
  analysis: AnalysisResult;
  canonicalType: string;
  surface: NarrativeSurface;
  isRinseOff: boolean;
  hasTrueRetinoid: boolean;
  hasChemicalExfoliant: boolean;
  hasBroadSpectrumUv: boolean;
  hasPrimaryPositionUv: boolean;
  hasProhibited: boolean;
  isMismatch: boolean;
  language: 'ru' | 'en';
}): ProductUsageHint {
  const {
    analysis,
    canonicalType,
    surface,
    isRinseOff,
    hasTrueRetinoid,
    hasChemicalExfoliant,
    hasBroadSpectrumUv,
    hasPrimaryPositionUv,
    hasProhibited,
    isMismatch,
    language,
  } = params;
  const en = language === 'en';
  const skinFitLabel = buildSkinFitLabel(analysis, surface, language, hasProhibited || isMismatch);

  if (hasProhibited) {
    return {
      timing: isRinseOff ? 'wash_off' : 'both',
      timingLabel: en ? 'Not recommended for use' : 'Не рекомендуется к использованию',
      skinFitLabel: null,
    };
  }

  if (isMismatch) {
    return {
      timing: isRinseOff ? 'wash_off' : canonicalType === 'spf' ? 'am' : 'both',
      timingLabel: en ? 'Check product category' : 'Проверьте категорию средства',
      skinFitLabel: null,
    };
  }

  if (isRinseOff) {
    let timingLabel: string;
    switch (canonicalType) {
      case 'cleanser':
        timingLabel = en ? 'Wash-off · morning & evening' : 'Смываемое средство · утро и вечер';
        break;
      case 'shampoo':
        timingLabel = en ? 'Wash-off · as needed' : 'Смываемое средство · при мытье головы';
        break;
      case 'conditioner':
        timingLabel = en ? 'Wash-off · after shampoo' : 'Смываемое средство · после шампуня';
        break;
      case 'hair_mask':
        timingLabel = en ? 'Wash-off · 1–2 times a week' : 'Смываемое средство · 1–2 раза в неделю';
        break;
      case 'scalp_scrub':
        timingLabel = en ? 'Wash-off · once a week' : 'Смываемое средство · 1 раз в неделю';
        break;
      default:
        timingLabel = en ? 'Wash-off product' : 'Смываемое средство';
    }
    return { timing: 'wash_off', timingLabel, skinFitLabel };
  }

  const isUniversalSpf =
    (canonicalType === 'other' || canonicalType === 'universal') &&
    ((analysis.uvProtection?.filters?.length ?? 0) >= 2 ||
      (hasBroadSpectrumUv && hasPrimaryPositionUv));

  if (canonicalType === 'spf' || isUniversalSpf) {
    return {
      timing: 'am',
      timingLabel: en ? 'Morning before sun exposure' : 'Утром перед выходом',
      skinFitLabel,
    };
  }

  if (canonicalType === 'hair_spf') {
    return {
      timing: 'am',
      timingLabel: en ? 'Daytime before sun exposure' : 'Днём перед выходом на солнце',
      skinFitLabel,
    };
  }

  if (canonicalType === 'retinol' || (surface === 'skin' && hasTrueRetinoid)) {
    return {
      timing: 'pm',
      timingLabel: en ? 'Evening only · morning SPF' : 'Только вечером · утром SPF',
      skinFitLabel,
    };
  }

  if (canonicalType === 'exfoliant') {
    return {
      timing: 'pm',
      timingLabel: en
        ? 'Evening · 1–3 times a week · morning SPF'
        : 'Вечером · 1–3 раза в неделю · утром SPF',
      skinFitLabel,
    };
  }

  if (surface === 'skin' && hasChemicalExfoliant && canonicalType !== 'spot_treatment') {
    return {
      timing: 'pm',
      timingLabel: en ? 'Evening · morning SPF' : 'Вечером · утром SPF',
      skinFitLabel,
    };
  }

  if (canonicalType === 'mask') {
    return {
      timing: 'pm',
      timingLabel: en ? '1–3 times a week' : '1–3 раза в неделю',
      skinFitLabel,
    };
  }

  if (canonicalType === 'spot_treatment') {
    return {
      timing: 'pm',
      timingLabel: en ? 'Spot use · 1–2 times daily' : 'Точечно · 1–2 раза в день',
      skinFitLabel,
    };
  }

  if (canonicalType === 'face_oil') {
    return {
      timing: 'pm',
      timingLabel: en ? 'Evening · last step over cream' : 'Вечером · поверх крема',
      skinFitLabel,
    };
  }

  if (canonicalType === 'styling') {
    return {
      timing: 'am',
      timingLabel: en ? 'Morning during styling' : 'Утром при укладке',
      skinFitLabel,
    };
  }

  if (canonicalType === 'scalp_care') {
    return {
      timing: 'pm',
      timingLabel: en ? 'Leave-on · clean scalp' : 'На чистую кожу головы · не смывать',
      skinFitLabel,
    };
  }

  if (
    canonicalType === 'leave_in' ||
    canonicalType === 'hair_serum' ||
    canonicalType === 'hair_oil'
  ) {
    return {
      timing: 'both',
      timingLabel: en ? 'Leave-on · lengths & ends' : 'Несмываемый уход · на длину и кончики',
      skinFitLabel,
    };
  }

  return {
    timing: 'both',
    timingLabel: en ? 'Morning & evening' : 'Утро и вечер',
    skinFitLabel,
  };
}

// ═══════════════════════════════════════════════════════════════
//  MAIN ENGINE: buildProductTheses
// ═══════════════════════════════════════════════════════════════

export function buildProductTheses(
  analysis: AnalysisResult,
  language: 'ru' | 'en',
  profile?: UserProfile,
): ProductThesesModel {
  const en = language === 'en';
  const ingredients = analysis.ingredients ?? [];
  const isWithheld =
    analysis.scoreWithheld === true ||
    (ingredients.length > 0 && ingredients.every((i) => i.rating === 'unknown'));
  if (isWithheld) {
    return {
      tldr:
        hiddenFiltersText(analysis, en)?.title ??
        (en
          ? 'Not enough known cosmetic ingredients in the list to describe this formula.'
          : 'Недостаточно известных косметических компонентов в списке, чтобы описать средство.'),
      pros: [],
      cons: [],
      usage: {
        timing: 'both',
        timingLabel: en ? 'Check the ingredient list' : 'Проверьте список ингредиентов',
        skinFitLabel: null,
      },
    };
  }

  const canonicalType = normalizeCategory(analysis.productType || 'other');
  const catConfig = getCategoryConfig(canonicalType);
  const surface: NarrativeSurface = catConfig.surface;
  const isSkin = surface === 'skin';
  const isScalp = surface === 'scalp';
  const isHairLength = surface === 'hair';

  const dbMap: Map<string, IngredientDBEntry> =
    ingredients.length > 0
      ? resolveIngredientsByNamesSync(ingredients.map((i) => i.name))
      : new Map();

  // ── 1. Run shared deterministic functional detectors ──
  const cleansing = detectCleansingSystem(ingredients, dbMap);
  const uv = detectUvSystem(ingredients, dbMap);
  const retinoid = detectRetinoidSystem(ingredients, dbMap);
  const exfoliant = detectExfoliantSystem(ingredients, dbMap);
  const lipids = detectLipidOilSystem(ingredients, dbMap);
  const emollient = detectEmollientOrBarrierSystem(ingredients, dbMap);
  const hairCond = detectHairConditioningSystem(ingredients, dbMap);
  const styling = detectStylingSystem(ingredients, dbMap);
  const spot = detectSpotActives(ingredients, dbMap);
  const hydrating = detectHydratingOrSoothingOrActives(ingredients, dbMap);

  const prohibitedNames = resolveProhibitedHealthNames(analysis);
  const hasProhibited = prohibitedNames.length > 0;
  const prohibitedKeySet = new Set(prohibitedNames.map((n) => normalizeIngredientName(n)));

  // Exclude EU-banned substances from ever being praised in pros
  const safeIngredients = hasProhibited
    ? ingredients.filter((ing) => !prohibitedKeySet.has(normalizeIngredientName(ing.name)))
    : ingredients;

  const probiotics = matchIngredients(safeIngredients, PROBIOTIC_PATTERNS);
  const prebiotics = matchIngredients(safeIngredients, PREBIOTIC_PATTERNS);
  const heroHumectants = matchIngredients(safeIngredients, HERO_HUMECTANT_PATTERNS);
  const soothingHits = matchIngredients(safeIngredients, SOOTHING_PATTERNS);
  const brighteningHits = matchIngredients(safeIngredients, BRIGHTENING_PATTERNS);
  const antioxidantHits = matchIngredients(safeIngredients, ANTIOXIDANT_PATTERNS);
  const peptideHits = matchIngredients(safeIngredients, PEPTIDE_FIRMNESS_PATTERNS);
  const scalpAntiDandruffHits = matchIngredients(safeIngredients, SCALP_ANTIDANDRUFF_PATTERNS);
  const scalpGrowthHits = matchIngredients(safeIngredients, SCALP_GROWTH_PATTERNS);

  const dryingAlcohols = detectDryingAlcohols(ingredients);
  const fragranceHits = detectFragranceAndAllergens(analysis, ingredients);
  const pregnancyUnsafeNames = resolvePregnancyUnsafeNames(analysis, dbMap);
  const comedogenicCheck = resolveComedogenicNames(analysis, ingredients, dbMap);
  const doseWarnings: DoseWarning[] = (
    analysis.doseWarnings ?? detectHighDoseWarnings(analysis)
  ).filter((w) => w.severity === 'high' || w.severity === 'warning');

  const categoryFit = analysis.categoryFit;
  const isMismatch = categoryFit?.status === 'mismatch';
  const isPartial = categoryFit?.status === 'partial';
  const regionalBanned = analysis.regionalBanned ?? [];

  // ── 2. Build CONS (0–3 real user-facing problems; NEVER ecoRestricted, NEVER telemetry) ──
  const conCandidates: ThesisItem[] = [];

  // 2.1 Category mismatch (danger)
  if (isMismatch && categoryFit) {
    const title =
      (en ? categoryFit.titleEn : categoryFit.titleRu) ||
      (en ? 'Category mismatch' : 'Несоответствие категории');
    const rawDetail = en ? categoryFit.explanationEn : categoryFit.explanationRu;
    const detail = stripLeadingTitlePrefix(title, rawDetail);
    conCandidates.push({
      id: 'category_mismatch',
      kind: 'con',
      severity: 'danger',
      title,
      detail,
    });
  }

  // 2.2 EU Annex II acute health ban (danger)
  if (hasProhibited) {
    const names = formatIngredients(prohibitedNames, language, 3);
    conCandidates.push({
      id: 'prohibited_substance',
      kind: 'con',
      severity: 'danger',
      title: en ? 'Banned substance in formula' : 'Запрещённый компонент',
      detail: en
        ? `Contains ${names.text}, which is banned in EU cosmetics due to health safety risks. Avoid using this product.`
        : `В составе есть ${names.text} — ${names.count > 1 ? 'эти вещества запрещены' : 'это вещество запрещено'} в косметике ЕС из-за риска для здоровья. Использовать средство не рекомендуется.`,
    });
  }

  // 2.3 Partial category fit (warning)
  if (isPartial && categoryFit) {
    const title =
      (en ? categoryFit.titleEn : categoryFit.titleRu) ||
      (en ? 'Partial category fit' : 'Неполное соответствие категории');
    const rawDetail = en ? categoryFit.explanationEn : categoryFit.explanationRu;
    const detail = stripLeadingTitlePrefix(title, rawDetail);
    conCandidates.push({
      id: 'category_partial',
      kind: 'con',
      severity: 'warning',
      title,
      detail,
    });
  }

  // 2.4 Regional EU ban (warning, concise 1-sentence note; NEVER ecoRestricted)
  if (regionalBanned.length > 0) {
    const names = formatIngredients(
      regionalBanned.map((r) => r.name),
      language,
      3,
    );
    conCandidates.push({
      id: 'regional_eu_ban',
      kind: 'con',
      severity: 'warning',
      title: en ? 'EU regional restriction' : 'Ограничение в ЕС',
      detail: en
        ? `${capitalizeFirst(names.text)} ${names.count > 1 ? 'are' : 'is'} banned in standard EU cosmetics, though still used in some non-EU or medicated formulas.`
        : `${names.count > 1 ? 'Компоненты' : 'Компонент'} (${names.text}) ${names.count > 1 ? 'запрещены' : 'запрещён'} в обычной косметике ЕС, но встречается в неевропейских или лечебных формулах.`,
    });
  }

  // 2.5 Pregnancy stop-list (ONLY pregnancySafety === 'unsafe', never caution like Cyclomethicone)
  const nonProhibitedPregnancyNames = pregnancyUnsafeNames.filter(
    (name) => !prohibitedKeySet.has(normalizeIngredientName(name)),
  );
  if (nonProhibitedPregnancyNames.length > 0) {
    const names = formatIngredients(nonProhibitedPregnancyNames, language, 3);
    conCandidates.push({
      id: 'pregnancy_unsafe',
      kind: 'con',
      severity: 'warning',
      title: en ? 'Avoid during pregnancy' : 'Нельзя при беременности',
      detail: en
        ? `Contains ${names.text}, which should be avoided during pregnancy and breastfeeding.`
        : `В составе есть ${names.text} — ${names.count > 1 ? 'эти компоненты входят' : 'этот компонент входит'} в стоп-лист при беременности и грудном вскармливании.`,
    });
  }

  // 2.55 Pregnancy caution (whenever pregnancyCautionIngredients > 0 and not already unsafe)
  const SAFE_COPOLYMER_OVERRIDE_RE =
    /\bacrylamide\/sodium acryloyldimethyltaurate(?:\/acrylic acid)? copolymer\b/i;
  const rawCautionNames = (analysis.pregnancyCautionIngredients ?? []).filter(
    (name) =>
      !prohibitedKeySet.has(normalizeIngredientName(name)) &&
      !nonProhibitedPregnancyNames.some(
        (u) => normalizeIngredientName(u) === normalizeIngredientName(name),
      ),
  );
  const clinicalCautionNames = rawCautionNames.filter(
    (n) => !SAFE_COPOLYMER_OVERRIDE_RE.test(normalizeIngredientName(n)),
  );
  const displayCautionNames =
    clinicalCautionNames.length > 0 ? clinicalCautionNames : rawCautionNames;
  if (analysis.pregnancySafety !== 'unsafe' && displayCautionNames.length > 0) {
    const uniqueRawNames: string[] = [];
    const seenCautionKeys = new Set<string>();
    for (const raw of displayCautionNames) {
      const k = normalizeIngredientName(raw);
      if (!k || seenCautionKeys.has(k)) continue;
      seenCautionKeys.add(k);
      uniqueRawNames.push(stripConcentrationClutter(raw));
    }
    const rawList = uniqueRawNames.slice(0, 4).join(', ');
    const names = formatIngredients(uniqueRawNames, language, 3);
    conCandidates.push({
      id: 'pregnancy_caution',
      kind: 'con',
      severity: 'warning',
      title: en ? 'Pregnancy: use caution' : 'Беременность: с осторожностью',
      detail: en
        ? `Contains ${rawList} — use caution and consult your doctor during pregnancy.`
        : rawList && rawList.toLowerCase() !== names.text.toLowerCase()
          ? `В составе есть ${names.text} (${rawList}) — при беременности применяйте с осторожностью и по согласованию с врачом.`
          : `В составе есть ${names.text} — при беременности применяйте с осторожностью и по согласованию с врачом.`,
    });
  }

  // 2.58 Sensitive skin irritation risk (when high sensitivity or sensitive skinType + leave-on irritant)
  const isSensitiveProfile = profile?.sensitivity === 'high' || profile?.skinType === 'sensitive';
  const sensitiveCheck = detectSensitiveSkinIrritantConflict(
    ingredients,
    canonicalType,
    analysis.productName,
    analysis.concentrationAnalysis?.activeSignals,
  );
  const hasSensitiveConflict = isSensitiveProfile && sensitiveCheck.hasConflict;
  if (hasSensitiveConflict) {
    const triggerNames = formatIngredients(sensitiveCheck.triggers, language, 3);
    conCandidates.push({
      id: 'sensitive_skin_caution',
      kind: 'con',
      severity: 'warning',
      title: en ? 'Irritation risk for sensitive skin' : 'Риск раздражения для чувствительной кожи',
      detail: en
        ? `Active leave-on formula (${triggerNames.text}) may cause stinging, redness, or barrier dryness on sensitive skin.`
        : `Активная несмываемая формула (${triggerNames.text}) может вызывать пощипывание, покраснение и сухость на чувствительной коже.`,
    });
  }

  // 2.6 Harsh sulfates
  if (cleansing.harshSulfates.length > 0) {
    const names = formatIngredients(cleansing.harshSulfates, language, 3);
    conCandidates.push({
      id: 'harsh_sulfates',
      kind: 'con',
      severity: 'warning',
      title: en ? 'Harsh sulfates — may dry' : 'Агрессивные ПАВ — может сушить',
      detail: isSkin
        ? en
          ? `Contains harsh sulfates (${names.text}) that can strip natural lipids and leave skin feeling tight.`
          : `Содержит жёсткие сульфаты (${names.text}), которые способны пересушивать и стягивать кожу.`
        : en
          ? `Contains harsh sulfates (${names.text}) — cleans deeply, but can dry out the scalp and hair lengths.`
          : `Содержит жёсткие сульфаты (${names.text}) — глубоко промывает, но может подсушивать кожу головы и длину волос.`,
    });
  }

  // 2.7 Alkaline soap base in cleansers / shampoos
  if (
    cleansing.alkalineSoaps.length > 0 &&
    cleansing.harshSulfates.length === 0 &&
    (canonicalType === 'cleanser' || canonicalType === 'shampoo')
  ) {
    const names = formatIngredients(cleansing.alkalineSoaps, language, 2);
    conCandidates.push({
      id: 'alkaline_soap',
      kind: 'con',
      severity: 'warning',
      title: en ? 'Alkaline soap base' : 'Щелочное мыло в основе',
      detail: isSkin
        ? en
          ? `Uses a high-pH soap base (${names.text}) that can leave skin feeling dry or tight after rinsing.`
          : `В основе ${names.text} с высоким pH — после умывания возможны сухость и ощущение стянутости.`
        : en
          ? `Uses a high-pH soap base (${names.text}) that can leave hair feeling rough or dry.`
          : `Мыльная основа (${names.text}) имеет высокий pH и может делать волосы жёсткими и сухими.`,
    });
  }

  // 2.8 Drying alcohol (skip/soften on valid SPF unless sitting very high in INCI)
  if (dryingAlcohols.length > 0) {
    const isValidSpf = canonicalType === 'spf' && uv.allFilters.length > 0 && !isMismatch;
    const firstIdx = dryingAlcohols[0].index;
    const shouldFlagAlcohol = isValidSpf ? firstIdx <= 2 : true;
    if (shouldFlagAlcohol) {
      const names = formatIngredients(
        dryingAlcohols.map((a) => a.name),
        language,
        2,
      );
      if (isValidSpf) {
        conCandidates.push({
          id: 'drying_alcohol',
          kind: 'con',
          severity: 'warning',
          title: en ? 'Alcohol for light finish' : 'Спирт в начале состава',
          detail: en
            ? `Contains ${names.text} high in the list to keep the sunscreen lightweight, but it may dry out sensitive skin.`
            : `Содержит ${names.text} в начале состава для лёгкого финиша, но чувствительную кожу это может подсушивать.`,
        });
      } else {
        conCandidates.push({
          id: 'drying_alcohol',
          kind: 'con',
          severity: 'warning',
          title: en ? 'Drying alcohol' : 'Подсушивающий спирт',
          detail: isSkin
            ? en
              ? `Contains ${names.text}, which can dry out and irritate sensitive skin with regular use.`
              : `В составе есть ${names.text} — при регулярном применении он может пересушивать и раздражать кожу.`
            : en
              ? `Contains ${names.text}, which may dry out hair lengths with frequent use.`
              : `В составе есть ${names.text} — при частом применении может подсушивать длину волос.`,
        });
      }
    }
  }

  // 2.9 High-dose reactive actives
  if (doseWarnings.length > 0) {
    const names = formatIngredients(
      doseWarnings.map((w) => w.ingredient),
      language,
      2,
    );
    conCandidates.push({
      id: 'high_dose_active',
      kind: 'con',
      severity: 'warning',
      title: en ? 'Potent active — start slowly' : 'Сильный актив — вводите постепенно',
      detail: isSkin
        ? en
          ? `High level of ${names.text} may cause redness or stinging; introduce gradually and watch skin tolerance.`
          : `Высокая концентрация (${names.text}) может вызвать покраснение или щипание — начинайте с редкого нанесения.`
        : en
          ? `High level of ${names.text} is potent for the scalp; follow usage directions and avoid overuse.`
          : `Высокая концентрация (${names.text}) — сильный актив для кожи головы, соблюдайте частоту применения.`,
    });
  }

  // 2.10 High comedogenic risk on face (strictly skin surface only!)
  if (
    isSkin &&
    comedogenicCheck.isHighRisk &&
    (!catConfig.rinseOff ||
      analysis.comedogenicRisk === 'high' ||
      analysis.comedogenicRisk === 'very_high')
  ) {
    const names = formatIngredients(comedogenicCheck.names, language, 3);
    conCandidates.push({
      id: 'comedogenic_risk',
      kind: 'con',
      severity: 'warning',
      title: en ? 'May clog pores' : 'Может забивать поры',
      detail:
        names.count > 0
          ? en
            ? `Contains pore-clogging ingredients (${names.text}) — use cautiously if you are prone to congestion or breakouts.`
            : `Содержит комедогенные компоненты (${names.text}) — при склонности к высыпаниям и чёрным точкам лучше быть осторожнее.`
          : en
            ? 'High comedogenic risk — may feel heavy or clog pores on breakout-prone skin.'
            : 'Высокий риск комедогенности — при склонности к забитым порам и высыпаниям средство может не подойти.',
    });
  }

  // 2.11 Fragrance / essential oils / EU allergens
  if (fragranceHits.length > 0) {
    const names = formatIngredients(fragranceHits, language, 3);
    const verbRu = names.count > 1 ? 'могут' : 'может';
    conCandidates.push({
      id: 'fragrance_allergens',
      kind: 'con',
      severity: 'warning',
      title: en ? 'Fragrance & allergens' : 'Отдушки и аллергены',
      detail: isSkin
        ? en
          ? `Contains ${names.text}, which can trigger redness or reactions on sensitive skin.`
          : `В составе есть ${names.text} — ${verbRu} вызывать раздражение или реакцию у чувствительной кожи.`
        : isScalp
          ? en
            ? `Contains ${names.text}, which may irritate a sensitive scalp.`
            : `В составе есть ${names.text} — ${verbRu} вызывать дискомфорт у чувствительной кожи головы.`
          : en
            ? `Contains ${names.text} for scent, which may bother fragrance-sensitive users.`
            : `В составе есть ${names.text} для аромата — стоит учитывать при чувствительности к отдушкам.`,
    });
  }

  // 2.12 Trace / marketing-only actives (only for treatment categories, not on mismatch)
  if (!isMismatch && TREATMENT_CATEGORIES.has(canonicalType)) {
    const traceActives = resolveTraceOnlyActives(analysis, dbMap, isSkin);
    if (traceActives.length > 0) {
      const names = formatIngredients(traceActives, language, 3);
      conCandidates.push({
        id: 'trace_actives',
        kind: 'con',
        severity: 'warning',
        title: en ? 'Trace-level actives' : 'Активы в следовых дозах',
        detail: en
          ? `Key actives (${names.text}) sit in minimal trace amounts, so visible targeted results may be weak.`
          : `Заявленные активы (${names.text}) находятся в минимальном количестве — выраженного эффекта ждать не стоит.`,
      });
    }
  }

  const cons = conCandidates.slice(0, 3);

  // ── 3. Build PROS (1–4 human benefits, surface-pure, deduplicated) ──
  const proPool = new Map<string, ThesisItem>();
  const usedSingleGroups = new Set<string>();

  const registerPro = (item: ThesisItem, rawContributors?: readonly string[]) => {
    if (proPool.has(item.id)) return;
    if (rawContributors && rawContributors.length > 0) {
      const labels = collectHumanizedLabels(rawContributors, language, 3);
      if (labels.length === 1) {
        const key = labels[0].toLowerCase();
        // Prevent repeating the exact same lone ingredient across two overlapping pros
        if (usedSingleGroups.has(key)) return;
        usedSingleGroups.add(key);
      }
    }
    proPool.set(item.id, item);
  };

  // 3.1 UV Protection (SPF / Hair SPF)
  if (uv.allFilters.length > 0 && uv.hasPrimaryPositionFilter && !isMismatch) {
    const modernFilters = uv.allFilters.filter((f) => f.generation >= 3 && f.photostable);
    const allMineral = uv.allFilters.every((f) => f.type === 'mineral');
    const filterNames = formatIngredients(
      (modernFilters.length > 0 ? modernFilters : uv.allFilters).map(
        (f) => f.canonicalName || f.name,
      ),
      language,
      3,
    );

    if (isHairLength) {
      registerPro({
        id: 'uv_hair',
        kind: 'pro',
        title: en ? 'UV color protection' : 'Защита волос от УФ',
        detail: en
          ? `UV filters (${filterNames.text}) help protect hair color and prevent sun-induced dryness.`
          : `УФ-фильтры (${filterNames.text}) защищают волосы и цвет от выгорания и пересушивания на солнце.`,
      });
    } else if (uv.hasBroadSpectrum && modernFilters.length > 0 && !allMineral) {
      registerPro({
        id: 'uv_modern_broad',
        kind: 'pro',
        title: en ? 'Modern UV filters' : 'Современные УФ-фильтры',
        detail: en
          ? `Photostable next-gen filters (${filterNames.text}) give reliable broad-spectrum UVB and UVA protection.`
          : `Фотостабильные фильтры нового поколения (${filterNames.text}) надёжно защищают от UVB- и UVA-лучей.`,
      });
    } else if (uv.hasBroadSpectrum && allMineral) {
      registerPro({
        id: 'uv_mineral_broad',
        kind: 'pro',
        title: en ? 'Mineral broad-spectrum SPF' : 'Минеральная защита от солнца',
        detail: en
          ? `Mineral filters (${filterNames.text}) block both UVB and UVA rays and are usually well tolerated by sensitive skin.`
          : `Физические фильтры (${filterNames.text}) закрывают от UVB- и UVA-лучей и обычно мягко переносятся чувствительной кожей.`,
      });
    } else if (uv.hasBroadSpectrum) {
      registerPro({
        id: 'uv_broad_spectrum',
        kind: 'pro',
        title: en ? 'Broad-spectrum UV defense' : 'Широкий спектр УФ-защиты',
        detail: en
          ? `UV filter blend (${filterNames.text}) shields skin from both sunburn (UVB) and photoaging (UVA).`
          : `Комбинация фильтров (${filterNames.text}) защищает кожу и от солнечных ожогов, и от фотостарения.`,
      });
    }
  }

  // 3.2 Mild Cleansing System (Cleanser / Shampoo)
  if (
    cleansing.hasCleansingSystem &&
    cleansing.harshSulfates.length === 0 &&
    cleansing.alkalineSoaps.length === 0
  ) {
    if (canonicalType === 'cleanser') {
      if (cleansing.mildSyndets.length > 0) {
        const names = formatIngredients(cleansing.mildSyndets, language, 3);
        registerPro({
          id: 'mild_cleansing_base',
          kind: 'pro',
          title: en ? 'Gentle cleansing base' : 'Мягкая очищающая основа',
          detail: en
            ? `Mild surfactants (${names.text}) lift away oil and impurities without stripping the skin barrier.`
            : `Щадящие ПАВ (${names.text}) бережно смывают загрязнения и себум, не разрушая защитный барьер кожи.`,
        });
      } else if (cleansing.micellarOrOilEmulsifiers.length > 0) {
        const names = formatIngredients(cleansing.micellarOrOilEmulsifiers, language, 2);
        registerPro({
          id: 'mild_cleansing_base',
          kind: 'pro',
          title: en ? 'Gentle makeup removal' : 'Мягкая очищающая основа',
          detail: en
            ? `Delicate emulsifiers (${names.text}) dissolve sunscreen and makeup without harsh friction.`
            : `Деликатные очищающие эмульгаторы (${names.text}) растворяют макияж и SPF без трения и сухости.`,
        });
      } else if (cleansing.cleansingClaysOrEnzymes.length > 0) {
        const names = formatIngredients(cleansing.cleansingClaysOrEnzymes, language, 2);
        registerPro({
          id: 'mild_cleansing_base',
          kind: 'pro',
          title: en ? 'Gentle pore cleansing' : 'Деликатное очищение',
          detail: en
            ? `Cleansing agents (${names.text}) help lift excess oil and refresh pores gently.`
            : `Очищающие компоненты (${names.text}) аккуратно убирают излишки себума и освежают кожу.`,
        });
      }
    } else if (canonicalType === 'shampoo' && cleansing.mildSyndets.length > 0) {
      const names = formatIngredients(cleansing.mildSyndets, language, 3);
      registerPro({
        id: 'mild_shampoo_base',
        kind: 'pro',
        title: en ? 'Sulfate-free mild base' : 'Мягкая бессульфатная база',
        detail: en
          ? `Gentle surfactants (${names.text}) wash the scalp cleanly without stripping moisture from hair lengths.`
          : `Щадящие ПАВ (${names.text}) аккуратно промывают кожу головы, не пересушивая корни и длину волос.`,
      });
    }
  }

  // 3.3 Retinoid / Anti-aging Renewal (skin only)
  if (isSkin && retinoid.trueRetinoids.length > 0) {
    const names = formatIngredients(retinoid.trueRetinoids, language, 2);
    registerPro(
      {
        id: 'retinoid_renewal',
        kind: 'pro',
        title: en ? 'Anti-aging renewal' : 'Антивозрастное обновление',
        detail: en
          ? names.count === 1
            ? `${capitalizeFirst(names.text)} accelerates cell turnover, smooths fine lines, and refines uneven texture.`
            : `Retinoids (${names.text}) accelerate cell turnover, smooth fine lines, and refine uneven texture.`
          : names.count === 1
            ? `${capitalizeFirst(names.text)} ускоряет обновление клеток, выравнивает рельеф и работает с признаками старения.`
            : `Ретиноиды (${names.text}) ускоряют обновление клеток, выравнивают рельеф и работают с признаками старения.`,
      },
      retinoid.trueRetinoids,
    );
  } else if (isSkin && retinoid.hasBakuchiol) {
    registerPro(
      {
        id: 'bakuchiol_renewal',
        kind: 'pro',
        title: en ? 'Gentle anti-aging care' : 'Мягкий антивозрастной уход',
        detail: en
          ? 'Bakuchiol helps smooth texture and support firmness with lower irritation risk than classic retinol.'
          : 'Бакучиол помогает выровнять текстуру и поддержать упругость кожи с более мягкой переносимостью, чем у ретинола.',
      },
      retinoid.bakuchiolFound,
    );
  }

  // 3.4 Exfoliation (exfoliant / scalp_scrub / acid skin formulas)
  if (exfoliant.hasChemicalExfoliant) {
    const chemNames = [...exfoliant.bha, ...exfoliant.aha, ...exfoliant.pha, ...exfoliant.enzymes];
    const names = formatIngredients(chemNames, language, 3);
    if (isScalp) {
      registerPro({
        id: 'exfoliation',
        kind: 'pro',
        title: en ? 'Deep scalp exfoliation' : 'Обновление кожи головы',
        detail: en
          ? `Exfoliants (${names.text}) clear dead buildup and styling residue around hair roots.`
          : `Отшелушивающие компоненты (${names.text}) удаляют ороговевшие частицы и остатки стайлинга у корней.`,
      });
    } else if (isSkin) {
      const bhaOnly = exfoliant.bha.length > 0 && exfoliant.aha.length === 0;
      const gentleOnly =
        exfoliant.aha.length === 0 &&
        exfoliant.bha.length === 0 &&
        (exfoliant.pha.length > 0 || exfoliant.enzymes.length > 0);
      registerPro(
        {
          id: 'exfoliation',
          kind: 'pro',
          title: bhaOnly
            ? en
              ? 'Unclogs pores'
              : 'Очищает поры'
            : gentleOnly
              ? en
                ? 'Gentle exfoliation'
                : 'Мягкое обновление'
              : en
                ? 'Smooths texture & tone'
                : 'Отшелушивает и обновляет',
          detail: bhaOnly
            ? en
              ? `BHA (${names.text}) works inside pores to dissolve excess oil and reduce blackheads.`
              : names.count === 1 && /^салициловая кислота$/i.test(names.text)
                ? 'Салициловая кислота растворяет себум внутри пор, уменьшая чёрные точки и высыпания.'
                : `Салициловая кислота (${names.text}) растворяет себум внутри пор, уменьшая чёрные точки и высыпания.`
            : gentleOnly
              ? en
                ? `Mild exfoliants (${names.text}) gently polish rough texture with minimal irritation.`
                : `Деликатные эксфолианты (${names.text}) мягко выравнивают рельеф без агрессивного раздражения.`
              : en
                ? `Exfoliating acids (${names.text}) lift dull surface cells to refine texture and brighten tone.`
                : `Кислоты (${names.text}) убирают ороговевший слой, разглаживают рельеф и освежают тон кожи.`,
        },
        chemNames,
      );
    }
  } else if (
    exfoliant.hasPhysicalScrub &&
    (canonicalType === 'exfoliant' || canonicalType === 'scalp_scrub')
  ) {
    const names = formatIngredients(exfoliant.physicalScrubs, language, 2);
    registerPro({
      id: 'exfoliation',
      kind: 'pro',
      title: isScalp
        ? en
          ? 'Scalp scrub cleansing'
          : 'Отшелушивание скальпа'
        : en
          ? 'Physical smoothing'
          : 'Механическое обновление',
      detail: isScalp
        ? en
          ? `Scrub particles (${names.text}) lift buildup and refresh the scalp before washing.`
          : `Скрабирующие частицы (${names.text}) убирают скопления себума и освежают кожу головы.`
        : en
          ? `Exfoliating particles (${names.text}) polish away dry surface flakes.`
          : `Скрабирующие частицы (${names.text}) механически удаляют ороговевшие чешуйки.`,
    });
  }

  // 3.5 Hair & Scalp Domain Pros (strictly hair/scalp surfaces!)
  if (isHairLength || isScalp) {
    // Conditioning & detangling (especially conditioner, hair_mask, leave_in, hair_serum, hair_oil)
    const detangleAgents = [...hairCond.cationics, ...hairCond.silicones];
    if (detangleAgents.length > 0 && (isHairLength || canonicalType === 'shampoo')) {
      const names = formatIngredients(detangleAgents, language, 3);
      registerPro({
        id: 'hair_detangling',
        kind: 'pro',
        title: en ? 'Detangles & smooths' : 'Облегчает расчёсывание',
        detail: en
          ? `Conditioning agents (${names.text}) smooth the hair cuticle, reduce frizz, and leave strands softer.`
          : `Кондиционирующие компоненты (${names.text}) разглаживают кутикулу, убирают пушистость и делают волосы мягче.`,
      });
    }

    // Strengthening proteins / bond builders
    const strengthAgents = [...hairCond.bondBuilders, ...hairCond.proteins];
    if (strengthAgents.length > 0) {
      const names = formatIngredients(strengthAgents, language, 2);
      registerPro({
        id: 'hair_strengthening',
        kind: 'pro',
        title: en ? 'Strengthens hair' : 'Укрепляет структуру волос',
        detail: en
          ? `Repairing ingredients (${names.text}) reinforce weakened strands and help cut down on breakage.`
          : `Восстанавливающие компоненты (${names.text}) укрепляют повреждённые участки и снижают ломкость длины.`,
      });
    }

    // Nourishing oils & butters for hair lengths
    if (hairCond.oilsAndButters.length > 0 && isHairLength) {
      const names = formatIngredients(hairCond.oilsAndButters, language, 3);
      registerPro({
        id: 'hair_nourishing',
        kind: 'pro',
        title: en ? 'Nourishes & adds shine' : 'Питает и придаёт блеск',
        detail: en
          ? `Plant oils and butters (${names.text}) soften dry ends and seal moisture into hair lengths.`
          : `Масла и липиды (${names.text}) смягчают сухие кончики, придают блеск и защищают волосы от пересушивания.`,
      });
    }

    // Styling hold & heat protection
    if (canonicalType === 'styling' && styling.hasStylingAgents) {
      const holdAgents = [
        ...styling.holdPolymers,
        ...styling.waxesAndClays,
        ...styling.textureSalts,
      ];
      if (holdAgents.length > 0) {
        const names = formatIngredients(holdAgents, language, 2);
        registerPro({
          id: 'styling_hold',
          kind: 'pro',
          title: en ? 'Shape & hold' : 'Держит форму укладки',
          detail: en
            ? `Styling agents (${names.text}) help set hair shape and maintain definition.`
            : `Стайлинг-компоненты (${names.text}) фиксируют форму и помогают укладке держаться дольше.`,
        });
      }
    }
    if (
      styling.heatProtectants.length > 0 &&
      (canonicalType === 'styling' ||
        canonicalType === 'leave_in' ||
        canonicalType === 'hair_serum' ||
        canonicalType === 'hair_oil')
    ) {
      const names = formatIngredients(styling.heatProtectants, language, 2);
      registerPro({
        id: 'hair_heat_protection',
        kind: 'pro',
        title: en ? 'Heat protection shield' : 'Термозащитная плёнка',
        detail: en
          ? `Protective film-formers (${names.text}) coat strands to buffer heat from blow-drying and styling tools.`
          : `Защитные компоненты (${names.text}) обволакивают пряди и снижают повреждение от фена и утюжка.`,
      });
    }

    // Scalp anti-dandruff & root support
    if (isScalp && scalpAntiDandruffHits.length > 0) {
      const names = formatIngredients(scalpAntiDandruffHits, language, 2);
      registerPro({
        id: 'scalp_antidandruff',
        kind: 'pro',
        title: en ? 'Targets dandruff' : 'Работает против перхоти',
        detail: en
          ? `Antifungal active (${names.text}) targets the cause of flakes and helps calm scalp itch.`
          : `Противогрибковый актив (${names.text}) воздействует на причину перхоти и помогает уменьшить зуд кожи головы.`,
      });
    }
    if (isScalp && scalpGrowthHits.length > 0) {
      const names = formatIngredients(scalpGrowthHits, language, 3);
      registerPro({
        id: 'scalp_vitality',
        kind: 'pro',
        title: en ? 'Root & follicle support' : 'Поддержка корней волос',
        detail: en
          ? `Scalp actives (${names.text}) stimulate microcirculation and support stronger-looking roots.`
          : `Активы для скальпа (${names.text}) поддерживают микроциркуляцию и тонус волосяных фолликулов.`,
      });
    }
    if (isScalp && soothingHits.length > 0) {
      const names = formatIngredients(soothingHits, language, 3);
      registerPro({
        id: 'scalp_soothing',
        kind: 'pro',
        title: en ? 'Soothes the scalp' : 'Успокаивает кожу головы',
        detail: en
          ? `Calming ingredients (${names.text}) help ease scalp tightness, dryness, and itch.`
          : `Успокаивающие компоненты (${names.text}) снижают зуд, сухость и дискомфорт кожи головы.`,
      });
    }
  }

  // 3.6 Skin Barrier Repair & Nourishing Emollients (skin only)
  if (isSkin) {
    const barrierLipids = emollient.barrierLipids.filter(
      (n) => !prohibitedKeySet.has(normalizeIngredientName(n)),
    );
    if (barrierLipids.length > 0) {
      const names = formatIngredients(barrierLipids, language, 3);
      registerPro(
        {
          id: 'barrier_repair',
          kind: 'pro',
          title: en ? 'Strengthens skin barrier' : 'Укрепляет барьер',
          detail: en
            ? `Barrier lipids (${names.text}) reinforce the skin's protective layer, curb moisture loss, and reduce sensitivity.`
            : `Липиды барьера (${names.text}) восстанавливают защиту кожи, уменьшают потерю влаги и снижают реактивность.`,
        },
        barrierLipids,
      );
    } else if (
      canonicalType === 'cream' ||
      canonicalType === 'eye_cream' ||
      canonicalType === 'face_oil' ||
      canonicalType === 'mask'
    ) {
      const richOils = [
        ...lipids.squalaneOrSqualene,
        ...lipids.carrierOils,
        ...lipids.occlusives.filter((n) => /shea|butyrospermum|cocoa|mango|butter/i.test(n)),
      ];
      if (richOils.length > 0) {
        const names = formatIngredients(richOils, language, 3);
        registerPro(
          {
            id: 'nourishing_emollients',
            kind: 'pro',
            title: en ? 'Softens & nourishes' : 'Питает и смягчает',
            detail: en
              ? `Nourishing lipids (${names.text}) smooth dry patches, lock in moisture, and keep skin supple.`
              : `Смягчающие липиды (${names.text}) убирают шелушения, удерживают влагу и делают кожу более эластичной.`,
          },
          richOils,
        );
      }
    }
  }

  // 3.7 Skin Soothing / Anti-Redness (skin only)
  if (isSkin && soothingHits.length > 0) {
    // Prefer dedicated soothers over panthenol if both exist so hydration can mention panthenol cleanly
    const dedicatedSoothers = soothingHits.filter((n) => !/\bpanthenol\b/i.test(n));
    const chosen = dedicatedSoothers.length > 0 ? dedicatedSoothers : soothingHits;
    const names = formatIngredients(chosen, language, 3);
    registerPro(
      {
        id: 'soothing_calm',
        kind: 'pro',
        title: en ? 'Calms redness' : 'Снимает покраснения',
        detail: en
          ? names.count === 1
            ? `Soothing care (${names.text}) helps calm redness, ease reactivity, and restore skin comfort.`
            : `Soothing ingredients (${names.text}) help calm redness, ease reactivity, and restore skin comfort.`
          : names.count === 1
            ? `Успокаивающий компонент (${names.text}) снижает реактивность, снимает покраснения и возвращает коже комфорт.`
            : `Успокаивающие компоненты (${names.text}) снижают реактивность, снимают покраснения и возвращают коже комфорт.`,
      },
      chosen,
    );
  }

  // 3.8 Hydration (surface-tailored)
  const hydrationCandidates =
    heroHumectants.length > 0
      ? heroHumectants
      : hydrating.humectants.filter((n) => !/glycol|propanediol/i.test(n));
  if (hydrationCandidates.length > 0) {
    const names = formatIngredients(hydrationCandidates, language, 3);
    if (canonicalType === 'cleanser') {
      registerPro(
        {
          id: 'hydration',
          kind: 'pro',
          title: en ? 'Hydrates while cleansing' : 'Увлажняет при умывании',
          detail: en
            ? `Humectants (${names.text}) help keep skin soft and minimize post-wash tightness.`
            : names.count === 1
              ? `Увлажняющий компонент (${names.text}) помогает сохранить мягкость кожи и снижает риск стянутости после воды.`
              : `Увлажнители (${names.text}) помогают сохранить мягкость кожи и снижают риск стянутости после воды.`,
        },
        hydrationCandidates,
      );
    } else if (isSkin) {
      const deepHydration =
        names.count >= 2 ||
        hydrationCandidates.some((n) =>
          /\b(?:hyaluron|trehalose|urea|ectoin|beta-?glucan|polyglutamic|snail)\b/i.test(n),
        );
      registerPro(
        {
          id: 'hydration',
          kind: 'pro',
          title: deepHydration
            ? en
              ? 'Deep hydration'
              : 'Глубокое увлажнение'
            : en
              ? 'Everyday hydration'
              : 'Увлажняет кожу',
          detail: en
            ? `Humectants (${names.text}) draw in and hold moisture to keep skin soft and comfortable.`
            : names.count === 1
              ? `Увлажняющий компонент (${names.text}) притягивает и удерживает влагу, делая кожу мягкой и гладкой.`
              : `Увлажнители (${names.text}) притягивают и удерживают влагу, делая кожу мягкой и гладкой.`,
        },
        hydrationCandidates,
      );
    } else if (isHairLength) {
      registerPro(
        {
          id: 'hydration',
          kind: 'pro',
          title: en ? 'Hydrates hair' : 'Увлажняет волосы',
          detail: en
            ? `Humectants (${names.text}) help strands hold onto moisture and stay soft instead of brittle.`
            : names.count === 1
              ? `Увлажняющий компонент (${names.text}) помогает удерживать влагу по длине волос, снижая сухость и жёсткость.`
              : `Увлажнители (${names.text}) помогают удерживать влагу по длине волос, снижая сухость и жёсткость.`,
        },
        hydrationCandidates,
      );
    } else if (isScalp) {
      registerPro(
        {
          id: 'hydration',
          kind: 'pro',
          title: en ? 'Hydrates without dryness' : 'Смягчает при мытье',
          detail: en
            ? `Humectants (${names.text}) help buffer cleansing so the scalp stays hydrated and comfortable.`
            : names.count === 1
              ? `Увлажняющий компонент (${names.text}) смягчает действие очищения и помогает сохранить комфорт кожи головы.`
              : `Увлажнители (${names.text}) смягчают действие очищения и помогают сохранить комфорт кожи головы.`,
        },
        hydrationCandidates,
      );
    }
  }

  // 3.9 Probiotics / Ferments & Prebiotics for Microbiome (skin & scalp)
  if ((probiotics.length > 0 || prebiotics.length > 0) && (isSkin || isScalp)) {
    const hasProbiotics = probiotics.length > 0;
    const hasPrebiotics = prebiotics.length > 0;
    const microbiomeInputs =
      hasProbiotics && hasPrebiotics
        ? [...probiotics, ...prebiotics]
        : hasProbiotics
          ? probiotics
          : prebiotics;
    const names = formatIngredients(microbiomeInputs, language, 3);
    const title = isSkin
      ? hasProbiotics && hasPrebiotics
        ? en
          ? 'Probiotics & prebiotics for microbiome'
          : 'Пробиотики и пребиотики для микробиома'
        : hasProbiotics
          ? en
            ? 'Probiotics for microbiome'
            : 'Пробиотики для микробиома'
          : en
            ? 'Prebiotics for microbiome'
            : 'Пребиотики для микробиома'
      : en
        ? 'Scalp microbiome support'
        : 'Поддержка микробиома';
    const detail = isSkin
      ? hasProbiotics && hasPrebiotics
        ? en
          ? `Probiotics and prebiotics (${names.text}) support a balanced skin microbiome and strengthen everyday resilience.`
          : `Пробиотики и пребиотики (${names.text}) поддерживают здоровый микробиом и повышают устойчивость кожи к стрессу.`
        : hasProbiotics
          ? en
            ? `Probiotic ferments (${names.text}) support a balanced skin microbiome and strengthen everyday resilience.`
            : names.count === 1
              ? `Пробиотический компонент (${names.text}) поддерживает здоровый микробиом и повышает устойчивость кожи к стрессу.`
              : `Пробиотики и ферменты (${names.text}) поддерживают здоровый микробиом и повышают устойчивость кожи к стрессу.`
          : en
            ? `Prebiotic ingredients (${names.text}) support a balanced skin microbiome and strengthen everyday resilience.`
            : names.count === 1
              ? `Пребиотический компонент (${names.text}) поддерживает здоровый микробиом и повышает устойчивость кожи к стрессу.`
              : `Пребиотики (${names.text}) поддерживают здоровый микробиом и повышают устойчивость кожи к стрессу.`
      : hasProbiotics
        ? en
          ? `Probiotic ferments (${names.text}) help support a balanced, healthy scalp microbiome.`
          : names.count === 1
            ? `Пробиотический компонент (${names.text}) помогает поддерживать здоровый баланс микробиома кожи головы.`
            : `Пробиотики и ферменты (${names.text}) помогают поддерживать здоровый баланс микробиома кожи головы.`
        : en
          ? `Prebiotic ingredients (${names.text}) help support a balanced, healthy scalp microbiome.`
          : names.count === 1
            ? `Пребиотический компонент (${names.text}) помогает поддерживать здоровый баланс микробиома кожи головы.`
            : `Пребиотики (${names.text}) помогают поддерживать здоровый баланс микробиома кожи головы.`;
    registerPro(
      {
        id: 'probiotics_microbiome',
        kind: 'pro',
        title,
        detail,
      },
      microbiomeInputs,
    );
  }

  // 3.10 Brightening / Even Tone (skin only)
  if (isSkin && brighteningHits.length > 0) {
    const names = formatIngredients(brighteningHits, language, 3);
    registerPro(
      {
        id: 'brightening_tone',
        kind: 'pro',
        title: en ? 'Evens skin tone' : 'Выравнивает тон',
        detail: en
          ? `Brightening actives (${names.text}) help fade post-blemish marks, boost glow, and even out tone.`
          : names.count === 1
            ? `Актив для ровного тона (${names.text}) осветляет следы постакне, уменьшает тусклость и добавляет сияния.`
            : `Активы для ровного тона (${names.text}) осветляют следы постакне, уменьшают тусклость и добавляют сияния.`,
      },
      brighteningHits,
    );
  }

  // 3.11 Blemish / Pore Control (skin only, skip if already covered by BHA exfoliation alone)
  if (
    isSkin &&
    spot.hasSpotActives &&
    (canonicalType === 'spot_treatment' ||
      spot.primaryBlemishActives.some((n) =>
        /\b(?:benzoyl peroxide|sulfur|zinc pca|azelaic|tea tree|melaleuca|succinic)\b/i.test(n),
      ))
  ) {
    const blemishPool = spot.primaryBlemishActives.filter(
      (n) => !/\b(?:centella|madecassoside|asiaticoside|retinol|retinal)\b/i.test(n),
    );
    if (blemishPool.length > 0) {
      const names = formatIngredients(blemishPool, language, 3);
      registerPro(
        {
          id: 'blemish_control',
          kind: 'pro',
          title: en ? 'Targets breakouts' : 'Работает с высыпаниями',
          detail: en
            ? `Blemish-fighting actives (${names.text}) help calm breakouts, control shine, and keep pores clearer.`
            : `Противовоспалительные активы (${names.text}) помогают уменьшать высыпания, жирный блеск и закупорку пор.`,
        },
        blemishPool,
      );
    }
  }

  // 3.12 Peptides / Firmness (skin only, when no retinoid)
  if (isSkin && peptideHits.length > 0 && retinoid.trueRetinoids.length === 0) {
    const names = formatIngredients(peptideHits, language, 2);
    registerPro(
      {
        id: 'anti_aging_peptides',
        kind: 'pro',
        title: en ? 'Firmness support' : 'Поддержка упругости',
        detail: en
          ? `Anti-aging actives (${names.text}) help support smoother, firmer, more resilient skin.`
          : `Антивозрастные компоненты (${names.text}) помогают поддерживать плотность, гладкость и эластичность кожи.`,
      },
      peptideHits,
    );
  }

  // 3.13 Antioxidant Defense (skin only)
  if (isSkin && antioxidantHits.length > 0) {
    const names = formatIngredients(antioxidantHits, language, 3);
    registerPro(
      {
        id: 'antioxidant_defense',
        kind: 'pro',
        title: en ? 'Antioxidant defense' : 'Антиоксидантная защита',
        detail: en
          ? `Antioxidants (${names.text}) help shield skin from free radicals and daily environmental stress.`
          : `Антиоксиданты (${names.text}) защищают кожу от свободных радикалов и негативного влияния окружающей среды.`,
      },
      antioxidantHits,
    );
  }

  // 3.14 Clean / Fragrance-Free Formula (only when 0 cons, safe pregnancy, no sensitivity risk, clean base)
  const isFormulaClean =
    cons.length === 0 &&
    (analysis.pregnancyCautionIngredients?.length ?? 0) === 0 &&
    analysis.pregnancySafety === 'safe' &&
    !hasSensitiveConflict &&
    !hasProhibited &&
    !isMismatch &&
    regionalBanned.length === 0 &&
    fragranceHits.length === 0 &&
    dryingAlcohols.length === 0 &&
    cleansing.harshSulfates.length === 0 &&
    ingredients.length > 0;

  if (isFormulaClean) {
    registerPro({
      id: 'clean_formula',
      kind: 'pro',
      title: isSkin
        ? en
          ? 'Clean, fragrance-free base'
          : 'Чистый состав без отдушек'
        : en
          ? 'Gentle, clean base'
          : 'Деликатная формула',
      detail: isSkin
        ? en
          ? 'Free from fragrance, drying alcohols, and harsh surfactants — comfortable for everyday use.'
          : 'Без отдушек, подсушивающих спиртов и явных раздражителей — комфортная база на каждый день.'
        : en
          ? 'Free from harsh sulfates, fragrance, and drying alcohols — gentle for regular care.'
          : 'Без жёстких сульфатов, отдушек и подсушивающих спиртов — мягкий вариант для регулярного ухода.',
    });
  }

  // ── 4. Prioritize PROS by category (1–4 items) ──
  const CATEGORY_PRO_PRIORITY: Record<string, readonly string[]> = {
    spf: [
      'uv_modern_broad',
      'uv_mineral_broad',
      'uv_broad_spectrum',
      'antioxidant_defense',
      'soothing_calm',
      'hydration',
      'barrier_repair',
      'clean_formula',
    ],
    hair_spf: [
      'uv_hair',
      'hair_detangling',
      'hair_nourishing',
      'hair_heat_protection',
      'hydration',
      'clean_formula',
    ],
    cleanser: [
      'mild_cleansing_base',
      'hydration',
      'probiotics_microbiome',
      'soothing_calm',
      'blemish_control',
      'exfoliation',
      'clean_formula',
    ],
    retinol: [
      'retinoid_renewal',
      'bakuchiol_renewal',
      'barrier_repair',
      'soothing_calm',
      'hydration',
      'antioxidant_defense',
      'clean_formula',
    ],
    exfoliant: [
      'exfoliation',
      'soothing_calm',
      'blemish_control',
      'hydration',
      'brightening_tone',
      'probiotics_microbiome',
      'clean_formula',
    ],
    cream: [
      'barrier_repair',
      'soothing_calm',
      'hydration',
      'probiotics_microbiome',
      'nourishing_emollients',
      'brightening_tone',
      'anti_aging_peptides',
      'antioxidant_defense',
      'clean_formula',
    ],
    eye_cream: [
      'barrier_repair',
      'hydration',
      'anti_aging_peptides',
      'soothing_calm',
      'antioxidant_defense',
      'brightening_tone',
      'nourishing_emollients',
      'clean_formula',
    ],
    face_oil: [
      'nourishing_emollients',
      'barrier_repair',
      'antioxidant_defense',
      'soothing_calm',
      'retinoid_renewal',
      'bakuchiol_renewal',
      'clean_formula',
    ],
    spot_treatment: [
      'blemish_control',
      'exfoliation',
      'soothing_calm',
      'brightening_tone',
      'hydration',
      'clean_formula',
    ],
    serum: [
      'retinoid_renewal',
      'exfoliation',
      'brightening_tone',
      'soothing_calm',
      'barrier_repair',
      'probiotics_microbiome',
      'hydration',
      'anti_aging_peptides',
      'antioxidant_defense',
      'blemish_control',
      'clean_formula',
    ],
    toner: [
      'soothing_calm',
      'hydration',
      'probiotics_microbiome',
      'exfoliation',
      'brightening_tone',
      'barrier_repair',
      'clean_formula',
    ],
    essence: [
      'probiotics_microbiome',
      'hydration',
      'soothing_calm',
      'barrier_repair',
      'brightening_tone',
      'anti_aging_peptides',
      'clean_formula',
    ],
    mask: [
      'soothing_calm',
      'hydration',
      'barrier_repair',
      'nourishing_emollients',
      'brightening_tone',
      'probiotics_microbiome',
      'exfoliation',
      'clean_formula',
    ],
    pads: [
      'exfoliation',
      'soothing_calm',
      'hydration',
      'brightening_tone',
      'blemish_control',
      'clean_formula',
    ],
    shampoo: [
      'mild_shampoo_base',
      'scalp_antidandruff',
      'scalp_soothing',
      'hydration',
      'probiotics_microbiome',
      'scalp_vitality',
      'hair_strengthening',
      'hair_detangling',
      'clean_formula',
    ],
    conditioner: [
      'hair_detangling',
      'hair_strengthening',
      'hair_nourishing',
      'hydration',
      'clean_formula',
    ],
    hair_mask: [
      'hair_strengthening',
      'hair_detangling',
      'hair_nourishing',
      'hydration',
      'clean_formula',
    ],
    leave_in: [
      'hair_detangling',
      'hair_heat_protection',
      'hair_strengthening',
      'hair_nourishing',
      'hydration',
      'clean_formula',
    ],
    hair_serum: [
      'hair_detangling',
      'hair_heat_protection',
      'hair_strengthening',
      'hair_nourishing',
      'hydration',
      'clean_formula',
    ],
    hair_oil: [
      'hair_nourishing',
      'hair_detangling',
      'hair_heat_protection',
      'hair_strengthening',
      'clean_formula',
    ],
    styling: [
      'styling_hold',
      'hair_heat_protection',
      'hair_detangling',
      'hydration',
      'hair_strengthening',
      'clean_formula',
    ],
    scalp_care: [
      'scalp_antidandruff',
      'scalp_vitality',
      'scalp_soothing',
      'probiotics_microbiome',
      'exfoliation',
      'hydration',
      'clean_formula',
    ],
    scalp_scrub: [
      'exfoliation',
      'scalp_soothing',
      'scalp_antidandruff',
      'hydration',
      'probiotics_microbiome',
      'clean_formula',
    ],
  };

  const priorityOrder = CATEGORY_PRO_PRIORITY[canonicalType] ?? CATEGORY_PRO_PRIORITY.serum;
  const pros: ThesisItem[] = [];
  for (const id of priorityOrder) {
    const item = proPool.get(id);
    if (item) pros.push(item);
    if (pros.length >= 4) break;
  }
  if (pros.length < 4) {
    for (const item of proPool.values()) {
      if (!pros.some((p) => p.id === item.id)) {
        pros.push(item);
        if (pros.length >= 4) break;
      }
    }
  }

  // Truthful fallback when a non-banned cleansing product has only strong surfactants
  if (pros.length === 0 && !hasProhibited && !isMismatch && cleansing.hasCleansingSurfactants) {
    pros.push({
      id: 'deep_cleansing',
      kind: 'pro',
      title: en ? 'Thorough cleansing' : 'Интенсивное очищение',
      detail: isSkin
        ? en
          ? 'Effective surfactant base removes excess sebum and heavy buildup thoroughly.'
          : 'Сильная моющая база тщательно растворяет излишки себума и стойкие загрязнения.'
        : en
          ? 'Effective cleansing surfactants thoroughly remove scalp oil and styling buildup.'
          : 'Сильная моющая основа тщательно промывает кожу головы от себума и остатков стайлинга.',
    });
  }

  // ── 5. Build 1-sentence natural TL;DR ──
  const tldr = buildTldr({
    canonicalType,
    surface,
    language,
    isMismatch,
    isPartial,
    categoryFit,
    hasProhibited,
    prohibitedNames,
    cleansing,
    uv,
    retinoid,
    exfoliant,
    emollient,
    hairCond,
    lipids,
    styling,
    heroHumectants,
    soothingHits,
    probiotics,
    prebiotics,
    brighteningHits,
    scalpAntiDandruffHits,
    scalpGrowthHits,
    pros,
    cons,
    hasIngredients: ingredients.length > 0,
  });

  // ── 6. Build Practical Usage Hint ──
  const usage = buildUsageHint({
    analysis,
    canonicalType,
    surface,
    isRinseOff: catConfig.rinseOff,
    hasTrueRetinoid: retinoid.trueRetinoids.length > 0,
    hasChemicalExfoliant: exfoliant.hasChemicalExfoliant,
    hasBroadSpectrumUv: uv.hasBroadSpectrum,
    hasPrimaryPositionUv: uv.hasPrimaryPositionFilter,
    hasProhibited,
    isMismatch,
    language,
  });

  return { tldr, pros, cons, usage };
}

// ═══════════════════════════════════════════════════════════════
//  TL;DR SENTENCE COMPOSER
// ═══════════════════════════════════════════════════════════════

interface TldrContext {
  canonicalType: string;
  surface: NarrativeSurface;
  language: 'ru' | 'en';
  isMismatch: boolean;
  isPartial: boolean;
  categoryFit: AnalysisResult['categoryFit'];
  hasProhibited: boolean;
  prohibitedNames: string[];
  cleansing: ReturnType<typeof detectCleansingSystem>;
  uv: ReturnType<typeof detectUvSystem>;
  retinoid: ReturnType<typeof detectRetinoidSystem>;
  exfoliant: ReturnType<typeof detectExfoliantSystem>;
  emollient: ReturnType<typeof detectEmollientOrBarrierSystem>;
  hairCond: ReturnType<typeof detectHairConditioningSystem>;
  lipids: ReturnType<typeof detectLipidOilSystem>;
  styling: ReturnType<typeof detectStylingSystem>;
  heroHumectants: string[];
  soothingHits: string[];
  probiotics: string[];
  prebiotics: string[];
  brighteningHits: string[];
  scalpAntiDandruffHits: string[];
  scalpGrowthHits: string[];
  pros: ThesisItem[];
  cons: ThesisItem[];
  hasIngredients: boolean;
}

function buildTldr(ctx: TldrContext): string {
  const {
    canonicalType,
    surface,
    language,
    isMismatch,
    isPartial,
    categoryFit,
    hasProhibited,
    prohibitedNames,
    cleansing,
    uv,
    retinoid,
    exfoliant,
    emollient,
    hairCond,
    lipids,
    styling,
    heroHumectants,
    soothingHits,
    probiotics,
    prebiotics,
    brighteningHits,
    scalpAntiDandruffHits,
    scalpGrowthHits,
    pros,
    cons,
    hasIngredients,
  } = ctx;
  const en = language === 'en';

  if (!hasIngredients) {
    return en
      ? 'Not enough ingredient data to summarize this formula.'
      : 'Недостаточно данных о составе, чтобы описать средство.';
  }

  // 1. Acute EU health ban always overrides praise
  if (hasProhibited) {
    const names = formatIngredients(prohibitedNames, language, 2);
    return en
      ? `This formula contains an EU-banned substance (${names.text}) — it is not safe to use.`
      : `В составе есть запрещённый в ЕС компонент (${names.text}) — использовать это средство небезопасно.`;
  }

  // 2. Category mismatch gets a blunt, crystal-clear 1-sentence answer
  if (isMismatch && categoryFit) {
    switch (categoryFit.reasonCode) {
      case 'spf_no_uv_filters':
        return en
          ? 'This is not a sunscreen — it has no UV filters and will not protect your skin from the sun.'
          : 'Это не солнцезащитное средство — в составе нет ни одного УФ-фильтра, оно не защитит кожу от солнца.';
      case 'hair_spf_no_uv_filters':
        return en
          ? 'This is not a hair SPF — it has no UV filters to shield hair from sun damage.'
          : 'Это не SPF для волос — в составе нет УФ-фильтров для защиты прядей от солнца.';
      case 'retinol_no_retinoid':
        return en
          ? 'This product contains no retinoids — it works as regular skincare without retinol-driven renewal.'
          : 'В составе нет ретиноидов — это обычный уход без ретинолового обновления кожи.';
      case 'exfoliant_no_exfoliant':
      case 'exfoliant_citric_buffer_only':
        return en
          ? 'No active exfoliating acids or scrub particles were found — this formula will not exfoliate.'
          : 'В составе нет рабочих кислот, энзимов или скраба — средство не будет отшелушивать кожу.';
      case 'cleanser_no_cleansing_system':
        return en
          ? 'No cleansing agents were found — this formula is not meant for washing the face.'
          : 'В составе нет очищающих ПАВ — эта формула не предназначена для умывания.';
      case 'shampoo_no_cleansing_system':
        return en
          ? 'No cleansing surfactants were found — this formula will not wash hair and scalp like a shampoo.'
          : 'В составе нет моющих ПАВ — это средство не промоет волосы и кожу головы как шампунь.';
      case 'conditioner_no_conditioning_system':
      case 'hair_mask_no_conditioning_system':
        return en
          ? 'No hair-conditioning base was found — this formula will not detangle or soften hair.'
          : 'В составе нет кондиционирующей базы — средство не смягчит и не распутает волосы.';
      case 'leave_on_is_wash_off_cleanser':
        return en
          ? 'This is a wash-off surfactant cleanser — it should be rinsed off rather than left on.'
          : 'По составу это смываемое средство на сильных ПАВ — оставлять его на коже нельзя.';
      default: {
        const title = en ? categoryFit.titleEn : categoryFit.titleRu;
        return en
          ? `This formula does not match the selected category — ${lowercaseFirst(title)}.`
          : `Состав не подходит под выбранную категорию — ${lowercaseFirst(title)}.`;
      }
    }
  }

  const hasCleanFormula = cons.length === 0;
  const hasIrritants = cons.some((c) =>
    ['harsh_sulfates', 'alkaline_soap', 'drying_alcohol', 'fragrance_allergens'].includes(c.id),
  );
  const hasTraceOnly = cons.some((c) => c.id === 'trace_actives');

  // 3. Category-specific human 1-liners
  switch (canonicalType) {
    case 'cleanser': {
      const mild = cleansing.harshSulfates.length === 0 && cleansing.alkalineSoaps.length === 0;
      if (mild) {
        const extrasRu: string[] = [];
        const extrasEn: string[] = [];
        if (heroHumectants.length > 0) {
          extrasRu.push('увлажнителями');
          extrasEn.push('humectants');
        }
        if (probiotics.length > 0 && prebiotics.length > 0) {
          extrasRu.push('пробиотиками и пребиотиками');
          extrasEn.push('probiotics and prebiotics');
        } else if (probiotics.length > 0) {
          extrasRu.push('пробиотиками');
          extrasEn.push('probiotics');
        } else if (prebiotics.length > 0) {
          extrasRu.push('пребиотиками');
          extrasEn.push('prebiotics');
        } else if (soothingHits.length > 0) {
          extrasRu.push('успокаивающими компонентами');
          extrasEn.push('soothing ingredients');
        }
        const withClauseRu =
          extrasRu.length > 0 ? ` с ${joinHumanList(extrasRu.slice(0, 2), 'ru')}` : '';
        const withClauseEn =
          extrasEn.length > 0 ? ` with ${joinHumanList(extrasEn.slice(0, 2), 'en')}` : '';
        const tailRu = hasIrritants
          ? 'хорошо очищает, но чувствительной коже стоит учитывать нюансы состава'
          : 'хорошо очищает и не сушит кожу';
        const tailEn = hasIrritants
          ? 'cleanses well, though sensitive skin should note a few caveats'
          : 'cleanses well without drying out skin';
        return en
          ? `A mild cleanser on gentle surfactants${withClauseEn} — ${tailEn}.`
          : `Мягкая умывалка на щадящих ПАВ${withClauseRu} — ${tailRu}.`;
      }
      const harshBaseRu =
        cleansing.harshSulfates.length > 0 ? 'жёстких сульфатах' : 'щелочной мыльной основе';
      const harshBaseEn =
        cleansing.harshSulfates.length > 0 ? 'harsh sulfates' : 'an alkaline soap base';
      return en
        ? `An intensive cleanser built on ${harshBaseEn} — removes oil thoroughly, but can dry out or irritate skin.`
        : `Интенсивная умывалка на ${harshBaseRu} — хорошо смывает себум, но может сушить и раздражать кожу.`;
    }

    case 'spf': {
      if (isPartial && categoryFit) {
        const issue = lowercaseFirst(en ? categoryFit.titleEn : categoryFit.titleRu);
        return en
          ? `A sunscreen with a protection gap (${issue}) — consider a full broad-spectrum SPF for active sun.`
          : `Солнцезащитное средство с ограничением (${issue}) — на активное солнце лучше выбрать более надёжный SPF.`;
      }
      const modern = uv.allFilters.some((f) => f.generation >= 3 && f.photostable);
      const allMineral =
        uv.allFilters.length > 0 && uv.allFilters.every((f) => f.type === 'mineral');
      const bonusRu =
        soothingHits.length > 0
          ? ' и с успокаивающими компонентами'
          : heroHumectants.length > 0
            ? ' и с увлажнителями'
            : '';
      const bonusEn =
        soothingHits.length > 0
          ? ' and soothing care'
          : heroHumectants.length > 0
            ? ' and hydrating support'
            : '';
      if (allMineral) {
        return en
          ? `A broad-spectrum mineral sunscreen${bonusEn} — protects against UVB and UVA rays with gentle tolerability.`
          : `Минеральный санскрин широкого спектра${bonusRu} — защищает от UVB- и UVA-лучей и подходит чувствительной коже.`;
      }
      if (modern) {
        return en
          ? `A modern broad-spectrum sunscreen with photostable filters${bonusEn} — reliably shields skin from UVB and UVA rays.`
          : `Современный санскрин на фотостабильных фильтрах${bonusRu} — надёжно защищает кожу от UVB- и UVA-лучей.`;
      }
      return en
        ? `A broad-spectrum sunscreen${bonusEn} — protects skin against both sunburn and photoaging.`
        : `Солнцезащитное средство широкого спектра${bonusRu} — защищает кожу от ожогов и фотостарения.`;
    }

    case 'retinol': {
      if (retinoid.trueRetinoids.length > 0) {
        const retClause = withIngredientClause(retinoid.trueRetinoids, language, 1);
        const cushionRu =
          emollient.barrierLipids.length > 0 || soothingHits.length > 0
            ? ' и смягчающей базой'
            : '';
        const cushionEn =
          emollient.barrierLipids.length > 0 || soothingHits.length > 0
            ? ' and soothing support'
            : '';
        return en
          ? `An evening formula${retClause}${cushionEn} — targets renewal and smoother texture; introduce slowly and wear morning SPF.`
          : `Вечернее средство${retClause}${cushionRu} — ускоряет обновление и разглаживает кожу, требует постепенного ввода и SPF утром.`;
      }
      return en
        ? 'A gentler plant-based alternative to retinol with bakuchiol — helps refine texture with lower irritation risk.'
        : 'Мягкая растительная альтернатива ретинолу на основе бакучиола — деликатно выравнивает текстуру без резкой адаптации.';
    }

    case 'exfoliant': {
      const acidClause = withIngredientClause(
        [
          ...exfoliant.bha,
          ...exfoliant.aha,
          ...exfoliant.pha,
          ...exfoliant.enzymes,
          ...exfoliant.physicalScrubs,
        ],
        language,
        2,
      );
      return en
        ? `An exfoliating formula${acidClause} — smooths texture and helps keep pores clear.`
        : `Отшелушивающее средство${acidClause} — выравнивает рельеф и помогает очищать поры.`;
    }

    case 'cream':
    case 'eye_cream': {
      const nounRu = canonicalType === 'eye_cream' ? 'крем для глаз' : 'крем';
      const nounEn = canonicalType === 'eye_cream' ? 'eye cream' : 'cream';
      const heroClause = withIngredientClause(
        [
          ...soothingHits.filter((n) => !/\bpanthenol\b/i.test(n)).slice(0, 1),
          ...emollient.barrierLipids.slice(0, 1),
          ...heroHumectants.slice(0, 1),
        ],
        language,
        2,
      );
      const isBarrierSoothing = emollient.barrierLipids.length > 0 && soothingHits.length > 0;
      if (isBarrierSoothing && canonicalType === 'cream') {
        const cleanTailRu = hasCleanFormula ? ' без раздражителей' : '';
        const cleanTailEn = hasCleanFormula ? ' without common irritants' : '';
        return en
          ? `A restorative barrier cream${heroClause} — calms skin and strengthens moisture defense${cleanTailEn}.`
          : `Восстанавливающий барьерный крем${heroClause} — успокаивает кожу и укрепляет защиту${cleanTailRu}.`;
      }
      if (emollient.barrierLipids.length > 0) {
        return en
          ? `A barrier-supporting ${nounEn}${heroClause} — locks in moisture and helps shield skin from dryness.`
          : `Барьерный ${nounRu}${heroClause} — удерживает влагу и укрепляет защитный слой кожи.`;
      }
      const effectRu = hasCleanFormula
        ? 'увлажняет и смягчает кожу без лишних раздражителей'
        : 'увлажняет и смягчает кожу на каждый день';
      const effectEn = hasCleanFormula
        ? 'hydrates and softens skin without common irritants'
        : 'hydrates and softens skin for everyday care';
      return en
        ? `A daily ${nounEn}${heroClause} — ${effectEn}.`
        : `${capitalizeFirst(nounRu)}${heroClause} — ${effectRu}.`;
    }

    case 'face_oil': {
      const oilClause = withIngredientClause(
        [...lipids.squalaneOrSqualene, ...lipids.carrierOils],
        language,
        2,
      );
      return en
        ? `A nourishing facial oil${oilClause} — softens dry skin and seals in moisture.`
        : `Питательное масло для лица${oilClause} — смягчает кожу и удерживает влагу.`;
    }

    case 'shampoo': {
      const mild = cleansing.harshSulfates.length === 0 && cleansing.alkalineSoaps.length === 0;
      if (scalpAntiDandruffHits.length > 0) {
        const activeClause = withIngredientClause(scalpAntiDandruffHits, language, 1);
        return en
          ? `An anti-dandruff shampoo${activeClause} — targets flakes and helps calm scalp discomfort.`
          : `Шампунь против перхоти${activeClause} — воздействует на причину шелушения и помогает снять зуд кожи головы.`;
      }
      if (mild) {
        return en
          ? 'A gentle sulfate-free shampoo — cleanses the scalp comfortably without drying out hair lengths.'
          : 'Мягкий бессульфатный шампунь — бережно очищает кожу головы, не пересушивая длину волос.';
      }
      return en
        ? 'A deep-cleansing sulfate shampoo — washes roots thoroughly, though it may feel drying on dry lengths.'
        : 'Шампунь с интенсивным очищением на сульфатах — хорошо промывает корни, но может подсушивать длину волос.';
    }

    case 'conditioner':
    case 'hair_mask': {
      const labelRu =
        canonicalType === 'hair_mask' ? 'Питательная маска для волос' : 'Кондиционер для волос';
      const labelEn =
        canonicalType === 'hair_mask' ? 'A nourishing hair mask' : 'A hair conditioner';
      const withClause = withIngredientClause(
        [
          ...hairCond.cationics.slice(0, 1),
          ...hairCond.proteins.slice(0, 1),
          ...hairCond.oilsAndButters.slice(0, 1),
        ],
        language,
        2,
      );
      return en
        ? `${labelEn}${withClause} — smooths strands, detangles easily, and softens dry lengths.`
        : `${labelRu}${withClause} — разглаживает пряди, облегчает расчёсывание и уменьшает сухость волос.`;
    }

    case 'leave_in':
    case 'hair_serum':
    case 'hair_oil': {
      const labelRu =
        canonicalType === 'hair_oil'
          ? 'Несмываемое масло для волос'
          : canonicalType === 'hair_serum'
            ? 'Несмываемая сыворотка для волос'
            : 'Несмываемый уход для волос';
      const labelEn =
        canonicalType === 'hair_oil'
          ? 'A leave-on hair oil'
          : canonicalType === 'hair_serum'
            ? 'A leave-on hair serum'
            : 'A leave-in hair treatment';
      const withClause = withIngredientClause(
        [
          ...hairCond.oilsAndButters.slice(0, 1),
          ...hairCond.proteins.slice(0, 1),
          ...hairCond.silicones.slice(0, 1),
        ],
        language,
        2,
      );
      return en
        ? `${labelEn}${withClause} — smooths frizz, adds shine, and protects dry ends.`
        : `${labelRu}${withClause} — разглаживает пушистость, придаёт блеск и защищает кончики волос.`;
    }

    case 'styling': {
      const holdClause = withIngredientClause(
        [...styling.holdPolymers, ...styling.waxesAndClays, ...styling.textureSalts],
        language,
        2,
      );
      return en
        ? `A styling formula${holdClause} — helps shape hair and hold style in place.`
        : `Стайлинг-средство${holdClause} — помогает задать форму и зафиксировать укладку.`;
    }

    case 'hair_spf': {
      return en
        ? 'A UV-protective hair formula — helps shield strands and color from sun-induced dryness and fading.'
        : 'Солнцезащитное средство для волос — помогает защитить пряди и цвет от выгорания и сухости на солнце.';
    }

    case 'scalp_scrub': {
      return en
        ? 'A deep-cleansing scalp scrub — lifts root buildup and dead flakes to refresh the scalp.'
        : 'Очищающий скраб для кожи головы — убирает ороговевшие частицы и остатки стайлинга у корней.';
    }

    case 'scalp_care': {
      const activeClause = withIngredientClause(
        [...scalpAntiDandruffHits, ...scalpGrowthHits, ...soothingHits],
        language,
        2,
      );
      return en
        ? `A leave-on scalp treatment${activeClause} — supports scalp comfort and healthier-looking roots.`
        : `Несмываемый уход для кожи головы${activeClause} — поддерживает комфорт скальпа и здоровье корней.`;
    }

    default: {
      // Serum, toner, essence, mask, pads, spot_treatment, other
      const nounMapRu: Record<string, string> = {
        serum: 'Сыворотка',
        toner: 'Тонер',
        essence: 'Эссенция',
        mask: 'Маска',
        pads: 'Пэды для лица',
        spot_treatment: 'Точечное средство',
      };
      const nounMapEn: Record<string, string> = {
        serum: 'A serum',
        toner: 'A toner',
        essence: 'An essence',
        mask: 'A face mask',
        pads: 'Face pads',
        spot_treatment: 'A spot treatment',
      };
      const nounRu = nounMapRu[canonicalType] ?? 'Уходовое средство';
      const nounEn = nounMapEn[canonicalType] ?? 'A skincare formula';

      if (hasTraceOnly) {
        return en
          ? `${nounEn} with a light hydrating base — key actives sit in trace amounts, so targeted effects will be modest.`
          : `${nounRu} с базовым увлажнением — заявленные активы здесь в следовых дозах, поэтому выраженного эффекта ждать не стоит.`;
      }

      const heroClause = withIngredientClause(
        [
          ...retinoid.trueRetinoids.slice(0, 1),
          ...brighteningHits.slice(0, 1),
          ...soothingHits.filter((n) => !/\bpanthenol\b/i.test(n)).slice(0, 1),
          ...(probiotics.length > 0 ? probiotics : prebiotics).slice(0, 1),
          ...emollient.barrierLipids.slice(0, 1),
          ...heroHumectants.slice(0, 1),
        ],
        language,
        2,
      );

      const PRO_EFFECT_CLAUSE: Record<string, { ru: string; en: string }> = {
        retinoid_renewal: {
          ru: 'ускоряет обновление и разглаживает рельеф',
          en: 'speeds up renewal and smooths texture',
        },
        bakuchiol_renewal: { ru: 'деликатно выравнивает текстуру', en: 'gently refines texture' },
        exfoliation: { ru: 'отшелушивает и очищает поры', en: 'exfoliates and clears pores' },
        brightening_tone: {
          ru: 'выравнивает тон и добавляет сияния',
          en: 'evens tone and boosts radiance',
        },
        soothing_calm: {
          ru: 'успокаивает кожу и снимает покраснения',
          en: 'calms redness and irritation',
        },
        barrier_repair: { ru: 'укрепляет защитный барьер', en: 'strengthens the skin barrier' },
        probiotics_microbiome: {
          ru: 'поддерживает микробиом кожи',
          en: 'supports the skin microbiome',
        },
        hydration: { ru: 'увлажняет и смягчает кожу', en: 'hydrates and softens skin' },
        blemish_control: { ru: 'помогает уменьшить высыпания', en: 'targets breakouts and shine' },
        anti_aging_peptides: {
          ru: 'поддерживает упругость и гладкость',
          en: 'supports firmness and smoothness',
        },
        antioxidant_defense: {
          ru: 'даёт антиоксидантную защиту',
          en: 'adds antioxidant protection',
        },
        nourishing_emollients: { ru: 'питает и смягчает кожу', en: 'nourishes and softens skin' },
        clean_formula: {
          ru: 'даёт деликатный уход без раздражителей',
          en: 'offers gentle care without irritants',
        },
      };

      const clauses = pros
        .slice(0, 2)
        .map((p) => PRO_EFFECT_CLAUSE[p.id]?.[language])
        .filter((v): v is string => Boolean(v));
      const effectText =
        clauses.length === 2 &&
        ((language === 'ru' && (clauses[0].includes(' и ') || clauses[1].includes(' и '))) ||
          (language === 'en' && (clauses[0].includes(' and ') || clauses[1].includes(' and '))))
          ? language === 'ru'
            ? `${clauses[0]}, а также ${clauses[1]}`
            : `${clauses[0]}, and ${clauses[1]}`
          : clauses.length > 0
            ? joinHumanList(clauses, language)
            : surface === 'skin'
              ? en
                ? 'delivers basic daily care'
                : 'даёт базовый ежедневный уход'
              : en
                ? 'supports basic care'
                : 'даёт базовый уход';

      return en
        ? `${nounEn}${heroClause} — ${effectText}.`
        : `${nounRu}${heroClause} — ${effectText}.`;
    }
  }
}
