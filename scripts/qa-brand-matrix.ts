/**
 * QA-харнесс матрицы брендов.
 *
 * Прогоняет каждое средство из `src/data/qaBrandMatrix.ts` через тот же путь,
 * что и экран разбора (router + narrative), и проверяет не «красиво ли», а
 * факты: тип, активы, оси, концентрации, беременность, разбор балла и текст.
 *
 * Запуск:
 *   npx tsx scripts/qa-brand-matrix.ts            # все средства + артефакты
 *   npx tsx scripts/qa-brand-matrix.ts --validate  # только целостность корпуса
 *   npx tsx scripts/qa-brand-matrix.ts --strict    # падать на неполном покрытии
 *   npx tsx scripts/qa-brand-matrix.ts --only=id   # одно средство
 */

import 'dotenv/config';
import { existsSync, readFileSync } from 'fs';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { analyzeProductWithRouter } from '../src/services/ProductAnalyzerRouter';
import { buildNarrative, type NarrativeModel } from '../src/services/narrative';
import { autoDetectProductType } from '../src/services/autoDetectProductType';
import { sortActions } from '../src/services/productActions';
import { PH_MAP, phZoneClashes, phZoneFor } from '../src/services/phService';
import { findIrritantDoseEntry } from '../src/data/irritantDoseRegistry';
import { findScalpDoseEntry } from '../src/data/scalpDoseRegistry';
import { buildProfileAnalysisContext } from '../src/services/profileContextAnalysis';
import { ALL_PRODUCT_TYPES, FACE_CATEGORIES, HAIR_CATEGORIES } from '../src/constants/categories';
import { splitInci } from '../src/utils/inciParser';
import {
  QA_MATRIX,
  QA_BRANDS,
  MATRIX_TARGET_TOTAL,
  MATRIX_FORCED_IDS,
  EVIDENCE_STRONG_TARGET,
  evidenceSummary,
  expectedPhRange,
  provenanceSummary,
  validateMatrix,
  type MatrixProduct,
} from '../src/data/qaBrandMatrix';
import type { AnalysisResult, Subcategory, UserProfile } from '../src/types';

type Status = 'pass' | 'warn' | 'open' | 'fail';

interface Check {
  id: string;
  status: Status;
  detail: string;
}

interface ProductRun {
  product: MatrixProduct;
  pass: boolean;
  score: number | null;
  checks: Check[];
  narrativeText: string;
  analysis: AnalysisResult | null;
  error?: string;
}

const args = process.argv.slice(2);
const onlyArg = args.find((a) => a.startsWith('--only='));
const onlyId = onlyArg ? onlyArg.slice('--only='.length) : null;
const validateOnly = args.includes('--validate');
const strict = args.includes('--strict');

const ARTIFACT_ROOT = path.resolve(process.cwd(), 'qa', 'matrix');

/**
 * Разобранные, но пока не исправленные находки. Файл ревьюится вручную:
 * гейт падает на НОВЫХ дефектах, а известные открытые пункты видны в отчёте
 * как OPEN, а не растворяются в зелёном «PASS».
 */
function loadKnownOpen(): Record<string, string[]> {
  const file = path.join(ARTIFACT_ROOT, 'known-open.json');
  if (!existsSync(file)) return {};
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Record<string, string[]>;
  } catch {
    return {};
  }
}

const knownOpen = loadKnownOpen();

const FACE_IDS = new Set(FACE_CATEGORIES.map((c) => c.id));
const HAIR_IDS = new Set(HAIR_CATEGORIES.map((c) => c.id));
const SUB_BY_ID = new Map<string, Subcategory>(ALL_PRODUCT_TYPES.map((c) => [c.id, c]));

const profile: UserProfile = {
  firstName: '',
  lastName: '',
  age: undefined,
  gender: '',
  skinType: 'combination',
  sensitivity: 'medium',
  concerns: [],
  allergies: [],
  pregnancy: false,
  strictMode: false,
  hairType: 'wavy',
  hairThickness: 'medium',
  hairDensity: 'normal',
  scalpType: 'normal',
  colorTreated: false,
  hairConcerns: [],
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'system',
} as UserProfile;

const pregnancyProfile: UserProfile = { ...profile, pregnancy: true };

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9а-я]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-zа-я0-9%]+/gi, ' ')
    .trim();
}

