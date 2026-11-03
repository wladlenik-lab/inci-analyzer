/**
 * Claim Reconciliation — сверка «заявлено vs фактически».
 *
 * Проблема: пользователь вставляет «отшелушивающий» тонер, а разбор честно пишет,
 * что средство увлажняет. Без объяснения это выглядит как ошибка. Этот сервис
 * определяет ЗАЯВЛЕННОЕ назначение (гибрид: ввод пользователя → категория →
 * ключевые слова) и сопоставляет его с фактическим направлением формулы,
 * объясняя разрыв конкретными ингредиентами заявленной оси (позиция, оценка дозы,
 * рабочий диапазон). Никакого обобщения на весь состав — оцениваются только
 * компоненты, относящиеся к заявленной цели.
 *
 * Функция не пересчитывает концентрации: она читает уже готовые
 * `productProfile.actions` (оси + вкладчики) и `concentrationAnalysis.activeSignals`.
 */

import type {
  AnalysisResult,
  ClaimCheck,
  ClaimEvidenceIngredient,
  ClaimVerdict,
  ConfidenceLevel,
  ProductActionAxis,
} from '../types';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import { getDominantAction } from './productActions';
import { detectUvFilterProfile } from './uvAnalysis';
import { normalizeIngredientName } from '../data/ingestRegistry';
import { isHairProductType } from './hair/curlAnalysisService';

// ─── Метки осей (RU/EN) ───────────────────────────────────────────────────────

const CLAIM_AXIS_LABELS: Record<string, { ru: string; en: string }> = {
  exfoliation: { ru: 'Отшелушивание', en: 'Exfoliation' },
  anti_acne: { ru: 'Борьба с акне', en: 'Anti-acne' },
  brightening: { ru: 'Осветление пигментации', en: 'Brightening' },
  anti_aging: { ru: 'Антивозрастной уход', en: 'Anti-aging' },
  hydration: { ru: 'Увлажнение', en: 'Hydration' },
  sebum_control: { ru: 'Контроль жирности', en: 'Sebum control' },
  sun_protection: { ru: 'Солнцезащита', en: 'Sun protection' },
  soothing: { ru: 'Успокоение', en: 'Soothing' },
  barrier: { ru: 'Восстановление барьера', en: 'Barrier repair' },
  antioxidant: { ru: 'Антиоксидантная защита', en: 'Antioxidant protection' },
};

function axisLabel(axis: string | null | undefined, lang: 'ru' | 'en'): string {
  if (!axis) return lang === 'ru' ? 'базовый уход' : 'basic care';
  return CLAIM_AXIS_LABELS[axis]?.[lang] ?? axis;
}

/** Локализованная метка оси назначения — для чипов и карточек. */
export function getClaimAxisLabel(axis: string | null | undefined, lang: 'ru' | 'en'): string {
  return axisLabel(axis, lang);
}

// ─── Заявленные назначения по категории (только treatment-категории) ───────────

const CATEGORY_CLAIM: Record<string, ProductActionAxis> = {
  exfoliant: 'exfoliation',
  retinol: 'anti_aging',
  spot_treatment: 'anti_acne',
  spf: 'sun_protection',
};

// ─── Ключевые слова маркетингового обещания (в порядке приоритета) ─────────────
// Treatment-цели идут первыми: именно они дают интересные разрывы. Увлажнение —
// последний приоритет, т.к. это честный «фолбэк» большинства средств.

const CLAIM_KEYWORDS: { axis: ProductActionAxis; re: RegExp }[] = [
  {
    axis: 'exfoliation',
    re: /exfoliat|peeling|\bpeel\b|scrub|\baha\b|\bbha\b|\bpha\b|отшелуш|пилинг|скраб|обновлени/i,
  },
  {
    axis: 'anti_acne',
    re: /anti[-\s]?acne|pimple|blemish|breakout|акне|прыщ|воспалени|себум|sebum/i,
  },
  {
    axis: 'brightening',
    re: /brighten|whitening|pigment|dark spot|tone[-\s]?correct|осветл|пигментац|сияние|ровный тон/i,
  },
  {
    axis: 'anti_aging',
    re: /anti[-\s]?ag(?:e|ing)|wrinkle|firming|\blift|collagen|морщин|антивозраст|упругост|лифтинг/i,
  },
  {
    axis: 'sebum_control',
    re: /\bpore\b|поры|жирный блеск|oil[-\s]?control|матиров/i,
  },
  {
    axis: 'hydration',
    re: /hydrat|moistur|увлажн/i,
  },
];

