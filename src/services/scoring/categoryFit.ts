/**
 * Category-Fit Gate across all 22 specialized product analyzers + `pads`.
 *
 * Ensures that when a user selects a category whose required functional system
 * is missing or contradicted by the formula (e.g. a moisturizer pasted as SPF,
 * a sulfate shampoo pasted as face cream, or a pH-buffer citric acid serum
 * pasted as an exfoliant), the product cannot receive a misleading high score.
 */

import type { Ingredient } from '../../types';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { normalizeCategory } from '../../data/ingestRegistry';
import { autoDetectProductType } from '../autoDetectProductType';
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

export interface CategoryFitResult {
  status: 'fit' | 'partial' | 'mismatch';
  scoreCap: number; // 100 = no cap
  hardVerdictOverride?: 'poor';
  reasonCode: string;
  titleRu: string;
  titleEn: string;
  explanationRu: string;
  explanationEn: string;
  suggestedTypeId?: string;
}

const FIT_RESULT: CategoryFitResult = {
  status: 'fit',
  scoreCap: 100,
  reasonCode: 'fit',
  titleRu: '',
  titleEn: '',
  explanationRu: '',
  explanationEn: '',
};

function inferStructuralFallbackTypeId(
  normalizedTypeId: string,
  ingredients: Ingredient[],
  dbMap?: Map<string, IngredientDBEntry>,
): string | undefined {
  const isHair = [
    'shampoo',
    'conditioner',
    'hair_mask',
    'hair_oil',
    'hair_serum',
    'leave_in',
    'scalp_care',
    'hair_spf',
    'styling',
    'scalp_scrub',
  ].includes(normalizedTypeId);

  const uv = detectUvSystem(ingredients, dbMap);
  if (uv.allFilters.length > 0 && uv.hasPrimaryPositionFilter) {
    const candidate = isHair ? 'hair_spf' : 'spf';
    if (candidate !== normalizedTypeId) return candidate;
  }

  const cleansing = detectCleansingSystem(ingredients, dbMap);
  if (cleansing.hasCleansingSystem && cleansing.isHarshWashOffDominant) {
    const candidate = isHair ? 'shampoo' : 'cleanser';
    if (candidate !== normalizedTypeId) return candidate;
  }

  if (!isHair) {
    const retinoid = detectRetinoidSystem(ingredients, dbMap);
    if (retinoid.trueRetinoids.length > 0 && normalizedTypeId !== 'retinol') return 'retinol';

    const exfoliant = detectExfoliantSystem(ingredients, dbMap);
    if (exfoliant.hasAnyExfoliant && normalizedTypeId !== 'exfoliant') return 'exfoliant';

    const lipids = detectLipidOilSystem(ingredients, dbMap);
    if (lipids.isOilBasedTop5 && normalizedTypeId !== 'face_oil') return 'face_oil';

    if (cleansing.hasCleansingSystem && normalizedTypeId !== 'cleanser') return 'cleanser';

    const emollient = detectEmollientOrBarrierSystem(ingredients, dbMap);
    const hydrating = detectHydratingOrSoothingOrActives(ingredients, dbMap);
    if (emollient.hasEmollientOrBarrier && normalizedTypeId !== 'cream') return 'cream';
    if (hydrating.hasAnyFunctionalBenefit && normalizedTypeId !== 'serum') return 'serum';
    if (normalizedTypeId !== 'toner') return 'toner';
  } else {
    const lipids = detectLipidOilSystem(ingredients, dbMap);
    if (lipids.isOilBasedTop5 && normalizedTypeId !== 'hair_oil') return 'hair_oil';
    const cond = detectHairConditioningSystem(ingredients, dbMap);
    if (cond.hasConditioningCore && normalizedTypeId !== 'conditioner') return 'conditioner';
    if (cleansing.hasCleansingSystem && normalizedTypeId !== 'shampoo') return 'shampoo';
    if (normalizedTypeId !== 'leave_in') return 'leave_in';
  }

  return undefined;
}