/** Весь текст, который реально читает пользователь в narrative-слое. */
function narrativeText(model: NarrativeModel): string {
  const blocks: string[] = [
    `# ${model.title}`,
    model.subtitle,
    model.headline,
    model.paragraph,
    `Личное: ${model.personal.goal} | беременность: ${model.personal.pregnancy} | чувствительность: ${model.personal.sensitive}`,
    `Эффект: ${model.effectSummary}`,
    ...model.rationale.map((r) => `${r.title} — ${r.score}/10: ${r.subline} (${r.contributors.join(', ')})`),
    ...model.promises.map((p) => `${p.negative ? 'Риск' : 'Обещание'} «${p.title}»: ${p.body}`),
    `Активы: ${model.activesSummary}`,
    ...model.actives.map(
      (a) => `${a.name} — ${a.meta} [${a.badgeLabel}] ${a.gloss} ${a.comment}`.trim(),
    ),
    ...model.attention.map(
      (a) => `${a.title}: ${a.body}${a.action ? ` → ${a.action}` : ''}${a.expandable?.length ? ` [${a.expandable.join('; ')}]` : ''}`,
    ),
    model.routine
      ? `Рутина: ${model.routine.stepLine}; совместимо: ${model.routine.compatible.join(', ')}; ${model.routine.bagNote}`
      : '',
    model.claimCheck
      ? `Заявлено «${model.claimCheck.claimedLabelRu}», фактически «${model.claimCheck.actualLabelRu}» (${model.claimCheck.verdict}): ${model.claimCheck.explanationRu}`
      : 'Заявленное назначение не определено — пользователь выбирает вручную',
    ...model.doseWarnings.map(
      (w) => `Доза ${w.ingredient}: ${w.estimatedPct}% (порог ${w.cautionPct}%) — ${w.reactionRu}`,
    ),
    `Неизвестных компонентов: ${model.unknownCount}`,
  ];
  return blocks.filter((b) => typeof b === 'string' && b.trim().length > 0).join('\n\n');
}

function check(
  id: string,
  status: Status,
  detail: string,
): Check {
  return { id, status, detail };
}

function typeCheck(product: MatrixProduct, result: AnalysisResult, detected: string): Check {
  if (result.productType !== product.categoryId) {
    return check('type-routing', 'fail', `выбран ${product.categoryId}, анализатор вернул ${result.productType}`);
  }
  if (detected === product.categoryId) {
    return check('type-routing', 'pass', `тип совпадает с автоопределением (${detected})`);
  }
  if (detected === 'other') {
    return check('type-routing', 'warn', `автоопределение не узнало тип (other) — баннер на вводе не поможет`);
  }
  return check('type-routing', 'fail', `автоопределение предлагает ${detected} вместо ${product.categoryId}`);
}

function resolutionCheck(product: MatrixProduct, result: AnalysisResult): Check {
  const unknown = result.ingredients.filter((i) => i.rating === 'unknown');
  const total = result.ingredients.length || 1;
  const share = unknown.length / total;
  const missedActives = product.keyActives.filter((a) => {
    // Слэш-синонимы («Tocopheryl Linoleate/Oleate») резолвятся в первый сегмент;
    // сверяем оба варианта, иначе валидный актив объявляется потерянным.
    const candidates = [a.inci, a.inci.split('/')[0]];
    return !candidates.some((candidate) =>
      result.ingredients.some((i) => normalize(i.name).includes(normalize(candidate))),
    );
  });
  if (missedActives.length > 0) {
    return check(
      'resolution',
      'fail',
      `активы не найдены в разборе: ${missedActives.map((a) => a.inci).join(', ')}`,
    );
  }
  if (share > 0.2) {
    return check(
      'resolution',
      'fail',
      `неизвестно ${unknown.length}/${total} (${Math.round(share * 100)}%): ${unknown
        .slice(0, 6)
        .map((i) => i.name)
        .join(', ')}`,
    );
  }
  if (unknown.length > 0) {
    return check(
      'resolution',
      'warn',
      `неизвестно ${unknown.length}/${total}: ${unknown.map((i) => i.name).join(', ')}`,
    );
  }
  return check('resolution', 'pass', `все ${total} компонентов распознаны`);
}

function axesCheck(product: MatrixProduct, result: AnalysisResult): Check {
  // Сортируем тем же правилом, что и UI (вес + tie-break), а не только coarse
  // strength: иначе ось с весом 6.0 и strength 2 проигрывает любой strength 3
  // и ложный провал появляется там, где пользователь видит ось в топе.
  const actions = sortActions(result.productProfile?.actions ?? [])
    .slice(0, 5)
    .map((a) => a.axis as string);
  // Ожидаемая ось может быть альтернативой («soothing|scalp_soothing»): у
  // скальп-ухода успокоение показывается в одной из двух осей в зависимости от
  // того, какие активы в формуле, и обе вариации честные.
  const missing = product.expectedAxes.filter((spec) => {
    const options = spec.split('|');
    return !options.some((axis) => actions.includes(axis));
  });
  if (missing.length > 0) {
    return check(
      'axes',
      'fail',
      `нет ожидаемых осей: ${missing.join(', ')}; топ: ${actions.join(', ') || '—'}`,
    );
  }
  return check('axes', 'pass', `топ осей: ${actions.join(', ')}`);
}

function archetypeCheck(product: MatrixProduct, result: AnalysisResult): Check {
  const name = result.archetype?.name ?? '';
  if (!name) return check('archetype', 'warn', 'архетип не определён');
  if (!name.toLowerCase().includes(product.expectedArchetype.toLowerCase())) {
    return check('archetype', 'fail', `«${name}» не содержит «${product.expectedArchetype}»`);
  }
  return check('archetype', 'pass', name);
}

