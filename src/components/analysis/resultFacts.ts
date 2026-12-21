/**
 * resultFacts.ts — deterministic, data-backed factual bullets for ResultScreen
 * Layer 1 (Hero) and composition split for Layer 2 (ScoreRationaleSection).
 *
 * Replaces FNV-1a template boilerplate with concrete numbers and ingredient
 * names directly extracted from the computed AnalysisResult.
 */
import type { AnalysisResult } from '../../types';
import type { NarrativeModel } from '../../services/narrative';
import { ruCountForm } from '../../utils/ruCount';

export interface FormulaFact {
  id: string;
  tone: 'positive' | 'neutral' | 'warning' | 'danger';
  title: string;
  body: string;
}

export interface FormulaCompositionSummary {
  total: number;
  recognized: number;
  unknown: number;
  workingActives: string[];
  traceActives: string[];
  baseCount: number;
  uvSummary: {
    count: number;
    modernCount: number;
    legacyCount: number;
    mineralCount: number;
    coverage: string;
    names: string[];
  } | null;
}

/** Summarize actives vs base/auxiliaries and UV filter generations cleanly. */
export function summarizeFormulaComposition(analysis: AnalysisResult): FormulaCompositionSummary {
  const ingredients = analysis.ingredients ?? [];
  const total = ingredients.length;
  const unknown = ingredients.filter((i) => i.rating === 'unknown').length;
  const recognized = Math.max(0, total - unknown);

  const signals = analysis.concentrationAnalysis?.activeSignals ?? [];
  const workingActives: string[] = [];
  const traceActives: string[] = [];
  const activeNamesLower = new Set<string>();

  for (const sig of signals) {
    const key = sig.name.toLowerCase();
    activeNamesLower.add(key);
    const label =
      sig.concentrationLabel && sig.concentrationLabel !== '-'
        ? `${sig.name} (${sig.concentrationLabel})`
        : sig.name;
    if (sig.verdict === 'above_effective_threshold' || sig.verdict === 'possible_working_range') {
      workingActives.push(label);
    } else {
      traceActives.push(sig.name);
    }
  }

  for (const m of analysis.marketingIngredients ?? []) {
    if (!activeNamesLower.has(m.toLowerCase())) {
      activeNamesLower.add(m.toLowerCase());
      traceActives.push(m);
    }
  }

  const baseCount = Math.max(0, total - activeNamesLower.size);

  const uv = analysis.uvProtection;
  const uvSummary =
    uv && uv.hasUVFilters && uv.filters.length > 0
      ? {
          count: uv.filters.length,
          modernCount: uv.filters.filter((f) => f.generation >= 3).length,
          legacyCount: uv.filters.filter((f) => f.generation <= 2 && f.type === 'chemical').length,
          mineralCount: uv.filters.filter((f) => f.type === 'mineral').length,
          coverage: uv.coverage,
          names: uv.filters.map((f) => f.name),
        }
      : null;

  return {
    total,
    recognized,
    unknown,
    workingActives,
    traceActives,
    baseCount,
    uvSummary,
  };
}

/**
 * Build up to 3 concrete, non-templated facts about THIS specific formula
 * for Layer 1 of ResultScreen (Hero card).
 */
