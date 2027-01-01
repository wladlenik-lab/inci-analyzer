/**
 * resultFacts.ts — crisp, human-first summary bullets for ResultScreen
 * Layer 1 (Hero) and composition split for Layer 2 (ScoreRationaleSection).
 *
 * Layer 1 shows ONLY the 2–3 essential takeaways a buyer needs in 2 seconds:
 *   1. What actually works (key actives / UV filters) — or critical stop / category mismatch
 *   2. Tolerance & real skin risks (irritants, fragrance/allergens, regional bans — never eco-REACH essays)
 *   3. Who it suits (skin/hair types, when applicable)
 *
 * Technical parser telemetry ("35 of 35 recognized", "INCI order estimate") lives in
 * Layer 2 ("Как сложился балл и профиль средства") and the bottom disclaimer, not Hero.
 */
import type { AnalysisResult } from '../../types';
import type { NarrativeModel } from '../../services/narrative';
import { hiddenFiltersText } from '../../services/scoring/hiddenFilters';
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

/** Mundane base solvents deprioritized when richer hero actives exist. */
const SOLVENT_HUMECTANTS = new Set([
  'water',
  'aqua',
  'propanediol',
  'butylene glycol',
  'dipropylene glycol',
  'pentylene glycol',
  'propylene glycol',
  'methylpropanediol',
  'glycerin',
]);

/** Texture silicones, polymers, emulsifiers & chelators — never "key actives" on Hero. */
const TEXTURE_AUXILIARY_RE =
  /\b(methicone|siloxane|silicate|crosspolymer|copolymer|polymer|carbomer|gum|pareth|peg-\d|ppg-\d|edta|tromethamine|dextrin|stearic acid)\b/i;

function stripDoseParen(label: string): string {
  return label.replace(/\s*\([^)]*\)\s*$/, '').trim();
}