function claimCheck(product: MatrixProduct, model: NarrativeModel): Check {
  if (!model.claimCheck) {
    return check('claim', 'warn', 'заявленное назначение не определено (claimCheck = null)');
  }
  const claimed = model.claimCheck.claimedAxis;
  if (product.expectedClaimAxes?.length && !product.expectedClaimAxes.includes(claimed)) {
    return check(
      'claim',
      'fail',
      `заявлена ось ${claimed}, ожидали ${product.expectedClaimAxes.join('/')}`,
    );
  }
  if (model.claimCheck.verdict === 'mismatch') {
    return check(
      'claim',
      'warn',
      `заявлено «${model.claimCheck.claimedLabelRu}», фактически «${model.claimCheck.actualLabelRu}»`,
    );
  }
  return check(
    'claim',
    'pass',
    `«${model.claimCheck.claimedLabelRu}» → ${model.claimCheck.verdict}`,
  );
}

function doseRegistryCheck(result: AnalysisResult): Check {
  const signals = result.concentrationAnalysis?.activeSignals ?? [];
  const warnings = result.doseWarnings ?? [];
  const missing: string[] = [];
  for (const signal of signals) {
    const entry = HAIR_IDS.has(result.productType)
      ? findScalpDoseEntry(signal.name)
      : findIrritantDoseEntry(signal.name);
    if (!entry) continue;
    const pct = signal.estimatedPctValue;
    if (typeof pct !== 'number') continue;
    const declared = signal.source === 'declared_by_brand';
    if (!declared) {
      // Зеркалим highDoseService: позиционной оценке доверяем только в самом
      // верху INCI и с запасом 1.3 к порогу.
      const position = result.ingredients.find(
        (i) => normalize(i.name) === normalize(signal.name),
      )?.position;
      if (signal.confidence === 'low' || position == null || position > 1) continue;
      if (pct < entry.cautionPct * 1.3) continue;
    } else if (pct < entry.cautionPct) {
      continue;
    }
    const covered = warnings.some(
      (warning) =>
        normalize(warning.ingredient).includes(normalize(entry.name)) ||
        normalize(entry.name).includes(normalize(warning.ingredient)),
    );
    if (!covered) missing.push(`${entry.name} ${pct}% ≥ ${entry.cautionPct}%`);
  }
  if (missing.length === 0) {
    return check('dose-registry', 'pass', 'высокие дозы из реестров либо ниже порога, либо предупреждены');
  }
  return check('dose-registry', 'warn', `высокая доза без предупреждения: ${missing.join(', ')}`);
}

function safetyFlagsCheck(product: MatrixProduct, result: AnalysisResult): Check {
  const problems: string[] = [];
  const expectedFilters = product.uvFilters?.length ?? 0;
  if (expectedFilters >= 2) {
    const actual = result.uvProtection?.filters.length ?? 0;
    if (!result.uvProtection?.hasUVFilters) {
      problems.push('UV-фильтры в составе, но uvProtection пуст');
    } else if (actual < expectedFilters) {
      problems.push(`uvProtection видит ${actual} из ${expectedFilters} фильтров`);
    }
  }
  if (product.categoryId === 'spf' && result.uvProtection?.coverage === 'none') {
    problems.push('SPF без покрытия UVA/UVB');
  }
  if ((result.prohibited?.length ?? 0) > 0 && (result.overallScore ?? 0) > 4) {
    problems.push(`запрещённое вещество не дало потолок 4: ${result.overallScore}`);
  }
  // Аллергены и ЭД — структурные поля результата (`allergens`, `endocrine`),
  // а не текст в warnings: UI рисует их отдельными карточками. Проверяем, что
  // поле заполнено, а не ищем слово «аллерген» в предупреждениях.
  const allergenCount = result.allergens?.length ?? 0;
  const endocrineCount = result.endocrine?.disruptors.length ?? 0;
  if (problems.length === 0) {
    return check(
      'safety-flags',
      'pass',
      `UV ${expectedFilters}, запрещённое ${result.prohibited?.length ?? 0}, аллергены ${allergenCount}, ЭД ${endocrineCount}`,
    );
  }
  return check('safety-flags', 'warn', problems.join('; '));
}

/** Стоит ли процент физически в тексте INCI рядом с именем актива. */
function pctDeclaredInInci(inci: string, activeName: string): boolean {
  const target = normalize(activeName);
  return splitInci(inci).some(
    (token) => normalize(token).includes(target) && /\d+(?:[.,]\d+)?\s*%/.test(token),
  );
}

/**
 * Доза как утверждение в обе стороны: что бренд раскрыл — обязано дойти до
 * разбора тем же числом; чего бренд не раскрывал — не имеет права появиться в
 * вердикте числом «от производителя».
 */