/**
 * Маркетинговый префикс состава ДО списка ингредиентов. Сканировать весь INCI
 * нельзя — имена компонентов дают ложные срабатывания (напр. «Salicylic Acid»).
 */
function compositionHeader(raw: string): string {
  if (!raw) return '';
  const match = raw.match(/^\s*([\s\S]*?)(?:full ingredients|ingredients|состав|inci)\s*[:-]/i);
  return match ? match[1].trim() : '';
}

function claimScanText(analysis: AnalysisResult): string {
  const parts: string[] = [];
  if (analysis.productName) parts.push(analysis.productName);
  const header = compositionHeader(analysis.rawComposition);
  if (header) parts.push(header);
  return parts.join(' ');
}

export interface DetectedClaim {
  axis: ProductActionAxis;
  source: 'user' | 'category' | 'keyword';
}

/**
 * Определить заявленное назначение средства (гибрид).
 * Приоритет: явный выбор пользователя → категория → ключевые слова в названии/шапке.
 */
export function detectClaim(analysis: AnalysisResult): DetectedClaim | null {
  if (analysis.declaredClaim) {
    return { axis: analysis.declaredClaim, source: 'user' };
  }

  const categoryAxis = CATEGORY_CLAIM[(analysis.productType || '').toLowerCase()];
  if (categoryAxis) {
    return { axis: categoryAxis, source: 'category' };
  }

  const text = claimScanText(analysis);
  if (text) {
    for (const { axis, re } of CLAIM_KEYWORDS) {
      if (re.test(text)) return { axis, source: 'keyword' };
    }
  }

  return null;
}

/** Оси, которые пользователь может выбрать вручную на экране результата. */
export const SELECTABLE_CLAIM_AXES: ProductActionAxis[] = [
  'exfoliation',
  'anti_acne',
  'brightening',
  'anti_aging',
  'hydration',
  'sebum_control',
];

/** Форматирует рабочий диапазон ингредиента под нужный язык. */
export function formatWorkingRange(
  min: number | null,
  max: number | null,
  lang: 'ru' | 'en',
): string {
  if (min == null) return '';
  if (max != null && max > min) return `${min}–${max}%`;
  return lang === 'ru' ? `от ${min}%` : `from ${min}%`;
}

function describeEvidence(evidence: ClaimEvidenceIngredient[], lang: 'ru' | 'en'): string {
  /**
   * Доказательство ставится вперёд списка. Прежняя версия брала первые три
   * позиции по порядку в INCI, и в предложение «обещание подтверждается»
   * попадали ингредиенты НИЖЕ рабочего порога: «SODIUM HYALURONATE (позиция 11,
   * оценка <0.1%, рабочий диапазон от 0.1%)» читалось как доказательство, хотя
   * ровно оно его и не давало (проклик 15.10.2026, CeraVe Moisturizing Cream).
   * Субрабочие не скрываются — они явно помечаются, чтобы противоречие не
   * выглядело как подтверждение.
   */
  const isWorking = (e: ClaimEvidenceIngredient) =>
    e.verdict === 'above_effective_threshold' || e.verdict === 'possible_working_range';
  const ordered = [...evidence].sort(
    (a, b) => Number(isWorking(b)) - Number(isWorking(a)) || a.position - b.position,
  );

  return ordered
    .slice(0, 3)
    .map((e) => {
      const position = lang === 'ru' ? `позиция ${e.position + 1}` : `position ${e.position + 1}`;
      const dose = e.estimatedLabel
        ? lang === 'ru'
          ? `оценка ${e.estimatedLabel}`
          : `~${e.estimatedLabel}`
        : lang === 'ru'
          ? 'доза не подтверждена'
          : 'dose unconfirmed';
      const range = formatWorkingRange(e.minEffectivePct, e.maxSafePct, lang);
      const rangeText = range
        ? lang === 'ru'
          ? `рабочий диапазон ${range}`
          : `working range ${range}`
        : '';
      const below =
        !isWorking(e) && e.verdict !== 'insufficient_data'
          ? lang === 'ru'
            ? ', ниже рабочего уровня'
            : ', below working level'
          : '';
      return `${e.name} (${position}, ${dose}${rangeText ? ', ' + rangeText : ''}${below})`;
    })
    .join('; ');
}