function computeSuggestedTypeId(
  normalizedTypeId: string,
  ingredients: Ingredient[],
  options?: { rawComposition?: string; productName?: string },
  dbMap?: Map<string, IngredientDBEntry>,
): string | undefined {
  const rawComposition = options?.rawComposition ?? ingredients.map((ing) => ing.name).join(', ');
  if (rawComposition.trim()) {
    const detected = autoDetectProductType(rawComposition, options?.productName ?? '');
    if (detected && detected !== 'other') {
      const normalizedDetected = normalizeCategory(detected);
      if (normalizedDetected !== normalizedTypeId) return normalizedDetected;
    }
  }
  return inferStructuralFallbackTypeId(normalizedTypeId, ingredients, dbMap);
}

function withSuggestion(
  result: Omit<CategoryFitResult, 'suggestedTypeId'>,
  normalizedTypeId: string,
  ingredients: Ingredient[],
  options?: { rawComposition?: string; productName?: string },
  dbMap?: Map<string, IngredientDBEntry>,
): CategoryFitResult {
  if (result.status === 'fit') return result;
  const suggestedTypeId = computeSuggestedTypeId(normalizedTypeId, ingredients, options, dbMap);
  return suggestedTypeId ? { ...result, suggestedTypeId } : result;
}

export function evaluateCategoryFit(
  productTypeId: string,
  ingredients: Ingredient[],
  dbMap?: Map<string, IngredientDBEntry>,
  options?: { rawComposition?: string; productName?: string },
): CategoryFitResult {
  const id = normalizeCategory(productTypeId || '');
  if (!id || ingredients.length === 0) {
    return FIT_RESULT;
  }

  switch (id) {
    // ─── SUNSCREEN (FACE) ───
    case 'spf': {
      const uv = detectUvSystem(ingredients, dbMap);
      if (uv.allFilters.length === 0) {
        return withSuggestion(
          {
            status: 'mismatch',
            scoreCap: 15,
            hardVerdictOverride: 'poor',
            reasonCode: 'spf_no_uv_filters',
            titleRu: 'Не является солнцезащитным средством',
            titleEn: 'Not a sunscreen — no UV filters',
            explanationRu:
              'Не является солнцезащитным средством — в составе нет ни одного УФ-фильтра, средство не защищает кожу от UVB и UVA излучения.',
            explanationEn:
              'Not a sunscreen — no UV filters were found in the INCI list, so this product provides no UVB or UVA protection.',
          },
          id,
          ingredients,
          options,
        );
      }
      if (!uv.hasPrimaryPositionFilter) {
        return withSuggestion(
          {
            status: 'partial',
            scoreCap: 35,
            reasonCode: 'spf_trace_filter_only',
            titleRu: 'УФ-фильтр только в следовой позиции',
            titleEn: 'UV filter only in trace/tail position',
            explanationRu:
              'Единственный УФ-фильтр находится в самом конце состава (вероятно, добавлен как краситель или стабилизатор формулы) и не даёт полноценной SPF-защиты.',
            explanationEn:
              'The only UV filter sits in the tail of the INCI list (likely as a pigment or formula light-stabilizer) and cannot deliver reliable SPF protection.',
          },
          id,
          ingredients,
          options,
        );
      }
      if (uv.uvbFilters.length === 0) {
        return withSuggestion(
          {
            status: 'partial',
            scoreCap: 30,
            reasonCode: 'spf_no_uvb',
            titleRu: 'Нет UVB-фильтров',
            titleEn: 'No UVB filters detected',
            explanationRu:
              'В составе есть только UVA-фильтры, но отсутствуют UVB-фильтры — средство не защищает от солнечных ожогов.',
            explanationEn:
              'Only UVA filters are present with no UVB filters — this formula does not protect against sunburn.',
          },
          id,
          ingredients,
          options,
        );
      }
      if (uv.uvaFilters.length === 0) {
        return withSuggestion(
          {
            status: 'partial',
            scoreCap: 35,
            reasonCode: 'spf_no_uva',
            titleRu: 'Нет UVA-защиты (только UVB)',
            titleEn: 'No UVA protection (UVB only)',
            explanationRu:
              'В составе есть только UVB-фильтры без защиты от UVA-лучей (фотостарение, пигментация).',
            explanationEn:
              'Contains only UVB filters with no UVA protection against photoaging and hyperpigmentation.',
          },
          id,
          ingredients,
          options,
        );
      }
      if (uv.hasUnstableAvobenzone) {
        return withSuggestion(
          {
            status: 'partial',
            scoreCap: 50,
            reasonCode: 'spf_unstable_avobenzone',
            titleRu: 'Нестабилизированный авобензон',
            titleEn: 'Unstabilized avobenzone',
            explanationRu:
              'Авобензон (Butyl Methoxydibenzoylmethane) быстро деградирует на солнце без фотостабилизатора (Octocrylene, Tinosorb S/M, Mexoryl XL).',
            explanationEn:
              'Avobenzone degrades rapidly under sunlight without a photostabilizer (Octocrylene, Tinosorb S/M, Mexoryl XL).',
          },
          id,
          ingredients,
          options,
        );
      }
      if (!uv.hasBroadSpectrum) {
        return withSuggestion(
          {
            status: 'partial',
            scoreCap: 60,
            reasonCode: 'spf_no_broad_spectrum',
            titleRu: 'Неполный спектр защиты (нет UVA1)',
            titleEn: 'Incomplete broad-spectrum coverage (no UVA1)',
            explanationRu:
              'Есть UVB и коротковолновые UVA2-фильтры, но нет длинноволновых UVA1-фильтров для полноценной защиты широкого спектра.',
            explanationEn:
              'Provides UVB and short-wave UVA2 protection, but lacks long-wave UVA1 filters for full broad-spectrum coverage.',
          },
          id,
          ingredients,
          options,
        );
      }
      return FIT_RESULT;
    }

    // ─── SUNSCREEN (HAIR) ───
    case 'hair_spf': {
      const uv = detectUvSystem(ingredients, dbMap);
      if (uv.allFilters.length === 0) {
        return withSuggestion(
          {
            status: 'mismatch',
            scoreCap: 20,
            hardVerdictOverride: 'poor',
            reasonCode: 'hair_spf_no_uv_filters',
            titleRu: 'Нет УФ-фильтров — это не SPF для волос',
            titleEn: 'No UV filters — not a hair SPF',
            explanationRu:
              'В составе нет ни одного УФ-фильтра — средство не защищает волосы и цвет от ультрафиолета.',
            explanationEn:
              'No UV filters were detected — this formula does not shield hair or color from UV exposure.',
          },
          id,
          ingredients,
          options,
        );
      }
      return FIT_RESULT;
    }

    // ─── RETINOL ───
    case 'retinol': {
      const ret = detectRetinoidSystem(ingredients, dbMap);
      if (ret.allRetinoids.length === 0 && !ret.hasBakuchiol) {
        return withSuggestion(
          {
            status: 'mismatch',
            scoreCap: 25,
            hardVerdictOverride: 'poor',
            reasonCode: 'retinol_no_retinoid',
            titleRu: 'В составе нет ретиноидов',
            titleEn: 'No retinoids detected',
            explanationRu:
              'Выбрана категория «Ретинол-средство», но в составе нет ни ретиноидов, ни бакучиола.',
            explanationEn:
              'Selected as a Retinol product, but the formula contains neither retinoids nor bakuchiol.',
          },
          id,
          ingredients,
          options,
        );
      }
      if (ret.allRetinoids.length === 0 && ret.hasBakuchiol) {
        return withSuggestion(
          {
            status: 'partial',
            scoreCap: 75,
            reasonCode: 'retinol_bakuchiol_only',
            titleRu: 'Растительная альтернатива (бакучиол), не ретиноид',
            titleEn: 'Plant alternative (bakuchiol), not a true retinoid',
            explanationRu:
              'В составе нет истинных ретиноидов — присутствует только бакучиол (более мягкая растительная альтернатива с другой доказательной базой).',
            explanationEn:
              'No true retinoids are present — only bakuchiol, a gentler plant-derived alternative with different clinical potency.',
          },
          id,
          ingredients,
          options,
        );
      }
      if (ret.gentleEstersOnly) {
        return withSuggestion(
          {
            status: 'partial',
            scoreCap: 50,
            reasonCode: 'retinol_weak_ester_tail',
            titleRu: 'Только слабый эфир ретинола в конце состава',
            titleEn: 'Only a low-potency retinyl ester in the tail',
            explanationRu:
              'Единственный ретиноид — мягкий эфир (например, Retinyl Palmitate/Acetate) в нижней трети списка, где он обычно работает лишь как антиоксидант, а не полноценный ретиноидный актив.',
            explanationEn:
              'The only retinoid is a low-potency retinyl ester in the bottom third of the INCI list, where it typically acts only as a trace antioxidant.',
          },
          id,
          ingredients,
          options,
        );
      }
      return FIT_RESULT;
    }

    // ─── EXFOLIANT ───
    case 'exfoliant': {
      const exf = detectExfoliantSystem(ingredients, dbMap);
      if (exf.citricAcidBufferOnly) {
        return withSuggestion(
          {
            status: 'mismatch',
            scoreCap: 25,
            hardVerdictOverride: 'poor',
            reasonCode: 'exfoliant_citric_buffer_only',
            titleRu: 'Лимонная кислота только как pH-буфер',
            titleEn: 'Citric acid present only as a pH buffer',
            explanationRu:
              'В составе нет отшелушивающих кислот, энзимов или абразивов — Citric Acid в конце списка используется лишь для коррекции pH, а не для эксфолиации.',
            explanationEn:
              'No exfoliating acids, enzymes, or scrubs were found — Citric Acid near the end of the INCI list acts solely as a pH adjuster.',
          },
          id,
          ingredients,
          options,
        );
      }
      if (!exf.hasAnyExfoliant) {
        return withSuggestion(
          {
            status: 'mismatch',
            scoreCap: 25,
            hardVerdictOverride: 'poor',
            reasonCode: 'exfoliant_no_exfoliant',
            titleRu: 'В составе нет эксфолиантов',
            titleEn: 'No exfoliating agents detected',
            explanationRu:
              'Выбрана категория «Эксфолиант», но в составе нет AHA/BHA/PHA-кислот, отшелушивающих энзимов или скрабирующих частиц.',
            explanationEn:
              'Selected as an Exfoliant, but no AHA/BHA/PHA acids, exfoliating enzymes, or scrub particles were found.',
          },
          id,
          ingredients,
          options,
        );
      }
      return FIT_RESULT;
    }

    // ─── CLEANSER / SHAMPOO ───
    case 'cleanser':
    case 'shampoo': {
      const cleansing = detectCleansingSystem(ingredients, dbMap);
      const hasValidCleansing =
        id === 'shampoo' ? cleansing.hasCleansingSurfactants : cleansing.hasCleansingSystem;
      if (!hasValidCleansing) {
        return withSuggestion(
          {
            status: 'mismatch',
            scoreCap: 25,
            hardVerdictOverride: 'poor',
            reasonCode: `${id}_no_cleansing_system`,
            titleRu:
              id === 'shampoo'
                ? 'Нет моющей системы — это не шампунь'
                : 'Нет очищающей системы — это не умывалка',
            titleEn:
              id === 'shampoo'
                ? 'No cleansing surfactants — not a shampoo'
                : 'No cleansing agents — not a cleanser',
            explanationRu:
              id === 'shampoo'
                ? 'В составе не обнаружено моющих ПАВ для очищения волос и кожи головы (эмульгаторы, воски и глины шампунем не являются).'
                : 'В составе нет очищающих ПАВ, мицеллярных/гидрофильных эмульгаторов или очищающих энзимов — средство не предназначено для умывания.',
            explanationEn:
              id === 'shampoo'
                ? 'No true cleansing surfactants were found for washing hair and scalp (cream emulsifiers, waxes, and clays do not make a shampoo).'
                : 'No cleansing surfactants, micellar/oil-cleanser emulsifiers, or cleansing enzymes were detected in this formula.',
          },
          id,
          ingredients,
          options,
        );
      }
      return FIT_RESULT;
    }

    // ─── CONDITIONER / HAIR MASK ───
    case 'conditioner':
    case 'hair_mask': {
      const cleansing = detectCleansingSystem(ingredients, dbMap);
      const cond = detectHairConditioningSystem(ingredients, dbMap);
      const isSulfateWashOff =
        cleansing.hasHarshSulfatesInTop5 ||
        (cleansing.isHarshWashOffDominant && !cond.hasConditioningCore);
      if (isSulfateWashOff || !cond.hasConditioningCore) {
        return withSuggestion(
          {
            status: 'mismatch',
            scoreCap: 25,
            hardVerdictOverride: 'poor',
            reasonCode: `${id}_no_conditioning_system`,
            titleRu:
              id === 'hair_mask'
                ? 'Нет кондиционирующей базы — это не маска для волос'
                : 'Нет кондиционирующей базы — это не кондиционер',
            titleEn:
              id === 'hair_mask'
                ? 'No conditioning base — not a hair mask'
                : 'No conditioning base — not a conditioner',
            explanationRu: isSulfateWashOff
              ? 'В начале состава доминируют смываемые моющие ПАВ (похоже на шампунь), а не кондиционирующая основа для длины волос.'
              : 'В составе отсутствуют кондиционирующие агенты (катионные ПАВ, жирные спирты, силиконы, масла/баттеры или протеины).',
            explanationEn: isSulfateWashOff
              ? 'Harsh wash-off cleansing surfactants dominate the top of the formula (typical of a shampoo) rather than a hair conditioning base.'
              : 'No hair conditioning agents (cationic surfactants, fatty alcohols, silicones, oils/butters, or proteins) were detected.',
          },
          id,
          ingredients,
          options,
        );
      }
      return FIT_RESULT;
    }

    // ─── FACE OIL / HAIR OIL ───
    case 'face_oil':
    case 'hair_oil': {
      const lipids = detectLipidOilSystem(ingredients, dbMap);
      if (!lipids.isOilBasedTop5) {
        return withSuggestion(
          {
            status: 'mismatch',
            scoreCap: 25,
            hardVerdictOverride: 'poor',
            reasonCode: `${id}_no_oil_base`,
            titleRu:
              id === 'hair_oil'
                ? 'Нет масляной основы — это не масло для волос'
                : 'Нет масляной основы — это не масло для лица',
            titleEn:
              id === 'hair_oil'
                ? 'Not oil-based — not a hair oil'
                : 'Not oil-based — not a face oil',
            explanationRu:
              'Первые 5 позиций состава не формируют масляную/липидную или силиконовую безводную основу — формула больше похожа на водное средство.',
            explanationEn:
              'The top 5 ingredients do not form an oil, lipid-ester, or silicone-oil base — this looks like a water-based product instead.',
          },
          id,
          ingredients,
          options,
        );
      }
      return FIT_RESULT;
    }

    // ─── SPOT TREATMENT ───
    case 'spot_treatment': {
      const spot = detectSpotActives(ingredients, dbMap);
      if (!spot.hasSpotActives) {
        return withSuggestion(
          {
            status: 'mismatch',
            scoreCap: 30,
            hardVerdictOverride: 'poor',
            reasonCode: 'spot_no_blemish_actives',
            titleRu: 'Нет активов против высыпаний',
            titleEn: 'No targeted blemish actives detected',
            explanationRu:
              'В составе не найдено направленных противовоспалительных или анти-акне компонентов (салициловая/азелаиновая кислота, бензоил пероксид, сера, цинк, ниацинамид, чайное дерево, каламин, центелла и др.).',
            explanationEn:
              'No targeted blemish or anti-acne actives (salicylic/azelaic acid, benzoyl peroxide, sulfur, zinc, niacinamide, tea tree, calamine, centella, etc.) were found.',
          },
          id,
          ingredients,
          options,
        );
      }
      return FIT_RESULT;
    }

    // ─── SCALP SCRUB ───
    case 'scalp_scrub': {
      const exf = detectExfoliantSystem(ingredients, dbMap);
      if (!exf.hasPhysicalScrub && !exf.hasChemicalExfoliant) {
        return withSuggestion(
          {
            status: 'mismatch',
            scoreCap: 25,
            hardVerdictOverride: 'poor',
            reasonCode: 'scalp_scrub_no_exfoliant',
            titleRu: 'Нет отшелушивающих компонентов для скальпа',
            titleEn: 'No physical or chemical scalp exfoliants',
            explanationRu:
              'В составе нет ни абразивных скрабирующих частиц (соль, уголь, пудра, перлит, сахар), ни отшелушивающих кислот/энзимов.',
            explanationEn:
              'No physical scrub particles (sea salt, charcoal powder, perlite, sugar, shells) and no exfoliating acids or enzymes were found.',
          },
          id,
          ingredients,
          options,
        );
      }
      return FIT_RESULT;
    }

    // ─── STYLING ───
    case 'styling': {
      const styling = detectStylingSystem(ingredients, dbMap);
      if (!styling.hasStylingAgents) {
        return withSuggestion(
          {
            status: 'mismatch',
            scoreCap: 30,
            hardVerdictOverride: 'poor',
            reasonCode: 'styling_no_styling_agents',
            titleRu: 'Нет фиксирующих или стайлинг-компонентов',
            titleEn: 'No styling or hold agents detected',
            explanationRu:
              'В составе отсутствуют полимеры фиксации (PVP, VP/VA, Polyquaternium, акрилаты), воски/глины, текстурирующие соли или термозащитные плёнкообразователи.',
            explanationEn:
              'No hold polymers (PVP, VP/VA, polyquaterniums, acrylates), styling waxes/clays, texture salts, or heat-protectant film-formers were detected.',
          },
          id,
          ingredients,
          options,
        );
      }
      return FIT_RESULT;
    }

    // ─── CREAM / EYE CREAM ───
    case 'cream':
    case 'eye_cream': {
      const cleansing = detectCleansingSystem(ingredients, dbMap);
      if (cleansing.isHarshWashOffDominant) {
        return withSuggestion(
          {
            status: 'mismatch',
            scoreCap: 20,
            hardVerdictOverride: 'poor',
            reasonCode: 'leave_on_is_wash_off_cleanser',
            titleRu: 'Моющий состав в категории несмываемого крема',
            titleEn: 'Wash-off surfactant formula selected as a leave-on cream',
            explanationRu:
              'В первых 5 ингредиентах доминируют сильные моющие ПАВ (как в умывалке или шампуне) — такое средство не предназначено для оставления на коже.',
            explanationEn:
              'Strong wash-off cleansing surfactants dominate the top 5 ingredients (typical of a cleanser or shampoo) and are unsuitable as a leave-on cream.',
          },
          id,
          ingredients,
          options,
        );
      }
      const emollient = detectEmollientOrBarrierSystem(ingredients, dbMap);
      if (!emollient.hasEmollientOrBarrier) {
        return withSuggestion(
          {
            status: 'partial',
            scoreCap: 45,
            reasonCode: `${id}_no_emollients`,
            titleRu: 'Нет эмолентов и барьерных липидов',
            titleEn: 'No emollients or barrier lipids detected',
            explanationRu:
              'В составе не обнаружено эмолентов, жирных спиртов, масел, силиконов или окклюзивов — для крема формула слишком водянистая и не удерживает влагу.',
            explanationEn:
              'No emollients, fatty alcohols, oils, silicones, or occlusives were found — the formula is too watery to act as a protective cream.',
          },
          id,
          ingredients,
          options,
        );
      }
      return FIT_RESULT;
    }

    // ─── LEAVE-ON WATERY / TREATMENT CATEGORIES ───
    case 'serum':
    case 'essence':
    case 'toner':
    case 'pads':
    case 'mask':
    case 'leave_in':
    case 'hair_serum':
    case 'scalp_care': {
      const cleansing = detectCleansingSystem(ingredients, dbMap);
      if (cleansing.isHarshWashOffDominant) {
        return withSuggestion(
          {
            status: 'mismatch',
            scoreCap: 20,
            hardVerdictOverride: 'poor',
            reasonCode: 'leave_on_is_wash_off_cleanser',
            titleRu: 'Моющая формула в несмываемой категории',
            titleEn: 'Wash-off cleanser formula in a leave-on category',
            explanationRu:
              'В топ-5 состава стоят сильные смываемые ПАВ (как в шампуне или геле для умывания), что противоречит выбранной категории.',
            explanationEn:
              'Strong wash-off cleansing surfactants sit in the top 5 ingredients (typical of a cleanser or shampoo), contradicting the selected category.',
          },
          id,
          ingredients,
          options,
        );
      }
      if (id === 'serum' || id === 'scalp_care') {
        const hydrating = detectHydratingOrSoothingOrActives(ingredients, dbMap);
        if (!hydrating.hasActives && !hydrating.hasHydratorsOrSoothers) {
          return withSuggestion(
            {
              status: 'partial',
              scoreCap: 45,
              reasonCode: `${id}_empty_formula`,
              titleRu: 'Пустая формула без активов и увлажнителей',
              titleEn: 'Empty formula with no actives or hydrators',
              explanationRu:
                'В составе не обнаружено ни рабочих активов, ни базовых увлажняющих или успокаивающих компонентов.',
              explanationEn:
                'No functional actives, humectants, or soothing agents were detected in this formula.',
            },
            id,
            ingredients,
            options,
          );
        }
      }
      return FIT_RESULT;
    }

    default:
      return FIT_RESULT;
  }
}