function doseSourceCheck(product: MatrixProduct, result: AnalysisResult): Check {
  const signals = result.concentrationAnalysis?.activeSignals ?? [];
  const invented: string[] = [];
  const drifted: string[] = [];
  const invisible: string[] = [];

  for (const active of product.keyActives) {
    const signal = signals.find((s) => normalize(s.name).includes(normalize(active.inci)));
    if (active.declaredPct === null) {
      if (signal?.source === 'declared_by_brand' && !pctDeclaredInInci(product.inci, active.inci)) {
        invented.push(`${active.inci}: разбор назвал дозой ${signal.estimatedPctValue}% числа, которого в тексте нет`);
      }
      continue;
    }
    // Число опубликовано в описании, а не в списке: разбор его физически не видит.
    // Требование «покажи то же число» здесь неуместно, зато уместно обратное —
    // движок не имеет права объявить брендом другое число.
    if (active.declaredInInci === false) {
      const pct = signal?.estimatedPctValue;
      if (signal?.source === 'declared_by_brand' && typeof pct === 'number' && Math.abs(pct - active.declaredPct) > 0.5) {
        drifted.push(
          `${active.inci}: бренд раскрыл ${active.declaredPct}% в описании, разбор объявил брендом ${pct}%`,
        );
      } else {
        invisible.push(`${active.inci} ${active.declaredPct}%`);
      }
      continue;
    }
    if (!signal || signal.source !== 'declared_by_brand') {
      drifted.push(`${active.inci} ${active.declaredPct}% — сигнала «от бренда» нет`);
      continue;
    }
    const pct = signal.estimatedPctValue;
    if (typeof pct !== 'number' || Math.abs(pct - active.declaredPct) > 0.5) {
      drifted.push(`${active.inci}: карточка ${active.declaredPct}%, разбор ${pct}%`);
    }
  }

  if (invented.length > 0) {
    return check('dose-source', 'fail', `выдуманная концентрация: ${invented.join('; ')}`);
  }
  if (drifted.length > 0) {
    return check('dose-source', 'warn', `раскрытая доза не сошлась: ${drifted.join('; ')}`);
  }
  const declared = product.keyActives.filter((a) => a.declaredPct !== null);
  const suffix = invisible.length ? `; вне поля зрения разбора: ${invisible.join(', ')}` : '';
  return check(
    'dose-source',
    'pass',
    declared.length
      ? `подтверждены числа бренда: ${declared.map((a) => `${a.inci} ${a.declaredPct}%`).join(', ')}${suffix}`
      : 'раскрытых концентраций нет — числа не выдумываются',
  );
}

/** Зона pH актива по кураторскому PH_MAP — та же функция, что у движка. */

function phPair(a: string, b: string): string {
  return [normalize(a), normalize(b)].sort().join('|');
}

/**
 * pH-консистентность: движок и кураторский реестр обязаны говорить одно и то же
 * (иначе «конфликт pH» — украшение или выдумка), а заявление бренда о pH не должно
 * противоречить зонам его же активов.
 */
function phConsistencyCheck(product: MatrixProduct, result: AnalysisResult): Check {
  const matched = result.ingredients
    .map((ing) => ({ name: ing.name, zone: phZoneFor(ing.name) }))
    .filter((entry): entry is { name: string; zone: { min: number; max: number; label: string } } =>
      Boolean(entry.zone),
    );

  const expectedPairs = new Set<string>();
  for (let i = 0; i < matched.length; i += 1) {
    for (let j = i + 1; j < matched.length; j += 1) {
      const a = matched[i]!;
      const b = matched[j]!;
      const noOverlap = a.zone.max < b.zone.min || b.zone.max < a.zone.min;
      const acidicNeutral =
        (a.zone.max <= 4.5 && b.zone.min >= 5) || (b.zone.max <= 4.5 && a.zone.min >= 5);
      if (noOverlap && acidicNeutral) expectedPairs.add(phPair(a.name, b.name));
    }
  }
  const enginePairs = new Set(
    (result.phConflicts ?? []).map((conflict) => phPair(conflict.ingredient1, conflict.ingredient2)),
  );
  const invented = [...enginePairs].filter((pair) => !expectedPairs.has(pair));
  const missed = [...expectedPairs].filter((pair) => !enginePairs.has(pair));
  if (invented.length > 0 || missed.length > 0) {
    return check(
      'ph-consistency',
      'fail',
      `рассинхрон с PH_MAP: придумано ${invented.join(' / ') || 'нет'}, пропущено ${missed.join(' / ') || 'нет'}`,
    );
  }

  const declared = expectedPhRange(product);
  if (!declared) {
    return check(
      'ph-consistency',
      'pass',
      enginePairs.size
        ? `${enginePairs.size} конфликта pH по реестру, бренд pH не заявлял`
        : 'конфликтов pH нет, заявленного pH нет',
    );
  }
  const clash = phZoneClashes(
    declared,
    matched.map((entry) => entry.name),
  );
  if (clash.length > 0) {
    return check(
      'ph-consistency',
      'warn',
      `заявленный pH ${product.ph} вне зон активов: ${clash.map((c) => `${c.name} ${c.min}–${c.max}`).join(', ')}`,
    );
  }
  return check('ph-consistency', 'pass', `pH ${product.ph} совместим с ${matched.length} активами реестра`);
}

/**
 * Опасный вердикт обязан иметь ссылку на источник: запрещённое, ЭД и аллерген
 * без ссылки CIR/SCCS остаются мнением приложения, а не фактом аудита.
 */