function buildExplanation(
  verdict: ClaimVerdict,
  claimed: string,
  actual: string,
  evidence: ClaimEvidenceIngredient[],
  lang: 'ru' | 'en',
): string {
  const details = describeEvidence(evidence, lang);
  const ru = lang === 'ru';

  if (verdict === 'confirmed') {
    return ru
      ? `Заявленное назначение «${claimed}» подтверждается составом: ${details || 'есть компоненты в рабочих дозах'}.`
      : `The claimed purpose "${claimed}" is backed by the formula: ${details || 'there are ingredients in working doses'}.`;
  }

  if (verdict === 'absent') {
    return ru
      ? `В формуле нет компонентов, которые обеспечивали бы «${claimed}». Фактически средство работает как «${actual}». Это не ошибка разбора — обещание не подтверждено составом.`
      : `The formula has no ingredients that would deliver "${claimed}". In practice it works as "${actual}". This is not an analysis error — the claim is not supported by the composition.`;
  }

  if (verdict === 'mismatch') {
    return ru
      ? `Средство заявлено как «${claimed}», но отвечающие за это компоненты присутствуют в субрабочих дозах: ${details}. Фактически формула работает как «${actual}». Это не ошибка — так выглядит маркетинговое обещание при низких концентрациях активов.`
      : `The product is marketed as "${claimed}", but the ingredients responsible for it are present in sub-working doses: ${details}. In practice the formula behaves as "${actual}". This is not a mistake — it is what a marketing claim looks like at low active concentrations.`;
  }

  // weak_dose
  return ru
    ? `Направление «${claimed}» определено верно, но ключевые компоненты в субрабочих дозах: ${details}. Заметного эффекта по этому назначению ждать, скорее всего, не стоит.`
    : `The "${claimed}" direction is correct, but the key ingredients are in sub-working doses: ${details}. A noticeable effect for this purpose is unlikely.`;
}

/**
 * Сопоставить заявленное назначение с фактическим направлением формулы.
 * Возвращает null, если заявленное назначение определить не удалось или это
 * волосяная категория (face-first scope).
 *
 * @param analysis результат разбора
 * @param dbMap    опционально — обогащает рабочий диапазон верхней границей (maxSafePct)
 */