function titleCaseInci(raw: string): string {
  const s = raw.trim();
  if (!s) return s;
  if (s !== s.toUpperCase()) return s;
  return s
    .toLowerCase()
    .replace(/(^|[\s-/])([a-z])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`)
    .replace(/\b(Np|Ap|Eop|Ns|Ng|Eos|Pca|Ha|Aha|Bha|Pha|Uv|Uva|Uvb|Spf|Txa|Edta)\b/g, (m) =>
      m.toUpperCase(),
    );
}

/** Summarize actives vs base/auxiliaries and UV filter generations cleanly (used by Layer 2). */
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

/** Pick the 3–4 most meaningful human-readable actives for the Hero card. */
function pickHeroActives(analysis: AnalysisResult, summary: FormulaCompositionSummary): string[] {
  const seen = new Set<string>();
  const primary: string[] = [];
  const fallback: string[] = [];

  const pushName = (raw: string) => {
    const base = stripDoseParen(raw);
    const key = base.toLowerCase();
    if (!key || seen.has(key)) return;
    if (TEXTURE_AUXILIARY_RE.test(key)) return;
    seen.add(key);
    const formatted = titleCaseInci(base);
    if (SOLVENT_HUMECTANTS.has(key)) fallback.push(formatted);
    else primary.push(formatted);
  };

  // 1. Working actives from concentration analysis (real actives first, solvents last)
  for (const active of summary.workingActives) pushName(active);

  // 2. Dominant product action contributors (e.g. Centella, Ceramides, Niacinamide)
  const actions = analysis.productProfile?.actions ?? [];
  for (const action of actions.slice(0, 4)) {
    for (const c of action.contributors ?? []) pushName(c);
  }

  const combined = primary.length > 0 ? [...primary, ...fallback] : fallback;
  return combined.slice(0, 4);
}

/** Concise 1-line "Who it suits" string from skinTypeFit / hairTypeFit. */
function buildSuitabilityLine(analysis: AnalysisResult, en: boolean): string | null {
  if (analysis.hairTypeFit) {
    const fit = analysis.hairTypeFit;
    const good: string[] = [];
    if (fit.straight > 0) good.push(en ? 'straight' : 'прямым');
    if (fit.wavy > 0) good.push(en ? 'wavy' : 'волнистым');
    if (fit.curly > 0) good.push(en ? 'curly' : 'кудрявым');
    if (fit.coily > 0) good.push(en ? 'coily' : 'спиральным');
    if (good.length === 4) {
      return en ? 'All hair types' : 'Подойдёт для всех типов волос';
    }
    if (good.length > 0) {
      return en ? `Best for ${good.join(', ')} hair` : `Лучше всего для ${good.join(', ')} волос`;
    }
    return null;
  }

  if (analysis.skinTypeFit) {
    const fit = analysis.skinTypeFit;
    const isGood = (r: string) => r === 'excellent' || r === 'good';
    const good: string[] = [];
    if (isGood(fit.dry.rating)) good.push(en ? 'dry' : 'сухой');
    if (isGood(fit.sensitive.rating)) good.push(en ? 'sensitive' : 'чувствительной');
    if (isGood(fit.oily.rating)) good.push(en ? 'oily' : 'жирной');
    if (isGood(fit.acne.rating)) good.push(en ? 'acne-prone' : 'проблемной');

    if (good.length === 4) {
      return en ? 'Most skin types' : 'Подойдёт большинству типов кожи';
    }
    if (good.length > 0) {
      const list =
        good.length > 1
          ? `${good.slice(0, -1).join(', ')} ${en ? 'and' : 'и'} ${good[good.length - 1]}`
          : good[0];
      return en ? `Best for ${list} skin` : `Лучше всего для ${list} кожи`;
    }
  }

  return null;
}

/**
 * Build 2–3 concise, human-readable takeaway bullets for the Hero card.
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
          ? 'Paste a comma-separated INCI list to analyze.'
          : 'Вставьте список INCI через запятую для разбора.',
      },
    ];
  }

  const prohibitedNames = [
    ...(analysis.prohibited ?? []),
    ...analysis.ingredients.filter((i) => i.prohibited === true).map((i) => i.name),
  ];
  const uniqueProhibited = [...new Set(prohibitedNames)];
  const isMismatch = analysis.categoryFit?.status === 'mismatch';
  const isPartialFit = analysis.categoryFit?.status === 'partial';

  // ── Bullet 1: Critical Stop / Category Mismatch / UV Filters / Key Actives ──
  if (uniqueProhibited.length > 0) {
    facts.push({
      id: 'prohibited',
      tone: 'danger',
      title: en ? 'EU Annex II banned ingredient' : 'Запрещённое вещество (EU Annex II)',
      body: en
        ? `${uniqueProhibited.slice(0, 3).map(titleCaseInci).join(', ')} — prohibited in EU cosmetics. Avoid using.`
        : `${uniqueProhibited.slice(0, 3).map(titleCaseInci).join(', ')} — запрещено в косметике ЕС. Не используйте.`,
    });
  } else if (isMismatch && analysis.categoryFit) {
    facts.push({
      id: 'category-mismatch',
      tone: 'danger',
      title: en ? analysis.categoryFit.titleEn : analysis.categoryFit.titleRu,
      body: en ? analysis.categoryFit.explanationEn : analysis.categoryFit.explanationRu,
    });
  } else if (analysis.scoreWithheld) {
    facts.push({
      id: 'score-withheld',
      tone: 'warning',
      ...(hiddenFiltersText(analysis, en) ?? {
        title: en ? 'Too few ingredients recognized' : 'Мало опознанных компонентов',
        body: en
          ? `Only ${summary.recognized} of ${summary.total} found in the database — score is hidden.`
          : `Найдено только ${summary.recognized} из ${summary.total} — точную оценку дать нельзя.`,
      }),
    });
  } else if (isPartialFit && analysis.categoryFit) {
    facts.push({
      id: 'category-partial',
      tone: 'warning',
      title: en ? analysis.categoryFit.titleEn : analysis.categoryFit.titleRu,
      body: en ? analysis.categoryFit.explanationEn : analysis.categoryFit.explanationRu,
    });
  } else if (summary.uvSummary) {
    const uv = summary.uvSummary;
    const genNote = en
      ? uv.modernCount > 0 && uv.legacyCount === 0
        ? `${uv.modernCount} modern photostable`
        : uv.mineralCount === uv.count
          ? 'mineral filters'
          : uv.legacyCount > 0
            ? `${uv.modernCount} modern, ${uv.legacyCount} older-gen`
            : `${uv.count} UV filter${uv.count > 1 ? 's' : ''}`
      : uv.modernCount > 0 && uv.legacyCount === 0
        ? `${uv.modernCount} ${ruCountForm(uv.modernCount, ['современный фильтр', 'современных фильтра', 'современных фильтров'])}`
        : uv.mineralCount === uv.count
          ? 'минеральные фильтры'
          : uv.legacyCount > 0
            ? `новых: ${uv.modernCount}, старого поколения: ${uv.legacyCount}`
            : `${uv.count} ${ruCountForm(uv.count, ['УФ-фильтр', 'УФ-фильтра', 'УФ-фильтров'])}`;
    facts.push({
      id: 'uv-filters',
      tone: uv.legacyCount > 0 && uv.modernCount === 0 ? 'warning' : 'positive',
      title: en ? `UV protection: ${genNote}` : `УФ-защита: ${genNote}`,
      body: uv.names.slice(0, 4).join(', '),
    });
  } else {
    const heroActives = pickHeroActives(analysis, summary);
    if (heroActives.length > 0) {
      facts.push({
        id: 'key-actives',
        tone: 'positive',
        title: en ? 'Key working ingredients' : 'Главные компоненты',
        body: heroActives.join(', '),
      });
    } else if (summary.traceActives.length > 0) {
      facts.push({
        id: 'trace-actives',
        tone: 'neutral',
        title: en ? 'Basic formula' : 'Базовый уход',
        body: en
          ? `Actives (${summary.traceActives.slice(0, 3).map(titleCaseInci).join(', ')}) are in trace amounts — effect comes from the base.`
          : `Активы (${summary.traceActives.slice(0, 3).map(titleCaseInci).join(', ')}) в минимальных дозах — работает в основном база.`,
      });
    } else {
      const axis = narrative.personal.goal;
      facts.push({
        id: 'base-formula',
        tone: 'neutral',
        title: en ? 'Basic formula' : 'Базовая формула',
        body: en
          ? `Main focus — ${axis.toLowerCase()}.`
          : `Основная задача — ${axis.toLowerCase()}.`,
      });
    }
  }

  // ── Bullet 2: Tolerance & Real Human Risks (skip eco-REACH essays!) ──────
  const nonIrritatingRegNames = new Set([
    ...(analysis.ecoRestricted ?? []).map((r) => r.name.toLowerCase()),
    ...(analysis.regionalBanned ?? [])
      .filter((r) => r.triggersSensitiveSkin === false)
      .map((r) => r.name.toLowerCase()),
  ]);
  const badOrWarnIngredients = analysis.ingredients.filter(
    (i) =>
      (i.rating === 'bad' || i.rating === 'warning') &&
      i.regulatoryTier !== 'eco_restricted' &&
      !nonIrritatingRegNames.has(i.name.toLowerCase()),
  );
  const existingFactTitles = new Set(facts.map((f) => f.title));
  const warningCards = narrative.attention.filter(
    (c) => c.kind === 'warning' && !existingFactTitles.has(c.title),
  );
  const flaggedNames = badOrWarnIngredients.map((i) => titleCaseInci(i.name)).slice(0, 3);

  if ((analysis.regionalBanned?.length ?? 0) > 0 && uniqueProhibited.length === 0) {
    const names = analysis
      .regionalBanned!.map((r) => titleCaseInci(r.name))
      .slice(0, 2)
      .join(', ');
    facts.push({
      id: 'regional-eu-ban',
      tone: 'warning',
      title: en ? `Restricted in EU: ${names}` : `Ограничено в ЕС: ${names}`,
      body: en
        ? 'Banned in EU cosmetics (legacy or non-EU formula); check details below.'
        : 'Устаревший или неевропейский компонент; подробности в разделе ограничений.',
    });
  } else if (flaggedNames.length > 0) {
    facts.push({
      id: 'tolerance-flags',
      tone: badOrWarnIngredients.some((i) => i.rating === 'bad') ? 'danger' : 'warning',
      title: en ? 'May irritate sensitive skin' : 'Есть спорные компоненты',
      body: `${flaggedNames.join(', ')}${badOrWarnIngredients.length > 3 ? ` (+${badOrWarnIngredients.length - 3})` : ''}`,
    });
  } else if (warningCards.length > 0 && !isMismatch) {
    facts.push({
      id: 'attention-warning',
      tone: 'warning',
      title: warningCards[0].title,
      body: warningCards[0].body,
    });
  } else if (uniqueProhibited.length === 0 && !analysis.scoreWithheld) {
    facts.push({
      id: 'tolerance-clean',
      tone: 'positive',
      title: en ? 'Gentle, clean base' : 'Чистый и спокойный состав',
      body: en
        ? 'No fragrance allergens, drying alcohol or harsh surfactants.'
        : 'Без отдушек, сушащего спирта и жёстких ПАВ.',
    });
  }

  // ── Bullet 3: Who it suits (only when formula is valid & usable) ─────────
  if (facts.length < 3 && uniqueProhibited.length === 0 && !isMismatch && !analysis.scoreWithheld) {
    const suitability = buildSuitabilityLine(analysis, en);
    if (suitability) {
      facts.push({
        id: 'suitability',
        tone: 'neutral',
        title: en ? 'Who it suits' : 'Кому подойдёт',
        body: suitability,
      });
    }
  }

  return facts.slice(0, 3);
}