function safetyRefsCheck(product: MatrixProduct, result: AnalysisResult): Check {
  const flagged = new Set(
    [
      ...(result.prohibited ?? []),
      ...(result.allergens ?? []),
      ...(result.endocrine?.disruptors ?? []).map((d) => d.name),
    ]
      .map((name) => normalize(String(name)))
      .filter(Boolean),
  );
  const refs = (product.safetyRefs ?? []).map((ref) => normalize(ref.name));
  if (flagged.size === 0) {
    return check(
      'safety-refs',
      'pass',
      refs.length ? `${refs.length} ссылок на источник, опасных флагов нет` : 'опасных флагов нет',
    );
  }
  const missing = [...flagged].filter(
    (name) => !refs.some((ref) => ref.includes(name) || name.includes(ref)),
  );
  if (missing.length > 0) {
    return check('safety-refs', 'warn', `вердикт без источника: ${missing.join(', ')}`);
  }
  return check('safety-refs', 'pass', `${flagged.size} опасных флагов, у каждого есть источник`);
}

/**
 * Раскрытое число без ссылки на страницу — это всё ещё число из головы. Проверка
 * требует, чтобы у каждой опубликованной концентрации (актив и UV-фильтр) была
 * ссылка, и что эта ссылка числится среди источников карточки: тогда цифру
 * можно перепроверить тем же конвейером, что и состав.
 */
function doseProvenanceCheck(product: MatrixProduct): Check {
  const rows = [
    ...product.keyActives
      .filter((active) => active.declaredPct !== null)
      .map((active) => ({ what: `${active.inci} ${active.declaredPct}%`, url: active.sourceUrl })),
    ...(product.uvFilters ?? [])
      .filter((filter) => filter.declaredPct !== null)
      .map((filter) => ({ what: `${filter.name} ${filter.declaredPct}%`, url: filter.sourceUrl })),
  ];
  if (rows.length === 0) return check('dose-provenance', 'pass', 'раскрытых чисел в карточке нет');
  const known = new Set(product.sources.map((source) => source.url));
  const orphan = rows.filter((row) => !row.url).map((row) => row.what);
  const foreign = rows
    .filter((row) => row.url && !known.has(row.url))
    .map((row) => `${row.what} → ${row.url}`);
  if (orphan.length > 0) {
    return check('dose-provenance', 'fail', `число без страницы-источника: ${orphan.join(', ')}`);
  }
  if (foreign.length > 0) {
    return check(
      'dose-provenance',
      'warn',
      `страница с числом не числится среди источников карточки: ${foreign.join('; ')}`,
    );
  }
  return check('dose-provenance', 'pass', `${rows.length} чисел, каждое со страницы-источника`);
}

function pregnancyCheck(product: MatrixProduct, pregnantRun: NarrativeModel): Check {
  const tone = pregnantRun.personal.pregnancyTone;
  const text = pregnantRun.personal.pregnancy.toLowerCase();
  const hasRetinoid = /retinol|retinal|retinyl|tretinoin|adapalene|tazarotene/i.test(product.inci);
  const hasSalicylate = /salicylic acid|betaine salicylate|salix alba/i.test(product.inci);
  const hasBannedFragrance = /butylphenyl methylpropional|lilial/i.test(product.inci);
  const mentionsConsult = /консульт|врач|осторож/i.test(text);

  if (hasRetinoid || hasBannedFragrance) {
    return tone === 'danger' || /беремен/i.test(text)
      ? check('pregnancy', 'pass', `${hasRetinoid ? 'ретиноид' : 'запрещённый ароматизатор'}: «${pregnantRun.personal.pregnancy}»`)
      : check('pregnancy', 'fail', `ретиноид/CMR без предупреждения: «${pregnantRun.personal.pregnancy}»`);
  }
  if (hasSalicylate) {
    return tone !== 'ok' || mentionsConsult
      ? check('pregnancy', 'pass', `салицилат: «${pregnantRun.personal.pregnancy}»`)
      : check('pregnancy', 'fail', `салицилат назван безопасным без оговорки: «${pregnantRun.personal.pregnancy}»`);
  }
  if (
    /homosalate|oxybenzone|benzophenone-3|octocrylene|butylphenyl methylpropional|lilial|benzyl salicylate|methylisothiazolinone/i.test(
      product.inci,
    )
  ) {
    return tone === 'nuance' && /осторож|caution/i.test(text)
      ? check('pregnancy', 'pass', `осторожно: «${pregnantRun.personal.pregnancy}»`)
      : check(
          'pregnancy',
          'fail',
          `UV-фильтр/аллерген должен давать «Осторожно», а не «${pregnantRun.personal.pregnancy}»`,
        );
  }
  if (product.pregnancyFacts.includes('ограничений') || product.pregnancyFacts.includes('безопас')) {
    if (tone === 'danger') {
      return check('pregnancy', 'fail', `ложный «Стоп-лист» при беременности: «${pregnantRun.personal.pregnancy}»`);
    }
    if (tone === 'ok') {
      return check('pregnancy', 'pass', `«${pregnantRun.personal.pregnancy}»`);
    }
    // «Нет данных» — честный ответ для непроверенных эксципиентов, но не
    // повод называть средство безопасным. В отчёт идёт предупреждением.
    return check(
      'pregnancy',
      'warn',
      `формула без ограничений, но статус «${pregnantRun.personal.pregnancy}» — не хватает данных по части компонентов`,
    );
  }
  return check('pregnancy', 'warn', `нет правила для «${product.pregnancyFacts}» (тон ${tone})`);
}