export function reconcileClaim(
  analysis: AnalysisResult,
  dbMap?: Map<string, IngredientDBEntry>,
): ClaimCheck | null {
  if (isHairProductType(analysis.productType)) return null;

  const claim = detectClaim(analysis);
  if (!claim) return null;

  const actions = analysis.productProfile?.actions ?? [];
  const dominant = getDominantAction(actions);
  const claimedAction = actions.find((a) => a.axis === claim.axis);
  const signals = analysis.concentrationAnalysis?.activeSignals ?? [];
  const ingredients = analysis.ingredients ?? [];

  // Вкладчики заявленной оси — это и есть «релевантные» ингредиенты. Оцениваем
  // только их, не обобщая на увлажнители/прочую базу.
  const contributors = claimedAction?.contributors ?? [];
  const evidence: ClaimEvidenceIngredient[] = [];

  for (const rawName of contributors) {
    const key = normalizeIngredientName(rawName);
    const signal = signals.find((s) => normalizeIngredientName(s.name) === key);
    const foundIngredient = ingredients.find((i) => normalizeIngredientName(i.name) === key);
    const position = foundIngredient ? foundIngredient.position : 0;
    const db = dbMap?.get(key);
    const min = signal?.minEffectivePct ?? db?.minEffectivePct ?? null;
    const max = db?.maxSafePct ?? null;

    evidence.push({
      name: signal?.name ?? rawName,
      position,
      estimatedLabel: signal?.concentrationLabel ?? '',
      estimatedPctValue: signal?.estimatedPctValue ?? null,
      minEffectivePct: min,
      maxSafePct: max,
      verdict: signal?.verdict ?? 'insufficient_data',
    });
  }

  evidence.sort((a, b) => a.position - b.position);

  const hasWorking = evidence.some(
    (e) => e.verdict === 'above_effective_threshold' || e.verdict === 'possible_working_range',
  );
  const support: 'working' | 'weak' | 'none' =
    evidence.length === 0 ? 'none' : hasWorking ? 'working' : 'weak';

  const dominantIsClaim = dominant?.axis === claim.axis;

  /**
   * Солнцезащита — единственная ось, где оценка дозы по позиции неинформативна.
   * Фильтры работают плёнкой, а их доля и итоговый SPF/UVA-PF присваиваются
   * готовому продукту тестами, а не выводятся из списка INCI. Называть
   * распознанные фильтры «субрабочими дозами» — значит врать: один из лучших
   * санскринов рынка читался как «фактически работает как увлажнение».
   */
  const sunFilters = claim.axis === 'sun_protection' ? (analysis.uvProtection?.filters ?? []) : [];
  const sunConfirmed = sunFilters.length > 0;

  /**
   * Список «что видим в составе» обязан называть те же фильтры, что и текст.
   * Вкладчики оси `productActions` собирает по функциям COSING, а у части
   * фильтров функций в записи нет (Ethylhexyl Triazone) — объяснение говорило
   * «четыре фильтра», а список под ним показывал три.
   */
  const finalEvidence: ClaimEvidenceIngredient[] = sunConfirmed
    ? sunFilters.map((f) => {
        // Ищем и по имени, и по записи базы: COSING хранит в `name` химический
        // синоним, и без dbMap позиция не находится (Uvinul T 150 показывался
        // «#1», хотя в списке он шестой).
        const ing = ingredients.find(
          (i) =>
            detectUvFilterProfile(i.name, dbMap?.get(normalizeIngredientName(i.name)))?.name ===
            f.name,
        );
        return {
          name: f.name,
          // -1 = позицию не установили: карточка скрывает номер, а не показывает
          // выдуманное «#1».
          position: ing?.position ?? -1,
          estimatedLabel: '',
          estimatedPctValue: null,
          minEffectivePct: null,
          maxSafePct: null,
          // Долю фильтра по списку INCI не определить — это не «доза мала».
          verdict: 'insufficient_data' as const,
        };
      })
    : evidence;

  let verdict: ClaimVerdict;
  if (sunConfirmed || support === 'working') verdict = 'confirmed';
  else if (support === 'none') verdict = 'absent';
  else verdict = dominantIsClaim ? 'weak_dose' : 'mismatch';

  // Надежность: заявленный % → high, позиционная оценка medium → medium, иначе low.
  const bestSignal = evidence
    .map((e) =>
      signals.find((s) => normalizeIngredientName(s.name) === normalizeIngredientName(e.name)),
    )
    .filter((s): s is NonNullable<typeof s> => !!s)
    .sort((a, b) => b.overallEvidenceScore - a.overallEvidenceScore)[0];
  let confidence: ConfidenceLevel = 'low';
  if (bestSignal) {
    confidence =
      bestSignal.source === 'declared_by_brand' || bestSignal.confidence === 'high'
        ? 'high'
        : bestSignal.confidence === 'medium'
          ? 'medium'
          : 'low';
  }

  /**
   * «Фактически» для подтверждённой солнцезащиты — та же солнцезащита, а не
   * доминирующий по дозам увлажняющий слой: иначе карточка показывала бы
   * «ОБЕЩАНИЕ: Солнцезащита · ПО СОСТАВУ: Увлажнение» рядом с бейджем
   * «обещание подтверждается», то есть спорила сама с собой.
   */
  const actualAxis: ProductActionAxis | null = sunConfirmed ? claim.axis : (dominant?.axis ?? null);
  const actualLabelRu = sunConfirmed
    ? axisLabel(claim.axis, 'ru')
    : dominant?.labelRu
      ? dominant.labelRu.replace(' (волосы)', '')
      : axisLabel(actualAxis, 'ru');

  /**
   * Для подтверждённой по фильтрам солнцезащиты обычная формулировка
   * «подтверждается: <дозы>» печатала бы «доза не подтверждена» как доказательство.
   * Здесь доказательство — сами фильтры, а про силу защиты сказано прямо.
   */
  const sunExplanation = sunConfirmed
    ? {
        ru: `Назначение «${axisLabel('sun_protection', 'ru')}» подтверждается составом: фильтры ${sunFilters
          .map((f) => f.name)
          .join(
            ', ',
          )}. Насколько сильная защита — по списку INCI не вычисляется: SPF и UVA-фактор присваиваются средству по тестам готовой продукции.`,
        en: `The "${axisLabel('sun_protection', 'en')}" purpose is backed by the formula: filters ${sunFilters
          .map((f) => f.name)
          .join(
            ', ',
          )}. How strong the protection is cannot be computed from an ingredient list: SPF and the UVA-PF are assigned to the finished product by testing.`,
      }
    : null;

  return {
    claimedAxis: claim.axis,
    claimedLabelRu: axisLabel(claim.axis, 'ru'),
    claimedLabelEn: axisLabel(claim.axis, 'en'),
    actualAxis,
    actualLabelRu,
    actualLabelEn: axisLabel(actualAxis, 'en'),
    verdict,
    evidence: finalEvidence,
    explanationRu:
      sunExplanation?.ru ??
      buildExplanation(verdict, axisLabel(claim.axis, 'ru'), actualLabelRu, finalEvidence, 'ru'),
    explanationEn:
      sunExplanation?.en ??
      buildExplanation(
        verdict,
        axisLabel(claim.axis, 'en'),
        axisLabel(actualAxis, 'en'),
        finalEvidence,
        'en',
      ),
    confidence,
    claimSource: claim.source,
  };
}