export function buildFormulaFacts(
  analysis: AnalysisResult,
  narrative: NarrativeModel,
  language: 'ru' | 'en',
): FormulaFact[] {
  const en = language === 'en';
  const summary = summarizeFormulaComposition(analysis);
  const facts: FormulaFact[] = [];

  if (summary.total === 0) {
    return [
      {
        id: 'empty',
        tone: 'neutral',
        title: en ? 'No ingredients parsed' : 'Состав не распознан',
        body: en
          ? 'Paste a comma-separated INCI list to evaluate actives, base and risks.'
          : 'Вставьте список INCI через запятую, чтобы разобрать активы, базу и риски.',
      },
    ];
  }

  // ── Fact 1: Prohibited stop OR UV filter architecture OR Actives vs Base ──
  const prohibitedNames = [
    ...(analysis.prohibited ?? []),
    ...analysis.ingredients.filter((i) => i.prohibited === true).map((i) => i.name),
  ];
  const uniqueProhibited = [...new Set(prohibitedNames)];

  if (uniqueProhibited.length > 0) {
    facts.push({
      id: 'prohibited',
      tone: 'danger',
      title: en ? 'EU Annex II banned ingredient' : 'Запрещённое вещество (EU Annex II)',
      body: en
        ? `${uniqueProhibited.slice(0, 3).join(', ')} — prohibited in EU cosmetics. Do not use.`
        : `${uniqueProhibited.slice(0, 3).join(', ')} — запрещено в косметике в ЕС. Не используйте средство.`,
    });
  } else if (summary.uvSummary) {
    const uv = summary.uvSummary;
    const genNote = en
      ? uv.modernCount > 0 && uv.legacyCount === 0
        ? `${uv.modernCount} modern photostable filter${uv.modernCount > 1 ? 's' : ''}`
        : uv.mineralCount === uv.count
          ? 'mineral UV filters only'
          : uv.legacyCount > 0
            ? `${uv.modernCount} modern, ${uv.legacyCount} older-gen chemical`
            : `${uv.count} recognized UV filter${uv.count > 1 ? 's' : ''}`
      : uv.modernCount > 0 && uv.legacyCount === 0
        ? `${uv.modernCount} ${ruCountForm(uv.modernCount, ['современный фотостабильный фильтр', 'современных фотостабильных фильтра', 'современных фотостабильных фильтров'])}`
        : uv.mineralCount === uv.count
          ? 'только минеральные фильтры'
          : uv.legacyCount > 0
            ? `новых: ${uv.modernCount}, старого поколения: ${uv.legacyCount}`
            : `${uv.count} ${ruCountForm(uv.count, ['УФ-фильтр', 'УФ-фильтра', 'УФ-фильтров'])}`;
    facts.push({
      id: 'uv-filters',
      tone: uv.legacyCount > 0 && uv.modernCount === 0 ? 'warning' : 'positive',
      title: en ? `UV filters: ${uv.count} (${genNote})` : `УФ-фильтры: ${uv.count} (${genNote})`,
      body: en
        ? `${uv.names.slice(0, 3).join(', ')}. Real SPF value requires lab testing, not INCI alone.`
        : `${uv.names.slice(0, 3).join(', ')}. Реальный SPF подтверждается только лабораторным тестом.`,
    });
  } else if (summary.workingActives.length > 0) {
    const n = summary.workingActives.length;
    facts.push({
      id: 'actives-vs-base',
      tone: 'positive',
      title: en
        ? `Working actives: ${n} of ${summary.total} ingredients`
        : `Рабочие активы: ${n} из ${summary.total} компонентов`,
      body: en
        ? `${summary.workingActives.slice(0, 3).join(', ')}; the remaining ${summary.baseCount} form the base & texture.`
        : `${summary.workingActives.slice(0, 3).join(', ')}; остальные ${summary.baseCount} — база, эмульгаторы и текстура.`,
    });
  } else if (summary.traceActives.length > 0) {
    const n = summary.traceActives.length;
    facts.push({
      id: 'trace-actives',
      tone: 'warning',
      title: en
        ? `Actives only at trace/marketing level (${n})`
        : `Активы в следовых/маркетинговых дозах (${n})`,
      body: en
        ? `${summary.traceActives.slice(0, 3).join(', ')} sit below working thresholds — effect comes mostly from the base (${summary.baseCount}).`
        : `${summary.traceActives.slice(0, 3).join(', ')} ниже рабочих порогов — работает в основном база (${summary.baseCount}).`,
    });
  } else {
    const axis = narrative.personal.goal;
    facts.push({
      id: 'base-formula',
      tone: 'neutral',
      title: en
        ? `Base formula (${summary.total} ingredients)`
        : `Базовая формула (${summary.total} ${ruCountForm(summary.total, ['компонент', 'компонента', 'компонентов'])})`,
      body: en
        ? `No high-potency actives; main role is ${axis.toLowerCase()}.`
        : `Без выраженных активов; основная задача формулы — ${axis.toLowerCase()}.`,
    });
  }

  // ── Fact 2: Formula tolerance / flagged risks (factual, never fake-clean) ─
  const badOrWarnIngredients = analysis.ingredients.filter(
    (i) => i.rating === 'bad' || i.rating === 'warning',
  );
  const warningCards = narrative.attention.filter((c) => c.kind === 'warning');
  const flaggedNames = badOrWarnIngredients.map((i) => i.name).slice(0, 3);

  if (analysis.scoreWithheld) {
    facts.push({
      id: 'score-withheld',
      tone: 'warning',
      title: en ? 'Too few ingredients recognized' : 'Слишком мало опознанных компонентов',
      body: en
        ? `Only ${summary.recognized} of ${summary.total} matched the database — numeric score is withheld.`
        : `Опознано только ${summary.recognized} из ${summary.total} — числовая оценка скрыта, чтобы не вводить в заблуждение.`,
    });
  } else if (flaggedNames.length > 0) {
    facts.push({
      id: 'tolerance-flags',
      tone: badOrWarnIngredients.some((i) => i.rating === 'bad') ? 'danger' : 'warning',
      title: en
        ? `Watch-list ingredients: ${badOrWarnIngredients.length}`
        : `Компоненты с нюансами: ${badOrWarnIngredients.length}`,
      body: en
        ? `${flaggedNames.join(', ')}${badOrWarnIngredients.length > 3 ? ` (+${badOrWarnIngredients.length - 3})` : ''} — check compatibility with sensitive skin.`
        : `${flaggedNames.join(', ')}${badOrWarnIngredients.length > 3 ? ` (+${badOrWarnIngredients.length - 3})` : ''} — учтите при чувствительной коже.`,
    });
  } else if (warningCards.length > 0) {
    facts.push({
      id: 'attention-warning',
      tone: 'warning',
      title: warningCards[0].title,
      body: warningCards[0].body,
    });
  } else if (summary.unknown === 0 && uniqueProhibited.length === 0) {
    facts.push({
      id: 'tolerance-clean',
      tone: 'positive',
      title: en ? 'Calm base without common irritants' : 'Спокойная база без частых раздражителей',
      body: en
        ? 'No harsh surfactants, drying alcohols, fragrance allergens or EU-banned substances detected.'
        : 'Жёсткие ПАВ, сушащие спирты, отдушки-аллергены и запрещённые в ЕС вещества не найдены.',
    });
  }

  // ── Fact 3: Recognition transparency & INCI estimate boundary ─────────────
  const recognitionPct = Math.round((summary.recognized / summary.total) * 100);
  if (facts.length < 3) {
    facts.push({
      id: 'transparency',
      tone: summary.unknown > 0 ? 'neutral' : 'positive',
      title: en
        ? `Recognized ${summary.recognized} of ${summary.total} (${recognitionPct}%)`
        : `Распознано ${summary.recognized} из ${summary.total} (${recognitionPct}%)`,
      body:
        summary.unknown > 0
          ? en
            ? `${summary.unknown} without public data. Estimate is based on INCI order, not a lab assay.`
            : `${summary.unknown} без открытых данных. Оценка опирается на порядок INCI, не лабораторный тест.`
          : en
            ? 'All listed ingredients matched the database. Estimate is based on INCI order, not a lab assay.'
            : 'Все компоненты найдены в базе. Оценка опирается на порядок INCI, не лабораторный тест.',
    });
  }

  return facts.slice(0, 3);
}