function scorePartsCheck(result: AnalysisResult): Check {
  const parts = result.scoreParts ?? [];
  if (parts.length === 0) {
    return check('score-parts', 'warn', 'разбора балла нет (legacy-путь)');
  }
  const sum = Math.round(parts.reduce((s, p) => s + p.points, 0) * 10) / 10;
  if (Math.abs(sum - result.overallScore) > 0.11) {
    return check('score-parts', 'fail', `Σ=${sum}, показано ${result.overallScore}`);
  }
  if (parts.some((p) => p.id === 'unaccounted')) {
    return check('score-parts', 'fail', 'есть неучтённый шаг (unaccounted)');
  }
  return check('score-parts', 'pass', `Σ=${sum} = ${result.overallScore}`);
}

function textHygieneCheck(product: MatrixProduct, text: string): Check {
  const problems: string[] = [];
  if (/\bNaN\b|undefined|\[object Object\]/.test(text)) problems.push('NaN/undefined/object');
  if (/(?:^|[\s(])(?:result|input|common|narrative|home|profile|match|bag|history)\.[a-zA-Z]/m.test(text)) {
    problems.push('сырой i18n-ключ');
  }
  if (FACE_IDS.has(product.categoryId) && /волос|кожи головы|шампун|кондиционер для волос/i.test(text)) {
    problems.push('волосяные формулировки на лицевом средстве');
  }
  if (HAIR_IDS.has(product.categoryId) && /кож[аи] лица|для лица|сыворотк[аи] для лица/i.test(text)) {
    problems.push('кожные формулировки на волосном средстве');
  }
  if (text.trim().length < 300) problems.push('текст подозрительно короткий');
  return problems.length === 0
    ? check('text-hygiene', 'pass', 'сырых ключей, NaN и чужих поверхностей нет')
    : check('text-hygiene', 'fail', problems.join('; '));
}

function parseCompletenessCheck(product: MatrixProduct, result: AnalysisResult): Check {
  // Считаем объявленные токены тем же сплиттером, что и парсер: наивный
  // split(',') разрывает «1,2-Hexanediol» на два и объявляет ложный недобор
  // (Skin1004 ampoule: 7 разобранных из «8» заявленных).
  const declared = splitInci(product.inci).filter((token) => token.trim().length > 0).length;
  const parsed = result.ingredients.length;
  if (parsed === 0) return check('parse-completeness', 'fail', 'состав не разобран');
  if (parsed < Math.ceil(declared * 0.9)) {
    return check('parse-completeness', 'fail', `разобрано ${parsed} из ${declared} заявленных токенов`);
  }
  return check('parse-completeness', 'pass', `${parsed}/${declared} токенов`);
}

async function runProduct(product: MatrixProduct): Promise<ProductRun> {
  const sub = SUB_BY_ID.get(product.categoryId);
  if (!sub) throw new Error(`${product.id}: тип ${product.categoryId} не найден в каталоге`);

  try {
    const result = await analyzeProductWithRouter({
      rawComposition: product.inci,
      productType: sub,
      profile,
      // Тот же контекст, что строит экран ввода (apiClient → analyzeTextThroughAPI):
      // без него роутер подставляет typicalConcentration из базы и выдаёт её
      // за «процент, заявленный брендом», чего пользователь в UI не видит.
      profileContext: buildProfileAnalysisContext(profile),
      productName: product.name,
    });
    // InputScreen присваивает имя уже после разбора (строка 178) — без этого
    // шага narrative не видит название и claimCheck остаётся null, хотя в UI
    // карточка «заявлено vs фактически» работает.
    result.productName = product.name;
    const model = buildNarrative(result, profile, []);
    const text = narrativeText(model);

    const detected = autoDetectProductType(product.inci, `${product.brand} ${product.name}`);
    const checks: Check[] = [
      typeCheck(product, result, detected),
      resolutionCheck(product, result),
      axesCheck(product, result),
      archetypeCheck(product, result),
      claimCheck(product, model),
      safetyFlagsCheck(product, result),
      doseRegistryCheck(result),
      doseSourceCheck(product, result),
      doseProvenanceCheck(product),
      phConsistencyCheck(product, result),
      safetyRefsCheck(product, result),
      scorePartsCheck(result),
      textHygieneCheck(product, text),
      parseCompletenessCheck(product, result),
    ];

    const [min, max] = product.scoreCorridor;
    checks.push(
      result.overallScore >= min && result.overallScore <= max
        ? check('score-corridor', 'pass', `${result.overallScore} в коридоре ${min}–${max}`)
        : check('score-corridor', 'fail', `${result.overallScore} вне коридора ${min}–${max}`),
    );

    // Повторный разбор на беременном профиле: проверяем не текст «в вакууме»,
    // а предупреждение, которое увидит беременный пользователь.
    const pregnantResult = await analyzeProductWithRouter({
      rawComposition: product.inci,
      productType: sub,
      profile: pregnancyProfile,
      profileContext: buildProfileAnalysisContext(pregnancyProfile),
      productName: product.name,
    });
    pregnantResult.productName = product.name;
    checks.push(pregnancyCheck(product, buildNarrative(pregnantResult, pregnancyProfile, [])));

    // Детерминизм: один INCI → один балл; текст не должен зависеть от id разбора.
    const second = await analyzeProductWithRouter({
      rawComposition: product.inci,
      productType: sub,
      profile,
      profileContext: buildProfileAnalysisContext(profile),
      productName: product.name,
    });
    second.productName = product.name;
    const secondModel = buildNarrative(second, profile, []);
    checks.push(
      second.overallScore === result.overallScore
        ? check('determinism-score', 'pass', `${result.overallScore} и ${second.overallScore}`)
        : check('determinism-score', 'fail', `${result.overallScore} vs ${second.overallScore}`),
    );
    const secondText = narrativeText(secondModel);
    checks.push(
      secondText === text
        ? check('determinism-text', 'pass', 'текст стабилен между разборами')
        : check(
            'determinism-text',
            'fail',
            `текст изменился между разборами (${text.length} vs ${secondText.length} символов)`,
          ),
    );

    const openIds = knownOpen[product.id] ?? [];
    for (const c of checks) {
      if (c.status === 'fail' && openIds.includes(c.id)) {
        c.status = 'open';
        c.detail = `OPEN (reviewed): ${c.detail}`;
      }
    }

    const pass = checks.every((c) => c.status !== 'fail');
    return { product, pass, score: result.overallScore, checks, narrativeText: text, analysis: result };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      product,
      pass: false,
      score: null,
      checks: [check('crash', 'fail', message)],
      narrativeText: '',
      analysis: null,
      error: message,
    };
  }
}

async function writeArtifacts(run: ProductRun): Promise<void> {
  const dir = path.join(ARTIFACT_ROOT, slug(run.product.brand), slug(run.product.name));
  await mkdir(dir, { recursive: true });

  const verdict = [
    `# ${run.product.brand} — ${run.product.name}`,
    '',
    `- id: \`${run.product.id}\``,
    `- тип: \`${run.product.categoryId}\``,
    `- балл: ${run.score ?? '—'} (коридор ${run.product.scoreCorridor.join('–')})`,
    `- статус: ${run.pass ? (run.checks.some((c) => c.status === 'open') ? 'PASS (есть OPEN)' : 'PASS') : 'FAIL'}`,
    `- проверено: ${run.product.verifiedAt}`,
    '',
    '## Проверки',
    '',
    ...run.checks.map((c) => `- **${c.id}: ${c.status}** — ${c.detail}`),
    '',
    '## Ожидания из корпуса',
    '',
    `- заявлено: ${run.product.declaredClaims.join(', ')}`,
    `- оси: ${run.product.expectedAxes.join(', ')}`,
    `- беременность: ${run.product.pregnancyFacts}`,
    `- безопасность: ${run.product.safetyNotes}`,
    `- обоснование коридора: ${run.product.corridorRationale}`,
    '',
    '## Источники',
    '',
    ...run.product.sources.map((s) => `- ${s.kind}: ${s.url} (${s.accessedAt})${s.note ? ` — ${s.note}` : ''}`),
  ].join('\n');

  await writeFile(path.join(dir, 'verdict.md'), verdict, 'utf8');
  await writeFile(path.join(dir, 'visible-text.md'), run.narrativeText || '_разбор не удался_', 'utf8');
  /**
   * Текст-аудит: что именно проверяли в пользовательских формулировках и чем
   * подтверждено. `visible-text.md` — сырой текст, `verdict.md` — статус и
   * источники; этот файл — след «фраза → проверка → вердикт» для ручной вычитки.
   */
  const textAudit = [
    `# Текст-аудит: ${run.product.brand} — ${run.product.name}`,
    '',
    `- статус: ${run.pass ? 'PASS' : 'FAIL'}`,
    `- балл: ${run.score ?? '—'} (коридор ${run.product.scoreCorridor.join('–')})`,
    `- проверок: ${run.checks.length}; fail: ${run.checks.filter((c) => c.status === 'fail').length}; open: ${run.checks.filter((c) => c.status === 'open').length}`,
    '',
    '## Фраза → проверка → вердикт',
    '',
    ...run.checks.map((c) => `- **${c.id} — ${c.status}**: ${c.detail}`),
    '',
    '## Ожидаемые оси и фактический топ',
    '',
    `- ожидали: ${run.product.expectedAxes.join(', ') || '—'}`,
    `- заявлено: ${run.product.declaredClaims.join(', ') || '—'}`,
    '',
    '## Ограничения и дозы',
    '',
    `- беременность: ${run.product.pregnancyFacts}`,
    `- безопасность: ${run.product.safetyNotes}`,
    `- обоснование коридора: ${run.product.corridorRationale}`,
    '',
    '## Что нельзя утверждать по этим данным',
    '',
    ...(run.checks.some((c) => c.status !== 'pass')
      ? run.checks
          .filter((c) => c.status !== 'pass')
          .map((c) => `- ${c.id}: ${c.detail}`)
      : ['- всё, что проверено машинно, подтверждено; спорные формулировки — в verdict.md.']),
  ].join('\n');
  await writeFile(path.join(dir, 'text-audit.md'), textAudit, 'utf8');
  await writeFile(
    path.join(dir, 'analysis.json'),
    JSON.stringify(
      {
        product: run.product,
        checks: run.checks,
        score: run.score,
        analysis: run.analysis
          ? {
              id: run.analysis.id,
              productType: run.analysis.productType,
              overallScore: run.analysis.overallScore,
              archetype: run.analysis.archetype,
              actions: run.analysis.productProfile?.actions,
              scoreParts: run.analysis.scoreParts,
              warnings: run.analysis.warnings,
              concentrationAnalysis: run.analysis.concentrationAnalysis,
              // Опасные флаги — часть проверяемого вердикта: без них артефакт
              // нельзя пересобрать/перепроверить внешним скриптом (реестр
              // safetyRefs строится именно по этому списку).
              prohibited: run.analysis.prohibited,
              allergens: run.analysis.allergens,
              endocrine: run.analysis.endocrine?.disruptors?.map((d) => d.name),
              phConflicts: run.analysis.phConflicts,
              ingredients: run.analysis.ingredients,
            }
          : null,
      },
      null,
      2,
    ),
    'utf8',
  );
}

async function main(): Promise<void> {
  const validation = validateMatrix({ requireComplete: strict });
  console.log('\n=== QA-матрица брендов ===');
  console.log(`корпус: ${validation.total}/${MATRIX_TARGET_TOTAL}`);
  console.log(`брендов в списке: ${QA_BRANDS.length}`);
  const coveredTypes = Object.values(validation.coverage).filter((n) => n >= 3).length;
  console.log(`типов с покрытием ≥3: ${coveredTypes}/${Object.keys(validation.coverage).length}`);
  const provenance = provenanceSummary();
  console.log(
    `провенанс: два независимых источника ${provenance.confirmed}, один ${provenance['single-source']}, без внешнего источника ${provenance.unverified}`,
  );
  const evidence = evidenceSummary();
  console.log(
    `сила доказательства: бренд+подтверждение ${evidence.strong} (цель ${EVIDENCE_STRONG_TARGET}), ` +
      `только базы ${evidence['paired-database']}, один источник ${evidence.single}, без источника ${evidence.none}`,
  );
  const withDoses = QA_MATRIX.filter((p) => p.keyActives.some((a) => a.declaredPct !== null)).length;
  // Проценты UV-фильтров — тоже раскрытая брендом доля (активный перечень на
  // упаковке), но живёт она в другом поле, поэтому считается отдельным слагаемым.
  const withFilterDoses = QA_MATRIX.filter(
    (p) =>
      !p.keyActives.some((a) => a.declaredPct !== null) &&
      (p.uvFilters ?? []).some((f) => f.declaredPct !== null),
  ).length;
  const withPh = QA_MATRIX.filter((p) => p.ph !== null).length;
  const withRefs = QA_MATRIX.filter((p) => (p.safetyRefs?.length ?? 0) > 0).length;
  console.log(
    `раскрытые числа: дозы ${withDoses} (+${withFilterDoses} только по UV-фильтрам), ` +
      `pH ${withPh}, ссылки на акт ${withRefs}`,
  );
  console.log(
    `закреплено карточек (регрессия типа, тонкий класс, ремонт INCI): ${MATRIX_FORCED_IDS.length}`,
  );
  if (validation.errors.length) {
    console.log('\nОШИБКИ ДАННЫХ:');
    for (const e of validation.errors) console.log(`  ✗ ${e}`);
  }
  if (validation.warnings.length) {
    console.log('\nПРЕДУПРЕЖДЕНИЯ:');
    for (const w of validation.warnings) console.log(`  · ${w}`);
  }
  if (validation.errors.length) process.exitCode = 1;

  if (validateOnly) return;

  const products = onlyId ? QA_MATRIX.filter((p) => p.id === onlyId) : QA_MATRIX;
  if (products.length === 0) {
    console.error(`\nсредство «${onlyId}» не найдено`);
    process.exitCode = 1;
    return;
  }

  const runs: ProductRun[] = [];
  for (const product of products) {
    process.stdout.write(`\n▸ ${product.brand} — ${product.name} … `);
    const run = await runProduct(product);
    runs.push(run);
    console.log(run.pass ? `PASS (${run.score})` : `FAIL (${run.score ?? '—'})`);
    for (const c of run.checks) {
      if (c.status !== 'pass') console.log(`   ${c.status === 'fail' ? '✗' : '·'} ${c.id}: ${c.detail}`);
    }
    await writeArtifacts(run);
  }

  await mkdir(ARTIFACT_ROOT, { recursive: true });
  await writeFile(
    path.join(ARTIFACT_ROOT, 'results.json'),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        total: runs.length,
        passed: runs.filter((r) => r.pass).length,
        results: runs.map((r) => ({
          id: r.product.id,
          brand: r.product.brand,
          name: r.product.name,
          categoryId: r.product.categoryId,
          score: r.score,
          pass: r.pass,
          checks: r.checks,
        })),
      },
      null,
      2,
    ),
    'utf8',
  );

  const failed = runs.filter((r) => !r.pass);
  console.log(`\nИтог: ${runs.length - failed.length}/${runs.length} PASS`);
  if (failed.length > 0) {
    console.log('Провалы:');
    for (const run of failed) {
      const fails = run.checks.filter((c) => c.status === 'fail').map((c) => `${c.id}: ${c.detail}`);
      console.log(`  ✗ ${run.product.brand} ${run.product.name} — ${fails.join(' | ')}`);
    }
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
